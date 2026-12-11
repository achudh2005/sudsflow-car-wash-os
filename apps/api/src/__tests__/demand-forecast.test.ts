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

describe('Feature 19: Demand Forecast & Staffing Planner', () => {
  it('returns 14-day forecast with staffing suggestions and enforces owner RBAC', async () => {
    const staffRes = await request(app)
      .get('/api/reports/forecast')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffRes.status).toBe(403);

    const ownerRes = await request(app)
      .get('/api/reports/forecast?startDate=2026-12-20')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.body.data.collectingData).toBe(true);
    expect(ownerRes.body.data.days).toHaveLength(14);
    expect(ownerRes.body.data.days[0].suggestedStaff).toBeGreaterThanOrEqual(1);
    const xmas = ownerRes.body.data.days.find((d: { date: string }) => d.date === '2026-12-25');
    expect(xmas.explanation).toContain('festival lift');
  });
});
