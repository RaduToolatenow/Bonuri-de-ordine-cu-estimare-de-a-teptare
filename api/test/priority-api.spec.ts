import request from 'supertest';
import { Role } from '../src/generated/prisma/enums';
import { serviceDay } from '../src/queue/domain/service-day';
import { clearDatabase, createTestApp, signedIn, TestApp } from './helpers';

const today = () => new Date(`${serviceDay(new Date())}T00:00:00Z`);
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);

describe('priorities and interleaving (D-026, R-06, W-01, W-02)', () => {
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

  const service = (letter: string) =>
    ctx.prisma.service.create({ data: { letter, name: `Serviciul ${letter}`, initialDurationSec: 180 } });

  const counter = (name: string, serviceIds: string[]) =>
    ctx.prisma.counter.create({ data: { name, services: { create: serviceIds.map((serviceId) => ({ serviceId })) } } });

  const category = (name: string, active = true) => ctx.prisma.priorityCategory.create({ data: { name, active } });

  /** A waiting ticket of today, taken `taken` minutes ago, with optional marks. */
  const waiting = (
    serviceId: string,
    number: number,
    taken: number,
    marks: { urgent?: boolean; priorityCategoryId?: string; appointmentId?: string } = {},
  ) =>
    ctx.prisma.ticket.create({
      data: { serviceId, issuingServiceId: serviceId, serviceDay: today(), number, createdAt: minutesAgo(taken), ...marks },
    });

  const operatorAt = async (counterId: string, email = 'operator@test.example') => {
    const { user, agent } = await signedIn(ctx, email, Role.OPERATOR);
    await agent.put('/api/console/counter').send({ counterId }).expect(200);
    return { user, agent };
  };

  /** Calls, starts and finishes each ticket in turn; answers the codes called. */
  const serveAll = async (agent: Awaited<ReturnType<typeof operatorAt>>['agent'], count: number) => {
    const codes: string[] = [];
    for (let n = 0; n < count; n++) {
      const called = await agent.post('/api/console/call').expect(200);
      codes.push(called.body.code);
      await agent.post('/api/console/start').expect(200);
      await agent.post('/api/console/finish').expect(200);
    }
    return codes;
  };

  describe('the call', () => {
    it('calls 4 priority tickets among 6 normal ones as P N N P N N P N N P, and records each lane', async () => {
      const a = await service('A');
      const desk = await counter('Ghișeul 1', [a.id]);
      const senior = await category('Persoane în vârstă');
      for (let n = 1; n <= 6; n++) await waiting(a.id, n, 60 - n);
      for (let n = 7; n <= 10; n++) await waiting(a.id, n, 20 - n, { priorityCategoryId: senior.id });
      const { agent } = await operatorAt(desk.id);

      const codes = await serveAll(agent, 10);

      expect(codes).toEqual(['A007', 'A001', 'A002', 'A008', 'A003', 'A004', 'A009', 'A005', 'A006', 'A010']);
      const lanes = await ctx.prisma.ticketEvent.findMany({ where: { kind: 'CALLED' }, orderBy: { id: 'asc' }, select: { lane: true } });
      expect(lanes.map((event) => event.lane)).toEqual(['CATEGORY', 'NORMAL', 'NORMAL', 'CATEGORY', 'NORMAL', 'NORMAL', 'CATEGORY', 'NORMAL', 'NORMAL', 'CATEGORY']);
    });

    it('keeps the quota between calls from two counters of the same service', async () => {
      const a = await service('A');
      const one = await counter('Ghișeul 1', [a.id]);
      const two = await counter('Ghișeul 2', [a.id]);
      const senior = await category('Persoane în vârstă');
      await waiting(a.id, 1, 30);
      await waiting(a.id, 2, 29);
      await waiting(a.id, 3, 10, { priorityCategoryId: senior.id });
      await waiting(a.id, 4, 9, { priorityCategoryId: senior.id });
      const first = await operatorAt(one.id, 'one@test.example');
      const second = await operatorAt(two.id, 'two@test.example');

      const calls = await Promise.all([first.agent.post('/api/console/call'), second.agent.post('/api/console/call')]);

      // One priority call, then the second counter must take a normal ticket.
      expect(calls.map((call) => call.body.code).sort()).toEqual(['A001', 'A003']);
    });

    it('calls an urgent ticket first, an on-time appointment before a category, and a late appointment as normal', async () => {
      const a = await service('A');
      const desk = await counter('Ghișeul 1', [a.id]);
      const senior = await category('Persoane în vârstă');
      const onTime = await ctx.prisma.appointment.create({ data: { serviceId: a.id, windowStart: minutesAgo(10), windowEnd: minutesAgo(-10) } });
      const late = await ctx.prisma.appointment.create({ data: { serviceId: a.id, windowStart: minutesAgo(60), windowEnd: minutesAgo(40) } });
      await waiting(a.id, 1, 50);
      await waiting(a.id, 2, 40, { appointmentId: late.id });
      await waiting(a.id, 3, 30);
      await waiting(a.id, 4, 20, { priorityCategoryId: senior.id });
      await waiting(a.id, 5, 5, { appointmentId: onTime.id });
      await waiting(a.id, 6, 1, { urgent: true });
      const { agent } = await operatorAt(desk.id);

      expect(await serveAll(agent, 6)).toEqual(['A006', 'A005', 'A001', 'A002', 'A004', 'A003']);
    });

    it('treats a ticket of an inactive category as normal', async () => {
      const a = await service('A');
      const desk = await counter('Ghișeul 1', [a.id]);
      const gone = await category('Veche', false);
      await waiting(a.id, 1, 20);
      await waiting(a.id, 2, 10, { priorityCategoryId: gone.id });
      const { agent } = await operatorAt(desk.id);

      expect(await serveAll(agent, 2)).toEqual(['A001', 'A002']);
    });

    it('follows the admin settings for the quota and the appointment tolerance', async () => {
      const a = await service('A');
      const desk = await counter('Ghișeul 1', [a.id]);
      const senior = await category('Persoane în vârstă');
      const slot = await ctx.prisma.appointment.create({ data: { serviceId: a.id, windowStart: minutesAgo(30), windowEnd: minutesAgo(0) } });
      await ctx.prisma.setting.create({ data: { key: 'interleave', value: { normalPerPriority: 1 } } });
      await ctx.prisma.setting.create({ data: { key: 'appointmentTolerance', value: { minutes: 25 } } });
      await waiting(a.id, 1, 29);
      await waiting(a.id, 2, 28);
      await waiting(a.id, 3, 10, { priorityCategoryId: senior.id });
      // Taken 20 minutes after its window started: late with 15, on time with 25.
      await waiting(a.id, 4, 10, { appointmentId: slot.id });
      const { agent } = await operatorAt(desk.id);

      expect(await serveAll(agent, 4)).toEqual(['A004', 'A001', 'A003', 'A002']);
    });
  });

  describe('marking a ticket at the console', () => {
    it('lets staff mark a waiting ticket urgent, which is then called first, with a PRIORITY_SET event', async () => {
      const a = await service('A');
      const desk = await counter('Ghișeul 1', [a.id]);
      await waiting(a.id, 1, 20);
      const marked = await waiting(a.id, 2, 10);
      const { user, agent } = await operatorAt(desk.id);

      const answer = await agent.put('/api/console/tickets/A002/priority').send({ urgent: true, priorityCategoryId: null }).expect(200);

      expect(answer.body).toEqual({ code: 'A002', urgent: true, priorityCategoryId: null });
      const called = await agent.post('/api/console/call').expect(200);
      expect(called.body.code).toBe('A002');
      const events = await ctx.prisma.ticketEvent.findMany({ where: { ticketId: marked.id, kind: 'PRIORITY_SET' } });
      expect(events).toEqual([expect.objectContaining({ actorUserId: user.id })]);
    });

    it('sets and clears a category; a supervisor may mark too', async () => {
      const a = await service('A');
      await waiting(a.id, 1, 10);
      const senior = await category('Persoane în vârstă');
      const { agent } = await signedIn(ctx, 'supervisor@test.example', Role.SUPERVISOR);

      await agent.put('/api/console/tickets/A001/priority').send({ urgent: false, priorityCategoryId: senior.id }).expect(200);
      expect(await ctx.prisma.ticket.findFirst({ select: { priorityCategoryId: true } })).toEqual({ priorityCategoryId: senior.id });

      await agent.put('/api/console/tickets/a001/priority').send({ urgent: false, priorityCategoryId: null }).expect(200);
      expect(await ctx.prisma.ticket.findFirst({ select: { priorityCategoryId: true, urgent: true } })).toEqual({ priorityCategoryId: null, urgent: false });
    });

    it('refuses a CLIENT, an unknown code, a ticket no longer waiting, and an inactive or unknown category', async () => {
      const a = await service('A');
      await waiting(a.id, 1, 10);
      await ctx.prisma.ticket.create({ data: { serviceId: a.id, issuingServiceId: a.id, serviceDay: today(), number: 2, status: 'DONE' } });
      const gone = await category('Veche', false);
      await request(http()).put('/api/console/tickets/A001/priority').send({ urgent: true, priorityCategoryId: null }).expect(401);
      const client = await signedIn(ctx, 'client@test.example', Role.CLIENT);
      await client.agent.put('/api/console/tickets/A001/priority').send({ urgent: true, priorityCategoryId: null }).expect(403);
      const { agent } = await signedIn(ctx, 'operator@test.example', Role.OPERATOR);

      const unknown = await agent.put('/api/console/tickets/A099/priority').send({ urgent: true, priorityCategoryId: null }).expect(404);
      expect(unknown.body.message).toBe('Bonul A099 nu există azi.');
      const done = await agent.put('/api/console/tickets/A002/priority').send({ urgent: true, priorityCategoryId: null }).expect(409);
      expect(done.body.message).toBe('Bonul A002 nu mai este în așteptare.');
      const inactive = await agent.put('/api/console/tickets/A001/priority').send({ urgent: false, priorityCategoryId: gone.id }).expect(400);
      expect(inactive.body.message).toBe('Categoria aleasă nu este disponibilă.');
      await agent
        .put('/api/console/tickets/A001/priority')
        .send({ urgent: false, priorityCategoryId: '00000000-0000-4000-8000-000000000000' })
        .expect(400);
      await agent.put('/api/console/tickets/A001/priority').send({ urgent: 'da' }).expect(400);
      await agent.put('/api/console/tickets/X/priority').send({ urgent: true, priorityCategoryId: null }).expect(400);
    });

    it('lists the active categories to staff, by name', async () => {
      await category('Persoane în vârstă');
      await category('Gravide');
      await category('Veche', false);
      const client = await signedIn(ctx, 'client@test.example', Role.CLIENT);
      await client.agent.get('/api/console/priority-categories').expect(403);
      const { agent } = await signedIn(ctx, 'operator@test.example', Role.OPERATOR);

      const { body } = await agent.get('/api/console/priority-categories').expect(200);

      expect(body.map((item: { name: string }) => item.name)).toEqual(['Gravide', 'Persoane în vârstă']);
    });
  });

  describe('the admin', () => {
    const admin = () => signedIn(ctx, 'admin@test.example', Role.ADMIN);

    it('creates, renames and deactivates a priority category; only an ADMIN may', async () => {
      const { agent: operator } = await signedIn(ctx, 'operator@test.example', Role.OPERATOR);
      await operator.post('/api/admin/priority-categories').send({ name: 'Gravide' }).expect(403);
      const { agent } = await admin();

      const created = await agent.post('/api/admin/priority-categories').send({ name: 'Gravide' }).expect(201);
      await agent.patch(`/api/admin/priority-categories/${created.body.id}`).send({ name: 'Femei însărcinate', active: false }).expect(200);

      const { body } = await agent.get('/api/admin/priority-categories').expect(200);
      expect(body).toEqual([{ id: created.body.id, name: 'Femei însărcinate', active: false }]);
    });

    it('refuses a duplicate name with 409, an empty one with 400 and an unknown id with 404', async () => {
      const { agent } = await admin();
      await agent.post('/api/admin/priority-categories').send({ name: 'Gravide' }).expect(201);

      const duplicate = await agent.post('/api/admin/priority-categories').send({ name: 'Gravide' }).expect(409);
      expect(duplicate.body.message).toBe('Categoria Gravide există deja.');
      await agent.post('/api/admin/priority-categories').send({ name: '  ' }).expect(400);
      const missing = await agent.patch('/api/admin/priority-categories/00000000-0000-4000-8000-000000000000').send({ active: false }).expect(404);
      expect(missing.body.message).toBe('Categoria nu există.');
    });

    it('lets only an ADMIN set the interleaving, default 1 priority after every 2 normal tickets', async () => {
      const { agent: operator } = await signedIn(ctx, 'operator@test.example', Role.OPERATOR);
      await operator.put('/api/admin/settings/interleave').send({ normalPerPriority: 3 }).expect(403);
      const { agent } = await admin();

      expect((await agent.get('/api/admin/settings/interleave').expect(200)).body).toEqual({ normalPerPriority: 2 });
      await agent.put('/api/admin/settings/interleave').send({ normalPerPriority: 0 }).expect(400);
      await agent.put('/api/admin/settings/interleave').send({ normalPerPriority: 3 }).expect(200);
      expect((await agent.get('/api/admin/settings/interleave').expect(200)).body).toEqual({ normalPerPriority: 3 });
    });

    it('lets only an ADMIN set the appointment tolerance, default 15 minutes', async () => {
      const { agent: operator } = await signedIn(ctx, 'operator@test.example', Role.OPERATOR);
      await operator.put('/api/admin/settings/appointment-tolerance').send({ minutes: 10 }).expect(403);
      const { agent } = await admin();

      expect((await agent.get('/api/admin/settings/appointment-tolerance').expect(200)).body).toEqual({ minutes: 15 });
      await agent.put('/api/admin/settings/appointment-tolerance').send({ minutes: 0 }).expect(400);
      await agent.put('/api/admin/settings/appointment-tolerance').send({ minutes: 10 }).expect(200);
      expect((await agent.get('/api/admin/settings/appointment-tolerance').expect(200)).body).toEqual({ minutes: 10 });
    });
  });

  describe('the readers of the call order', () => {
    it('lists the display codes and the people ahead in call order', async () => {
      const a = await service('A');
      await counter('Ghișeul 1', [a.id]);
      await waiting(a.id, 1, 30);
      const mine = await waiting(a.id, 2, 20);
      await waiting(a.id, 3, 1, { urgent: true });

      const display = await request(http()).get('/api/display').expect(200);
      expect(display.body.services[0].next).toEqual(['A003', 'A001', 'A002']);
      const page = await request(http()).get(`/api/tickets/${mine.publicToken}`).expect(200);
      expect(page.body.ahead).toBe(2);
      expect(page.body.estimate).toEqual({ lowMin: 3, highMin: 9 });
    });
  });
});
