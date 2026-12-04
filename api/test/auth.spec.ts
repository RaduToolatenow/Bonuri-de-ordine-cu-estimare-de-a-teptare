import request from 'supertest';
import { Role } from '../src/generated/prisma/enums';
import { clearDatabase, createTestApp, createUser, TEST_PASSWORD, TestApp } from './helpers';

const OPERATOR = 'operator@test.example';
const BAD_CREDENTIALS = 'Email sau parolă greșite.';

describe('authentication', () => {
  let ctx: TestApp;
  const http = () => ctx.app.getHttpServer();

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await clearDatabase(ctx.prisma);
    await createUser(ctx.prisma, OPERATOR, Role.OPERATOR);
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('logs in with an HttpOnly cookie, and me returns the user without the hash', async () => {
    const agent = request.agent(http());
    const login = await agent.post('/api/auth/login').send({ email: OPERATOR, password: TEST_PASSWORD });

    expect(login.status).toBe(200);
    const cookie = String(login.headers['set-cookie']);
    expect(cookie).toContain('sid=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({ email: OPERATOR, role: 'OPERATOR' });
    expect(me.body).not.toHaveProperty('passwordHash');
  });

  it('answers a wrong password and an unknown email with the same 401 message', async () => {
    const wrong = await request(http()).post('/api/auth/login').send({ email: OPERATOR, password: 'gresita-dar-lunga' });
    const unknown = await request(http()).post('/api/auth/login').send({ email: 'nimeni@test.example', password: TEST_PASSWORD });

    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.message).toBe(BAD_CREDENTIALS);
    expect(unknown.body.message).toBe(BAD_CREDENTIALS);
  });

  it('blocks the sixth attempt after 5 failures with 429, even with the right password (D-006)', async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await request(http()).post('/api/auth/login').send({ email: OPERATOR, password: 'gresita-dar-lunga' }).expect(401);
    }

    const blocked = await request(http()).post('/api/auth/login').send({ email: OPERATOR, password: TEST_PASSWORD });

    expect(blocked.status).toBe(429);
  });

  it('answers a malformed login body with 400, not 500', async () => {
    const res = await request(http()).post('/api/auth/login').send({ email: 'nu-e-email', role: 'ADMIN' });

    expect(res.status).toBe(400);
  });

  it('logs out and forgets the session', async () => {
    const agent = request.agent(http());
    await agent.post('/api/auth/login').send({ email: OPERATOR, password: TEST_PASSWORD }).expect(200);

    await agent.post('/api/auth/logout').expect(204);

    await agent.get('/api/auth/me').expect(401);
  });
});
