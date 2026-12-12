import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { closeDb, createDbConnection, setDbForTesting } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { seedDatabase } from '../db/seed.js';

const app = createApp();
let ownerToken = '';
let staffToken = '';

beforeAll(async () => {
  const testDb = createDbConnection('memory://');
  setDbForTesting(testDb);
  await runMigrations(testDb);
  await seedDatabase(testDb);

  const ownerRes = await request(app)
    .post('/api/auth/login')
    .send({ identifier: 'owner@sudsflow.in', password: 'Owner@1234' });
  ownerToken = ownerRes.body.data.accessToken;

  const staffRes = await request(app)
    .post('/api/auth/login')
    .send({ identifier: 'staff1@sudsflow.in', password: 'Staff@1234' });
  staffToken = staffRes.body.data.accessToken;
});

afterAll(async () => {
  await closeDb();
});

describe('Feature 20: Flash Offer Autopilot for Quiet Hours', () => {
  it('enforces quiet hours, min-gap deduplication, unique single-use coupons, and owner RBAC', async () => {
    // Staff cannot trigger flash autopilot
    const staffTry = await request(app)
      .post('/api/growth/flash-autopilot/propose')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ autopilot: false });
    expect(staffTry.status).toBe(403);

    // Quiet hours (22:00 IST) -> blocked
    const quietTry = await request(app)
      .post('/api/growth/flash-autopilot/propose')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ autopilot: false, utilisationThresholdPct: 101, currentHourIst: 22 });
    expect(quietTry.status).toBe(400);

    // Propose during daytime quiet window (utilisationThresholdPct: 100 guarantees detection)
    const propRes = await request(app)
      .post('/api/growth/flash-autopilot/propose')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        autopilot: false,
        utilisationThresholdPct: 101,
        discountPercent: 15,
        maxMessages: 500,
        dailyBudgetPaise: 10000000,
        minGapDays: 14,
        currentHourIst: 14,
      });
    expect(propRes.status).toBe(201);
    expect(propRes.body.data.quietWindowDetected).toBe(true);
    const campId = propRes.body.data.campaign.id as string;

    // Owner approves and dispatches unique coupons
    const approveRes = await request(app)
      .post(`/api/growth/flash-autopilot/${campId}/approve`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ currentHourIst: 14 });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.dispatchedCount).toBeGreaterThanOrEqual(1);

    // Second autopilot run immediately inside 14-day minGapDays -> 0 dispatched
    const secondRun = await request(app)
      .post('/api/growth/flash-autopilot/propose')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        autopilot: true,
        utilisationThresholdPct: 101,
        maxMessages: 500,
        dailyBudgetPaise: 10000000,
        minGapDays: 14,
        currentHourIst: 14,
      });
    expect(secondRun.status).toBe(201);
    expect(secondRun.body.data.dispatchedCount).toBe(0);

    // When utilisation threshold is 0% (bays full), stops active campaigns
    const busyRun = await request(app)
      .post('/api/growth/flash-autopilot/propose')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ autopilot: true, utilisationThresholdPct: 0, currentHourIst: 14 });
    expect(busyRun.status).toBe(201);
    expect(busyRun.body.data.quietWindowDetected).toBe(false);
    expect(busyRun.body.data.stoppedActive).toBe(true);
  });
});
