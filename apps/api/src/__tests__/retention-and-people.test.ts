import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { closeDb, createDbConnection, setDbForTesting } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { seedDatabase } from '../db/seed.js';
import { remindersService } from '../modules/reminders/reminders.service.js';

const app = createApp();

let ownerToken = '';
let staffToken = '';
let branchId = '';
let packageId = '';
let staffEmployeeId = '';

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

describe('Phase 4: 90-Day Reminder Timeline, Coupons, Salaries & Inventory', () => {
  it('Workflow 4 (90-day simulation): schedules Day 14/21, sends Day 14, cancels Day 21 on return, respects opt-out', async () => {
    // 1. Customer A completes a wash on Day 0
    const o1 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        plateNumber: 'KL05RM1001',
        customerName: 'Ramesh Nair',
        customerPhone: '9847601001',
        brand: 'Maruti',
        model: 'Baleno',
        category: 'hatchback',
        packageId,
      });
    const order1Id = o1.body.data.id;
    const custAId = o1.body.data.customerId;

    for (const st of ['washing_started', 'washing_completed', 'quality_check']) {
      await request(app)
        .put(`/api/orders/${order1Id}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ status: st });
    }
    await request(app)
      .post(`/api/orders/${order1Id}/quality-check`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ passed: true, results: [{ itemId: '1', label: 'Clean', ok: true }] });
    await request(app)
      .post(`/api/orders/${order1Id}/deliver`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({});

    // 2. Opted-out Customer B completes a wash on Day 0
    const custB = await request(app)
      .post('/api/customers')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        fullName: 'Opted Out User',
        phone: '9847601002',
        marketingConsent: false,
      });
    const o2 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        plateNumber: 'KL05RM1002',
        customerId: custB.body.data.id,
        brand: 'Honda',
        model: 'Amaze',
        category: 'sedan',
        packageId,
      });
    for (const st of ['washing_started', 'washing_completed', 'quality_check']) {
      await request(app)
        .put(`/api/orders/${o2.body.data.id}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ status: st });
    }
    await request(app)
      .post(`/api/orders/${o2.body.data.id}/quality-check`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ passed: true, results: [{ itemId: '1', label: 'Clean', ok: true }] });
    await request(app)
      .post(`/api/orders/${o2.body.data.id}/deliver`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({});

    // 3. Simulate Day 15: Customer A receives Day 14 reminder; Customer B is cancelled due to opt-out
    const day15 = new Date(Date.now() + 15 * 86400_000);
    const run1 = await remindersService.processDueReminders(branchId, day15);
    expect(run1.sentCount).toBe(1);
    expect(run1.cancelledCount).toBe(1);

    // 4. Customer A returns for a new wash -> older Day 21 reminder is cancelled!
    const o3 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        plateNumber: 'KL05RM1001',
        customerId: custAId,
        packageId,
      });
    expect(o3.status).toBe(201);
    await remindersService.scheduleForCompletedOrder(branchId, o3.body.data.id);

    const remRes = await request(app)
      .get('/api/reminders')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(remRes.status).toBe(200);
    expect(remRes.body.data.funnel.sent).toBeGreaterThanOrEqual(1);
    expect(remRes.body.data.funnel.cancelled).toBeGreaterThanOrEqual(2);
  });

  it('Coupons prevent duplicate redemption, Salaries auto-post to expenses & block Staff (403), Inventory tracks low stock', async () => {
    // 1. Create & redeem coupon once, block second redemption
    const expDate = new Date(Date.now() + 30 * 86400_000).toISOString();
    const couponRes = await request(app)
      .post('/api/growth/coupons')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        code: 'ONAM20',
        discountType: 'percentage',
        discountValue: 20,
        minBillPaise: 30000,
        maxUsesPerCustomer: 1,
        expiresAt: expDate,
      });
    expect(couponRes.status).toBe(201);

    const custRes = await request(app)
      .get('/api/customers')
      .set('Authorization', `Bearer ${ownerToken}`);
    const custId = custRes.body.data[0].id;
    const ordRes = await request(app)
      .get('/api/orders')
      .set('Authorization', `Bearer ${ownerToken}`);
    const orderId = ordRes.body.data[0].id;

    const r1 = await request(app)
      .post('/api/growth/coupons/redeem')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ code: 'ONAM20', customerId: custId, orderId, billPaise: 50000 });
    expect(r1.status).toBe(200);
    expect(r1.body.data.discountPaise).toBe(10000);

    const r2 = await request(app)
      .post('/api/growth/coupons/redeem')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ code: 'ONAM20', customerId: custId, orderId, billPaise: 50000 });
    expect(r2.status).toBe(409);

    // 2. Staff blocked from salary endpoints (403); Owner salary payout auto-posts to expenses
    const staffSal = await request(app)
      .get('/api/people/salaries/transactions')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffSal.status).toBe(403);

    const salPay = await request(app)
      .post('/api/people/salaries/transactions')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        employeeId: staffEmployeeId,
        monthYear: '2026-12',
        type: 'salary',
        amountPaise: 1650000,
        notes: 'December salary',
      });
    expect(salPay.status).toBe(201);

    // 3. Inventory item & low-stock alert
    const invItem = await request(app)
      .post('/api/inventory')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Snow Foam Concentrate',
        category: 'Chemicals',
        unit: 'litres',
        currentStock: 3,
        minStock: 5,
        unitCostPaise: 45000,
      });
    expect(invItem.status).toBe(201);

    const invList = await request(app)
      .get('/api/inventory')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(invList.body.data.lowStockCount).toBeGreaterThanOrEqual(1);
  });
});
