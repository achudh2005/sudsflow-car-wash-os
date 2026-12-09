import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { closeDb, createDbConnection, setDbForTesting } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { seedDatabase } from '../db/seed.js';
import { paymentLinksService } from '../modules/finance/payment-links.service.js';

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

describe('Feature 4 API: UPI Payment Links & Signed Webhook Reconciliation', () => {
  it('creates a payment link, rejects tampered webhooks, and reconciles valid webhook once', async () => {
    const ordersRes = await request(app)
      .get('/api/orders')
      .set('Authorization', `Bearer ${ownerToken}`);
    const orderId = ordersRes.body.data[0].id as string;

    const invRes = await request(app)
      .post(`/api/invoices/order/${orderId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ applyGst: true, discountPaise: 0 });
    expect(invRes.status).toBe(201);
    const invoiceId = invRes.body.data.id as string;

    const linkRes = await request(app)
      .post(`/api/payment-links/invoice/${invoiceId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(linkRes.status).toBe(201);
    const providerLinkId = linkRes.body.data.link.providerLinkId as string;

    // Tampered webhook signature rejected
    const payload = {
      eventId: 'evt_1',
      providerLinkId,
      status: 'paid',
      feePaise: 200,
    };
    const badWebhook = await request(app)
      .post('/api/payment-links/webhook')
      .set('x-razorpay-signature', 'bad-sig')
      .send(payload);
    expect(badWebhook.status).toBe(403);

    // Valid webhook marks paid
    const sig = paymentLinksService.signWebhookPayload(JSON.stringify(payload));
    const goodWebhook = await request(app)
      .post('/api/payment-links/webhook')
      .set('x-razorpay-signature', sig)
      .send(payload);
    expect(goodWebhook.status).toBe(200);
    expect(goodWebhook.body.data.deduplicated).toBe(false);
    expect(goodWebhook.body.data.status).toBe('paid');

    // Duplicate webhook is idempotent
    const replayWebhook = await request(app)
      .post('/api/payment-links/webhook')
      .set('x-razorpay-signature', sig)
      .send(payload);
    expect(replayWebhook.status).toBe(200);
    expect(replayWebhook.body.data.deduplicated).toBe(true);

    // Staff blocked from reconciliation
    const staffBlocked = await request(app)
      .get('/api/payment-links')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffBlocked.status).toBe(403);

    // Owner reconciliation summary reflects 1 paid link
    const recRes = await request(app)
      .get('/api/payment-links')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(recRes.status).toBe(200);
    expect(recRes.body.data.summary.paidCount).toBe(1);
    expect(recRes.body.data.summary.totalFeesPaise).toBe(200);
  });
});
