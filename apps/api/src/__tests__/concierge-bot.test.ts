import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { closeDb, createDbConnection, getDb, setDbForTesting } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { seedDatabase } from '../db/seed.js';
import { customers } from '../db/schema/index.js';
import { eq } from 'drizzle-orm';

const app = createApp();
let ownerToken = '';
let branchId = '';
let customerPhone = '';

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

  const db = getDb();
  const [cust] = await db
    .select()
    .from(customers)
    .where(eq(customers.branchId, branchId))
    .limit(1);
  customerPhone = cust!.phone;
});

afterAll(async () => {
  await closeDb();
});

describe('Feature 12: WhatsApp Concierge Bot & Human Handoff', () => {
  it('serves live price list in English/Malayalam, isolates Check my car by sender phone, books wash, and pauses 30m on human reply', async () => {
    // 1. Malayalam menu
    const mlMenu = await request(app)
      .post('/api/whatsapp/concierge/simulate')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ phone: customerPhone, text: 'hi', language: 'ml' });
    expect(mlMenu.status).toBe(200);
    expect(mlMenu.body.data.reply).toContain('സഡ്സ്ഫ്ലോ');

    // 2. Price list (English)
    const priceRes = await request(app)
      .post('/api/whatsapp/concierge/simulate')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ phone: customerPhone, text: '1', language: 'en' });
    expect(priceRes.status).toBe(200);
    expect(priceRes.body.data.intent).toBe('price_list');

    // 3. Check my car from an unknown phone -> never leaks customer's cars
    const strangerCheck = await request(app)
      .post('/api/whatsapp/concierge/simulate')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ phone: '+919999999999', text: '3', language: 'en' });
    expect(strangerCheck.status).toBe(200);
    expect(strangerCheck.body.data.reply).toContain('No vehicles');

    // 4. Guided Book a wash flow
    const bookStart = await request(app)
      .post('/api/whatsapp/concierge/simulate')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ phone: customerPhone, text: '2', language: 'en' });
    expect(bookStart.body.data.intent).toBe('book_wash');

    const bookPkg = await request(app)
      .post('/api/whatsapp/concierge/simulate')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ phone: customerPhone, text: '1', language: 'en' });
    expect(bookPkg.body.data.reply).toContain('slot');

    const bookSlot = await request(app)
      .post('/api/whatsapp/concierge/simulate')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ phone: customerPhone, text: '10:00', language: 'en' });
    expect(bookSlot.body.data.bookingId).toBeTruthy();

    // 5. Human handoff + 30 min pause + resume
    const handoff = await request(app)
      .post('/api/whatsapp/concierge/simulate')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ phone: customerPhone, text: '5', language: 'en' });
    expect(handoff.body.data.intent).toBe('human_handoff');
    const sessionId = handoff.body.data.sessionId as string;

    await request(app)
      .post('/api/whatsapp/concierge/handoff-reply')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ sessionId, message: 'Hi, Rajesh here. Checking your slot!' });

    // Inbound message 5 mins later -> bot stays paused
    const pausedMsg = await request(app)
      .post('/api/whatsapp/concierge/simulate')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        phone: customerPhone,
        text: '1',
        asOfIso: new Date(Date.now() + 5 * 60_000).toISOString(),
      });
    expect(pausedMsg.body.data.paused).toBe(true);

    // Inbound message 35 mins later -> bot resumes
    const resumedMsg = await request(app)
      .post('/api/whatsapp/concierge/simulate')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        phone: customerPhone,
        text: '1',
        asOfIso: new Date(Date.now() + 35 * 60_000).toISOString(),
      });
    expect(resumedMsg.body.data.paused).toBe(false);
    expect(resumedMsg.body.data.intent).toBe('price_list');

    // 6. Analytics
    const analytics = await request(app)
      .get('/api/whatsapp/concierge/analytics')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(analytics.status).toBe(200);
    expect(analytics.body.data.totalConversations).toBeGreaterThanOrEqual(2);
  });
});
