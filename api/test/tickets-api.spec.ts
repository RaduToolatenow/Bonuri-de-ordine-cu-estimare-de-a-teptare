import request from 'supertest';
import { serviceDay } from '../src/queue/domain/service-day';
import { CLIENT_IP_FROM_CLOUDFLARE } from '../src/client-ip';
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

  const counter = (serviceId: string, active = true) =>
    ctx.prisma.counter.create({ data: { name: `Ghișeul ${active ? 'deschis' : 'închis'}`, active, services: { create: [{ serviceId }] } } });

  /** A served ticket of an old service day, `minutes` long, finished `daysAgo` days ago. */
  const served = (serviceId: string, counterId: string, number: number, minutes: number, daysAgo: number) => {
    const finishedAt = new Date(Date.now() - daysAgo * 24 * 60 * 60_000);
    const startedAt = new Date(finishedAt.getTime() - minutes * 60_000);
    return ctx.prisma.ticket.create({
      data: { serviceId, issuingServiceId: serviceId, serviceDay: new Date('2026-01-01'), number, status: 'DONE', counterId, startedAt, finishedAt },
    });
  };

  const takeTwo = async (serviceId: string) => {
    await request(http()).post('/api/tickets').send({ serviceId });
    const second = await request(http()).post('/api/tickets').send({ serviceId });
    return request(http()).get(`/api/tickets/${second.body.publicToken}`).expect(200);
  };

  it('estimates the wait from the initial duration ± 50% before any service time is measured (D-021)', async () => {
    const a = await ctx.prisma.service.create({ data: { letter: 'A', name: 'Serviciul A', initialDurationSec: 600 } });
    await counter(a.id);

    const shown = await takeTwo(a.id);

    expect(shown.body).toMatchObject({ ahead: 1, estimate: { lowMin: 5, highMin: 15 } });
  });

  it('estimates from the service times of the last 14 days and ignores older ones (D-021)', async () => {
    const a = await service('A');
    const open = await counter(a.id);
    for (let number = 1; number <= 10; number += 1) {
      await served(a.id, open.id, number, 4, 1);
      await served(a.id, open.id, 100 + number, 20, 20);
    }

    const shown = await takeTwo(a.id);

    expect(shown.body.estimate).toEqual({ lowMin: 4, highMin: 4 });
  });

  it('gives no estimate when no open counter serves the service (D-021)', async () => {
    const a = await service('A');
    await counter(a.id, false);

    const shown = await takeTwo(a.id);

    expect(shown.body).toMatchObject({ ahead: 1, estimate: null });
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

  it('never takes more tickets than the limit when requests arrive at once (D-023)', async () => {
    const a = await service('A');
    await ctx.prisma.setting.create({ data: { key: 'ticketRateLimit', value: { max: 3, windowMinutes: 10 } } });

    const answers = await Promise.all(Array.from({ length: 12 }, () => request(http()).post('/api/tickets').send({ serviceId: a.id })));

    expect(answers.filter((answer) => answer.status === 201)).toHaveLength(3);
    expect(answers.filter((answer) => answer.status === 429)).toHaveLength(9);
    expect(await ctx.prisma.ticketRequest.count()).toBe(3);
  });

  it('counts tickets by the address Cloudflare names, whatever X-Forwarded-For says (D-019)', async () => {
    const a = await service('A');
    await ctx.prisma.setting.create({ data: { key: 'ticketRateLimit', value: { max: 2, windowMinutes: 10 } } });
    ctx.app.set(CLIENT_IP_FROM_CLOUDFLARE, true);
    try {
      const take = (forwardedFor: string, client = '203.0.113.9') =>
        request(http()).post('/api/tickets').set('CF-Connecting-IP', client).set('X-Forwarded-For', forwardedFor).send({ serviceId: a.id });
      await take('198.51.100.1').expect(201);
      await take('198.51.100.2').expect(201);

      await take('198.51.100.3').expect(429);
      await take('198.51.100.4', '203.0.113.10').expect(201);
      expect(await ctx.prisma.ticketRequest.findMany({ select: { ip: true }, orderBy: { createdAt: 'asc' } })).toEqual([
        { ip: '203.0.113.9' },
        { ip: '203.0.113.9' },
        { ip: '203.0.113.10' },
      ]);
    } finally {
      ctx.app.set(CLIENT_IP_FROM_CLOUDFLARE, false);
    }
  });

  it('tells the kiosk, without an account, after how many seconds to go back to the services (D-018)', async () => {
    const shownDefault = await request(http()).get('/api/kiosk').expect(200);
    expect(shownDefault.body).toEqual({ resetAfterSec: 20 });

    await ctx.prisma.setting.create({ data: { key: 'kioskResetSec', value: { seconds: 45 } } });

    const shown = await request(http()).get('/api/kiosk').expect(200);
    expect(shown.body).toEqual({ resetAfterSec: 45 });
  });
});
