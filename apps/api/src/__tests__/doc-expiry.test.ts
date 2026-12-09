import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { closeDb, createDbConnection, getDb, setDbForTesting } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { seedDatabase } from '../db/seed.js';
import { customerConsents, docExpiryReminders, serviceOrders, vehicles } from '../db/schema/index.js';
import { eq } from 'drizzle-orm';

const app = createApp();
let ownerToken = '';
let branchId = '';
let vehicleId = '';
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

  const db = getDb();
  const [veh] = await db
    .select()
    .from(vehicles)
    .where(eq(vehicles.branchId, branchId))
    .limit(1);
  vehicleId = veh!.id;

  const [ord] = await db
    .select()
    .from(serviceOrders)
    .where(eq(serviceOrders.vehicleId, vehicleId))
    .limit(1);
  statusToken = ord!.statusToken;
});

afterAll(async () => {
  await closeDb();
});

describe('Feature 10: Vehicle Document Expiry Tracker & Reminders', () => {
  it('tracks expiry dates, runs 30/7/1d reminders with deduplication and opt-out respect, and auto-cancels on customer update', async () => {
    // Set insuranceExpiry to 2027-01-10 and pucExpiry to 2027-01-04
    const updateRes = await request(app)
      .put(`/api/vehicles/${vehicleId}/documents`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        insuranceExpiry: '2027-01-10',
        pucExpiry: '2027-01-04',
        serviceDueDate: '2027-02-01',
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.insuranceExpiry).toBe('2027-01-10');

    // Check expiring list as of 2027-01-03 (PUC is 1 day away, Insurance is 7 days away)
    const expRes = await request(app)
      .get('/api/vehicles/expiring?withinDays=30&asOfDate=2027-01-03')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(expRes.status).toBe(200);
    expect(expRes.body.data.length).toBeGreaterThanOrEqual(2);

    // Run reminder job on 2027-01-03 -> sends 7-day insurance and 1-day PUC reminders
    const run1 = await request(app)
      .post('/api/vehicles/doc-reminders/run')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ asOfDate: '2027-01-03' });
    expect(run1.status).toBe(200);
    expect(run1.body.data.sent).toBe(2);

    // Run again on same date -> deduplicated
    const run2 = await request(app)
      .post('/api/vehicles/doc-reminders/run')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ asOfDate: '2027-01-03' });
    expect(run2.status).toBe(200);
    expect(run2.body.data.sent).toBe(0);
    expect(run2.body.data.deduplicated).toBe(2);

    // Customer updates PUC expiry via public status page -> auto-cancels old PUC reminders
    const custUpdate = await request(app)
      .put(`/api/public/status/${statusToken}/documents`)
      .send({ pucExpiry: '2028-01-04' });
    expect(custUpdate.status).toBe(200);
    expect(custUpdate.body.data.pucExpiry).toBe('2028-01-04');

    const db = getDb();
    const pucReminders = await db
      .select()
      .from(docExpiryReminders)
      .where(eq(docExpiryReminders.vehicleId, vehicleId));
    const pucRow = pucReminders.find((r) => r.docType === 'puc');
    expect(pucRow?.status).toBe('cancelled');

    // Opt-out customer and test 30-day window (2027-01-02 -> serviceDueDate 2027-02-01 is 30d)
    const [veh] = await db.select().from(vehicles).where(eq(vehicles.id, vehicleId)).limit(1);
    await db
      .update(customerConsents)
      .set({ marketingWhatsapp: false, marketingOptOutAt: new Date() })
      .where(eq(customerConsents.customerId, veh!.customerId));

    const runOptOut = await request(app)
      .post('/api/vehicles/doc-reminders/run')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ asOfDate: '2027-01-02' });
    expect(runOptOut.status).toBe(200);
    expect(runOptOut.body.data.sent).toBe(0);
    expect(runOptOut.body.data.skippedOptOut).toBeGreaterThanOrEqual(1);
  });
});
