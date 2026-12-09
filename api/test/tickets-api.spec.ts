import request from 'supertest';
import { serviceDay } from '../src/queue/domain/service-day';
import { clearDatabase, createTestApp, TestApp } from './helpers';

describe('taking a ticket (R-02, D-012)', () => {
  let ctx: TestApp;
  const http = () => ctx.app.getHttpServer();

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await clearDatabase(ctx.prisma);
  });

  afterAll(async () => {
    await ctx.close();
  });

  const service = (letter = 'A', active = true) =>
    ctx.prisma.service.create({ data: { letter, name: `Serviciul ${letter}`, initialDurationSec: 180, active } });

  it('numbers tickets per service: A001, A002, and B001 for another service', async () => {
    const a = await service('A');
    const b = await service('B');

    const first = await request(http()).post('/api/tickets').send({ serviceId: a.id }).expect(201);
    const second = await request(http()).post('/api/tickets').send({ serviceId: a.id }).expect(201);
    const other = await request(http()).post('/api/tickets').send({ serviceId: b.id }).expect(201);

    expect([first.body.code, second.body.code, other.body.code]).toEqual(['A001', 'A002', 'B001']);
    expect(first.body.publicToken).toEqual(expect.any(String));
    expect(await ctx.prisma.ticketEvent.count({ where: { kind: 'CREATED' } })).toBe(3);
  });

  it('restarts the numbering on a new service day', async () => {
    const a = await service('A');
    await ctx.prisma.ticket.create({ data: { serviceId: a.id, issuingServiceId: a.id, serviceDay: new Date('2026-01-01'), number: 57 } });

    const today = await request(http()).post('/api/tickets').send({ serviceId: a.id }).expect(201);

    expect(today.body.code).toBe('A001');
  });

  it('numbers by the issuing service, so a ticket transferred into B leaves B its own numbers (D-016)', async () => {
    const a = await service('A');
    const b = await service('B');
    const today = new Date(`${serviceDay(new Date())}T00:00:00Z`);
    await ctx.prisma.ticket.create({ data: { serviceId: b.id, issuingServiceId: a.id, serviceDay: today, number: 1 } });

    const taken = await request(http()).post('/api/tickets').send({ serviceId: b.id }).expect(201);

    expect(taken.body.code).toBe('B001');
  });

  it('gives 10 tickets taken at the same moment 10 different numbers', async () => {
    const a = await service('A');

    const answers = await Promise.all(
      Array.from({ length: 10 }, () => request(http()).post('/api/tickets').send({ serviceId: a.id })),
    );

    expect(answers.map((answer) => answer.status)).toEqual(Array(10).fill(201));
    expect(new Set(answers.map((answer) => answer.body.code)).size).toBe(10);
  });

  it('shows a ticket by its token, with the number of people ahead', async () => {
    const a = await service('A');
    await request(http()).post('/api/tickets').send({ serviceId: a.id });
    await request(http()).post('/api/tickets').send({ serviceId: a.id });
    const third = await request(http()).post('/api/tickets').send({ serviceId: a.id });

    const shown = await request(http()).get(`/api/tickets/${third.body.publicToken}`).expect(200);

    expect(shown.body).toMatchObject({ code: 'A003', serviceName: 'Serviciul A', status: 'WAITING', ahead: 2 });
    expect(shown.body).not.toHaveProperty('id');
  });

  it('answers 404 to an unknown token and 400 to one that is not a token', async () => {
    await request(http()).get('/api/tickets/00000000-0000-4000-8000-000000000000').expect(404);
    await request(http()).get('/api/tickets/nu-e-token').expect(400);
  });

  it('refuses an inactive or unknown service with 400', async () => {
    const closed = await service('C', false);

    await request(http()).post('/api/tickets').send({ serviceId: closed.id }).expect(400);
    await request(http()).post('/api/tickets').send({ serviceId: '00000000-0000-4000-8000-000000000000' }).expect(400);
    await request(http()).post('/api/tickets').send({ serviceId: 'x' }).expect(400);
  });

  it('limits tickets per IP with 429 after the limit the admin set (D-012)', async () => {
    const a = await service('A');
    await ctx.prisma.setting.create({ data: { key: 'ticketRateLimit', value: { max: 3, windowMinutes: 10 } } });

    for (let i = 0; i < 3; i += 1) {
      await request(http()).post('/api/tickets').send({ serviceId: a.id }).expect(201);
    }
    const blocked = await request(http()).post('/api/tickets').send({ serviceId: a.id });

    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toMatch(/Prea multe bonuri/);
  });
  it('tells the kiosk, without an account, after how many seconds to go back to the services (D-018)', async () => {
    const shownDefault = await request(http()).get('/api/kiosk').expect(200);
    expect(shownDefault.body).toEqual({ resetAfterSec: 20 });

    await ctx.prisma.setting.create({ data: { key: 'kioskResetSec', value: { seconds: 45 } } });

    const shown = await request(http()).get('/api/kiosk').expect(200);
    expect(shown.body).toEqual({ resetAfterSec: 45 });
  });
});
