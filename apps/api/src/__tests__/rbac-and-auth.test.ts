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
});

afterAll(async () => {
  await closeDb();
});

describe('Phase 1 API: Health, Public, Auth, RBAC & Audit', () => {
  it('GET /api/health returns ok with Asia/Kolkata timezone', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.timezone).toBe('Asia/Kolkata');
  });

  it('GET /api/openapi.json returns OpenAPI 3.1 spec', async () => {
    const res = await request(app).get('/api/openapi.json');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.1.0');
    expect(res.body.paths['/orders/check-in']).toBeDefined();
  });

  it('GET /api/public/studio returns live DB packages and carsWashedCount', async () => {
    const res = await request(app).get('/api/public/studio');
    expect(res.status).toBe(200);
    expect(res.body.data.packages.length).toBeGreaterThanOrEqual(4);
    expect(res.body.data.carsWashedCount).toBe(300);
  });

  it('Owner and Staff can log in and refresh tokens', async () => {
    const ownerRes = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'owner@sudsflow.in', password: 'Owner@1234' });
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.body.data.user.roleSlug).toBe('owner');
    ownerToken = ownerRes.body.data.accessToken;

    const cookies = ownerRes.headers['set-cookie'];
    expect(cookies).toBeDefined();

    const refreshRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', cookies!);
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.accessToken).toBeTruthy();

    const staffRes = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'staff1@sudsflow.in', password: 'Staff@1234' });
    expect(staffRes.status).toBe(200);
    expect(staffRes.body.data.user.roleSlug).toBe('staff');
    staffToken = staffRes.body.data.accessToken;
  });

  it('Enforces RBAC on backend: Staff receives 403 on every owner-only endpoint', async () => {
    const ownerOnlyGets = [
      '/api/employees',
      '/api/financial/reports',
      '/api/salaries',
      '/api/audit',
      '/api/settings',
    ];

    for (const path of ownerOnlyGets) {
      const res = await request(app)
        .get(path)
        .set('Authorization', `Bearer ${staffToken}`);
      expect(res.status, `Expected 403 on GET ${path}`).toBe(403);
      expect(res.body.error.code).toBe('ERR_FORBIDDEN');
    }

    const createEmpRes = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        fullName: 'Unauthorized Staff',
        phone: '+919876543219',
        joiningDate: '2026-12-01',
      });
    expect(createEmpRes.status).toBe(403);

    const updateSettingsRes = await request(app)
      .put('/api/settings')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ businessName: 'Hacked Studio' });
    expect(updateSettingsRes.status).toBe(403);

    const totpRes = await request(app)
      .post('/api/auth/2fa/setup')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(totpRes.status).toBe(403);
  });

  it('Owner can create employee, view audit logs, and update business settings', async () => {
    const createRes = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        fullName: 'Kiran Das',
        phone: '9847998877',
        email: 'kiran@sudsflow.in',
        designation: 'Detailer',
        roleSlug: 'staff',
        baseSalaryPaise: 1800000,
        joiningDate: '2026-12-01',
        temporaryPassword: 'TempPass@123',
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.phone).toBe('+919847998877');
    expect(createRes.body.data.mustChangePassword).toBe(true);

    const auditRes = await request(app)
      .get('/api/audit')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(auditRes.status).toBe(200);
    const actions = auditRes.body.data.map((l: { action: string }) => l.action);
    expect(actions).toContain('AUTH_LOGIN');
    expect(actions).toContain('EMPLOYEE_CREATED');

    const settingsRes = await request(app)
      .put('/api/settings')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ tagline: 'Kerala’s cleanest studio finish.' });
    expect(settingsRes.status).toBe(200);
    expect(settingsRes.body.data.tagline).toBe('Kerala’s cleanest studio finish.');

    const staffReadFeatures = await request(app)
      .get('/api/settings/features')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffReadFeatures.status).toBe(200);
    expect(staffReadFeatures.body.data.plateScanner).toBe(true);

    const staffWriteFeatures = await request(app)
      .put('/api/settings/features')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ plateScanner: false });
    expect(staffWriteFeatures.status).toBe(403);

    const ownerWriteFeatures = await request(app)
      .put('/api/settings/features')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ plateScanner: false, upiPaymentLinks: true });
    expect(ownerWriteFeatures.status).toBe(200);
    expect(ownerWriteFeatures.body.data.plateScanner).toBe(false);
    expect(ownerWriteFeatures.body.data.upiPaymentLinks).toBe(true);
  });
});
