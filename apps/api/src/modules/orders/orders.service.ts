import crypto from 'node:crypto';
import { and, count, desc, eq, gte, inArray, ne } from 'drizzle-orm';
import {
  ORDER_STATUS,
  ORDER_STATUS_LABELS,
  canTransitionOrderStatus,
  formatIndianPlate,
  normalizeIndianPlate,
  normalizePhoneE164,
  type AssignOrderEmployeesInput,
  type DeliverOrderInput,
  type OrderStatus,
  type QuickCheckInOrderInput,
  type SubmitQualityCheckInput,
  type UpdateOrderStatusInput,
} from '@sudsflow/shared';
import { getDb } from '../../db/index.js';
import {
  attendance,
  customerConsents,
  customers,
  employees,
  jobAssignments,
  jobStatusHistory,
  jobTasks,
  outboxEvents,
  packagePricesByCategory,
  qualityChecklistItems,
  qualityInspections,
  serviceAddons,
  serviceOrders,
  servicePackages,
  vehicles,
} from '../../db/schema/index.js';
import { emitBranchEvent } from '../../realtime/socket.js';
import { Errors } from '../../utils/errors.js';
import { auditService } from '../audit/audit.service.js';
import { careProfileService } from '../vehicles/care-profile.service.js';
import { notificationsService } from '../notifications/notifications.service.js';
import { remindersService } from '../reminders/reminders.service.js';
import { growthService } from '../growth/growth.service.js';

export class OrdersService {
  async list(
    branchId: string,
    filters: { status?: string; search?: string; assignedEmployeeUserId?: string } = {},
  ) {
    const db = getDb();
    const conditions = [eq(serviceOrders.branchId, branchId)];
    if (filters.status && filters.status !== 'all') {
      conditions.push(eq(serviceOrders.status, filters.status));
    }

    const rows = await db
      .select({
        order: serviceOrders,
        customerName: customers.fullName,
        customerPhone: customers.phone,
        plateFormatted: vehicles.plateFormatted,
        plateNumber: vehicles.plateNumber,
        vehicleBrand: vehicles.brand,
        vehicleModel: vehicles.model,
        vehicleCategory: vehicles.category,
        packageName: servicePackages.name,
      })
      .from(serviceOrders)
      .innerJoin(customers, eq(serviceOrders.customerId, customers.id))
      .innerJoin(vehicles, eq(serviceOrders.vehicleId, vehicles.id))
      .innerJoin(servicePackages, eq(serviceOrders.packageId, servicePackages.id))
      .where(and(...conditions))
      .orderBy(desc(serviceOrders.createdAt))
      .limit(100);

    let filtered = rows;
    if (filters.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      filtered = rows.filter(
        (r) =>
          r.plateNumber.toLowerCase().includes(q) ||
          r.plateFormatted.toLowerCase().includes(q) ||
          r.order.orderNumber.toLowerCase().includes(q) ||
          r.customerName.toLowerCase().includes(q) ||
          r.customerPhone.includes(q),
      );
    }

    if (filters.assignedEmployeeUserId) {
      const [emp] = await db
        .select({ id: employees.id })
        .from(employees)
        .where(eq(employees.userId, filters.assignedEmployeeUserId))
        .limit(1);
      if (!emp) return [];
      const assigned = await db
        .select({ orderId: jobAssignments.orderId })
        .from(jobAssignments)
        .where(and(eq(jobAssignments.employeeId, emp.id), eq(jobAssignments.isActive, true)));
      const allowedIds = new Set(assigned.map((a) => a.orderId));
      filtered = filtered.filter((r) => allowedIds.has(r.order.id));
    }

    return filtered.map((r) => ({
      ...r.order,
      customerName: r.customerName,
      customerPhone: r.customerPhone,
      plateFormatted: r.plateFormatted,
      vehicleBrand: r.vehicleBrand,
      vehicleModel: r.vehicleModel,
      vehicleCategory: r.vehicleCategory,
      packageName: r.packageName,
    }));
  }

