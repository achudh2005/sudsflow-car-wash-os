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

describe('Feature 17: Opening & Closing Checklists with Photo Proof', () => {
  it('enforces photo proof on required/problem items and lets owner review submissions', async () => {
    const tplRes = await request(app)
      .post('/api/attendance/checklists/templates')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        shiftType: 'opening',
        title: 'Morning Bay Opening',
        dueTime: '08:30',
        items: [
          { id: 'tank', label: 'Water Tank Level', photoRequired: true },
          { id: 'pump', label: 'Pressure Pump Check', photoRequired: false },
        ],
      });
    expect(tplRes.status).toBe(201);
    const tplId = tplRes.body.data.id as string;

    // Missing photo on photoRequired item -> rejected (400)
    const missingPhoto = await request(app)
      .post('/api/attendance/checklists/submit')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        templateId: tplId,
        results: [
          { itemId: 'tank', label: 'Water Tank Level', status: 'ok' },
          { itemId: 'pump', label: 'Pressure Pump Check', status: 'ok' },
        ],
      });
    expect(missingPhoto.status).toBe(400);

    // Valid submission with photo proof
    const validSub = await request(app)
      .post('/api/attendance/checklists/submit')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        templateId: tplId,
        results: [
          {
            itemId: 'tank',
            label: 'Water Tank Level',
            status: 'ok',
            photoUrl: 'data:image/jpeg;base64,TANK_OK',
          },
          {
            itemId: 'pump',
            label: 'Pressure Pump Check',
            status: 'problem',
            photoUrl: 'data:image/jpeg;base64,PUMP_LEAK',
            note: 'Small drip at valve',
          },
        ],
      });
    expect(validSub.status).toBe(201);
    const subId = validSub.body.data.id as string;

    // Owner reviews submission
    const reviewRes = await request(app)
      .post(`/api/attendance/checklists/${subId}/review`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'approved', comment: 'Good catch on valve, plumber called.' });
    expect(reviewRes.status).toBe(200);
    expect(reviewRes.body.data.ownerStatus).toBe('approved');
  });
});
