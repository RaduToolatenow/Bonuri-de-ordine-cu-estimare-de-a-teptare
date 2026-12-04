import request from 'supertest';
import { Role } from '../src/generated/prisma/enums';
import { clearDatabase, createTestApp, signedIn, TestApp } from './helpers';

describe('GET /api/users (roles checked on the server)', () => {
  let ctx: TestApp;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await clearDatabase(ctx.prisma);
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('answers 401 without a session', async () => {
    await request(ctx.app.getHttpServer()).get('/api/users').expect(401);
  });

  it('answers 403 to every role except ADMIN', async () => {
    for (const role of [Role.CLIENT, Role.OPERATOR, Role.SUPERVISOR]) {
      const { agent } = await signedIn(ctx, `${role.toLowerCase()}@test.example`, role);
      await agent.get('/api/users').expect(403);
    }
  });

  it('lists the accounts to an ADMIN, without password hashes', async () => {
    const { agent } = await signedIn(ctx, 'admin@test.example', Role.ADMIN);

    const res = await agent.get('/api/users').expect(200);

    expect(res.body).toEqual([expect.objectContaining({ email: 'admin@test.example', role: 'ADMIN' })]);
    expect(res.body[0]).not.toHaveProperty('passwordHash');
  });
});
