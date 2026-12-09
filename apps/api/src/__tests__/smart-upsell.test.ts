import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { closeDb, createDbConnection, getDb, setDbForTesting } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { seedDatabase } from '../db/seed.js';
import { serviceAddons } from '../db/schema/index.js';

const app = createApp();
let ownerToken = '';
let staffToken = '';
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
});

afterAll(async () => {
  await closeDb();
});

describe('Feature 6 API: Smart Upsell Rules & Cooldown', () => {
  it('allows Owner to create rules, blocks Staff from rules (403), and enforces decline cooldown', async () => {
    const db = getDb();
    const [addon] = await db
      .insert(serviceAddons)
      .values({ branchId, name: 'Carnauba Wax', pricePaise: 25000, estimatedMinutes: 15 })
      .returning();
    const addonId = addon!.id;

    const staffBlocked = await request(app)
      .get('/api/packages/upsell-rules')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffBlocked.status).toBe(403);

    const ruleRes = await request(app)
      .post('/api/packages/upsell-rules')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Monsoon Wax',
        addonId,
        message: 'Add protective wax coat today',
        minDaysSinceWash: 0,
        cooldownDays: 30,
      });
    expect(ruleRes.status).toBe(201);
    const ruleId = ruleRes.body.data.id as string;

    const custRes = await request(app)
      .get('/api/customers')
      .set('Authorization', `Bearer ${ownerToken}`);
    const customerId = custRes.body.data[0].id as string;

    const sug1 = await request(app)
      .get(`/api/packages/upsell-suggestions?customerId=${customerId}`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(sug1.status).toBe(200);
    expect(sug1.body.data.length).toBe(1);

    // Decline suggestion -> suppressed within cooldown
    await request(app)
      .post('/api/packages/upsell-events')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ ruleId, customerId, outcome: 'declined' });

    const sug2 = await request(app)
      .get(`/api/packages/upsell-suggestions?customerId=${customerId}`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(sug2.status).toBe(200);
    expect(sug2.body.data.length).toBe(0);
  });
});
