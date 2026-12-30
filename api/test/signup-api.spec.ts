import request from 'supertest';
import { clearDatabase, createTestApp, TestApp } from './helpers';

const BODY = { fullName: 'Client Exemplu', email: 'client@exemplu.test', password: 'o-parola-lunga' };

describe('POST /api/auth/register: a client creates an account (D-032)', () => {
  let ctx: TestApp;
  const http = () => ctx.app.getHttpServer();
  const register = (body: object) => request(http()).post('/api/auth/register').send(body);

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await clearDatabase(ctx.prisma);
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('creates a CLIENT, signed in at once, with the password stored as an argon2id hash', async () => {
    const agent = request.agent(http());

    const { body } = await agent.post('/api/auth/register').send({ ...BODY, fullName: '  Client Exemplu ', email: ' Client@Exemplu.test ' }).expect(201);

    expect(body).toEqual({ id: expect.any(String), email: BODY.email, fullName: BODY.fullName, role: 'CLIENT' });
    expect((await agent.get('/api/auth/me').expect(200)).body).toEqual(body);
    const user = await ctx.prisma.user.findUniqueOrThrow({ where: { email: BODY.email } });
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    await request(http()).post('/api/auth/login').send({ email: BODY.email, password: BODY.password }).expect(200);
  });

  it('never lets the body choose the role', async () => {
    await register({ ...BODY, role: 'ADMIN' }).expect(400);

    expect(await ctx.prisma.user.count()).toBe(0);
  });

  it.each([
    ['a bad email', { email: 'client@' }, 'Scrie o adresă de email validă.'],
    ['a short password', { password: 'scurta123' }, 'Parola are cel puțin 10 caractere.'],
    ['no name', { fullName: '   ' }, 'Scrie numele tău.'],
  ])('refuses %s with its message', async (_name, change, message) => {
    const { body } = await register({ ...BODY, ...change }).expect(400);

    expect(body.message).toContain(message);
  });

  it('refuses an email already used with 409, and leaves that account as it was', async () => {
    await register(BODY).expect(201);

    const { body } = await register({ ...BODY, password: 'alta-parola-lunga' }).expect(409);

    expect(body.message).toBe('Există deja un cont cu acest email. Intră în cont.');
    await request(http()).post('/api/auth/login').send({ email: BODY.email, password: BODY.password }).expect(200);
  });

  it('allows 10 sign-ups per IP per hour, also when they arrive at once', async () => {
    const answers = await Promise.all(Array.from({ length: 12 }, (_, i) => register({ ...BODY, email: `client${i}@exemplu.test` })));

    expect(answers.filter((answer) => answer.status === 201)).toHaveLength(10);
    const refused = answers.filter((answer) => answer.status === 429);
    expect(refused).toHaveLength(2);
    expect(refused[0].body.message).toBe('Prea multe conturi create de aici. Mai încearcă peste 60 min.');

    await ctx.prisma.signupAttempt.updateMany({ data: { createdAt: new Date(Date.now() - 61 * 60_000) } });
    await register(BODY).expect(201);
  });
});
