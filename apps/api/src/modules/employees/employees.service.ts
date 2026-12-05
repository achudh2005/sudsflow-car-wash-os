import argon2 from 'argon2';
import { and, desc, eq, ilike, or } from 'drizzle-orm';
import {
  DEFAULT_ROLE_PERMISSIONS,
  normalizePhoneE164,
  type CreateEmployeeInput,
  type RoleSlug,
  type UpdateEmployeeInput,
  type UpdateEmployeePermissionsInput,
} from '@sudsflow/shared';
import { getDb } from '../../db/index.js';
import { employees, roles, userSessions, users } from '../../db/schema/index.js';
import { Errors } from '../../utils/errors.js';
import { auditService } from '../audit/audit.service.js';

export class EmployeesService {
  async list(branchId: string, search?: string) {
    const db = getDb();
    const conditions = [eq(employees.branchId, branchId)];
    if (search && search.trim()) {
      const pattern = `%${search.trim()}%`;
      conditions.push(
        or(
          ilike(employees.fullName, pattern),
          ilike(employees.phone, pattern),
          ilike(employees.employeeCode, pattern),
          ilike(employees.designation, pattern),
        )!,
      );
    }

    const rows = await db
      .select({
        employee: employees,
        roleSlug: roles.slug,
        mustChangePassword: users.mustChangePassword,
        customPermissions: users.customPermissions,
      })
      .from(employees)
      .innerJoin(users, eq(employees.userId, users.id))
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(and(...conditions))
      .orderBy(desc(employees.createdAt));

    return rows.map((r) => ({
      ...r.employee,
      roleSlug: r.roleSlug as RoleSlug,
      mustChangePassword: r.mustChangePassword,
      permissions:
        r.customPermissions && r.customPermissions.length > 0
          ? r.customPermissions
          : DEFAULT_ROLE_PERMISSIONS[r.roleSlug as RoleSlug],
    }));
  }

  async getById(branchId: string, employeeId: string) {
    const db = getDb();
    const [row] = await db
      .select({
        employee: employees,
        roleSlug: roles.slug,
        mustChangePassword: users.mustChangePassword,
        customPermissions: users.customPermissions,
      })
      .from(employees)
      .innerJoin(users, eq(employees.userId, users.id))
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(and(eq(employees.branchId, branchId), eq(employees.id, employeeId)))
      .limit(1);

    if (!row) throw Errors.notFound('Employee');

    return {
      ...row.employee,
      roleSlug: row.roleSlug as RoleSlug,
      mustChangePassword: row.mustChangePassword,
      permissions:
        row.customPermissions && row.customPermissions.length > 0
          ? row.customPermissions
          : DEFAULT_ROLE_PERMISSIONS[row.roleSlug as RoleSlug],
    };
  }

  async create(
    branchId: string,
    actorUserId: string,
    input: CreateEmployeeInput,
  ) {
    const db = getDb();
    const normalizedPhone = normalizePhoneE164(input.phone);

    const existingUser = await db
      .select({ id: users.id })
      .from(users)
      .where(
        input.email
          ? or(eq(users.phone, normalizedPhone), eq(users.email, input.email.toLowerCase()))
          : eq(users.phone, normalizedPhone),
      )
      .limit(1);

    if (existingUser.length > 0) {
      throw Errors.conflict('An account with this phone number or email already exists');
    }

    const [roleRow] = await db
      .select()
      .from(roles)
      .where(eq(roles.slug, input.roleSlug))
      .limit(1);
    if (!roleRow) throw Errors.validation('Invalid role');

    const tempPassword = input.temporaryPassword ?? 'Suds@1234';
    const passwordHash = await argon2.hash(tempPassword);

    const existingCount = await db
      .select({ id: employees.id })
      .from(employees)
      .where(eq(employees.branchId, branchId));
    const empCode = `EMP-${String(existingCount.length + 10).padStart(3, '0')}`;

    const [createdUser] = await db
      .insert(users)
      .values({
        branchId,
        roleId: roleRow.id,
        fullName: input.fullName,
        email: input.email ? input.email.toLowerCase() : null,
        phone: normalizedPhone,
        passwordHash,
        mustChangePassword: true,
        customPermissions: input.customPermissions ?? null,
      })
      .returning();

    const [createdEmp] = await db
      .insert(employees)
      .values({
        branchId,
        userId: createdUser!.id,
        employeeCode: empCode,
        fullName: input.fullName,
        phone: normalizedPhone,
        email: input.email ? input.email.toLowerCase() : null,
        address: input.address ?? null,
        joiningDate: input.joiningDate,
        designation: input.designation,
        baseSalaryPaise: input.baseSalaryPaise,
        workingShift: input.workingShift,
        emergencyContactName: input.emergencyContactName ?? null,
        emergencyContactPhone: input.emergencyContactPhone || null,
      })
      .returning();

    await auditService.record({
      branchId,
      actorUserId,
      action: 'EMPLOYEE_CREATED',
      entityType: 'employee',
      entityId: createdEmp!.id,
      afterState: { fullName: input.fullName, roleSlug: input.roleSlug, empCode },
    });

    return {
      ...createdEmp!,
      roleSlug: input.roleSlug,
      mustChangePassword: true,
      permissions: input.customPermissions ?? DEFAULT_ROLE_PERMISSIONS[input.roleSlug],
    };
  }

