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

describe('Phase 3 Enhancements: WhatsApp Retry & Booking Reschedule', () => {
  it('retries a failed WhatsApp message for Owner and blocks Staff (403)', async () => {
    const sendRes = await request(app)
      .post('/api/whatsapp/send')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        recipientPhone: '+919847556677',
        messageType: 'custom',
        category: 'utility',
        body: 'Test delivery message',
      });
    expect(sendRes.status).toBe(201);
    const log = sendRes.body.data;

    // Retrying a non-failed log is rejected
    const badRetry = await request(app)
      .post(`/api/whatsapp/logs/${log.id}/retry`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(badRetry.status).toBe(400);

    // Simulate webhook failure
    const simFail = await request(app)
      .post('/api/whatsapp/simulate-webhook')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ providerMessageId: log.providerMessageId, status: 'failed' });
    expect(simFail.status).toBe(200);

    // Staff cannot retry WhatsApp logs
    const staffRetry = await request(app)
      .post(`/api/whatsapp/logs/${log.id}/retry`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffRetry.status).toBe(403);

    // Owner retries failed log
    const retryRes = await request(app)
      .post(`/api/whatsapp/logs/${log.id}/retry`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(retryRes.status).toBe(201);
    expect(retryRes.body.data.id).not.toBe(log.id);
    expect(retryRes.body.data.body).toBe('Test delivery message');
  });

  it('reschedules an existing booking cleanly', async () => {
    const customersRes = await request(app)
      .get('/api/customers')
      .set('Authorization', `Bearer ${ownerToken}`);
    const customerId = customersRes.body.data[0].id as string;

    const slot1 = new Date(Date.now() + 2 * 86400_000).toISOString();
    const slot2 = new Date(Date.now() + 3 * 86400_000).toISOString();

    const createRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ customerId, scheduledAt: slot1, notes: 'Morning slot' });
    expect(createRes.status).toBe(201);
    const bookingId = createRes.body.data.id as string;

    const reschedRes = await request(app)
      .patch(`/api/bookings/${bookingId}/reschedule`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ scheduledAt: slot2 });
    expect(reschedRes.status).toBe(200);
    expect(new Date(reschedRes.body.data.scheduledAt).toISOString()).toBe(slot2);
  });
});
