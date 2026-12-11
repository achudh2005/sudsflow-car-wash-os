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

describe('Feature 15: Equipment & Maintenance Tracker', () => {
  it('reduces bay capacity on out-of-service issue, restores on repair, and posts expense only when confirmed', async () => {
    const createRes = await request(app)
      .post('/api/inventory/equipment')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Karcher HD 6/15 Pressure Washer',
        category: 'pressure_washer',
        bayNumber: 'Bay 1',
        purchasePricePaise: 4500000,
      });
    expect(createRes.status).toBe(201);
    const equipId = createRes.body.data.id as string;

    // Staff reports out_of_service issue in 2 taps
    const issueRes = await request(app)
      .post(`/api/inventory/equipment/${equipId}/issue`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'out_of_service', notes: 'High-pressure hose burst' });
    expect(issueRes.status).toBe(201);

    // Capacity drops from 4 to 3
    const listDown = await request(app)
      .get('/api/inventory/equipment')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(listDown.status).toBe(200);
    expect(listDown.body.data.capacity.availableBays).toBe(3);

    // Service without confirmExpense does not post expense
    const serviceNoExp = await request(app)
      .post(`/api/inventory/equipment/${equipId}/service`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ notes: 'Temp clamp', costPaise: 50000, confirmExpense: false });
    expect(serviceNoExp.status).toBe(201);
    expect(serviceNoExp.body.data.postedExpenseId).toBeNull();

    // Service with confirmExpense posts expense and restores capacity to 4
    const serviceWithExp = await request(app)
      .post(`/api/inventory/equipment/${equipId}/service`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ notes: 'Replaced OEM hose', costPaise: 250000, confirmExpense: true });
    expect(serviceWithExp.status).toBe(201);
    expect(serviceWithExp.body.data.postedExpenseId).toBeTruthy();

    const listUp = await request(app)
      .get('/api/inventory/equipment')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(listUp.body.data.capacity.availableBays).toBe(4);
  });
});