  async getById(branchId: string, orderId: string) {
    const db = getDb();
    const [row] = await db
      .select({
        order: serviceOrders,
        customer: customers,
        vehicle: vehicles,
        pkg: servicePackages,
      })
      .from(serviceOrders)
      .innerJoin(customers, eq(serviceOrders.customerId, customers.id))
      .innerJoin(vehicles, eq(serviceOrders.vehicleId, vehicles.id))
      .innerJoin(servicePackages, eq(serviceOrders.packageId, servicePackages.id))
      .where(and(eq(serviceOrders.branchId, branchId), eq(serviceOrders.id, orderId)))
      .limit(1);

    if (!row) throw Errors.notFound('Service Order');

    const assignments = await db
      .select({
        id: jobAssignments.id,
        employeeId: jobAssignments.employeeId,
        roleInJob: jobAssignments.roleInJob,
        employeeName: employees.fullName,
      })
      .from(jobAssignments)
      .innerJoin(employees, eq(jobAssignments.employeeId, employees.id))
      .where(and(eq(jobAssignments.orderId, orderId), eq(jobAssignments.isActive, true)));

    const tasks = await db.select().from(jobTasks).where(eq(jobTasks.orderId, orderId));
    const history = await db
      .select()
      .from(jobStatusHistory)
      .where(eq(jobStatusHistory.orderId, orderId))
      .orderBy(desc(jobStatusHistory.createdAt));
    const inspections = await db
      .select()
      .from(qualityInspections)
      .where(eq(qualityInspections.orderId, orderId))
      .orderBy(desc(qualityInspections.createdAt));

    return {
      ...row.order,
      customer: row.customer,
      vehicle: row.vehicle,
      package: row.pkg,
      assignments,
      tasks,
      history,
      inspections,
    };
  }

