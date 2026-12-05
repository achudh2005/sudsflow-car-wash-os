import { and, count, desc, eq, gt, gte, lte } from 'drizzle-orm';
import { ORDER_STATUS } from '@sudsflow/shared';
import { getDb } from '../../db/index.js';
import {
  businessSettings,
  customerConsents,
  customers,
  reminderJobs,
  reminderRules,
  serviceOrders,
  vehicles,
  whatsappLogs,
} from '../../db/schema/index.js';
import { messagingService, renderTemplate } from '../messaging/messaging.service.js';

const DEFAULT_RULES = [
  { name: '14-Day Refresh Reminder', daysAfterWash: 14, templateKey: 'service_reminder_14d', isMarketing: true },
  { name: '21-Day Comeback Offer', daysAfterWash: 21, templateKey: 'service_reminder_21d', isMarketing: true },
];

export class RemindersService {
  async ensureDefaultRules(branchId: string) {
    const db = getDb();
    const existing = await db
      .select()
      .from(reminderRules)
      .where(eq(reminderRules.branchId, branchId));
    if (existing.length === 0) {
      for (const r of DEFAULT_RULES) {
        await db.insert(reminderRules).values({ branchId, ...r });
      }
      return db.select().from(reminderRules).where(eq(reminderRules.branchId, branchId));
    }
    return existing;
  }

  async createRule(
    branchId: string,
    input: {
      name: string;
      daysAfterWash: number;
      templateKey: string;
      isMarketing: boolean;
      isActive: boolean;
    },
  ) {
    const db = getDb();
    const [created] = await db
      .insert(reminderRules)
      .values({ branchId, ...input })
      .returning();
    return created!;
  }

  async scheduleForCompletedOrder(branchId: string, orderId: string) {
    const db = getDb();
    const [order] = await db
      .select()
      .from(serviceOrders)
      .where(and(eq(serviceOrders.id, orderId), eq(serviceOrders.branchId, branchId)))
      .limit(1);
    if (!order) return [];

    // Cancel any older pending reminders for this customer since they just returned
    await db
      .update(reminderJobs)
      .set({ status: 'cancelled', cancelledReason: 'Customer returned for new wash' })
      .where(
        and(
          eq(reminderJobs.customerId, order.customerId),
          eq(reminderJobs.status, 'scheduled'),
        ),
      );

    const rules = await this.ensureDefaultRules(branchId);
    const activeRules = rules.filter((r) => r.isActive);
    const baseTime = order.completedAt ?? order.deliveredAt ?? new Date();
    const scheduled: Array<typeof reminderJobs.$inferSelect> = [];

    for (const rule of activeRules) {
      const scheduledFor = new Date(baseTime.getTime() + rule.daysAfterWash * 86400_000);
      const [job] = await db
        .insert(reminderJobs)
        .values({
          branchId,
          customerId: order.customerId,
          ruleId: rule.id,
          completedOrderId: order.id,
          scheduledFor,
          status: 'scheduled',
        })
        .onConflictDoNothing()
        .returning();
      if (job) scheduled.push(job);
    }

    return scheduled;
  }

