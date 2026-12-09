import { and, desc, eq, gte, inArray, isNull } from 'drizzle-orm';
import { computeIncentivePayout } from '@sudsflow/shared';
import { getDb } from '../../db/index.js';
import {
  employees,
  incentivePayouts,
  jobAssignments,
  salaryTransactions,
  serviceOrders,
  staffTargets,
} from '../../db/schema/index.js';
import { auditService } from '../audit/audit.service.js';
import { AppError } from '../../utils/errors.js';

export const targetsService = {
  async listTargets(branchId: string) {
    const db = getDb();
    return db
      .select()
      .from(staffTargets)
      .where(and(eq(staffTargets.branchId, branchId), eq(staffTargets.isActive, true)))
      .orderBy(desc(staffTargets.createdAt));
  },

  async upsertTarget(input: {
    branchId: string;
    actorUserId: string;
    employeeId?: string | null;
    periodType: 'daily' | 'weekly';
    targetCars: number;
    maxAvgMinutes: number;
    bonusPerExtraCarPaise: number;
    zeroReworkBonusPaise: number;
    reworkPenaltyPaise: number;
    showScoreboardToStaff: boolean;
  }) {
    const db = getDb();
    // Deactivate previous active target for same scope
    await db
      .update(staffTargets)
      .set({ isActive: false })
      .where(
        and(
          eq(staffTargets.branchId, input.branchId),
          input.employeeId
            ? eq(staffTargets.employeeId, input.employeeId)
            : isNull(staffTargets.employeeId),
          eq(staffTargets.isActive, true),
        ),
      );

    const [created] = await db
      .insert(staffTargets)
      .values({
        branchId: input.branchId,
        employeeId: input.employeeId ?? null,
        periodType: input.periodType,
        targetCars: input.targetCars,
        maxAvgMinutes: input.maxAvgMinutes,
        bonusPerExtraCarPaise: input.bonusPerExtraCarPaise,
        zeroReworkBonusPaise: input.zeroReworkBonusPaise,
        reworkPenaltyPaise: input.reworkPenaltyPaise,
        showScoreboardToStaff: input.showScoreboardToStaff,
        isActive: true,
      })
      .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'targets.configured',
      entityType: 'staff_target',
      entityId: created!.id,
      afterState: created,
    });

    return created!;
  },

  async getLiveProgress(input: { branchId: string; userId: string; roleSlug: string }) {
    const db = getDb();
    const activeTargets = await this.listTargets(input.branchId);
    const teamRule = activeTargets.find((t) => !t.employeeId) ?? {
      targetCars: 8,
      maxAvgMinutes: 45,
      bonusPerExtraCarPaise: 5000,
      zeroReworkBonusPaise: 15000,
      reworkPenaltyPaise: 2500,
      showScoreboardToStaff: false,
    };

    const [myEmp] = await db
      .select()
      .from(employees)
      .where(and(eq(employees.branchId, input.branchId), eq(employees.userId, input.userId)))
      .limit(1);

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const todayOrders = await db
      .select()
      .from(serviceOrders)
      .where(
        and(
          eq(serviceOrders.branchId, input.branchId),
          gte(serviceOrders.createdAt, startOfDay),
        ),
      );

    const completedToday = todayOrders.filter(
      (o) => o.status === 'ready_for_pickup' || o.status === 'delivered',
    );
    const todayOrderIds = todayOrders.map((o) => o.id);
    const assignments =
      todayOrderIds.length > 0
        ? await db
            .select()
            .from(jobAssignments)
            .where(
              and(
                inArray(jobAssignments.orderId, todayOrderIds),
                eq(jobAssignments.isActive, true),
              ),
            )
        : [];

    const assigneesByOrder = new Map<string, string[]>();
    for (const a of assignments) {
      const arr = assigneesByOrder.get(a.orderId) ?? [];
      arr.push(a.employeeId);
      assigneesByOrder.set(a.orderId, arr);
    }

    const creditForEmployee = (empId: string): number => {
      let credit = 0;
      for (const o of completedToday) {
        const emps = assigneesByOrder.get(o.id) ?? [];
        if (emps.includes(empId)) {
          credit += 1 / Math.max(1, emps.length);
        }
      }
      return Number(credit.toFixed(2));
    };

    const myCompleted = myEmp ? creditForEmployee(myEmp.id) : 0;
    const myRework = myEmp
      ? todayOrders.filter(
          (o) =>
            o.status === 'rework' && (assigneesByOrder.get(o.id) ?? []).includes(myEmp.id),
        ).length
      : 0;

    const myRule =
      (myEmp ? activeTargets.find((t) => t.employeeId === myEmp.id) : undefined) ?? teamRule;

    const myCalc = computeIncentivePayout({
      carsCredited: myCompleted,
      reworkCount: myRework,
      targetCars: myRule.targetCars,
      bonusPerExtraCarPaise: myRule.bonusPerExtraCarPaise,
      zeroReworkBonusPaise: myRule.zeroReworkBonusPaise,
      reworkPenaltyPaise: myRule.reworkPenaltyPaise,
    });

    const isOwner = input.roleSlug === 'owner';
    let scoreboard: Array<{
      employeeId: string;
      fullName: string;
      carsCompleted: number;
    }> = [];

    if (isOwner || teamRule.showScoreboardToStaff) {
      const branchEmployees = await db
        .select({ id: employees.id, fullName: employees.fullName })
        .from(employees)
        .where(and(eq(employees.branchId, input.branchId), eq(employees.isActive, true)));

      scoreboard = branchEmployees
        .map((emp) => ({
          employeeId: emp.id,
          fullName: emp.fullName,
          carsCompleted: creditForEmployee(emp.id),
        }))
        .sort((a, b) => b.carsCompleted - a.carsCompleted);
    }

    return {
      myProgress: {
        ...myCalc,
        showScoreboardToStaff: teamRule.showScoreboardToStaff,
      },
      teamTotals: {
        completedCarsToday: completedToday.length,
        totalOrdersToday: todayOrders.length,
        teamTargetCars: teamRule.targetCars * Math.max(1, scoreboard.length || 1),
      },
      scoreboard,
    };
  },

  async createIncentivePayout(input: {
    branchId: string;
    actorUserId: string;
    employeeId: string;
    targetDate: string;
    carsCredited: number;
    reworkCount: number;
  }) {
    const db = getDb();
    const activeTargets = await this.listTargets(input.branchId);
    const rule =
      activeTargets.find((t) => t.employeeId === input.employeeId) ??
      activeTargets.find((t) => !t.employeeId) ?? {
        targetCars: 8,
        bonusPerExtraCarPaise: 5000,
        zeroReworkBonusPaise: 15000,
        reworkPenaltyPaise: 2500,
      };

    const calc = computeIncentivePayout({
      carsCredited: input.carsCredited,
      reworkCount: input.reworkCount,
      targetCars: rule.targetCars,
      bonusPerExtraCarPaise: rule.bonusPerExtraCarPaise,
      zeroReworkBonusPaise: rule.zeroReworkBonusPaise,
      reworkPenaltyPaise: rule.reworkPenaltyPaise,
    });

    const [created] = await db
      .insert(incentivePayouts)
      .values({
        branchId: input.branchId,
        employeeId: input.employeeId,
        targetDate: input.targetDate,
        carsCreditedX100: Math.round(input.carsCredited * 100),
        reworkCount: input.reworkCount,
        amountPaise: calc.totalIncentivePaise,
        calculationBreakdown: calc as unknown as Record<string, unknown>,
        status: 'pending',
      })
      .returning();

    return created!;
  },

  async listPayouts(input: { branchId: string; userId: string; canManage: boolean }) {
    const db = getDb();
    if (input.canManage) {
      return db
        .select()
        .from(incentivePayouts)
        .where(eq(incentivePayouts.branchId, input.branchId))
        .orderBy(desc(incentivePayouts.createdAt))
        .limit(50);
    }
    const [myEmp] = await db
      .select({ id: employees.id })
      .from(employees)
      .where(and(eq(employees.branchId, input.branchId), eq(employees.userId, input.userId)))
      .limit(1);
    if (!myEmp) return [];
    return db
      .select()
      .from(incentivePayouts)
      .where(
        and(
          eq(incentivePayouts.branchId, input.branchId),
          eq(incentivePayouts.employeeId, myEmp.id),
        ),
      )
      .orderBy(desc(incentivePayouts.createdAt))
      .limit(50);
  },

  async approvePayout(input: { id: string; branchId: string; actorUserId: string }) {
    const db = getDb();
    const [payout] = await db
      .select()
      .from(incentivePayouts)
      .where(and(eq(incentivePayouts.id, input.id), eq(incentivePayouts.branchId, input.branchId)))
      .limit(1);

    if (!payout) {
      throw new AppError(404, 'PAYOUT_NOT_FOUND', 'Incentive payout not found.');
    }
    if (payout.status !== 'pending') {
      throw new AppError(409, 'PAYOUT_ALREADY_DECIDED', `Payout is already ${payout.status}.`);
    }

    const monthYear = payout.targetDate.slice(0, 7);
    const [salaryTx] = await db
      .insert(salaryTransactions)
      .values({
        branchId: input.branchId,
        employeeId: payout.employeeId,
        monthYear,
        type: 'incentive',
        amountPaise: payout.amountPaise,
        notes: `Target incentive for ${payout.targetDate}`,
        createdByUserId: input.actorUserId,
      })
      .returning();

    const [updated] = await db
      .update(incentivePayouts)
      .set({
        status: 'approved',
        approvedBy: input.actorUserId,
        salaryTransactionId: salaryTx!.id,
        approvedAt: new Date(),
      })
      .where(eq(incentivePayouts.id, payout.id))
      .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'incentive_payout.approved',
      entityType: 'incentive_payout',
      entityId: payout.id,
      afterState: { salaryTransactionId: salaryTx!.id, amountPaise: payout.amountPaise },
    });

    return updated!;
  },
};
