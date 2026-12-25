import request from 'supertest';
import { Role } from '../src/generated/prisma/enums';
import { clearDatabase, createTestApp, signedIn, TestApp } from './helpers';

const ROUTE = '/api/reports';

describe('GET /api/reports (R-09, D-029)', () => {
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

  const supervisor = async () => (await signedIn(ctx, 'supervisor@test.example', Role.SUPERVISOR)).agent;

  it('is for a supervisor and an admin: 401 without a session, 403 to an operator and a client', async () => {
    const as = async (role: Role) => (await signedIn(ctx, `${role.toLowerCase()}@test.example`, role)).agent.get(`${ROUTE}?from=2027-01-08&to=2027-01-08`);

    await request(ctx.app.getHttpServer()).get(`${ROUTE}?from=2027-01-08&to=2027-01-08`).expect(401);
    expect((await as(Role.OPERATOR)).status).toBe(403);
    expect((await as(Role.CLIENT)).status).toBe(403);
    expect((await as(Role.SUPERVISOR)).status).toBe(200);
    expect((await as(Role.ADMIN)).status).toBe(200);
  });

  it('reports the days asked for, both ends included, by service letter and counter name', async () => {
    const service = (letter: string) => ctx.prisma.service.create({ data: { letter, name: `Serviciul ${letter}`, initialDurationSec: 180 } });
    const b = await service('B');
    const a = await service('A');
    const desk = await ctx.prisma.counter.create({ data: { name: 'Ghișeul 1' } });
    // The clock times are Bucharest ones, UTC+2 in January.
    const take = (serviceId: string, number: number, day: string, time: string, data: object = {}) =>
      ctx.prisma.ticket.create({
        data: { serviceId, issuingServiceId: serviceId, serviceDay: new Date(day), number, createdAt: `${day}T${time}:00+02:00`, ...data },
      });
    const done = await take(a.id, 1, '2027-01-05', '09:00', {
      status: 'DONE',
      counterId: desk.id,
      startedAt: '2027-01-05T09:13:00+02:00',
      finishedAt: '2027-01-05T09:18:00+02:00',
    });
    await ctx.prisma.ticketEvent.create({
      data: { ticketId: done.id, kind: 'CALLED', serviceId: a.id, counterId: desk.id, at: '2027-01-05T09:12:00+02:00' },
    });
    await take(b.id, 1, '2027-01-04', '10:30', { status: 'ABSENT' });
    await take(b.id, 1, '2027-01-03', '10:00');
    await take(b.id, 1, '2027-01-06', '10:00');

    const { body } = await (await supervisor()).get(`${ROUTE}?from=2027-01-04&to=2027-01-05`).expect(200);

    expect(body).toEqual({
      from: '2027-01-04',
      to: '2027-01-05',
      totals: { taken: 2, absent: 1, neverCalled: 0 },
      peakHours: [9, 10],
      services: [
        { id: a.id, letter: 'A', name: 'Serviciul A', taken: 1, meanWaitMin: 12, meanServiceMin: 5, absent: 0, neverCalled: 0 },
        { id: b.id, letter: 'B', name: 'Serviciul B', taken: 1, meanWaitMin: null, meanServiceMin: null, absent: 1, neverCalled: 0 },
      ],
      counters: [{ id: desk.id, name: 'Ghișeul 1', called: 1, meanWaitMin: 12, meanServiceMin: 5 }],
      hours: [
        { hour: 9, taken: 1, meanWaitMin: 12, meanServiceMin: 5 },
        { hour: 10, taken: 1, meanWaitMin: null, meanServiceMin: null },
      ],
    });
  });

  it('counts a call and a service made through the console, but not a recall as a second call', async () => {
    const a = await ctx.prisma.service.create({ data: { letter: 'A', name: 'Serviciul A', initialDurationSec: 180 } });
    const desk = await ctx.prisma.counter.create({ data: { name: 'Ghișeul 1', services: { create: { serviceId: a.id } } } });
    const agent = await supervisor();
    await agent.put('/api/console/counter').send({ counterId: desk.id }).expect(200);
    await request(ctx.app.getHttpServer()).post('/api/tickets').send({ serviceId: a.id }).expect(201);
    for (const action of ['call', 'recall', 'start', 'finish']) await agent.post(`/api/console/${action}`).expect(200);
    const { serviceDay } = await ctx.prisma.ticket.findFirstOrThrow();
    const today = serviceDay.toISOString().slice(0, 10);

    const { body } = await agent.get(`${ROUTE}?from=${today}&to=${today}`).expect(200);

    expect(body.counters).toEqual([{ id: desk.id, name: 'Ghișeul 1', called: 1, meanWaitMin: 0, meanServiceMin: 0 }]);
  });

  it('refuses a bad day, a period that ends before it starts, and one longer than 92 days', async () => {
    const agent = await supervisor();
    const refusal = async (from: string, to: string) => [(await agent.get(`${ROUTE}?from=${from}&to=${to}`).expect(400)).body.message].flat();

    expect(await refusal('', '2027-01-08')).toContain('Alege prima zi.');
    expect(await refusal('2027-01-08', '2027-02-30')).toContain('Alege ultima zi.');
    expect(await refusal('2027-01-09', '2027-01-08')).toEqual(['Prima zi trebuie să fie înaintea ultimei zile sau aceeași.']);
    expect(await refusal('2026-10-08', '2027-01-08')).toEqual(['Alege cel mult 92 de zile.']);
    await agent.get(`${ROUTE}?from=2026-10-09&to=2027-01-08`).expect(200);
  });
});
