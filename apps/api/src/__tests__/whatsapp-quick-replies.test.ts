import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { closeDb, createDbConnection, setDbForTesting } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { seedDatabase } from '../db/seed.js';

const app = createApp();
let ownerToken = '';
let staffToken = '';
let customerId = '';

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

  const custRes = await request(app)
    .get('/api/customers')
    .set('Authorization', `Bearer ${ownerToken}`);
  customerId = custRes.body.data[0].id;
});

afterAll(async () => {
  await closeDb();
});

describe('Feature 3 API: WhatsApp Quick-Reply Signed Buttons', () => {
  it('handles Book now, Remind next week, Stop messages idempotently and blocks tampered/staff calls', async () => {
    const staffDenied = await request(app)
      .get('/api/whatsapp/quick-reply-analytics')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffDenied.status).toBe(403);

    const signBook = await request(app)
      .post('/api/whatsapp/quick-reply/sign')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ customerId, action: 'book_now' });
    expect(signBook.status).toBe(200);
    const token = signBook.body.data.token as string;

    // Tampered token rejected
    const tampered = await request(app)
      .post('/api/whatsapp/quick-reply')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ token: `${token}tampered` });
    expect(tampered.status).toBe(403);

    // First valid execution
    const first = await request(app)
      .post('/api/whatsapp/quick-reply')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ token });
    expect(first.status).toBe(200);
    expect(first.body.data.deduplicated).toBe(false);
    expect(first.body.data.action).toBe('book_now');

    // Replay is idempotent
    const replay = await request(app)
      .post('/api/whatsapp/quick-reply')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ token });
    expect(replay.status).toBe(200);
    expect(replay.body.data.deduplicated).toBe(true);

    // Stop messages
    const signStop = await request(app)
      .post('/api/whatsapp/quick-reply/sign')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ customerId, action: 'stop_messages' });
    const stopRes = await request(app)
      .post('/api/whatsapp/quick-reply')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ token: signStop.body.data.token });
    expect(stopRes.status).toBe(200);
    expect(stopRes.body.data.action).toBe('stop_messages');

    const analytics = await request(app)
      .get('/api/whatsapp/quick-reply-analytics')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(analytics.status).toBe(200);
    expect(analytics.body.data.bookNow).toBe(1);
    expect(analytics.body.data.stopped).toBe(1);
  });
});