  async quickCheckIn(
    branchId: string,
    actorUserId: string,
    input: QuickCheckInOrderInput,
  ) {
    const db = getDb();

    if (input.idempotencyKey) {
      const [existingOutbox] = await db
        .select()
        .from(outboxEvents)
        .where(eq(outboxEvents.idempotencyKey, input.idempotencyKey))
        .limit(1);
      if (existingOutbox) {
        return existingOutbox.payload;
      }
    }

    const plate = normalizeIndianPlate(input.plateNumber);

    const [pkg] = await db
      .select()
      .from(servicePackages)
      .where(and(eq(servicePackages.id, input.packageId), eq(servicePackages.branchId, branchId)))
      .limit(1);
    if (!pkg) throw Errors.notFound('Service Package');

    // Find or create vehicle + customer
    let [vehicle] = await db
      .select()
      .from(vehicles)
      .where(and(eq(vehicles.branchId, branchId), eq(vehicles.plateNumber, plate)))
      .limit(1);

    let customerId = input.customerId ?? vehicle?.customerId;

    if (!customerId) {
      if (!input.customerPhone || !input.customerName) {
        throw Errors.validation('Customer name and phone are required for a new vehicle');
      }
      const normPhone = normalizePhoneE164(input.customerPhone);
      const [existingCust] = await db
        .select()
        .from(customers)
        .where(and(eq(customers.branchId, branchId), eq(customers.phone, normPhone)))
        .limit(1);

      if (existingCust) {
        customerId = existingCust.id;
      } else {
        const custCount = await db
          .select({ total: count() })
          .from(customers)
          .where(eq(customers.branchId, branchId));
        const custCode = `CUST-${String(Number(custCount[0]?.total ?? 0) + 1).padStart(4, '0')}`;
        const [newCust] = await db
          .insert(customers)
          .values({
            branchId,
            customerCode: custCode,
            fullName: input.customerName,
            phone: normPhone,
            whatsappNumber: normPhone,
            preferredLanguage: input.preferredLanguage,
          })
          .returning();
        customerId = newCust!.id;
        await db.insert(customerConsents).values({
          branchId,
          customerId,
          transactionalWhatsapp: true,
          marketingWhatsapp: true,
          marketingOptInAt: new Date(),
          consentSource: 'check_in',
        });
      }
    }

    if (!vehicle) {
      const [newVeh] = await db
        .insert(vehicles)
        .values({
          branchId,
          customerId,
          plateNumber: plate,
          plateFormatted: formatIndianPlate(plate),
          brand: input.brand ?? 'Car',
          model: input.model ?? 'Standard',
          category: input.category,
          color: input.color ?? null,
        })
        .returning();
      vehicle = newVeh!;
    }

    // Compute exact integer-paise price
    const [catPrice] = await db
      .select()
      .from(packagePricesByCategory)
      .where(
        and(
          eq(packagePricesByCategory.packageId, pkg.id),
          eq(packagePricesByCategory.vehicleCategory, vehicle.category),
        ),
      )
      .limit(1);

    let subtotalPaise = catPrice?.pricePaise ?? pkg.promoPricePaise ?? pkg.basePricePaise;
    let totalMinutes = pkg.estimatedMinutes;

    if (input.addonIds.length > 0) {
      const addons = await db
        .select()
        .from(serviceAddons)
        .where(inArray(serviceAddons.id, input.addonIds));
      for (const a of addons) {
        subtotalPaise += a.pricePaise;
        totalMinutes += a.estimatedMinutes;
      }
    }

    // Queue-aware ETA
    const [activeQueue] = await db
      .select({ total: count() })
      .from(serviceOrders)
      .where(
        and(
          eq(serviceOrders.branchId, branchId),
          inArray(serviceOrders.status, [
            ORDER_STATUS.RECEIVED,
            ORDER_STATUS.WAITING,
            ORDER_STATUS.WASHING_STARTED,
          ]),
        ),
      );
    const queueDelayMins = Math.min(Number(activeQueue?.total ?? 0) * 15, 120);
    const estimatedReadyAt = new Date(Date.now() + (totalMinutes + queueDelayMins) * 60_000);

    const [orderCount] = await db
      .select({ total: count() })
      .from(serviceOrders)
      .where(eq(serviceOrders.branchId, branchId));
    const orderNumber = `ORD-26-${String(Number(orderCount?.total ?? 0) + 1).padStart(4, '0')}`;
    const statusToken = `sf_${crypto.randomBytes(18).toString('base64url')}`;

    const [order] = await db
      .insert(serviceOrders)
      .values({
        branchId,
        orderNumber,
        customerId,
        vehicleId: vehicle.id,
        packageId: pkg.id,
        addonIds: input.addonIds,
        status: ORDER_STATUS.RECEIVED,
        bayNumber: input.bayNumber ?? null,
        keyTagNumber: input.keyTagNumber ?? `KT-${(Number(orderCount?.total ?? 0) % 40) + 1}`,
        specialInstructions: input.specialInstructions ?? null,
        damageNotes: input.damageNotes,
        valuablesChecklist: input.valuablesChecklist,
        estimatedReadyAt,
        statusToken,
        statusTokenExpiresAt: new Date(Date.now() + 30 * 86400_000),
        subtotalPaise,
        totalPaise: subtotalPaise,
        createdByUserId: actorUserId,
      })
      .returning();

    await db.insert(jobStatusHistory).values({
      orderId: order!.id,
      vehicleId: vehicle.id,
      previousStatus: null,
      newStatus: ORDER_STATUS.RECEIVED,
      changedByUserId: actorUserId,
      remarks: 'Vehicle checked in',
    });

    if (input.idempotencyKey) {
      await db.insert(outboxEvents).values({
        branchId,
        idempotencyKey: input.idempotencyKey,
        eventType: 'order:check_in',
        payload: order!,
      });
    }

    await auditService.record({
      branchId,
      actorUserId,
      action: 'ORDER_CREATED',
      entityType: 'service_order',
      entityId: order!.id,
      afterState: { orderNumber, plate: vehicle.plateFormatted, totalPaise: subtotalPaise },
    });

    emitBranchEvent(branchId, 'order:created', {
      orderId: order!.id,
      orderNumber,
      plateFormatted: vehicle.plateFormatted,
      status: ORDER_STATUS.RECEIVED,
    });

    await notificationsService.notifyOwners(branchId, {
      type: 'order_created',
      title: `New Check-In: ${vehicle.plateFormatted}`,
      body: `${pkg.name} (${orderNumber})`,
      metadata: { orderId: order!.id },
    });

    return order!;
  }

