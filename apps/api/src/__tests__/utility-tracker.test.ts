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

describe('Feature 16: Water & Power Tracker with Cost per Wash', () => {
  it('computes meter deltas, detects leak anomaly on high water with 0 washes, and enforces owner RBAC', async () => {
    // Staff cannot view finance utility analytics
    const staffAnalytics = await request(app)
      .get('/api/utilities/analytics')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffAnalytics.status).toBe(403);

    // Record a 2000L water tanker on a zero-wash date -> triggers leak alert
    const tankerRes = await request(app)
      .post('/api/utilities/readings')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        readingDate: '2026-12-01',
        readingType: 'water_tanker',
        tankerLitres: 2000,
        unitRatePaise: 50,
        totalCostPaise: 100000,
      });
    expect(tankerRes.status).toBe(201);
    expect(tankerRes.body.data.deltaUnits).toBe(2000);

    // Record electricity meter readings (baseline 100 -> 145 kWh = 45 kWh)
    await request(app)
      .post('/api/utilities/readings')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        readingDate: '2026-12-01',
        readingType: 'electricity_meter',
        meterValue: 100,
        unitRatePaise: 800,
        totalCostPaise: 0,
      });

    const elec2 = await request(app)
      .post('/api/utilities/readings')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        readingDate: '2026-12-02',
        readingType: 'electricity_meter',
        meterValue: 145,
        unitRatePaise: 800,
      });
    expect(elec2.status).toBe(201);
    expect(elec2.body.data.deltaUnits).toBe(45);
    expect(elec2.body.data.totalCostPaise).toBe(36000);

    const analytics = await request(app)
      .get('/api/utilities/analytics')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(analytics.status).toBe(200);
    expect(analytics.body.data.summary.leakAlerts.length).toBeGreaterThanOrEqual(1);
  });
});
