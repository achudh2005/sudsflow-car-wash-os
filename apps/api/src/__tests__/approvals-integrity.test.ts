import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { closeDb, createDbConnection, getDb, setDbForTesting } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { seedDatabase } from '../db/seed.js';
import { approvalRequests, cashDrawerSessions } from '../db/schema/index.js';
import { eq } from 'drizzle-orm';

const app = createApp();
let ownerToken = '';
let staffToken = '';
let branchId = '';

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
});

afterAll(async () => {
  await closeDb();
});

describe('Feature 8: Discount/Void/Refund Approvals & Integrity Monitor', () => {
  it('enforces RBAC on approval requests, expiration, and owner-only integrity alerts', async () => {
    const fakeEntityId = '11111111-1111-4111-8111-111111111111';

    // Staff creates a high-discount approval request (30%)
    const createRes = await request(app)
      .post('/api/approvals')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        requestType: 'discount',
        entityType: 'order',
        entityId: fakeEntityId,
        amountPaise: 60000,
        discountPercent: 30,
        reason: 'Loyal corporate fleet customer discount',
      });
    expect(createRes.status).toBe(201);
    const reqId = createRes.body.data.id as string;

    // Staff cannot approve their own request
    const staffDecide = await request(app)
      .post(`/api/approvals/${reqId}/decide`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ decision: 'approved' });
    expect(staffDecide.status).toBe(403);

    // Owner approves the request
    const ownerDecide = await request(app)
      .post(`/api/approvals/${reqId}/decide`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ decision: 'approved', note: 'Verified fleet account' });
    expect(ownerDecide.status).toBe(200);
    expect(ownerDecide.body.data.status).toBe('approved');

    // Create another request and expire it in DB
    const createRes2 = await request(app)
      .post('/api/approvals')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        requestType: 'refund',
        entityType: 'invoice',
        entityId: fakeEntityId,
        amountPaise: 25000,
        reason: 'Customer double-paid',
      });
    const req2Id = createRes2.body.data.id as string;
    const db = getDb();
    await db
      .update(approvalRequests)
      .set({ expiresAt: new Date(Date.now() - 60_000) })
      .where(eq(approvalRequests.id, req2Id));

    const expiredDecide = await request(app)
      .post(`/api/approvals/${req2Id}/decide`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ decision: 'approved' });
    expect(expiredDecide.status).toBe(409);

    // Seed cash variance > ₹50 for integrity scan
    await db.insert(cashDrawerSessions).values({
      branchId,
      openingFloatPaise: 100000,
      expectedCashPaise: 250000,
      countedCashPaise: 230000,
      variancePaise: -20000,
      status: 'closed',
      closedAt: new Date(),
    });

    // Staff cannot view integrity alerts
    const staffAlerts = await request(app)
      .get('/api/approvals/integrity-alerts')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffAlerts.status).toBe(403);

    // Owner runs integrity scan and reviews alert
    const scanRes = await request(app)
      .post('/api/approvals/integrity-alerts/scan')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(scanRes.status).toBe(200);
    expect(scanRes.body.data.length).toBeGreaterThanOrEqual(2);

    const alertId = scanRes.body.data[0].id as string;
    const reviewRes = await request(app)
      .post(`/api/approvals/integrity-alerts/${alertId}/review`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ note: 'Checked drawer slip, counting mistake corrected.' });
    expect(reviewRes.status).toBe(200);
    expect(reviewRes.body.data.status).toBe('reviewed');
  });
});