  async updateStatus(
    branchId: string,
    actorUserId: string,
    canOverrideQc: boolean,
    orderId: string,
    input: UpdateOrderStatusInput,
  ) {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(serviceOrders)
      .where(and(eq(serviceOrders.id, orderId), eq(serviceOrders.branchId, branchId)))
      .limit(1);
    if (!existing) throw Errors.notFound('Service Order');

    const currentStatus = existing.status as OrderStatus;
    if (!canTransitionOrderStatus(currentStatus, input.status)) {
      throw Errors.validation(
        `Invalid status transition from "${ORDER_STATUS_LABELS[currentStatus]}" to "${ORDER_STATUS_LABELS[input.status]}"`,
      );
    }

    if (input.status === ORDER_STATUS.READY_FOR_PICKUP) {
      const [passedQc] = await db
        .select()
        .from(qualityInspections)
        .where(and(eq(qualityInspections.orderId, orderId), eq(qualityInspections.passed, true)))
        .limit(1);

      if (!passedQc && !(input.overrideQc && canOverrideQc)) {
        throw Errors.validation(
          'Quality inspection must pass before marking Ready for Pickup',
        );
      }
    }

    if (input.status === ORDER_STATUS.WASHING_STARTED) {
      const gate = await careProfileService.isOrderCriticalAcknowledged(
        branchId,
        orderId,
        existing.vehicleId,
      );
      if (gate.required && !gate.acknowledged) {
        throw Errors.validation(
          'Critical Car Care instructions must be acknowledged before starting wash',
        );
      }
    }

    const now = new Date();
    const [updated] = await db
      .update(serviceOrders)
      .set({
        status: input.status,
        ...(input.bayNumber !== undefined ? { bayNumber: input.bayNumber } : {}),
        ...(input.status === ORDER_STATUS.WASHING_COMPLETED ||
        input.status === ORDER_STATUS.READY_FOR_PICKUP
          ? { completedAt: now }
          : {}),
        updatedAt: now,
      })
      .where(eq(serviceOrders.id, orderId))
      .returning();

    await db.insert(jobStatusHistory).values({
      orderId,
      vehicleId: existing.vehicleId,
      previousStatus: currentStatus,
      newStatus: input.status,
      changedByUserId: actorUserId,
      remarks: input.remarks ?? null,
    });

    await auditService.record({
      branchId,
      actorUserId,
      action: 'ORDER_STATUS_CHANGED',
      entityType: 'service_order',
      entityId: orderId,
      beforeState: { status: currentStatus },
      afterState: { status: input.status },
    });

    emitBranchEvent(branchId, 'order:status_changed', {
      orderId,
      orderNumber: existing.orderNumber,
      previousStatus: currentStatus,
      status: input.status,
    });

    return updated!;
  }

  async assignEmployees(
    branchId: string,
    actorUserId: string,
    orderId: string,
    input: AssignOrderEmployeesInput,
  ) {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(serviceOrders)
      .where(and(eq(serviceOrders.id, orderId), eq(serviceOrders.branchId, branchId)))
      .limit(1);
    if (!existing) throw Errors.notFound('Service Order');

    await db
      .update(jobAssignments)
      .set({ isActive: false, updatedAt: new Date() })
      .where(eq(jobAssignments.orderId, orderId));

    for (const item of input.assignments) {
      await db.insert(jobAssignments).values({
        branchId,
        orderId,
        employeeId: item.employeeId,
        roleInJob: item.roleInJob,
      });
      await db.insert(jobTasks).values({
        orderId,
        employeeId: item.employeeId,
        taskName: item.taskName,
        status: 'in_progress',
        startedAt: new Date(),
      });
    }

    await auditService.record({
      branchId,
      actorUserId,
      action: 'ORDER_ASSIGNED',
      entityType: 'service_order',
      entityId: orderId,
      afterState: { assignments: input.assignments },
    });

    emitBranchEvent(branchId, 'order:assigned', { orderId, assignments: input.assignments });
    return this.getById(branchId, orderId);
  }

