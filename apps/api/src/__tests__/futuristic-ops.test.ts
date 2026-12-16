import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { closeDb, createDbConnection, getDb, setDbForTesting } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { seedDatabase } from '../db/seed.js';
import { serviceOrders } from '../db/schema/index.js';
import { eq } from 'drizzle-orm';

const app = createApp();
let ownerToken = '';
let staffToken = '';
let branchId = '';
let orderId = '';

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
  const [order] = await db
    .select()
    .from(serviceOrders)
    .where(eq(serviceOrders.branchId, branchId))
    .limit(1);
  orderId = order.id;
});

afterAll(async () => {
  await closeDb();
});

describe('Batch 4: Next-Gen Operations, Bay Telemetry & Staff Superpowers (Features 36-50)', () => {
  it('records bay telemetry alerts, computes chemical dosage & staff workload', async () => {
    const lowPsiRes = await request(app)
      .post('/api/ops-pro/telemetry')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ bayNumber: 'Bay 1', waterPsi: 650, foamRatioPct: 5, powerKwX10: 42 });
    expect(lowPsiRes.status).toBe(201);
    expect(lowPsiRes.body.data.alertTriggered).toBe(true);

    const dosageRes = await request(app)
      .post('/api/ops-pro/chemical-dosage')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ category: 'suv', dirtLevel: 'heavy' });
    expect(dosageRes.status).toBe(200);
    expect(dosageRes.body.data.snowFoamMl).toBeGreaterThan(50);

    const workloadRes = await request(app)
      .post('/api/ops-pro/staff-workload')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ washesWithoutBreak: 6, hoursWorked: 6 });
    expect(workloadRes.status).toBe(200);
    expect(workloadRes.body.data.needsBreak).toBe(true);
  });

  it('manages shift swap marketplace and prevents self-claim', async () => {
    const createRes = await request(app)
      .post('/api/ops-pro/shift-swaps')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ shiftDate: '2026-12-20', reason: 'Family function' });
    expect(createRes.status).toBe(201);
    const swapId = createRes.body.data.id;

    const selfClaim = await request(app)
      .post(`/api/ops-pro/shift-swaps/${swapId}/claim`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(selfClaim.status).toBe(400);

    const otherClaim = await request(app)
      .post(`/api/ops-pro/shift-swaps/${swapId}/claim`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(otherClaim.status).toBe(200);
    expect(otherClaim.body.data.status).toBe('claimed');
  });

  it('assigns key rack, recommends optimal bay, enforces owner RBAC on bottleneck simulator', async () => {
    const rackRes = await request(app)
      .post('/api/ops-pro/key-rack')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ slotCode: 'K-07', orderId });
    expect(rackRes.status).toBe(200);
    expect(rackRes.body.data.orderId).toBe(orderId);

    const bayRes = await request(app)
      .get('/api/ops-pro/optimal-bay')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(bayRes.status).toBe(200);
    expect(bayRes.body.data.recommendedBay).toBeTruthy();

    const staffSim = await request(app)
      .post('/api/ops-pro/simulate-bottleneck')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ queueLength: 10, activeBays: 2, avgMinutesPerCar: 30, extraStaffBoostPct: 25 });
    expect(staffSim.status).toBe(403);

    const ownerSim = await request(app)
      .post('/api/ops-pro/simulate-bottleneck')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ queueLength: 10, activeBays: 2, avgMinutesPerCar: 30, extraStaffBoostPct: 25 });
    expect(ownerSim.status).toBe(200);
    expect(ownerSim.body.data.totalDrainMinutes).toBeLessThan(150);

    const sopRes = await request(app)
      .get('/api/ops-pro/sops')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(sopRes.status).toBe(200);
    expect(sopRes.body.data.sops.length).toBeGreaterThan(0);
  });
});
