import crypto from 'node:crypto';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { authenticator } from 'otplib';
import { and, desc, eq, gt, isNull, ne, or } from 'drizzle-orm';
import {
  normalizePhoneE164,
  type ChangePasswordInput,
  type LoginInput,
  type RoleSlug,
} from '@sudsflow/shared';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { getDb } from '../../db/index.js';
import { passwordResetOtps, roles, userSessions, users } from '../../db/schema/index.js';
import { resolveUserPermissions } from '../../middleware/auth.js';
import { Errors } from '../../utils/errors.js';
import { auditService } from '../audit/audit.service.js';

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function generateRefreshToken(): string {
  return crypto.randomBytes(48).toString('base64url');
}

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    branchId: string;
    fullName: string;
    email: string | null;
    phone: string;
    roleSlug: RoleSlug;
    mustChangePassword: boolean;
    totpEnabled: boolean;
    permissions: string[];
  };
}

export class AuthService {
  private signAccessToken(payload: {
    sub: string;
    sessionId: string;
    branchId: string;
    roleSlug: RoleSlug;
  }): string {
    return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
      expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'],
    });
  }

  async login(
    input: LoginInput,
    meta: { ipAddress?: string; userAgent?: string },
  ): Promise<AuthResult> {
    const db = getDb();
    const rawId = input.identifier.trim();
    const maybePhone = rawId.includes('@') ? rawId : normalizePhoneE164(rawId);

    const [userRow] = await db
      .select({
        user: users,
        roleSlug: roles.slug,
      })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(or(eq(users.email, rawId.toLowerCase()), eq(users.phone, maybePhone)))
      .limit(1);

    if (!userRow) {
      throw Errors.unauthorized('Invalid credentials');
    }

    const { user, roleSlug } = userRow;

    if (!user.isActive) {
      throw Errors.forbidden('Your account has been deactivated. Contact the owner.');
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw Errors.tooManyRequests(
        'Account temporarily locked due to repeated failed attempts. Try again in 15 minutes.',
      );
    }

    const valid = await argon2.verify(user.passwordHash, input.password);
    if (!valid) {
      const nextAttempts = user.failedLoginAttempts + 1;
      const lockedUntil = nextAttempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null;
      await db
        .update(users)
        .set({ failedLoginAttempts: nextAttempts, lockedUntil, updatedAt: new Date() })
        .where(eq(users.id, user.id));
      throw Errors.unauthorized('Invalid credentials');
    }

    if (user.totpEnabled) {
      if (!input.totpCode) {
        throw Errors.validation('Two-factor authentication code required', {
          requiresTotp: true,
        });
      }
      const isTotpValid = authenticator.verify({
        token: input.totpCode,
        secret: user.totpSecret ?? '',
      });
      if (!isTotpValid) {
        throw Errors.unauthorized('Invalid two-factor authentication code');
      }
    }

    await db
      .update(users)
      .set({
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));

    const refreshToken = generateRefreshToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const [session] = await db
      .insert(userSessions)
      .values({
        userId: user.id,
        refreshTokenHash: hashToken(refreshToken),
        ipAddress: meta.ipAddress ?? null,
        userAgent: meta.userAgent ?? null,
        expiresAt,
      })
      .returning();

    const perms = await resolveUserPermissions(user.id, user.roleId, user.customPermissions);

    const accessToken = this.signAccessToken({
      sub: user.id,
      sessionId: session!.id,
      branchId: user.branchId,
      roleSlug: roleSlug as RoleSlug,
    });

    await auditService.record({
      branchId: user.branchId,
      actorUserId: user.id,
      actorRole: roleSlug,
      action: 'AUTH_LOGIN',
      entityType: 'user_session',
      entityId: session!.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        branchId: user.branchId,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        roleSlug: roleSlug as RoleSlug,
        mustChangePassword: user.mustChangePassword,
        totpEnabled: user.totpEnabled,
        permissions: Array.from(perms),
      },
    };
  }

  async refresh(refreshToken: string): Promise<AuthResult> {
    if (!refreshToken) {
      throw Errors.unauthorized('Missing refresh token');
    }
    const db = getDb();
    const tokenHash = hashToken(refreshToken);

    const [session] = await db
      .select()
      .from(userSessions)
      .where(
        and(
          eq(userSessions.refreshTokenHash, tokenHash),
          isNull(userSessions.revokedAt),
          gt(userSessions.expiresAt, new Date()),
        ),
      )
      .limit(1);

    if (!session) {
      throw Errors.unauthorized('Refresh session expired or revoked');
    }

    const [userRow] = await db
      .select({ user: users, roleSlug: roles.slug })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(eq(users.id, session.userId))
      .limit(1);

    if (!userRow || !userRow.user.isActive) {
      throw Errors.unauthorized('User account is inactive');
    }

    const newRefreshToken = generateRefreshToken();
    await db
      .update(userSessions)
      .set({
        refreshTokenHash: hashToken(newRefreshToken),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      })
      .where(eq(userSessions.id, session.id));

    const perms = await resolveUserPermissions(
      userRow.user.id,
      userRow.user.roleId,
      userRow.user.customPermissions,
    );

    const accessToken = this.signAccessToken({
      sub: userRow.user.id,
      sessionId: session.id,
      branchId: userRow.user.branchId,
      roleSlug: userRow.roleSlug as RoleSlug,
    });

    return {
      accessToken,
      refreshToken: newRefreshToken,
      user: {
        id: userRow.user.id,
        branchId: userRow.user.branchId,
        fullName: userRow.user.fullName,
        email: userRow.user.email,
        phone: userRow.user.phone,
        roleSlug: userRow.roleSlug as RoleSlug,
        mustChangePassword: userRow.user.mustChangePassword,
        totpEnabled: userRow.user.totpEnabled,
        permissions: Array.from(perms),
      },
    };
  }

  async logout(
    userId: string,
    sessionId: string,
    branchId: string,
    roleSlug: string,
    meta: { ipAddress?: string; userAgent?: string },
  ): Promise<void> {
    const db = getDb();
    await db
      .update(userSessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(userSessions.id, sessionId), eq(userSessions.userId, userId)));

    await auditService.record({
      branchId,
      actorUserId: userId,
      actorRole: roleSlug,
      action: 'AUTH_LOGOUT',
      entityType: 'user_session',
      entityId: sessionId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
  }

  async me(userId: string) {
    const db = getDb();
    const [row] = await db
      .select({ user: users, roleSlug: roles.slug })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(eq(users.id, userId))
      .limit(1);

    if (!row) {
      throw Errors.notFound('User');
    }

    const perms = await resolveUserPermissions(
      row.user.id,
      row.user.roleId,
      row.user.customPermissions,
    );

    return {
      id: row.user.id,
      branchId: row.user.branchId,
      fullName: row.user.fullName,
      email: row.user.email,
      phone: row.user.phone,
      roleSlug: row.roleSlug as RoleSlug,
      mustChangePassword: row.user.mustChangePassword,
      totpEnabled: row.user.totpEnabled,
      permissions: Array.from(perms),
    };
  }

  async changePassword(
    userId: string,
    sessionId: string,
    input: ChangePasswordInput,
  ): Promise<void> {
    const db = getDb();
    const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!user) throw Errors.notFound('User');

    const valid = await argon2.verify(user.passwordHash, input.currentPassword);
    if (!valid) {
      throw Errors.validation('Current password is incorrect');
    }

    const newHash = await argon2.hash(input.newPassword);
    await db
      .update(users)
      .set({
        passwordHash: newHash,
        mustChangePassword: false,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));

    // Revoke other active sessions
    await db
      .update(userSessions)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(userSessions.userId, userId),
          ne(userSessions.id, sessionId),
          isNull(userSessions.revokedAt),
        ),
      );

    await auditService.record({
      branchId: user.branchId,
      actorUserId: user.id,
      action: 'AUTH_PASSWORD_CHANGED',
      entityType: 'user',
      entityId: user.id,
    });
  }

  async listSessions(userId: string, currentSessionId: string) {
    const db = getDb();
    const rows = await db
      .select({
        id: userSessions.id,
        ipAddress: userSessions.ipAddress,
        userAgent: userSessions.userAgent,
        createdAt: userSessions.createdAt,
        expiresAt: userSessions.expiresAt,
        revokedAt: userSessions.revokedAt,
      })
      .from(userSessions)
      .where(and(eq(userSessions.userId, userId), isNull(userSessions.revokedAt)))
      .orderBy(desc(userSessions.createdAt));

    return rows.map((r) => ({ ...r, isCurrent: r.id === currentSessionId }));
  }

  async revokeSession(userId: string, targetSessionId: string): Promise<void> {
    const db = getDb();
    await db
      .update(userSessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(userSessions.id, targetSessionId), eq(userSessions.userId, userId)));
  }

  async setupTotp(userId: string) {
    const db = getDb();
    const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!user) throw Errors.notFound('User');

    const secret = authenticator.generateSecret();
    const label = user.email ?? user.phone;
    const otpauthUrl = authenticator.keyuri(label, env.TOTP_ISSUER, secret);

    await db
      .update(users)
      .set({ totpSecret: secret, totpEnabled: false, updatedAt: new Date() })
      .where(eq(users.id, userId));

    return { secret, otpauthUrl };
  }

  async enableTotp(userId: string, code: string): Promise<void> {
    const db = getDb();
    const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!user || !user.totpSecret) {
      throw Errors.validation('TOTP setup has not been initiated');
    }
    const valid = authenticator.verify({ token: code, secret: user.totpSecret });
    if (!valid) {
      throw Errors.validation('Invalid 6-digit authenticator code');
    }
    await db
      .update(users)
      .set({ totpEnabled: true, updatedAt: new Date() })
      .where(eq(users.id, userId));

    await auditService.record({
      branchId: user.branchId,
      actorUserId: user.id,
      action: 'AUTH_2FA_ENABLED',
      entityType: 'user',
      entityId: user.id,
    });
  }

  async disableTotp(userId: string, code: string): Promise<void> {
    const db = getDb();
    const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!user || !user.totpEnabled || !user.totpSecret) {
      throw Errors.validation('2FA is not enabled');
    }
    const valid = authenticator.verify({ token: code, secret: user.totpSecret });
    if (!valid) {
      throw Errors.validation('Invalid 6-digit authenticator code');
    }
    await db
      .update(users)
      .set({ totpEnabled: false, totpSecret: null, updatedAt: new Date() })
      .where(eq(users.id, userId));
  }

  async requestPasswordReset(identifier: string, channel: 'whatsapp' | 'email'): Promise<{
    sent: boolean;
    devOtp?: string;
  }> {
    const db = getDb();
    const rawId = identifier.trim();
    const maybePhone = rawId.includes('@') ? rawId : normalizePhoneE164(rawId);

    const [user] = await db
      .select()
      .from(users)
      .where(or(eq(users.email, rawId.toLowerCase()), eq(users.phone, maybePhone)))
      .limit(1);

    if (!user) {
      // Do not leak user existence
      return { sent: true };
    }

    const otp = String(crypto.randomInt(100000, 999999));
    await db.insert(passwordResetOtps).values({
      userId: user.id,
      otpHash: hashToken(otp),
      channel,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });

    logger.info({ userId: user.id, channel }, 'Password reset OTP generated (mock delivery)');
    return {
      sent: true,
      ...(env.NODE_ENV !== 'production' ? { devOtp: otp } : {}),
    };
  }

  async confirmPasswordReset(identifier: string, otp: string, newPassword: string): Promise<void> {
    const db = getDb();
    const rawId = identifier.trim();
    const maybePhone = rawId.includes('@') ? rawId : normalizePhoneE164(rawId);

    const [user] = await db
      .select()
      .from(users)
      .where(or(eq(users.email, rawId.toLowerCase()), eq(users.phone, maybePhone)))
      .limit(1);

    if (!user) {
      throw Errors.validation('Invalid or expired OTP');
    }

    const [otpRow] = await db
      .select()
      .from(passwordResetOtps)
      .where(
        and(
          eq(passwordResetOtps.userId, user.id),
          eq(passwordResetOtps.otpHash, hashToken(otp)),
          isNull(passwordResetOtps.usedAt),
          gt(passwordResetOtps.expiresAt, new Date()),
        ),
      )
      .orderBy(desc(passwordResetOtps.createdAt))
      .limit(1);

    if (!otpRow) {
      throw Errors.validation('Invalid or expired OTP');
    }

    const newHash = await argon2.hash(newPassword);
    await db.update(passwordResetOtps).set({ usedAt: new Date() }).where(eq(passwordResetOtps.id, otpRow.id));
    await db
      .update(users)
      .set({
        passwordHash: newHash,
        mustChangePassword: false,
        failedLoginAttempts: 0,
        lockedUntil: null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));
  }
}

export const authService = new AuthService();
