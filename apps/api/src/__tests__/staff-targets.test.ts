import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { closeDb, createDbConnection, getDb, setDbForTesting } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { seedDatabase } from '../db/seed.js';
import { employees } from '../db/schema/index.js';
import { eq } from 'drizzle-orm';

const app = createApp();
let ownerToken = '';
let staffToken = '';
let branchId = '';
let staffEmployeeId = '';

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

  const db = getDb();
  const [emp] = await db
    .select({ id: employees.id })
    .from(employees)
    .where(eq(employees.branchId, branchId))
    .limit(1);
  staffEmployeeId = emp!.id;
});

afterAll(async () => {
  await closeDb();
});

describe('Feature 9: Staff Daily Targets & Live Incentive Scoreboard', () => {
  it('enforces RBAC on target config, hides scoreboard from staff by default, and posts approved payouts to salary_transactions', async () => {
    // Staff cannot configure targets
    const staffSetRes = await request(app)
      .post('/api/people/targets')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        targetCars: 10,
        bonusPerExtraCarPaise: 5000,
        zeroReworkBonusPaise: 15000,
      });
    expect(staffSetRes.status).toBe(403);

    // Owner sets target with scoreboard hidden from staff
    const ownerSetRes = await request(app)
      .post('/api/people/targets')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        periodType: 'daily',
        targetCars: 5,
        bonusPerExtraCarPaise: 5000,
        zeroReworkBonusPaise: 10000,
        reworkPenaltyPaise: 2500,
        showScoreboardToStaff: false,
      });
    expect(ownerSetRes.status).toBe(201);

    // Staff sees own progress & team totals, but scoreboard is empty
    const staffLive = await request(app)
      .get('/api/people/targets/live')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffLive.status).toBe(200);
    expect(staffLive.body.data.myProgress.targetCars).toBe(5);
    expect(staffLive.body.data.scoreboard).toEqual([]);

    // Owner creates and approves an incentive payout -> creates salary transaction
    const createPayout = await request(app)
      .post('/api/people/incentives/payouts')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        employeeId: staffEmployeeId,
        targetDate: '2026-12-09',
        carsCredited: 7,
        reworkCount: 0,
      });
    expect(createPayout.status).toBe(201);
    expect(createPayout.body.data.amountPaise).toBe(20000); // 2 extra * 5000 + 10000 zero rework

    const payoutId = createPayout.body.data.id as string;
    const approveRes = await request(app)
      .post(`/api/people/incentives/payouts/${payoutId}/approve`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe('approved');
    expect(approveRes.body.data.salaryTransactionId).toBeTruthy();
  });
});
