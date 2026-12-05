import { and, desc, eq } from 'drizzle-orm';
import { getDb } from '../../db/index.js';
import { attendance, employees, leaveRequests } from '../../db/schema/index.js';
import { emitBranchEvent } from '../../realtime/socket.js';
import { Errors } from '../../utils/errors.js';
import { auditService } from '../audit/audit.service.js';

function todayISTDate(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

export class AttendanceService {
  private async getEmployeeByUser(branchId: string, userId: string) {
    const db = getDb();
    const [emp] = await db
      .select()
      .from(employees)
      .where(and(eq(employees.branchId, branchId), eq(employees.userId, userId)))
      .limit(1);
    if (!emp) {
      throw Errors.notFound('Employee profile');
    }
    return emp;
  }

  async checkIn(branchId: string, userId: string) {
    const db = getDb();
    const emp = await this.getEmployeeByUser(branchId, userId);
    const workDate = todayISTDate();

    const [existing] = await db
      .select()
      .from(attendance)
      .where(and(eq(attendance.employeeId, emp.id), eq(attendance.workDate, workDate)))
      .limit(1);

    if (existing?.checkInAt) {
      throw Errors.conflict('You have already checked in today');
    }

    const now = new Date();
    // Shift starts at 08:30 IST; > 08:45 IST counts as late
    const istHourMin = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(now);
    const isLate = istHourMin > '08:45';

    const [record] = existing
      ? await db
          .update(attendance)
          .set({ checkInAt: now, isLate, status: 'present', updatedAt: now })
          .where(eq(attendance.id, existing.id))
          .returning()
      : await db
          .insert(attendance)
          .values({
            branchId,
            employeeId: emp.id,
            workDate,
            checkInAt: now,
            isLate,
            status: 'present',
          })
          .returning();

    emitBranchEvent(branchId, 'attendance:updated', {
      employeeId: emp.id,
      fullName: emp.fullName,
      action: 'check_in',
      isLate,
    });

    return record!;
  }

  async checkOut(branchId: string, userId: string, breakMinutes = 0) {
    const db = getDb();
    const emp = await this.getEmployeeByUser(branchId, userId);
    const workDate = todayISTDate();

    const [existing] = await db
      .select()
      .from(attendance)
      .where(and(eq(attendance.employeeId, emp.id), eq(attendance.workDate, workDate)))
      .limit(1);

    if (!existing || !existing.checkInAt) {
      throw Errors.validation('You must check in before checking out');
    }
    if (existing.checkOutAt) {
      throw Errors.conflict('You have already checked out today');
    }

    const now = new Date();
    const workedMinutes = Math.max(
      0,
      Math.round((now.getTime() - existing.checkInAt.getTime()) / 60000) - breakMinutes,
    );
    const overtimeMinutes = Math.max(0, workedMinutes - 9 * 60);

    const [updated] = await db
      .update(attendance)
      .set({
        checkOutAt: now,
        breakMinutes,
        overtimeMinutes,
        updatedAt: now,
      })
      .where(eq(attendance.id, existing.id))
      .returning();

    emitBranchEvent(branchId, 'attendance:updated', {
      employeeId: emp.id,
      fullName: emp.fullName,
      action: 'check_out',
    });

    return updated!;
  }

  async myHistory(branchId: string, userId: string) {
    const db = getDb();
    const emp = await this.getEmployeeByUser(branchId, userId);
    const records = await db
      .select()
      .from(attendance)
      .where(eq(attendance.employeeId, emp.id))
      .orderBy(desc(attendance.workDate))
      .limit(31);

    const leaves = await db
      .select()
      .from(leaveRequests)
      .where(eq(leaveRequests.employeeId, emp.id))
      .orderBy(desc(leaveRequests.createdAt))
      .limit(20);

    return { records, leaves, today: todayISTDate() };
  }

  async listBranchAttendance(branchId: string, workDate?: string) {
    const db = getDb();
    const targetDate = workDate || todayISTDate();
    const rows = await db
      .select({
        attendance,
        employeeName: employees.fullName,
        employeeCode: employees.employeeCode,
        designation: employees.designation,
      })
      .from(attendance)
      .innerJoin(employees, eq(attendance.employeeId, employees.id))
      .where(and(eq(attendance.branchId, branchId), eq(attendance.workDate, targetDate)))
      .orderBy(desc(attendance.checkInAt));

    const leaves = await db
      .select({
        leave: leaveRequests,
        employeeName: employees.fullName,
      })
      .from(leaveRequests)
      .innerJoin(employees, eq(leaveRequests.employeeId, employees.id))
      .where(eq(leaveRequests.branchId, branchId))
      .orderBy(desc(leaveRequests.createdAt))
      .limit(30);

    return { workDate: targetDate, records: rows, leaves };
  }

  async correctRecord(
    branchId: string,
    actorUserId: string,
    attendanceId: string,
    input: {
      checkInAt?: string;
      checkOutAt?: string;
      status?: string;
      breakMinutes?: number;
      notes: string;
    },
  ) {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(attendance)
      .where(and(eq(attendance.id, attendanceId), eq(attendance.branchId, branchId)))
      .limit(1);
    if (!existing) throw Errors.notFound('Attendance record');

    const [updated] = await db
      .update(attendance)
      .set({
        ...(input.checkInAt ? { checkInAt: new Date(input.checkInAt) } : {}),
        ...(input.checkOutAt ? { checkOutAt: new Date(input.checkOutAt) } : {}),
        ...(input.status ? { status: input.status } : {}),
        ...(input.breakMinutes !== undefined ? { breakMinutes: input.breakMinutes } : {}),
        notes: input.notes,
        correctedByUserId: actorUserId,
        updatedAt: new Date(),
      })
      .where(eq(attendance.id, attendanceId))
      .returning();

    await auditService.record({
      branchId,
      actorUserId,
      action: 'ATTENDANCE_CORRECTED',
      entityType: 'attendance',
      entityId: attendanceId,
      beforeState: { status: existing.status, checkInAt: existing.checkInAt },
      afterState: { status: updated!.status, notes: input.notes },
    });

    return updated!;
  }

  async requestLeave(
    branchId: string,
    userId: string,
    input: { startDate: string; endDate: string; reason: string },
  ) {
    const db = getDb();
    const emp = await this.getEmployeeByUser(branchId, userId);

    const [created] = await db
      .insert(leaveRequests)
      .values({
        branchId,
        employeeId: emp.id,
        startDate: input.startDate,
        endDate: input.endDate,
        reason: input.reason,
      })
      .returning();

    return created!;
  }

  async reviewLeave(
    branchId: string,
    actorUserId: string,
    leaveId: string,
    status: 'approved' | 'rejected',
  ) {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(leaveRequests)
      .where(and(eq(leaveRequests.id, leaveId), eq(leaveRequests.branchId, branchId)))
      .limit(1);
    if (!existing) throw Errors.notFound('Leave Request');

    const [updated] = await db
      .update(leaveRequests)
      .set({
        status,
        reviewedByUserId: actorUserId,
        reviewedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(leaveRequests.id, leaveId))
      .returning();

    await auditService.record({
      branchId,
      actorUserId,
      action: `LEAVE_${status.toUpperCase()}`,
      entityType: 'leave_request',
      entityId: leaveId,
    });

    return updated!;
  }
}

export const attendanceService = new AttendanceService();
