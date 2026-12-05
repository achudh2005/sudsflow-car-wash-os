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
let staffEmployeeId = '';

beforeAll(async () => {
  const testDb = createDbConnection('memory://');
  setDbForTesting(testDb);
  await runMigrations(testDb);
  await seedDatabase(testDb);

  const ownerLogin = await request(app)
    .post('/api/auth/login')
    .send({ identifier: 'owner@sudsflow.in', password: 'Owner@1234' });
  ownerToken = ownerLogin.body.data.accessToken;

  const staffLogin = await request(app)
    .post('/api/auth/login')
    .send({ identifier: 'staff1@sudsflow.in', password: 'Staff@1234' });
  staffToken = staffLogin.body.data.accessToken;

  const pkgRes = await request(app)
    .get('/api/packages')
    .set('Authorization', `Bearer ${staffToken}`);
  packageId = pkgRes.body.data.packages[0].id;

  const empRes = await request(app)
    .get('/api/employees')
    .set('Authorization', `Bearer ${ownerToken}`);
  staffEmployeeId = empRes.body.data.find((e: { roleSlug: string }) => e.roleSlug === 'staff').id;
});

afterAll(async () => {
  await closeDb();
});

describe('Phase 2 Operations Core: Workflows 1 & 5, QC Rework, Attendance & Outbox', () => {
  it('Workflow 1 + 5: Check-in -> Assign -> State Machine -> QC Fail Rework -> QC Pass -> Deliver', async () => {
    // 1. Staff checks in a brand new vehicle
    const checkInRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        plateNumber: 'kl 05 zz 9988',
        customerName: 'Basil Kurian',
        customerPhone: '9847556677',
        brand: 'Hyundai',
        model: 'i20',
        category: 'hatchback',
        packageId,
        bayNumber: 'Bay 2',
        keyTagNumber: 'KT-99',
        valuablesChecklist: ['Dashcam'],
      });
    expect(checkInRes.status).toBe(201);
    const orderId = checkInRes.body.data.id;
    expect(checkInRes.body.data.status).toBe('received');

    // 2. Lookup by plate returns "Welcome back" customer info
    const lookupRes = await request(app)
      .get('/api/vehicles/lookup?plate=KL05ZZ9988')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(lookupRes.status).toBe(200);
    expect(lookupRes.body.data.customer.fullName).toBe('Basil Kurian');

    // 3. Invalid status jump (received -> delivered) is blocked
    const invalidJump = await request(app)
      .put(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'delivered' });
    expect(invalidJump.status).toBe(400);

    // 4. Owner assigns staff with task-level tracking
    const assignRes = await request(app)
      .post(`/api/orders/${orderId}/assign`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        assignments: [
          { employeeId: staffEmployeeId, roleInJob: 'washer', taskName: 'Exterior Foam Wash' },
        ],
      });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.data.tasks.length).toBe(1);

    // 5. Advance through wash stages to quality_check
    for (const st of ['washing_started', 'washing_completed', 'quality_check']) {
      const stepRes = await request(app)
        .put(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ status: st });
      expect(stepRes.status).toBe(200);
    }

    // 6. QC Fail returns job to exterior_cleaning and increments reworkCount
    const qcFail = await request(app)
      .post(`/api/orders/${orderId}/quality-check`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        passed: false,
        returnToStage: 'exterior_cleaning',
        results: [{ itemId: '1', label: 'Glass spotless', ok: false }],
        notes: 'Water spots on rear windshield',
      });
    expect(qcFail.status).toBe(200);
    expect(qcFail.body.data.status).toBe('exterior_cleaning');

    const afterFailDetail = await request(app)
      .get(`/api/orders/${orderId}`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(afterFailDetail.body.data.tasks[0].reworkCount).toBe(1);

    // 7. Re-complete wash -> quality_check -> QC Pass -> ready_for_pickup -> deliver
    for (const st of ['washing_completed', 'quality_check']) {
      await request(app)
        .put(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ status: st });
    }

    const qcPass = await request(app)
      .post(`/api/orders/${orderId}/quality-check`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        passed: true,
        results: [{ itemId: '1', label: 'Glass spotless', ok: true }],
      });
    expect(qcPass.status).toBe(200);
    expect(qcPass.body.data.status).toBe('ready_for_pickup');

    const deliverRes = await request(app)
      .post(`/api/orders/${orderId}/deliver`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ collectedBy: 'Basil Kurian' });
    expect(deliverRes.status).toBe(200);
    expect(deliverRes.body.data.status).toBe('delivered');

    // 8. Owner overview reflects live DB stats
    const overviewRes = await request(app)
      .get('/api/orders/overview')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.counts.deliveredToday).toBeGreaterThanOrEqual(1);
  });

  it('Attendance: Staff check-in/out works and Staff is blocked from editing history', async () => {
    const checkIn = await request(app)
      .post('/api/attendance/check-in')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(checkIn.status).toBe(201);
    const attendanceId = checkIn.body.data.id;

    // Staff cannot modify historical attendance (403)
    const staffEdit = await request(app)
      .put(`/api/attendance/${attendanceId}`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ notes: 'Trying to edit own time' });
    expect(staffEdit.status).toBe(403);

    const checkOut = await request(app)
      .post('/api/attendance/check-out')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ breakMinutes: 30 });
    expect(checkOut.status).toBe(200);
    expect(checkOut.body.data.checkOutAt).toBeTruthy();
  });

  it('Offline Outbox: Idempotent replay prevents duplicate orders', async () => {
    const idempKey = `offline-test-${Date.now()}`;
    const payload = {
      events: [
        {
          idempotencyKey: idempKey,
          eventType: 'order:check_in',
          clientTimestamp: new Date().toISOString(),
          payload: {
            plateNumber: 'KL05AA1122',
            customerName: 'Offline Customer',
            customerPhone: '9847112233',
            brand: 'Tata',
            model: 'Punch',
            category: 'hatchback',
            packageId,
          },
        },
      ],
    };

    const first = await request(app)
      .post('/api/sync/outbox')
      .set('Authorization', `Bearer ${staffToken}`)
      .send(payload);
    expect(first.status).toBe(200);
    expect(first.body.data.results[0].status).toBe('processed');

    const second = await request(app)
      .post('/api/sync/outbox')
      .set('Authorization', `Bearer ${staffToken}`)
      .send(payload);
    expect(second.status).toBe(200);
    expect(second.body.data.results[0].status).toBe('duplicate');
  });
});