  async recommendAssignee(branchId: string) {
    const db = getDb();
    const activeEmps = await db
      .select()
      .from(employees)
      .where(and(eq(employees.branchId, branchId), eq(employees.isActive, true)));

    const activeAssignments = await db
      .select({ employeeId: jobAssignments.employeeId })
      .from(jobAssignments)
      .innerJoin(serviceOrders, eq(jobAssignments.orderId, serviceOrders.id))
      .where(
        and(
          eq(jobAssignments.branchId, branchId),
          eq(jobAssignments.isActive, true),
          ne(serviceOrders.status, ORDER_STATUS.DELIVERED),
          ne(serviceOrders.status, ORDER_STATUS.CANCELLED),
        ),
      );

    const counts = new Map<string, number>();
    for (const a of activeAssignments) {
      counts.set(a.employeeId, (counts.get(a.employeeId) ?? 0) + 1);
    }

    return activeEmps
      .map((e) => ({
        employeeId: e.id,
        fullName: e.fullName,
        designation: e.designation,
        activeJobs: counts.get(e.id) ?? 0,
      }))
      .sort((a, b) => a.activeJobs - b.activeJobs);
  }

  async getChecklistItems(branchId: string) {
    const db = getDb();
    return db
      .select()
      .from(qualityChecklistItems)
      .where(and(eq(qualityChecklistItems.branchId, branchId), eq(qualityChecklistItems.isActive, true)));
  }

  async submitQualityCheck(
    branchId: string,
    actorUserId: string,
    orderId: string,
    input: SubmitQualityCheckInput,
  ) {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(serviceOrders)
      .where(and(eq(serviceOrders.id, orderId), eq(serviceOrders.branchId, branchId)))
      .limit(1);
    if (!existing) throw Errors.notFound('Service Order');

    if (
      existing.status !== ORDER_STATUS.QUALITY_CHECK &&
      existing.status !== ORDER_STATUS.WASHING_COMPLETED
    ) {
      throw Errors.validation('Order must be in Washing Completed or Quality Check stage');
    }

    const [inspection] = await db
      .insert(qualityInspections)
      .values({
        orderId,
        inspectorUserId: actorUserId,
        passed: input.passed,
        results: input.results,
        notes: input.notes ?? null,
      })
      .returning();

    const nextStatus = input.passed
      ? ORDER_STATUS.READY_FOR_PICKUP
      : (input.returnToStage ?? ORDER_STATUS.EXTERIOR_CLEANING);

    if (!input.passed) {
      // Increment rework count on tasks for performance tracking
      const tasks = await db.select().from(jobTasks).where(eq(jobTasks.orderId, orderId));
      for (const t of tasks) {
        await db
          .update(jobTasks)
          .set({ reworkCount: t.reworkCount + 1, status: 'rework', updatedAt: new Date() })
          .where(eq(jobTasks.id, t.id));
      }
    } else {
      await db
        .update(jobTasks)
        .set({ status: 'completed', completedAt: new Date(), updatedAt: new Date() })
        .where(eq(jobTasks.orderId, orderId));
    }

    await db
      .update(serviceOrders)
      .set({
        status: nextStatus,
        ...(input.passed ? { completedAt: new Date() } : {}),
        updatedAt: new Date(),
      })
      .where(eq(serviceOrders.id, orderId));

    await db.insert(jobStatusHistory).values({
      orderId,
      vehicleId: existing.vehicleId,
      previousStatus: existing.status,
      newStatus: nextStatus,
      changedByUserId: actorUserId,
      remarks: input.passed
        ? 'Quality check passed'
        : `QC failed — returned to ${ORDER_STATUS_LABELS[nextStatus]}`,
    });

    emitBranchEvent(branchId, 'order:qc_completed', {
      orderId,
      passed: input.passed,
      status: nextStatus,
    });

    return { inspection: inspection!, status: nextStatus };
  }

