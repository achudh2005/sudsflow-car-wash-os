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

describe('Phase 5: Workflow 6 Daily Report, AI Assistant, Multi-Branch & Security', () => {
  it('Workflow 6: Generates complete Daily Business Report & Analytics for Owner, blocks Staff (403)', async () => {
    const staffReport = await request(app)
      .get('/api/reports/daily')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffReport.status).toBe(403);

    const dailyRes = await request(app)
      .get('/api/reports/daily')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(dailyRes.status).toBe(200);
    expect(dailyRes.body.data.vehicles).toBeDefined();
    expect(dailyRes.body.data.accounting).toBeDefined();
    expect(dailyRes.body.data.attendance).toBeDefined();
    expect(dailyRes.body.data.alerts).toBeDefined();

    const analyticsRes = await request(app)
      .get('/api/reports/analytics')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.data.popularPackages.length).toBeGreaterThanOrEqual(1);
  });

  it('AI Business Assistant: Answers with whitelisted read-only tools, logs audit, blocks Staff (403)', async () => {
    const staffAi = await request(app)
      .post('/api/ai/query')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ question: 'What was my net profit?' });
    expect(staffAi.status).toBe(403);

    const ownerAi = await request(app)
      .post('/api/ai/query')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ question: 'What was my net profit and revenue?' });
    expect(ownerAi.status).toBe(200);
    expect(ownerAi.body.data.toolUsed).toBe('getFinancialSummary');
    expect(ownerAi.body.data.answer).toContain('Net Operating Profit');

    const auditRes = await request(app)
      .get('/api/audit')
      .set('Authorization', `Bearer ${ownerToken}`);
    const actions = auditRes.body.data.map((l: { action: string }) => l.action);
    expect(actions).toContain('AI_ASSISTANT_QUERY');
  });

  it('Multi-branch & Security: Owner can create branch & view consolidated report; SQLi-like search is parameterized', async () => {
    const b2 = await request(app)
      .post('/api/branches')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'ABC Car Wash - Kottayam', code: 'KTM-02', city: 'Kottayam' });
    expect(b2.status).toBe(201);

    const cons = await request(app)
      .get('/api/branches/consolidated')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(cons.status).toBe(200);
    expect(cons.body.data.length).toBe(2);

    // Parameterized search resists SQLi payload safely
    const sqliTest = await request(app)
      .get("/api/customers?search=' OR '1'='1")
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(sqliTest.status).toBe(200);
    expect(sqliTest.body.data.length).toBe(0);
  });

  it('India DPDP privacy: Owner exports and anonymizes customer PII, Staff blocked (403)', async () => {
    const custList = await request(app)
      .get('/api/customers')
      .set('Authorization', `Bearer ${ownerToken}`);
    const custId = custList.body.data[0].id as string;

    const staffBlocked = await request(app)
      .get(`/api/customers/${custId}/dpdp-export`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffBlocked.status).toBe(403);

    const exported = await request(app)
      .get(`/api/customers/${custId}/dpdp-export`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(exported.status).toBe(200);
    expect(exported.body.data.standard).toBe('India DPDP Act 2023');

    const anonymized = await request(app)
      .post(`/api/customers/${custId}/dpdp-anonymize`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(anonymized.status).toBe(200);
    expect(anonymized.body.data.fullName).toContain('Anonymized');
    expect(anonymized.body.data.email).toBeNull();
  });
});
