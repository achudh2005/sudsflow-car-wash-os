import { and, desc, eq } from 'drizzle-orm';
import { getDb } from '../../db/index.js';
import {
  employees,
  expenseCategories,
  expenses,
  jobTasks,
  salaryTransactions,
} from '../../db/schema/index.js';
import { Errors } from '../../utils/errors.js';
import { auditService } from '../audit/audit.service.js';

export class PeopleService {
  async getEmployeePerformance(branchId: string) {
    const db = getDb();
    const emps = await db
      .select()
      .from(employees)
      .where(and(eq(employees.branchId, branchId), eq(employees.isActive, true)));

    const tasks = await db.select().from(jobTasks);

    return emps.map((e) => {
      const empTasks = tasks.filter((t) => t.employeeId === e.id);
      const completed = empTasks.filter((t) => t.status === 'completed');
      const reworkCount = empTasks.reduce((sum, t) => sum + t.reworkCount, 0);
      let totalMins = 0;
      let timedCount = 0;
      for (const t of completed) {
        if (t.startedAt && t.completedAt) {
          totalMins += Math.max(1, Math.round((t.completedAt.getTime() - t.startedAt.getTime()) / 60000));
          timedCount++;
        }
      }
      return {
        employeeId: e.id,
        employeeCode: e.employeeCode,
        fullName: e.fullName,
        designation: e.designation,
        tasksAssigned: empTasks.length,
        tasksCompleted: completed.length,
        reworkCount,
        avgCompletionMinutes: timedCount > 0 ? Math.round(totalMins / timedCount) : 0,
      };
    });
  }

  async listSalaryTransactions(branchId: string) {
    const db = getDb();
    return db
      .select({
        transaction: salaryTransactions,
        employeeName: employees.fullName,
        employeeCode: employees.employeeCode,
      })
      .from(salaryTransactions)
      .innerJoin(employees, eq(salaryTransactions.employeeId, employees.id))
      .where(eq(salaryTransactions.branchId, branchId))
      .orderBy(desc(salaryTransactions.createdAt))
      .limit(100);
  }

  async recordSalaryTransaction(
    branchId: string,
    actorUserId: string,
    input: {
      employeeId: string;
      monthYear: string;
      type: 'salary' | 'advance' | 'allowance' | 'deduction' | 'overtime' | 'commission';
      amountPaise: number;
      notes?: string;
    },
  ) {
    const db = getDb();
    const [emp] = await db
      .select()
      .from(employees)
      .where(and(eq(employees.id, input.employeeId), eq(employees.branchId, branchId)))
      .limit(1);
    if (!emp) throw Errors.notFound('Employee');

    const [created] = await db
      .insert(salaryTransactions)
      .values({
        branchId,
        employeeId: emp.id,
        monthYear: input.monthYear,
        type: input.type,
        amountPaise: input.amountPaise,
        notes: input.notes ?? null,
        paidAt: new Date(),
        createdByUserId: actorUserId,
      })
      .returning();

    // Auto-post salary payouts to business expenses (excluding deductions)
    if (input.type !== 'deduction') {
      let [salCat] = await db
        .select()
        .from(expenseCategories)
        .where(and(eq(expenseCategories.branchId, branchId), eq(expenseCategories.name, 'Salaries')))
        .limit(1);
      if (!salCat) {
        const [newCat] = await db
          .insert(expenseCategories)
          .values({ branchId, name: 'Salaries', isDirectCost: false })
          .returning();
        salCat = newCat!;
      }

      await db.insert(expenses).values({
        branchId,
        categoryId: salCat.id,
        amountPaise: input.amountPaise,
        description: `${input.type.toUpperCase()} for ${emp.fullName} (${input.monthYear})`,
        expenseDate: new Date().toISOString().slice(0, 10),
        paymentMethod: 'bank_transfer',
        vendor: emp.fullName,
        createdByUserId: actorUserId,
      });
    }

    await auditService.record({
      branchId,
      actorUserId,
      action: 'SALARY_TX_RECORDED',
      entityType: 'salary_transaction',
      entityId: created!.id,
      afterState: { employeeId: emp.id, type: input.type, amountPaise: input.amountPaise },
    });

    return created!;
  }
}

export const peopleService = new PeopleService();