  /**
   * Processes due reminder jobs as of `asOfDate` (enables deterministic 90-day timeline testing).
   */
  async processDueReminders(
    branchId: string,
    asOfDate: Date = new Date(),
    maxMonthlyMarketing = 2,
  ) {
    const db = getDb();
    const dueJobs = await db
      .select({
        job: reminderJobs,
        rule: reminderRules,
        customer: customers,
        order: serviceOrders,
      })
      .from(reminderJobs)
      .innerJoin(reminderRules, eq(reminderJobs.ruleId, reminderRules.id))
      .innerJoin(customers, eq(reminderJobs.customerId, customers.id))
      .innerJoin(serviceOrders, eq(reminderJobs.completedOrderId, serviceOrders.id))
      .where(
        and(
          eq(reminderJobs.branchId, branchId),
          eq(reminderJobs.status, 'scheduled'),
          lte(reminderJobs.scheduledFor, asOfDate),
        ),
      );

    const [settings] = await db
      .select()
      .from(businessSettings)
      .where(eq(businessSettings.branchId, branchId))
      .limit(1);

    const templates = await messagingService.ensureDefaultTemplates(branchId);
    let sentCount = 0;
    let cancelledCount = 0;

    for (const row of dueJobs) {
      // 1. Check if customer has returned with a newer order since completedOrderId
      const newerOrders = await db
        .select({ id: serviceOrders.id })
        .from(serviceOrders)
        .where(
          and(
            eq(serviceOrders.customerId, row.customer.id),
            gt(serviceOrders.createdAt, row.order.createdAt),
          ),
        )
        .limit(1);

      if (newerOrders.length > 0) {
        await db
          .update(reminderJobs)
          .set({ status: 'cancelled', cancelledReason: 'Customer returned before reminder' })
          .where(eq(reminderJobs.id, row.job.id));
        cancelledCount++;
        continue;
      }

      // 2. Check marketing consent
      const [consent] = await db
        .select()
        .from(customerConsents)
        .where(eq(customerConsents.customerId, row.customer.id))
        .limit(1);

      if (row.rule.isMarketing && consent && !consent.marketingWhatsapp) {
        await db
          .update(reminderJobs)
          .set({ status: 'cancelled', cancelledReason: 'Customer opted out of marketing' })
          .where(eq(reminderJobs.id, row.job.id));
        cancelledCount++;
        continue;
      }

      // 3. Enforce monthly marketing frequency cap
      if (row.rule.isMarketing) {
        const thirtyDaysAgo = new Date(asOfDate.getTime() - 30 * 86400_000);
        const [recentMkt] = await db
          .select({ total: count() })
          .from(whatsappLogs)
          .where(
            and(
              eq(whatsappLogs.customerId, row.customer.id),
              eq(whatsappLogs.category, 'marketing'),
              gte(whatsappLogs.createdAt, thirtyDaysAgo),
            ),
          );
        if (Number(recentMkt?.total ?? 0) >= maxMonthlyMarketing) {
          await db
            .update(reminderJobs)
            .set({ status: 'cancelled', cancelledReason: 'Monthly marketing frequency cap reached' })
            .where(eq(reminderJobs.id, row.job.id));
          cancelledCount++;
          continue;
        }
      }

      // 4. Send via MessagingService
      const [veh] = await db
        .select()
        .from(vehicles)
        .where(eq(vehicles.id, row.order.vehicleId))
        .limit(1);

      const tpl =
        templates.find(
          (t) => t.key === row.rule.templateKey && t.language === row.customer.preferredLanguage,
        ) ?? templates.find((t) => t.key === row.rule.templateKey && t.language === 'en');

      const body = renderTemplate(
        tpl?.bodyTemplate ??
          'Hi {{customerName}}, ready for another wash for {{plate}} at {{businessName}}?',
        {
          customerName: row.customer.fullName.split(' ')[0] ?? row.customer.fullName,
          plate: veh?.plateFormatted ?? 'your vehicle',
          businessName: settings?.businessName ?? 'ABC Car Wash',
        },
      );

      await messagingService.sendMessage({
        branchId,
        customerId: row.customer.id,
        orderId: row.order.id,
        recipientPhone: row.customer.whatsappNumber,
        messageType: row.rule.templateKey,
        category: row.rule.isMarketing ? 'marketing' : 'utility',
        body,
        idempotencyKey: `rem_${row.job.id}`,
        bypassQuietHours: true, // Scheduler runs inside configured daytime window
      });

      await db
        .update(reminderJobs)
        .set({ status: 'sent', sentAt: asOfDate })
        .where(eq(reminderJobs.id, row.job.id));
      sentCount++;
    }

    return { processed: dueJobs.length, sentCount, cancelledCount };
  }

  async getFunnelAndJobs(branchId: string) {
    const db = getDb();
    await this.ensureDefaultRules(branchId);

    const rules = await db
      .select()
      .from(reminderRules)
      .where(eq(reminderRules.branchId, branchId));

    const jobs = await db
      .select({
        job: reminderJobs,
        customerName: customers.fullName,
        ruleName: reminderRules.name,
      })
      .from(reminderJobs)
      .innerJoin(customers, eq(reminderJobs.customerId, customers.id))
      .innerJoin(reminderRules, eq(reminderJobs.ruleId, reminderRules.id))
      .where(eq(reminderJobs.branchId, branchId))
      .orderBy(desc(reminderJobs.scheduledFor))
      .limit(100);

    const sent = jobs.filter((j) => j.job.status === 'sent').length;
    const scheduled = jobs.filter((j) => j.job.status === 'scheduled').length;
    const cancelled = jobs.filter((j) => j.job.status === 'cancelled').length;
    const returnedOrders = await db
      .select({ total: count() })
      .from(serviceOrders)
      .where(and(eq(serviceOrders.branchId, branchId), eq(serviceOrders.status, ORDER_STATUS.DELIVERED)));

    return {
      rules,
      jobs,
      funnel: {
        scheduled,
        sent,
        cancelled,
        totalDeliveredOrders: Number(returnedOrders[0]?.total ?? 0),
      },
    };
  }
}

export const remindersService = new RemindersService();
