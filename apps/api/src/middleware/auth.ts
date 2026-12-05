import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { eq, and, isNull, gt } from 'drizzle-orm';
import type { PermissionKey, RoleSlug } from '@sudsflow/shared';
import { env } from '../config/env.js';
import { getDb } from '../db/index.js';
import { permissions, rolePermissions, roles, userSessions, users } from '../db/schema/index.js';
import { Errors } from '../utils/errors.js';

export interface AccessTokenPayload {
  sub: string;
  sessionId: string;
  branchId: string;
  roleSlug: RoleSlug;
}

export interface AuthContext {
  userId: string;
  sessionId: string;
  branchId: string;
  roleSlug: RoleSlug;
  fullName: string;
  permissions: Set<string>;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export async function resolveUserPermissions(
  userId: string,
  roleId: string,
  customPermissions: string[] | null,
): Promise<Set<string>> {
  if (customPermissions && customPermissions.length > 0) {
    return new Set(customPermissions);
  }
  const db = getDb();
  const rows = await db
    .select({ key: permissions.key })
    .from(rolePermissions)
    .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
    .where(eq(rolePermissions.roleId, roleId));

  void userId;
  return new Set(rows.map((r) => r.key));
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw Errors.unauthorized('Missing or invalid authorization header');
    }
    const token = authHeader.slice(7).trim();
    if (!token) {
      throw Errors.unauthorized('Missing access token');
    }

    let payload: AccessTokenPayload;
    try {
      payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
    } catch {
      throw Errors.unauthorized('Invalid or expired access token');
    }

    const db = getDb();
    const [session] = await db
      .select()
      .from(userSessions)
      .where(
        and(
          eq(userSessions.id, payload.sessionId),
          eq(userSessions.userId, payload.sub),
          isNull(userSessions.revokedAt),
          gt(userSessions.expiresAt, new Date()),
        ),
      )
      .limit(1);

    if (!session) {
      throw Errors.unauthorized('Session has been revoked or expired');
    }

    const [userRow] = await db
      .select({
        id: users.id,
        branchId: users.branchId,
        roleId: users.roleId,
        fullName: users.fullName,
        isActive: users.isActive,
        customPermissions: users.customPermissions,
        roleSlug: roles.slug,
      })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(eq(users.id, payload.sub))
      .limit(1);

    if (!userRow || !userRow.isActive) {
      throw Errors.unauthorized('Account is inactive or not found');
    }

    const permSet = await resolveUserPermissions(
      userRow.id,
      userRow.roleId,
      userRow.customPermissions,
    );

    req.auth = {
      userId: userRow.id,
      sessionId: session.id,
      branchId: userRow.branchId,
      roleSlug: userRow.roleSlug as RoleSlug,
      fullName: userRow.fullName,
      permissions: permSet,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export function requirePermission(...required: PermissionKey[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(Errors.unauthorized());
      return;
    }
    if (req.auth.roleSlug === 'owner') {
      next();
      return;
    }
    const hasAll = required.every((perm) => req.auth!.permissions.has(perm));
    if (!hasAll) {
      next(Errors.forbidden('Insufficient permissions for this resource'));
      return;
    }
    next();
  };
}
