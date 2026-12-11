import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { closeDb, createDbConnection, setDbForTesting } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { seedDatabase } from '../db/seed.js';

const app = createApp();
let staffToken = '';

beforeAll(async () => {
  const testDb = createDbConnection('memory://');
  setDbForTesting(testDb);
  await runMigrations(testDb);
  await seedDatabase(testDb);

  const staffRes = await request(app)
    .post('/api/auth/login')
    .send({ identifier: 'staff1@sudsflow.in', password: 'Staff@1234' });
  staffToken = staffRes.body.data.accessToken;
});

afterAll(async () => {
  await closeDb();
});

describe('Feature 13: Virtual Queue with Live Position', () => {
  it('generates ordered unique tokens, hides PII on TV board, supports no-show/rejoin, and converts to order', async () => {
    // 1. Two sequential joins
    const j1 = await request(app)
      .post('/api/public/queue/join')
      .send({ plateNumber: 'KL 05 AB 1111', phone: '9847000011' });
    expect(j1.status).toBe(201);
    expect(j1.body.data.tokenNumber).toBe('Q-001');
    expect(j1.body.data.position).toBe(1);

    const j2 = await request(app)
      .post('/api/public/queue/join')
      .send({ plateNumber: 'KL 05 AB 2222', phone: '9847000022' });
    expect(j2.status).toBe(201);
    expect(j2.body.data.tokenNumber).toBe('Q-002');
    expect(j2.body.data.position).toBe(2);

    // 2. TV board exposes only maskedPlate and tokenNumber, never phone
    const board = await request(app).get('/api/public/queue/board');
    expect(board.status).toBe(200);
    expect(JSON.stringify(board.body.data)).not.toContain('9847000011');
    expect(board.body.data[0].maskedPlate).toContain('**');

    // 3. Staff calls next -> Q-001 becomes called
    const call1 = await request(app)
      .post('/api/orders/queue/call-next')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ bayNumber: 'Bay 2' });
    expect(call1.status).toBe(200);
    expect(call1.body.data.tokenNumber).toBe('Q-001');
    expect(call1.body.data.bayNumber).toBe('Bay 2');

    // 4. Mark Q-001 no-show, then rejoin
    const tokenId1 = j1.body.data.id as string;
    const noShow = await request(app)
      .post(`/api/orders/queue/${tokenId1}/action`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ action: 'no_show', reason: 'Did not arrive in 5m' });
    expect(noShow.status).toBe(200);
    expect(noShow.body.data.status).toBe('no_show');

    const rejoin = await request(app)
      .post(`/api/orders/queue/${tokenId1}/action`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ action: 'rejoin', reason: 'Customer arrived' });
    expect(rejoin.status).toBe(200);
    expect(rejoin.body.data.status).toBe('waiting');

    // 5. Convert Q-002 to a real service order
    const tokenId2 = j2.body.data.id as string;
    const convert = await request(app)
      .post(`/api/orders/queue/${tokenId2}/convert`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({});
    expect(convert.status).toBe(201);
    expect(convert.body.data.order.id).toBeTruthy();
    expect(convert.body.data.token.status).toBe('converted');
  });
});
