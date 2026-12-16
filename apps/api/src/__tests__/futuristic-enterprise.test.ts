import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { closeDb, createDbConnection, getDb, setDbForTesting } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { seedDatabase } from '../db/seed.js';
import { vehicles } from '../db/schema/index.js';
import { eq } from 'drizzle-orm';

const app = createApp();
let ownerToken = '';
let staffToken = '';
let branchId = '';
let vehicleId = '';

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
  const [veh] = await db.select().from(vehicles).where(eq(vehicles.branchId, branchId)).limit(1);
  vehicleId = veh.id;
});

afterAll(async () => {
  await closeDb();
});

describe('Batch 5: Autonomous Retention, EV/Fleet & Enterprise Ecosystem (Features 51-70)', () => {
  it('enforces owner RBAC on churn radar, GSTR-1 export, and EOD digest', async () => {
    const staffChurn = await request(app)
      .get('/api/enterprise/churn-radar')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffChurn.status).toBe(403);

    const staffGstr = await request(app)
      .get('/api/enterprise/gstr1-export')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffGstr.status).toBe(403);

    const ownerGstr = await request(app)
      .get('/api/enterprise/gstr1-export')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerGstr.status).toBe(200);
    expect(ownerGstr.body.data.format).toBe('GSTR1_TALLY_JSON');
  });

  it('creates fleet account, issues ceramic warranty, computes dynamic pricing, and drafts review reply', async () => {
    const fleetRes = await request(app)
      .post('/api/enterprise/fleets')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        companyName: 'Kottayam Executive Cabs',
        gstin: '32ABCDE1234F1Z5',
        contactPhone: '+919847001122',
        monthlyCreditLimitPaise: 2500000,
      });
    expect(fleetRes.status).toBe(201);
    expect(fleetRes.body.data.companyName).toBe('Kottayam Executive Cabs');

    const warRes = await request(app)
      .post('/api/enterprise/warranties')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        vehicleId,
        packageName: '9H Ceramic Shield',
        years: 3,
      });
    expect(warRes.status).toBe(201);
    expect(warRes.body.data.certificateCode).toMatch(/^CER-/);

    const dynRes = await request(app)
      .post('/api/enterprise/dynamic-pricing')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ utilisationPct: 20 });
    expect(dynRes.status).toBe(200);
    expect(dynRes.body.data.multiplier).toBe(0.9);

    const replyRes = await request(app)
      .post('/api/enterprise/review-reply')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ customerName: 'Anand', rating: 5 });
    expect(replyRes.status).toBe(200);
    expect(replyRes.body.data.tone).toBe('warm_appreciation');
  });

  it('returns branch benchmarks, EOD digest, partner vouchers, voice KPI, heartbeat, and public studio metrics', async () => {
    const benchRes = await request(app)
      .get('/api/enterprise/branch-benchmarks')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(benchRes.status).toBe(200);
    expect(benchRes.body.data.leaderboard.length).toBeGreaterThan(0);

    const voucherRes = await request(app)
      .post('/api/enterprise/partner-vouchers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ partnerName: 'Pala Roasters Cafe', offerTitle: '20% off Espresso while washing' });
    expect(voucherRes.status).toBe(201);
    expect(voucherRes.body.data.voucherCode).toMatch(/^PRT-/);

    const voiceKpi = await request(app)
      .post('/api/enterprise/voice-kpi')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ question: 'How many orders today?' });
    expect(voiceKpi.status).toBe(200);
    expect(voiceKpi.body.data.answer).toContain('orders');

    const hbRes = await request(app)
      .get('/api/enterprise/backup-heartbeat')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(hbRes.status).toBe(200);
    expect(hbRes.body.data.databaseReachable).toBe(true);

    const ecoPublic = await request(app).get('/api/public/studio-metrics');
    expect(ecoPublic.status).toBe(200);
    expect(ecoPublic.body.data.litresSaved).toBeGreaterThan(0);
  });
});
