import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { and, desc, eq } from 'drizzle-orm';
import type { RoleSlug } from '@sudsflow/shared';
import { env } from '../../config/env.js';
import { getDb } from '../../db/index.js';
import { roles, sharedStations, staffPins, userSessions, users } from '../../db/schema/index.js';
import { resolveUserPermissions } from '../../middleware/auth.js';
import { attendanceService } from '../attendance/attendance.service.js';
import { auditService } from '../audit/audit.service.js';
import { AppError } from '../../utils/errors.js';

const OBVIOUS_PINS = new Set([
  '0000',
  '1111',
  '2222',
  '3333',
  '4444',
  '5555',
  '6666',
  '7777',
  '8888',
  '9999',
  '1234',
  '4321',
  '0123',
  '12345',
  '54321',
  '123456',
  '654321',
  '000000',
  '111111',
]);

export function validatePinFormat(pin: string): void {
  if (!/^\d{4,6}$/.test(pin)) {
    throw new AppError(400, 'INVALID_PIN', 'PIN must be 4 to 6 digits.');
  }
  if (OBVIOUS_PINS.has(pin) || /^(\d)\1+$/.test(pin)) {
    throw new AppError(400, 'WEAK_PIN', 'Choose a less obvious PIN (no repeated or sequential digits).');
  }
}

