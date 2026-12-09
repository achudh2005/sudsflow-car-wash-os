import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { createApp } from '../app.js';
import { closeDb, createDbConnection, getDb, setDbForTesting } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { seedDatabase } from '../db/seed.js';
import { serviceOrders } from '../db/schema/index.js';

const app = createApp();
let staffToken = '';

beforeAll(async () => {
  const testDb = createDbConnection('memory://');
  setDbForTesting(testDb);
  await runMigrations(testDb);
  await seedDatabase(testDb);

  const staffRes = await request(app)
    .post('/api/auth/login')
    .send({ identifier: 'staff1@sudsflow.in', password: 'Staff@1234' });
  staffToken = staffRes.body.data.accessToken;
});

afterAll(async () => {
  await closeDb();
});

describe('Feature 5 API: Digital Wash Report Card', () => {
  it('returns masked plate and zero PII, and returns 410 for expired token', async () => {
    const db = getDb();
    const pkgs = await request(app).get('/api/public/studio');
    const packageId = pkgs.body.data.packages[0].id as string;

    const checkin = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        plateNumber: 'KL 05 AB 1234',
        customerName: 'Report Card Customer',
        customerPhone: '9847991122',
        brand: 'Honda',
        model: 'City',
        category: 'sedan',
        packageId,
      });
    const order = checkin.body.data;

    const res = await request(app).get(`/api/public/report-card/${order.statusToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.maskedPlate).toBe('KL 05 •• 1234');
    expect(JSON.stringify(res.body.data)).not.toContain('9847991122');

    // Expire token
    await db
      .update(serviceOrders)
      .set({ statusTokenExpiresAt: new Date(Date.now() - 60_000) })
      .where(eq(serviceOrders.id, order.id));

    const expired = await request(app).get(`/api/public/report-card/${order.statusToken}`);
    expect(expired.status).toBe(410);
  });
});
