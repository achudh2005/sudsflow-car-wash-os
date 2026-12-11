import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { closeDb, createDbConnection, getDb, setDbForTesting } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { seedDatabase } from '../db/seed.js';
import { serviceOrders, servicePackages, vehicles } from '../db/schema/index.js';
import { eq } from 'drizzle-orm';

const app = createApp();
let ownerToken = '';
let staffToken = '';
let branchId = '';
let vehicleId = '';
let packageId = '';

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
  const [veh] = await db
    .select()
    .from(vehicles)
    .where(eq(vehicles.branchId, branchId))
    .limit(1);
  vehicleId = veh!.id;

  const [pkg] = await db
    .select()
    .from(servicePackages)
    .where(eq(servicePackages.branchId, branchId))
    .limit(1);
  packageId = pkg!.id;
});

afterAll(async () => {
  await closeDb();
});

describe('Feature 11: Car Care Profile & My Garage', () => {
  it('blocks washing_started until critical care instructions are acknowledged and supports My Garage rebooking', async () => {
    // 1. Set critical Care Profile on vehicle
    const careRes = await request(app)
      .put(`/api/vehicles/${vehicleId}/care-profile`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        paintType: 'matte',
        restrictions: ['no_wax', 'no_tyre_shine'],
        standingInstructions: 'Matte PPF — never apply wax or high-gloss polish',
        isCritical: true,
        preferredPackageId: packageId,
      });
    expect(careRes.status).toBe(200);
    expect(careRes.body.data.isCritical).toBe(true);

    // 2. Create a fresh order for this vehicle
    const db = getDb();
    const [veh] = await db.select().from(vehicles).where(eq(vehicles.id, vehicleId)).limit(1);
    const [cust] = await db
      .select()
      .from(serviceOrders)
      .where(eq(serviceOrders.vehicleId, vehicleId))
      .limit(1);

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        plateNumber: veh!.plateFormatted,
        customerName: 'Test Owner',
        customerPhone: '9847000001',
        brand: veh!.brand,
        model: veh!.model,
        category: veh!.category,
        packageId,
      });
    expect(orderRes.status).toBe(201);
    const orderId = (orderRes.body.data.order?.id ?? orderRes.body.data.id) as string;
    const statusToken = (orderRes.body.data.order?.statusToken ??
      orderRes.body.data.statusToken) as string;

    // 3. Attempting WASHING_STARTED without acknowledgement is blocked (400)
    const blockedRes = await request(app)
      .put(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'washing_started' });
    expect(blockedRes.status).toBe(400);

    // 4. Staff acknowledges care profile
    const ackRes = await request(app)
      .post(`/api/orders/${orderId}/acknowledge-care`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(ackRes.status).toBe(201);

    // 5. Now WASHING_STARTED succeeds
    const startRes = await request(app)
      .put(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'washing_started' });
    expect(startRes.status).toBe(200);
    expect(startRes.body.data.status).toBe('washing_started');

    // 6. My Garage public status page works for customer and supports Rebook
    const garageRes = await request(app).get(`/api/public/status/${statusToken}/garage`);
    expect(garageRes.status).toBe(200);
    expect(garageRes.body.data.vehicles.length).toBeGreaterThanOrEqual(1);

    const rebookRes = await request(app).post(
      `/api/public/status/${statusToken}/garage/${vehicleId}/rebook`,
    );
    expect(rebookRes.status).toBe(201);
    expect(rebookRes.body.data.packageId).toBe(packageId);
    expect(cust).toBeTruthy();
  });
});