  async deliver(
    branchId: string,
    actorUserId: string,
    orderId: string,
    input: DeliverOrderInput,
  ) {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(serviceOrders)
      .where(and(eq(serviceOrders.id, orderId), eq(serviceOrders.branchId, branchId)))
      .limit(1);
    if (!existing) throw Errors.notFound('Service Order');

    if (existing.status !== ORDER_STATUS.READY_FOR_PICKUP) {
      throw Errors.validation('Order must be Ready for Pickup before recording delivery');
    }

    const now = new Date();
    const [updated] = await db
      .update(serviceOrders)
      .set({
        status: ORDER_STATUS.DELIVERED,
        deliveredAt: now,
        updatedAt: now,
      })
      .where(eq(serviceOrders.id, orderId))
      .returning();

    await db.insert(jobStatusHistory).values({
      orderId,
      vehicleId: existing.vehicleId,
      previousStatus: existing.status,
      newStatus: ORDER_STATUS.DELIVERED,
      changedByUserId: actorUserId,
      remarks: `Delivered${input.collectedBy ? ` to ${input.collectedBy}` : ''}`,
    });

    const [cust] = await db
      .select()
      .from(customers)
      .where(eq(customers.id, existing.customerId))
      .limit(1);
    if (cust) {
      await db
        .update(customers)
        .set({
          totalVisits: cust.totalVisits + 1,
          lastVisitAt: now,
          updatedAt: now,
        })
        .where(eq(customers.id, cust.id));
    }

    emitBranchEvent(branchId, 'order:status_changed', {
      orderId,
      orderNumber: existing.orderNumber,
      previousStatus: existing.status,
      status: ORDER_STATUS.DELIVERED,
    });

    await remindersService.scheduleForCompletedOrder(branchId, orderId);
    await growthService.awardLoyaltyWash(branchId, existing.customerId, orderId);

    return updated!;
  }

  async getOverview(branchId: string) {
    const db = getDb();
    const todayStr = new Date().toISOString().slice(0, 10);
    const todayStart = new Date(`${todayStr}T00:00:00+05:30`);

    const allOrders = await db
      .select()
      .from(serviceOrders)
      .where(eq(serviceOrders.branchId, branchId));

    const countBy = (statuses: string[]) =>
      allOrders.filter((o) => statuses.includes(o.status)).length;

    const deliveredToday = allOrders.filter(
      (o) => o.status === ORDER_STATUS.DELIVERED && o.deliveredAt && o.deliveredAt >= todayStart,
    ).length;

    const activeEmps = await db
      .select({ id: employees.id })
      .from(employees)
      .where(and(eq(employees.branchId, branchId), eq(employees.isActive, true)));

    const presentToday = await db
      .select({ id: attendance.id })
      .from(attendance)
      .where(
        and(
          eq(attendance.branchId, branchId),
          eq(attendance.workDate, todayStr),
          gte(attendance.checkInAt, todayStart),
        ),
      );

    const recentOrders = await this.list(branchId);

    return {
      counts: {
        received: countBy([ORDER_STATUS.RECEIVED]),
        waiting: countBy([ORDER_STATUS.WAITING]),
        washing: countBy([
          ORDER_STATUS.WASHING_STARTED,
          ORDER_STATUS.EXTERIOR_CLEANING,
          ORDER_STATUS.INTERIOR_CLEANING,
          ORDER_STATUS.WASHING_COMPLETED,
        ]),
        qualityCheck: countBy([ORDER_STATUS.QUALITY_CHECK]),
        readyForPickup: countBy([ORDER_STATUS.READY_FOR_PICKUP]),
        deliveredToday,
      },
      staff: {
        totalEmployees: activeEmps.length,
        presentToday: presentToday.length,
      },
      recentActivity: recentOrders.slice(0, 12),
    };
  }
}

export const ordersService = new OrdersService();
