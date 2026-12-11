import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { closeDb, createDbConnection, getDb, setDbForTesting } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { seedDatabase } from '../db/seed.js';
import { evidenceRecords, serviceOrders } from '../db/schema/index.js';
import { eq } from 'drizzle-orm';

const app = createApp();
let staffToken = '';
let branchId = '';
let orderId = '';

beforeAll(async () => {
  const testDb = createDbConnection('memory://');
  setDbForTesting(testDb);
  await runMigrations(testDb);
  const seeded = await seedDatabase(testDb);
  branchId = seeded.branchId;

  const staffRes = await request(app)
    .post('/api/auth/login')
    .send({ identifier: 'staff1@sudsflow.in', password: 'Staff@1234' });
  staffToken = staffRes.body.data.accessToken;

  const db = getDb();
  const [ord] = await db
    .select()
    .from(serviceOrders)
    .where(eq(serviceOrders.branchId, branchId))
    .limit(1);
  orderId = ord!.id;
});

afterAll(async () => {
  await closeDb();
});

describe('Feature 14: Evidence Vault (Tamper-Evident Condition Reports)', () => {
  it('computes SHA-256 hashes, blocks deletion, and detects tampered evidence during verification', async () => {
    const capRes = await request(app)
      .post(`/api/orders/${orderId}/evidence`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        stage: 'checkin',
        angle: 'front',
        mediaUrl: 'data:image/jpeg;base64,SUDSFLOW_FRONT_CHECKIN_BYTES',
        notes: 'Minor scratch on front bumper',
      });
    expect(capRes.status).toBe(201);
    const evId = capRes.body.data.id as string;
    expect(capRes.body.data.sha256Hash).toHaveLength(64);

    // Staff cannot delete evidence
    const delRes = await request(app)
      .delete(`/api/orders/${orderId}/evidence/${evId}`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(delRes.status).toBe(404);

    // Public verification passes before tampering
    const verifyOk = await request(app).get(`/api/public/evidence/${orderId}/verify`);
    expect(verifyOk.status).toBe(200);
    expect(verifyOk.body.data.allValid).toBe(true);
    expect(verifyOk.body.data.disclaimer).toContain('record-keeping aid');

    // Simulate tampering in storage/DB -> verification fails
    const db = getDb();
    await db
      .update(evidenceRecords)
      .set({ mediaUrl: 'data:image/jpeg;base64,TAMPERED_BYTES' })
      .where(eq(evidenceRecords.id, evId));

    const verifyTampered = await request(app).get(`/api/public/evidence/${orderId}/verify`);
    expect(verifyTampered.status).toBe(200);
    expect(verifyTampered.body.data.allValid).toBe(false);
    expect(verifyTampered.body.data.records[0].valid).toBe(false);
  });
});
