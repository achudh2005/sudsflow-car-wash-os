import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { closeDb, createDbConnection, getDb, setDbForTesting } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { seedDatabase } from '../db/seed.js';
import { auditLogs } from '../db/schema/index.js';
import { desc, eq } from 'drizzle-orm';

const app = createApp();
let ownerToken = '';
let staffToken = '';
let staffUserId = '';
let branchId = '';

beforeAll(async () => {
  const testDb = createDbConnection('memory://');
  setDbForTesting(testDb);
  await runMigrations(testDb);
  const seeded = await seedDatabase(testDb);
  branchId = seeded.branchId;

  const ownerRes = await request(app)
    .post('/api/auth/login')
    .send({ identifier: 'owner@sudsflow.in', password: 'Owner@1234' });
  ownerToken = ownerRes.body.data.accessToken;

  const staffRes = await request(app)
    .post('/api/auth/login')
    .send({ identifier: 'staff1@sudsflow.in', password: 'Staff@1234' });
  staffToken = staffRes.body.data.accessToken;
  staffUserId = staffRes.body.data.user.id;
});

afterAll(async () => {
  await closeDb();
});

describe('Feature 18: Shared Device Mode with PIN Switching', () => {
  it('rejects obvious PINs, attributes station switches in audit log, enforces 5-attempt lockout, and supports revoke', async () => {
    // 1. Register station
    const stRes = await request(app)
      .post('/api/auth/stations')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Counter Tablet 1', autoLockSeconds: 60, autoClockIn: true });
    expect(stRes.status).toBe(201);
    const stationId = stRes.body.data.id as string;

    // 2. Reject obvious PIN 1234
    const weakRes = await request(app)
      .post('/api/auth/stations/pins')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ userId: staffUserId, pin: '1234' });
    expect(weakRes.status).toBe(400);

    // 3. Set strong PIN 7492 for staff
    const setRes = await request(app)
      .post('/api/auth/stations/pins')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ userId: staffUserId, pin: '7492' });
    expect(setRes.status).toBe(200);

    // 4. Switch user by PIN on station -> attributes in audit log
    const switchRes = await request(app)
      .post(`/api/auth/stations/${stationId}/switch-pin`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ pin: '7492' });
    expect(switchRes.status).toBe(200);
    expect(switchRes.body.data.user.id).toBe(staffUserId);
    expect(switchRes.body.data.accessToken).toBeTruthy();

    const db = getDb();
    const logs = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.branchId, branchId))
      .orderBy(desc(auditLogs.createdAt))
      .limit(5);
    expect(logs.some((l) => l.action === 'station.pin_switch')).toBe(true);

    // 5. Brute-force 5 wrong PINs -> 423 lockout
    for (let i = 0; i < 4; i += 1) {
      const bad = await request(app)
        .post(`/api/auth/stations/${stationId}/switch-pin`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ pin: '9182' });
      expect(bad.status).toBe(401);
    }
    const fifth = await request(app)
      .post(`/api/auth/stations/${stationId}/switch-pin`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ pin: '9182' });
    expect(fifth.status).toBe(423);

    // 6. Owner resets lockout -> 7492 works again
    await request(app)
      .post(`/api/auth/stations/pins/${staffUserId}/reset`)
      .set('Authorization', `Bearer ${ownerToken}`);

    const afterReset = await request(app)
      .post(`/api/auth/stations/${stationId}/switch-pin`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ pin: '7492' });
    expect(afterReset.status).toBe(200);

    // 7. Revoking station blocks switching
    await request(app)
      .put(`/api/auth/stations/${stationId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ isRevoked: true });

    const revokedSwitch = await request(app)
      .post(`/api/auth/stations/${stationId}/switch-pin`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ pin: '7492' });
    expect(revokedSwitch.status).toBe(403);
  });
});
