import request from 'supertest';
import { createTestApp, TestApp } from './helpers';

describe('health', () => {
  let ctx: TestApp;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('answers 200 and says the database is reachable', async () => {
    const res = await request(ctx.app.getHttpServer()).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', database: 'ok' });
  });
});
