import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { closeDb, createDbConnection, getDb, setDbForTesting } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { seedDatabase } from '../db/seed.js';
import { customers, serviceOrders } from '../db/schema/index.js';
import { eq } from 'drizzle-orm';

const app = createApp();
let ownerToken = '';
let staffToken = '';
let branchId = '';
let customerId = '';
let orderId = '';
let statusToken = '';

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

  const db = getDb();
  const [cust] = await db.select().from(customers).where(eq(customers.branchId, branchId)).limit(1);
  customerId = cust.id;

  const [order] = await db
    .select()
    .from(serviceOrders)
    .where(eq(serviceOrders.branchId, branchId))
    .limit(1);
  orderId = order.id;
  statusToken = order.statusToken;
});

afterAll(async () => {
  await closeDb();
});

describe('Batch 3: Futuristic CX & AI Studio (Features 21-35)', () => {
  it('blocks unauthenticated access to /api/cx endpoints', async () => {
    const res = await request(app).post('/api/cx/paint-scan').send({
      paintType: 'matte',
      daysSinceLastWash: 20,
      parkedOutdoors: true,
    });
    expect(res.status).toBe(401);
  });

  it('analyzes paint, parses voice check-in, recommends package, and computes gloss delta', async () => {
    const paintRes = await request(app)
      .post('/api/cx/paint-scan')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        paintType: 'matte',
        daysSinceLastWash: 35,
        parkedOutdoors: true,
        monsoonSeason: true,
      });
    expect(paintRes.status).toBe(200);
    expect(paintRes.body.data.severity).toBe('high');
    expect(paintRes.body.data.recommendation).toContain('Matte');

    const voiceRes = await request(app)
      .post('/api/cx/voice-parse')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ transcript: 'Check in KL 05 AB 1234 for foam wash' });
    expect(voiceRes.status).toBe(200);
    expect(voiceRes.body.data.intent).toBe('plate_lookup');
    expect(voiceRes.body.data.plateCandidate).toBe('KL05AB1234');

    const recRes = await request(app)
      .post('/api/cx/recommend-package')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        vehicleCategory: 'suv',
        parkedOutdoors: true,
        daysSinceWash: 30,
        hasPetsOrKids: true,
      });
    expect(recRes.status).toBe(200);
    expect(recRes.body.data.recommendation.recommendedTier).toBe('deep_detail_ceramic');

    const glossRes = await request(app)
      .post('/api/cx/gloss-score')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ beforeScore: 60, afterScore: 93 });
    expect(glossRes.status).toBe(200);
    expect(glossRes.body.data.improvementPct).toBe(33);
  });

  it('issues & redeems wash passes, dispatches & verifies valet OTP, and manages household wallet', async () => {
    const passRes = await request(app)
      .post('/api/cx/passes')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        customerId,
        planName: 'Monsoon 5-Wash Pass',
        totalWashes: 5,
        validityDays: 90,
      });
    expect(passRes.status).toBe(201);
    const passId = passRes.body.data.id;

    const redeemRes = await request(app)
      .post(`/api/cx/passes/${passId}/redeem`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(redeemRes.status).toBe(200);
    expect(redeemRes.body.data.remainingWashes).toBe(4);

    const valetRes = await request(app)
      .post('/api/cx/valet')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        orderId,
        tripType: 'pickup',
        driverName: 'Arjun Valet',
        pickupAddress: 'Pala Town Junction',
      });
    expect(valetRes.status).toBe(201);
    const tripId = valetRes.body.data.id;
    const otp = valetRes.body.data.handoverOtp;

    const badOtp = await request(app)
      .post(`/api/cx/valet/${tripId}/verify`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ otp: '0000' });
    expect(badOtp.status).toBe(400);

    const okOtp = await request(app)
      .post(`/api/cx/valet/${tripId}/verify`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ otp });
    expect(okOtp.status).toBe(200);
    expect(okOtp.body.data.status).toBe('handed_over');

    const topupRes = await request(app)
      .post(`/api/cx/wallet/${customerId}/adjust`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ deltaPaise: 150000, reason: 'Family wallet recharge' });
    expect(topupRes.status).toBe(200);
    expect(topupRes.body.data.balancePaise).toBe(150000);

    const overdrawRes = await request(app)
      .post(`/api/cx/wallet/${customerId}/adjust`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ deltaPaise: -999900, reason: 'Invalid overdraw' });
    expect(overdrawRes.status).toBe(400);
  });

  it('serves public eco metrics, translations, lounge, rain guarantee, and crew tipping', async () => {
    const ecoRes = await request(app).get('/api/public/cx/eco');
    expect(ecoRes.status).toBe(200);
    expect(ecoRes.body.data.litresSaved).toBeGreaterThan(0);

    const langRes = await request(app).get('/api/public/cx/translations/ml');
    expect(langRes.status).toBe(200);
    expect(langRes.body.data.lang).toBe('ml');

    const loungeRes = await request(app).get('/api/public/cx/lounge');
    expect(loungeRes.status).toBe(200);
    expect(loungeRes.body.data.wifiSsid).toBe('SudsFlow-Studio-5G');

    const rain1 = await request(app)
      .post('/api/public/cx/rain-guarantee')
      .send({ statusToken, weatherCondition: 'Heavy Rain' });
    expect(rain1.status).toBe(201);
    expect(rain1.body.data.alreadyClaimed).toBe(false);

    const rain2 = await request(app)
      .post('/api/public/cx/rain-guarantee')
      .send({ statusToken, weatherCondition: 'Heavy Rain' });
    expect(rain2.status).toBe(201);
    expect(rain2.body.data.alreadyClaimed).toBe(true);

    const tipRes = await request(app)
      .post('/api/public/cx/tip')
      .send({ statusToken, amountPaise: 5000, message: 'Great shine!' });
    expect(tipRes.status).toBe(201);
    expect(tipRes.body.data.amountPaise).toBe(5000);
  });
});
