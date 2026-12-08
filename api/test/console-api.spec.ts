import request from 'supertest';
import { Role } from '../src/generated/prisma/enums';
import { serviceDay } from '../src/queue/domain/service-day';
import { clearDatabase, createTestApp, signedIn, TestApp } from './helpers';

const today = () => new Date(`${serviceDay(new Date())}T00:00:00Z`);

describe('counter console (R-05, T-02, D-013, D-015, D-016)', () => {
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

  const counter = (name: string, serviceIds: string[], active = true) =>
    ctx.prisma.counter.create({
      data: { name, active, services: { create: serviceIds.map((serviceId) => ({ serviceId })) } },
    });

  /** A waiting ticket of today, taken `minutesAgo` minutes ago. */
  const waiting = (serviceId: string, number: number, minutesAgo = 0) =>
    ctx.prisma.ticket.create({
      data: { serviceId, issuingServiceId: serviceId, serviceDay: today(), number, createdAt: new Date(Date.now() - minutesAgo * 60_000) },
    });

  /** An operator signed in, at a counter. */
  const operatorAt = async (counterId: string, email = 'operator@test.example') => {
    const { user, agent } = await signedIn(ctx, email, Role.OPERATOR);
    await agent.put('/api/console/counter').send({ counterId }).expect(200);
    return { user, agent };
  };

  it('answers 401 without a session, 403 to a CLIENT, and 409 before a counter is picked', async () => {
    await request(http()).get('/api/console').expect(401);
    const client = await signedIn(ctx, 'client@test.example', Role.CLIENT);
    await client.agent.get('/api/console').expect(403);

    const { agent } = await signedIn(ctx, 'operator@test.example', Role.OPERATOR);
    const refused = await agent.post('/api/console/call').expect(409);
    expect(refused.body.message).toBe('Alege ghișeul.');
  });

  it('refuses an inactive counter with 400 and an unknown one with 404', async () => {
    const closed = await counter('Ghișeul 9', [], false);
    const { agent } = await signedIn(ctx, 'operator@test.example', Role.OPERATOR);

    await agent.put('/api/console/counter').send({ counterId: closed.id }).expect(400);
    await agent.put('/api/console/counter').send({ counterId: '00000000-0000-4000-8000-000000000000' }).expect(404);
  });

  it('shows the counter, its current ticket and how many wait', async () => {
    const a = await service('A');
    const desk = await counter('Ghișeul 1', [a.id]);
    await waiting(a.id, 1, 2);
    await waiting(a.id, 2, 1);
    const { agent } = await operatorAt(desk.id);

    const before = await agent.get('/api/console').expect(200);
    expect(before.body).toEqual({ counter: { id: desk.id, name: 'Ghișeul 1' }, current: null, waiting: 2 });

    await agent.post('/api/console/call').expect(200);
    const after = await agent.get('/api/console').expect(200);
    expect(after.body.current).toMatchObject({ code: 'A001', status: 'CALLED', callCount: 1, serviceName: 'Serviciul A' });
    expect(after.body.waiting).toBe(1);
  });

  it('calls, starts and finishes a ticket, with one event each naming the counter and the operator', async () => {
    const a = await service('A');
    const desk = await counter('Ghișeul 1', [a.id]);
    const ticket = await waiting(a.id, 1);
    const { user, agent } = await operatorAt(desk.id);

    const called = await agent.post('/api/console/call').expect(200);
    expect(called.body).toMatchObject({ id: ticket.id, code: 'A001', status: 'CALLED' });
    await agent.post('/api/console/start').expect(200);
    const done = await agent.post('/api/console/finish').expect(200);
    expect(done.body.status).toBe('DONE');

    const saved = await ctx.prisma.ticket.findUniqueOrThrow({ where: { id: ticket.id } });
    expect(saved.calledAt).not.toBeNull();
    expect(saved.startedAt).not.toBeNull();
    expect(saved.finishedAt).not.toBeNull();
    const events = await ctx.prisma.ticketEvent.findMany({ where: { ticketId: ticket.id }, orderBy: { id: 'asc' } });
    expect(events.map((event) => [event.kind, event.counterId, event.actorUserId])).toEqual([
      ['CALLED', desk.id, user.id],
      ['STARTED', desk.id, user.id],
      ['FINISHED', desk.id, user.id],
    ]);
  });

  it('refuses a call while a ticket is active at the counter, and says when nobody waits', async () => {
    const a = await service('A');
    const desk = await counter('Ghișeul 1', [a.id]);
    await waiting(a.id, 1);
    await waiting(a.id, 2);
    const { agent } = await operatorAt(desk.id);

    await agent.post('/api/console/call').expect(200);
    await agent.post('/api/console/call').expect(409);
    await agent.post('/api/console/start').expect(200);
    await agent.post('/api/console/finish').expect(200);
    await agent.post('/api/console/call').expect(200);
    await agent.post('/api/console/start').expect(200);
    await agent.post('/api/console/finish').expect(200);

    const empty = await agent.post('/api/console/call').expect(404);
    expect(empty.body.message).toBe('Nu este niciun bon în așteptare.');
  });

  it('refuses an action that does not fit the ticket, and an action with no current ticket', async () => {
    const a = await service('A');
    const desk = await counter('Ghișeul 1', [a.id]);
    await waiting(a.id, 1);
    const { agent } = await operatorAt(desk.id);

    await agent.post('/api/console/finish').expect(409);
    await agent.post('/api/console/call').expect(200);
    await agent.post('/api/console/finish').expect(409);
  });

  it('never gives two counters calling at the same moment the same ticket (T-02)', async () => {
    const a = await service('A');
    const one = await counter('Ghișeul 1', [a.id]);
    const two = await counter('Ghișeul 2', [a.id]);
    const first = await operatorAt(one.id, 'one@test.example');
    const second = await operatorAt(two.id, 'two@test.example');

    for (let round = 0; round < 20; round++) {
      const tickets = round % 2 === 0 ? 1 : 2;
      for (let n = 1; n <= tickets; n++) await waiting(a.id, round * 2 + n);

      const answers = await Promise.all([first.agent.post('/api/console/call'), second.agent.post('/api/console/call')]);
      const calledIds = answers.filter((answer) => answer.status === 200).map((answer) => answer.body.id);
      expect(calledIds).toHaveLength(tickets);
      expect(new Set(calledIds).size).toBe(tickets);
      expect(answers.filter((answer) => answer.status !== 200).map((answer) => answer.status)).toEqual(Array(2 - tickets).fill(404));

      const agents = [first.agent, second.agent];
      for (const [index, answer] of answers.entries()) {
        if (answer.status !== 200) continue;
        await agents[index].post('/api/console/start').expect(200);
        await agents[index].post('/api/console/finish').expect(200);
      }
    }
  });

  it('refuses absent after one call and allows it after a recall, then follows the admin setting', async () => {
    const a = await service('A');
    const desk = await counter('Ghișeul 1', [a.id]);
    const first = await waiting(a.id, 1, 2);
    await waiting(a.id, 2, 1);
    const { agent } = await operatorAt(desk.id);

    await agent.post('/api/console/call').expect(200);
    await agent.post('/api/console/absent').expect(409);
    const recalled = await agent.post('/api/console/recall').expect(200);
    expect(recalled.body.callCount).toBe(2);
    const absent = await agent.post('/api/console/absent').expect(200);
    expect(absent.body).toMatchObject({ id: first.id, status: 'ABSENT' });

    const { agent: admin } = await signedIn(ctx, 'admin@test.example', Role.ADMIN);
    await admin.put('/api/admin/settings/absent-after-calls').send({ calls: 1 }).expect(200);
    await agent.post('/api/console/call').expect(200);
    await agent.post('/api/console/absent').expect(200);
    const kinds = await ctx.prisma.ticketEvent.findMany({ where: { ticketId: first.id }, orderBy: { id: 'asc' } });
    expect(kinds.map((event) => event.kind)).toEqual(['CALLED', 'RECALLED', 'ABSENT']);
  });

  it('transfers a ticket to another service with its code and arrival time (D-016)', async () => {
    const a = await service('A');
    const b = await service('B');
    const deskA = await counter('Ghișeul 1', [a.id]);
    const deskB = await counter('Ghișeul 2', [b.id]);
    const moved = await waiting(a.id, 7, 30);
    await waiting(b.id, 7, 10);
    await waiting(b.id, 8, 5);
    const atA = await operatorAt(deskA.id, 'one@test.example');
    const atB = await operatorAt(deskB.id, 'two@test.example');

    await atA.agent.post('/api/console/call').expect(200);
    await atA.agent.post('/api/console/transfer').send({ serviceId: a.id }).expect(409);
    await atA.agent.post('/api/console/transfer').send({ serviceId: 'not-a-uuid' }).expect(400);
    const transferred = await atA.agent.post('/api/console/transfer').send({ serviceId: b.id }).expect(200);
    expect(transferred.body).toMatchObject({ id: moved.id, code: 'A007', status: 'WAITING', serviceName: 'Serviciul B' });

    const page = await request(http()).get(`/api/tickets/${moved.publicToken}`).expect(200);
    expect(page.body).toMatchObject({ code: 'A007', serviceName: 'Serviciul B', ahead: 0 });

    const next = await atB.agent.post('/api/console/call').expect(200);
    expect(next.body).toMatchObject({ id: moved.id, code: 'A007' });
    const event = await ctx.prisma.ticketEvent.findFirstOrThrow({ where: { ticketId: moved.id, kind: 'TRANSFERRED' } });
    expect(event.serviceId).toBe(b.id);
  });
});
