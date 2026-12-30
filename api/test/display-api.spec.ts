import request from 'supertest';
import { Role } from '../src/generated/prisma/enums';
import { serviceDay } from '../src/queue/domain/service-day';
import { clearDatabase, createTestApp, signedIn, TestApp } from './helpers';

const today = () => new Date(`${serviceDay(new Date())}T00:00:00Z`);

describe('GET /api/display: what the room display shows (R-03)', () => {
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

  const service = (letter: string, active = true) =>
    ctx.prisma.service.create({ data: { letter, name: `Serviciul ${letter}`, initialDurationSec: 180, active } });

  const counter = (name: string, active = true) => ctx.prisma.counter.create({ data: { name, active } });

  /** A ticket of today, issued by `issuingServiceId`, taken `minutesAgo` minutes ago. */
  const ticket = (
    serviceId: string,
    number: number,
    minutesAgo: number,
    extra: { status?: 'WAITING' | 'CALLED' | 'SERVING' | 'DONE'; counterId?: string; issuingServiceId?: string; calledAt?: Date } = {},
  ) =>
    ctx.prisma.ticket.create({
      data: {
        serviceId,
        issuingServiceId: extra.issuingServiceId ?? serviceId,
        serviceDay: today(),
        number,
        createdAt: new Date(Date.now() - minutesAgo * 60_000),
        status: extra.status ?? 'WAITING',
        counterId: extra.counterId,
        calledAt: extra.calledAt,
      },
    });

  it('needs no account and lists only the open counters, each with its called or serving ticket', async () => {
    const a = await service('A');
    const one = await counter('Ghișeul 1');
    const two = await counter('Ghișeul 2');
    await counter('Ghișeul 3', false);
    const calledAt = new Date(Date.now() - 60_000);
    await ticket(a.id, 1, 10, { status: 'SERVING', counterId: one.id, calledAt });
    await ticket(a.id, 2, 9, { status: 'DONE', counterId: two.id });

    const { body } = await request(http()).get('/api/display').expect(200);

    expect(body.counters).toEqual([
      { name: 'Ghișeul 1', ticket: { code: 'A001', status: 'SERVING', calledAt: calledAt.toISOString() } },
      { name: 'Ghișeul 2', ticket: null },
    ]);
  });

  it('gives each active service its next 3 waiting codes in arrival order', async () => {
    const a = await service('A');
    await service('B');
    await service('C', false);
    await ticket(a.id, 1, 5);
    await ticket(a.id, 2, 8);
    await ticket(a.id, 3, 2);
    await ticket(a.id, 4, 1);
    await ticket(a.id, 5, 9, { status: 'DONE' });

    const { body } = await request(http()).get('/api/display').expect(200);

    expect(body.services).toEqual([
      { letter: 'A', name: 'Serviciul A', next: ['A002', 'A001', 'A003'] },
      { letter: 'B', name: 'Serviciul B', next: [] },
    ]);
  });

  it('lines a transferred ticket up by its arrival time, with its own code (D-016)', async () => {
    const a = await service('A');
    const b = await service('B');
    await ticket(b.id, 1, 3);
    await ticket(b.id, 47, 6, { issuingServiceId: a.id });

    const { body } = await request(http()).get('/api/display').expect(200);

    expect(body.services[1]).toEqual({ letter: 'B', name: 'Serviciul B', next: ['A047', 'B001'] });
  });

  it('counts everyone waiting today for each active service, past the 3 codes it lists (DS-013)', async () => {
    const a = await service('A');
    const b = await service('B');
    await service('C');
    const closed = await service('D', false);
    for (let number = 1; number <= 5; number++) await ticket(a.id, number, 10 - number);
    await ticket(a.id, 6, 1, { status: 'DONE' });
    await ticket(b.id, 47, 6, { issuingServiceId: a.id });
    await ticket(closed.id, 1, 2);
    const old = await ticket(a.id, 7, 24 * 60);
    await ctx.prisma.ticket.update({ where: { id: old.id }, data: { serviceDay: new Date(today().getTime() - 24 * 60 * 60_000) } });

    const { body } = await request(http()).get('/api/display').expect(200);

    expect(body.waiting).toEqual({ A: 5, B: 1, C: 0 });
  });

  it('moves lastCallAt on a call and on a recall, not when the ticket is started or finished (D-030)', async () => {
    const a = await service('A');
    const one = await counter('Ghișeul 1');
    await ctx.prisma.counterService.create({ data: { counterId: one.id, serviceId: a.id } });
    await ticket(a.id, 1, 5);
    const { agent } = await signedIn(ctx, 'operator@test.example', Role.OPERATOR);
    await agent.put('/api/console/counter').send({ counterId: one.id }).expect(200);
    const lastCallAt = async () => (await request(http()).get('/api/display').expect(200)).body.lastCallAt;

    expect(await lastCallAt()).toBeNull();
    await agent.post('/api/console/call').expect(200);
    const called = await lastCallAt();
    expect(Date.parse(called)).not.toBeNaN();
    await agent.post('/api/console/recall').expect(200);
    const recalled = await lastCallAt();
    expect(Date.parse(recalled)).toBeGreaterThan(Date.parse(called));
    await agent.post('/api/console/start').expect(200);
    await agent.post('/api/console/finish').expect(200);
    expect(await lastCallAt()).toBe(recalled);
  });

  it('leaves the calls of earlier days out of lastCallAt (D-030)', async () => {
    const a = await service('A');
    const old = await ticket(a.id, 1, 24 * 60, { status: 'DONE' });
    const yesterday = new Date(today().getTime() - 24 * 60 * 60_000);
    await ctx.prisma.ticket.update({ where: { id: old.id }, data: { serviceDay: yesterday } });
    await ctx.prisma.ticketEvent.create({ data: { ticketId: old.id, kind: 'CALLED', serviceId: a.id, at: yesterday } });

    const { body } = await request(http()).get('/api/display').expect(200);

    expect(body.lastCallAt).toBeNull();
  });

  it('carries nothing about the people behind the tickets', async () => {
    const a = await service('A');
    const one = await counter('Ghișeul 1');
    await ticket(a.id, 1, 3, { status: 'CALLED', counterId: one.id, calledAt: new Date() });

    const { body } = await request(http()).get('/api/display').expect(200);

    expect(Object.keys(body.counters[0].ticket).sort()).toEqual(['calledAt', 'code', 'status']);
    expect(JSON.stringify(body)).not.toMatch(/"(publicToken|clientUserId|actorUserId|email|ip)"/);
  });
});