function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPinHash(pin: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const actual = crypto.scryptSync(pin, salt, 32);
  const expected = Buffer.from(expectedHex, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

export const stationsService = {
  async listStations(branchId: string) {
    const db = getDb();
    return db
      .select()
      .from(sharedStations)
      .where(eq(sharedStations.branchId, branchId))
      .orderBy(desc(sharedStations.createdAt));
  },

  async registerStation(input: {
    branchId: string;
    actorUserId: string;
    name: string;
    autoLockSeconds?: number;
    autoClockIn?: boolean;
  }) {
    const db = getDb();
    const [created] = await db
      .insert(sharedStations)
      .values({
        branchId: input.branchId,
        name: input.name,
        autoLockSeconds: input.autoLockSeconds ?? 60,
        autoClockIn: input.autoClockIn ?? false,
      })
      .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'station.registered',
      entityType: 'shared_station',
      entityId: created!.id,
      afterState: { name: input.name },
    });

    return created!;
  },

  async setStaffPin(input: {
    branchId: string;
    userId: string;
    actorUserId: string;
    pin: string;
  }) {
    validatePinFormat(input.pin);
    const db = getDb();

    // Ensure PIN is unique across other users in this branch
    const branchPins = await db
      .select()
      .from(staffPins)
      .where(eq(staffPins.branchId, input.branchId));

    for (const row of branchPins) {
      if (row.userId !== input.userId && verifyPinHash(input.pin, row.pinHash)) {
        throw new AppError(409, 'PIN_IN_USE', 'This PIN is already used by another staff member.');
      }
    }

    const pinHash = hashPin(input.pin);
    const existing = branchPins.find((r) => r.userId === input.userId);
    const now = new Date();

    if (existing) {
      await db
        .update(staffPins)
        .set({ pinHash, failedAttempts: 0, lockedUntil: null, updatedAt: now })
        .where(eq(staffPins.id, existing.id));
    } else {
      await db.insert(staffPins).values({
        branchId: input.branchId,
        userId: input.userId,
        pinHash,
      });
    }

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'staff_pin.updated',
      entityType: 'user',
      entityId: input.userId,
      afterState: { pinSet: true }, // Never log the PIN!
    });

    return { ok: true };
  },

  async resetStaffPinLock(input: { branchId: string; userId: string; actorUserId: string }) {
    const db = getDb();
    await db
      .update(staffPins)
      .set({ failedAttempts: 0, lockedUntil: null, updatedAt: new Date() })
      .where(and(eq(staffPins.branchId, input.branchId), eq(staffPins.userId, input.userId)));

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'staff_pin.lock_reset',
      entityType: 'user',
      entityId: input.userId,
    });
    return { reset: true };
  },

  async switchByPin(input: { stationId: string; branchId: string; pin: string }) {
    const db = getDb();
    const [station] = await db
      .select()
      .from(sharedStations)
      .where(and(eq(sharedStations.id, input.stationId), eq(sharedStations.branchId, input.branchId)))
      .limit(1);

    if (!station || station.isRevoked) {
      throw new AppError(403, 'STATION_REVOKED', 'This station is not authorized or has been revoked.');
    }
    if (station.isLocked) {
      throw new AppError(423, 'STATION_LOCKED', 'Station is force-locked by the owner.');
    }

    const branchPins = await db
      .select()
      .from(staffPins)
      .where(eq(staffPins.branchId, input.branchId));

    const matched = branchPins.find((p) => verifyPinHash(input.pin, p.pinHash));
    if (!matched) {
      // Increment failed attempts across branch pins if any single pin was targeted, or track lockout
      for (const p of branchPins) {
        const nextAttempts = p.failedAttempts + 1;
        const lockedUntil = nextAttempts >= 5 ? new Date(Date.now() + 30 * 60_000) : null;
        await db
          .update(staffPins)
          .set({ failedAttempts: nextAttempts, lockedUntil })
          .where(eq(staffPins.id, p.id));
        if (nextAttempts >= 5) {
          throw new AppError(423, 'PIN_LOCKED', 'Too many wrong PIN attempts. Ask owner to reset.');
        }
      }
      throw new AppError(401, 'INVALID_PIN', 'Invalid PIN.');
    }

    if (matched.lockedUntil && matched.lockedUntil > new Date()) {
      throw new AppError(423, 'PIN_LOCKED', 'PIN is locked after repeated wrong attempts. Ask owner to reset.');
    }

    await db
      .update(staffPins)
      .set({ failedAttempts: 0, lockedUntil: null, updatedAt: new Date() })
      .where(eq(staffPins.id, matched.id));

    await db
      .update(sharedStations)
      .set({ lastActiveAt: new Date() })
      .where(eq(sharedStations.id, station.id));

    const [userRow] = await db
      .select({ user: users, roleSlug: roles.slug })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(eq(users.id, matched.userId))
      .limit(1);
    if (!userRow || !userRow.user.isActive) {
      throw new AppError(403, 'USER_INACTIVE', 'Staff account is inactive.');
    }

    if (station.autoClockIn) {
      await attendanceService.checkIn(input.branchId, userRow.user.id).catch(() => {});
    }

    const refreshTokenHash = crypto
      .createHash('sha256')
      .update(crypto.randomBytes(32).toString('hex'))
      .digest('hex');

    const [session] = await db
      .insert(userSessions)
      .values({
        userId: userRow.user.id,
        refreshTokenHash,
        userAgent: `station:${station.id}`,
        expiresAt: new Date(Date.now() + 8 * 3600 * 1000),
      })
      .returning();

    const perms = await resolveUserPermissions(
      userRow.user.id,
      userRow.user.roleId,
      userRow.user.customPermissions,
    );
    const accessToken = jwt.sign(
      {
        sub: userRow.user.id,
        sessionId: session!.id,
        branchId: userRow.user.branchId,
        roleSlug: userRow.roleSlug as RoleSlug,
      },
      env.JWT_ACCESS_SECRET,
      { expiresIn: '2h' },
    );

    await auditService.record({
      branchId: input.branchId,
      actorUserId: userRow.user.id,
      action: 'station.pin_switch',
      entityType: 'shared_station',
      entityId: station.id,
      afterState: { stationName: station.name, switchedToUserId: userRow.user.id },
    });

    return {
      accessToken,
      stationId: station.id,
      user: {
        id: userRow.user.id,
        fullName: userRow.user.fullName,
        roleSlug: userRow.roleSlug,
        permissions: Array.from(perms),
      },
    };
  },

  async setStationLockOrRevoke(input: {
    branchId: string;
    stationId: string;
    actorUserId: string;
    isLocked?: boolean;
    isRevoked?: boolean;
  }) {
    const db = getDb();
    const [updated] = await db
      .update(sharedStations)
      .set({
        ...(input.isLocked !== undefined ? { isLocked: input.isLocked } : {}),
        ...(input.isRevoked !== undefined ? { isRevoked: input.isRevoked } : {}),
      })
      .where(
        and(eq(sharedStations.id, input.stationId), eq(sharedStations.branchId, input.branchId)),
      )
      .returning();

    if (!updated) throw new AppError(404, 'STATION_NOT_FOUND', 'Station not found.');

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: input.isRevoked ? 'station.revoked' : 'station.lock_updated',
      entityType: 'shared_station',
      entityId: updated.id,
      afterState: { isLocked: updated.isLocked, isRevoked: updated.isRevoked },
    });

    return updated;
  },
};
