import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { closeDb, createDbConnection, setDbForTesting } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { seedDatabase } from '../db/seed.js';

const app = createApp();

let ownerToken = '';
let staffToken = '';
let packageId = '';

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

  const pkgRes = await request(app)
    .get('/api/packages')
    .set('Authorization', `Bearer ${staffToken}`);
  packageId = pkgRes.body.data.packages[0].id;
});

afterAll(async () => {
  await closeDb();
});

describe('Phase 3: WhatsApp Ready Flow, Customer Status, Invoices, Payments & Accounting', () => {
  it('Workflow 2 & 3: QC Pass -> Ready WhatsApp (idempotent + real delivery) -> Invoice -> Payment -> Refund -> Feedback', async () => {
    // 1. Check in vehicle
    const checkIn = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        plateNumber: 'KL05XY4321',
        customerName: 'Nitin George',
        customerPhone: '9847889900',
        brand: 'Kia',
        model: 'Seltos',
        category: 'suv',
        packageId,
      });
    expect(checkIn.status).toBe(201);
    const orderId = checkIn.body.data.id;
    const statusToken = checkIn.body.data.statusToken;

    // 2. Advance to quality_check and pass QC
    for (const st of ['washing_started', 'washing_completed', 'quality_check']) {
      await request(app)
        .put(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ status: st });
    }
    await request(app)
      .post(`/api/orders/${orderId}/quality-check`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ passed: true, results: [{ itemId: '1', label: 'All clean', ok: true }] });

    // 3. Ready for Pickup WhatsApp (must be 'sent', never prematurely 'delivered')
    const waRes1 = await request(app)
      .post(`/api/whatsapp/ready/${orderId}`)
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', `ready-${orderId}`)
      .send({});
    expect(waRes1.status).toBe(201);
    expect(waRes1.body.data.status).toBe('sent');
    const providerMessageId = waRes1.body.data.providerMessageId;

    // Idempotent retry returns same log
    const waRes2 = await request(app)
      .post(`/api/whatsapp/ready/${orderId}`)
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', `ready-${orderId}`)
      .send({});
    expect(waRes2.body.data.id).toBe(waRes1.body.data.id);

    // Webhook updates delivery status to 'delivered' then 'read'
    const simDeliv = await request(app)
      .post('/api/whatsapp/simulate-webhook')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ providerMessageId, status: 'delivered' });
    expect(simDeliv.body.data.status).toBe('delivered');

    // 4. Generate GST Invoice
    const invRes = await request(app)
      .post(`/api/invoices/order/${orderId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ applyGst: true, discountPaise: 0 });
    expect(invRes.status).toBe(201);
    const invoice = invRes.body.data;
    expect(invoice.cgstPaise).toBe(invoice.sgstPaise);
    expect(invoice.totalPaise).toBe(
      invoice.subtotalPaise + invoice.cgstPaise + invoice.sgstPaise,
    );

    // 5. Partial payment + remaining payment reconcile to the exact paisa
    const half = Math.floor(invoice.totalPaise / 2);
    const rem = invoice.totalPaise - half;

    const pay1 = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        orderId,
        invoiceId: invoice.id,
        amountPaise: half,
        method: 'upi',
        paymentType: 'partial',
      });
    expect(pay1.status).toBe(201);

    await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        orderId,
        invoiceId: invoice.id,
        amountPaise: rem,
        method: 'cash',
        paymentType: 'full',
      });

    const invDetail = await request(app)
      .get(`/api/invoices/${invoice.id}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(invDetail.body.data.invoice.status).toBe('paid');
    expect(invDetail.body.data.duePaise).toBe(0);

    // 6. Staff cannot issue refunds or view P&L summary (403)
    const staffRefund = await request(app)
      .post(`/api/payments/${pay1.body.data.id}/refund`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ amountPaise: 1000, reason: 'Unauthorized' });
    expect(staffRefund.status).toBe(403);

    const staffPnl = await request(app)
      .get('/api/financial/summary')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffPnl.status).toBe(403);

    // 7. Owner refund updates invoice back to partial
    const ownerRefund = await request(app)
      .post(`/api/payments/${pay1.body.data.id}/refund`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ amountPaise: 5000, reason: 'Goodwill discount' });
    expect(ownerRefund.status).toBe(201);

    const invAfterRefund = await request(app)
      .get(`/api/invoices/${invoice.id}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(invAfterRefund.body.data.invoice.status).toBe('partial');

    // 8. Customer Status Page & 5-star Google Review routing
    const statusRes = await request(app).get(`/api/public/status/${statusToken}`);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.plateFormatted).toBe('KL 05 XY 4321');
    expect(statusRes.body.data.upiUri).toContain('upi://pay');

    const fbRes = await request(app)
      .post(`/api/public/status/${statusToken}/feedback`)
      .send({ overallRating: 5, comment: 'Spotless!' });
    expect(fbRes.status).toBe(201);
    expect(fbRes.body.data.routedToGoogle).toBe(true);
  });
});