  async update(
    branchId: string,
    actorUserId: string,
    employeeId: string,
    input: UpdateEmployeeInput,
  ) {
    const db = getDb();
    const existing = await this.getById(branchId, employeeId);

    await db
      .update(employees)
      .set({
        ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
        ...(input.phone !== undefined ? { phone: normalizePhoneE164(input.phone) } : {}),
        ...(input.email !== undefined
          ? { email: input.email ? input.email.toLowerCase() : null }
          : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.designation !== undefined ? { designation: input.designation } : {}),
        ...(input.baseSalaryPaise !== undefined ? { baseSalaryPaise: input.baseSalaryPaise } : {}),
        ...(input.workingShift !== undefined ? { workingShift: input.workingShift } : {}),
        ...(input.joiningDate !== undefined ? { joiningDate: input.joiningDate } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(employees.id, employeeId), eq(employees.branchId, branchId)));

    if (
      input.fullName !== undefined ||
      input.isActive !== undefined ||
      input.phone !== undefined ||
      input.email !== undefined
    ) {
      await db
        .update(users)
        .set({
          ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.phone !== undefined ? { phone: normalizePhoneE164(input.phone) } : {}),
          ...(input.email !== undefined
            ? { email: input.email ? input.email.toLowerCase() : null }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing.userId));
    }

    if (input.isActive === false) {
      await db
        .update(userSessions)
        .set({ revokedAt: new Date() })
        .where(eq(userSessions.userId, existing.userId));
    }

    const updated = await this.getById(branchId, employeeId);
    await auditService.record({
      branchId,
      actorUserId,
      action: 'EMPLOYEE_UPDATED',
      entityType: 'employee',
      entityId: employeeId,
      beforeState: { fullName: existing.fullName, isActive: existing.isActive },
      afterState: { fullName: updated.fullName, isActive: updated.isActive },
    });

    return updated;
  }

  async updatePermissions(
    branchId: string,
    actorUserId: string,
    employeeId: string,
    input: UpdateEmployeePermissionsInput,
  ) {
    const db = getDb();
    const existing = await this.getById(branchId, employeeId);

    const [roleRow] = await db
      .select()
      .from(roles)
      .where(eq(roles.slug, input.roleSlug))
      .limit(1);
    if (!roleRow) throw Errors.validation('Invalid role');

    await db
      .update(users)
      .set({
        roleId: roleRow.id,
        customPermissions: input.permissions,
        updatedAt: new Date(),
      })
      .where(eq(users.id, existing.userId));

    await auditService.record({
      branchId,
      actorUserId,
      action: 'EMPLOYEE_PERMISSIONS_UPDATED',
      entityType: 'employee',
      entityId: employeeId,
      beforeState: { roleSlug: existing.roleSlug, permissions: existing.permissions },
      afterState: { roleSlug: input.roleSlug, permissions: input.permissions },
    });

    return this.getById(branchId, employeeId);
  }

  async resetPassword(
    branchId: string,
    actorUserId: string,
    employeeId: string,
    temporaryPassword: string,
    forcePasswordChange: boolean,
  ) {
    const db = getDb();
    const existing = await this.getById(branchId, employeeId);
    const passwordHash = await argon2.hash(temporaryPassword);

    await db
      .update(users)
      .set({
        passwordHash,
        mustChangePassword: forcePasswordChange,
        failedLoginAttempts: 0,
        lockedUntil: null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, existing.userId));

    await db
      .update(userSessions)
      .set({ revokedAt: new Date() })
      .where(eq(userSessions.userId, existing.userId));

    await auditService.record({
      branchId,
      actorUserId,
      action: 'EMPLOYEE_PASSWORD_RESET',
      entityType: 'employee',
      entityId: employeeId,
    });
  }
}

export const employeesService = new EmployeesService();
