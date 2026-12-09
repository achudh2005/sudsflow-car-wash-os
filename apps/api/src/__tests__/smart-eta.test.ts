import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { createApp } from '../app.js';
import { closeDb, createDbConnection, getDb, setDbForTesting } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { seedDatabase } from '../db/seed.js';
import { serviceOrders } from '../db/schema/index.js';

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

describe('Feature 2 API: Smart ETA Accuracy & Idempotent Delay Alerts', () => {
  it('returns ETA accuracy report for Owner and blocks Staff (403)', async () => {
    const staffRes = await request(app)
      .get('/api/orders/eta-accuracy')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffRes.status).toBe(403);

    const ownerRes = await request(app)
      .get('/api/orders/eta-accuracy')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerRes.status).toBe(200);
    expect(Array.isArray(ownerRes.body.data.byPackage)).toBe(true);
    expect(typeof ownerRes.body.data.averageAbsErrorMinutes).toBe('number');
  });

  it('flags overdue orders and sends delay WhatsApp alert only once', async () => {
    const db = getDb();
    const pkgs = await request(app).get('/api/public/studio');
    const packageId = pkgs.body.data.packages[0].id as string;

    const checkin = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        plateNumber: 'KL 05 ZZ 4321',
        customerName: 'Delay Test',
        customerPhone: '9847123123',
        brand: 'Kia',
        model: 'Seltos',
        category: 'suv',
        packageId,
      });
    expect(checkin.status).toBe(201);
    const orderId = checkin.body.data.id as string;

    // Force promised ETA 30 mins in the past to trigger red delay
    await db
      .update(serviceOrders)
      .set({ estimatedReadyAt: new Date(Date.now() - 30 * 60_000) })
      .where(eq(serviceOrders.id, orderId));

    const firstCheck = await request(app)
      .post('/api/orders/check-delays')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ sendWhatsapp: true });
    expect(firstCheck.status).toBe(200);
    expect(firstCheck.body.data.flagged.some((f: { orderId: string; severity: string }) => f.orderId === orderId && f.severity === 'red')).toBe(true);
    expect(firstCheck.body.data.whatsappSentCount).toBeGreaterThanOrEqual(1);

    // Second check must not send duplicate delay WhatsApp
    const secondCheck = await request(app)
      .post('/api/orders/check-delays')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ sendWhatsapp: true });
    expect(secondCheck.status).toBe(200);
    expect(secondCheck.body.data.whatsappSentCount).toBe(0);
  });
});
