import { and, eq, isNotNull, ne } from 'drizzle-orm';
import { ORDER_STATUS, evaluateDelaySeverity } from '@sudsflow/shared';
import { getDb } from '../../db/index.js';
import {
  customerConsents,
  customers,
  notifications,
  serviceOrders,
  servicePackages,
} from '../../db/schema/index.js';
import { messagingService } from '../messaging/messaging.service.js';

export class EtaService {
  async getAccuracyReport(branchId: string) {
    const db = getDb();
    const completed = await db
      .select({
        orderId: serviceOrders.id,
        packageId: serviceOrders.packageId,
        packageName: servicePackages.name,
        createdAt: serviceOrders.createdAt,
        estimatedReadyAt: serviceOrders.estimatedReadyAt,
        completedAt: serviceOrders.completedAt,
      })
      .from(serviceOrders)
      .innerJoin(servicePackages, eq(serviceOrders.packageId, servicePackages.id))
      .where(
        and(
          eq(serviceOrders.branchId, branchId),
          isNotNull(serviceOrders.completedAt),
          isNotNull(serviceOrders.estimatedReadyAt),
        ),
      );

    const byPackage = new Map<
      string,
      { packageName: string; count: number; totalAbsErrorMin: number; totalActualMin: number }
    >();
    let totalAbsError = 0;

    for (const row of completed) {
      const predictedMin = Math.max(
        1,
        Math.round((row.estimatedReadyAt!.getTime() - row.createdAt.getTime()) / 60_000),
      );
      const actualMin = Math.max(
        1,
        Math.round((row.completedAt!.getTime() - row.createdAt.getTime()) / 60_000),
      );
      const absErr = Math.abs(actualMin - predictedMin);
      totalAbsError += absErr;

      const cur = byPackage.get(row.packageId) ?? {
        packageName: row.packageName,
        count: 0,
        totalAbsErrorMin: 0,
        totalActualMin: 0,
      };
      cur.count += 1;
      cur.totalAbsErrorMin += absErr;
      cur.totalActualMin += actualMin;
      byPackage.set(row.packageId, cur);
    }

    return {
      totalCompletedOrders: completed.length,
      averageAbsErrorMinutes:
        completed.length > 0 ? Math.round(totalAbsError / completed.length) : 0,
      byPackage: Array.from(byPackage.values()).map((p) => ({
        packageName: p.packageName,
        completedCount: p.count,
        avgActualMinutes: Math.round(p.totalActualMin / p.count),
        avgErrorMinutes: Math.round(p.totalAbsErrorMin / p.count),
      })),
    };
  }

  async checkAndFlagDelays(branchId: string, actorUserId: string, sendWhatsapp = false) {
    const db = getDb();
    const now = new Date();
    const active = await db
      .select({
        order: serviceOrders,
        customerPhone: customers.whatsappNumber,
        customerName: customers.fullName,
      })
      .from(serviceOrders)
      .innerJoin(customers, eq(serviceOrders.customerId, customers.id))
      .where(
        and(
          eq(serviceOrders.branchId, branchId),
          ne(serviceOrders.status, ORDER_STATUS.DELIVERED),
          ne(serviceOrders.status, ORDER_STATUS.CANCELLED),
          ne(serviceOrders.status, ORDER_STATUS.READY_FOR_PICKUP),
          isNotNull(serviceOrders.estimatedReadyAt),
        ),
      );

    const flagged: Array<{ orderId: string; orderNumber: string; severity: string; delayMinutes: number }> = [];
    let whatsappSentCount = 0;

    for (const row of active) {
      const { severity, delayMinutes } = evaluateDelaySeverity({
        promisedAt: row.order.estimatedReadyAt!,
        projectedAt: now,
      });
      if (severity === 'on_track') continue;

      flagged.push({
        orderId: row.order.id,
        orderNumber: row.order.orderNumber,
        severity,
        delayMinutes,
      });

      if (!row.order.delayAlertSentAt) {
        await db.insert(notifications).values({
          branchId,
          userId: actorUserId,
          title: `Delay alert (${severity.toUpperCase()}) · ${row.order.orderNumber}`,
          body: `${row.customerName}'s vehicle is ${delayMinutes} min past promised ETA.`,
          type: 'delay_alert',
          metadata: { orderId: row.order.id, severity, delayMinutes },
        });

        if (sendWhatsapp) {
          const [consent] = await db
            .select()
            .from(customerConsents)
            .where(eq(customerConsents.customerId, row.order.customerId))
            .limit(1);
          if (consent?.transactionalWhatsapp !== false) {
            await messagingService.sendMessage({
              branchId,
              customerId: row.order.customerId,
              orderId: row.order.id,
              recipientPhone: row.customerPhone,
              messageType: 'delay_notice',
              category: 'utility',
              body: `Hi ${row.customerName}, your wash (${row.order.orderNumber}) is running ~${delayMinutes} mins behind schedule. We are finishing it with care!`,
              idempotencyKey: `delay_${row.order.id}`,
            });
            whatsappSentCount += 1;
          }
        }

        await db
          .update(serviceOrders)
          .set({ delayAlertSentAt: now, updatedAt: now })
          .where(eq(serviceOrders.id, row.order.id));
      }
    }

    return { checked: active.length, flagged, whatsappSentCount };
  }
}

export const etaService = new EtaService();
