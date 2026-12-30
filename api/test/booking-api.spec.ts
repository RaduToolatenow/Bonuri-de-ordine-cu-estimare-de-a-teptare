import request from 'supertest';
import { Role } from '../src/generated/prisma/enums';
import { serviceDay } from '../src/queue/domain/service-day';
import { clearDatabase, createTestApp, signedIn, TestApp } from './helpers';

const DAY_MS = 24 * 60 * 60_000;
const MINE = '/api/my-appointments';

/** The first weekday at least `days` days from now, as YYYY-MM-DD in Bucharest. */
function weekday(days: number): string {
  for (let ahead = days; ; ahead++) {
    const day = serviceDay(new Date(Date.now() + ahead * DAY_MS));
    if (![0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay())) return day;
  }
}

describe('Booking: a signed-in client books an appointment (D-031)', () => {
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

  const service = (letter: string, extra: { active?: boolean; appointmentMin?: number } = {}) =>
    ctx.prisma.service.create({ data: { letter, name: `Serviciul ${letter}`, initialDurationSec: 180, ...extra } });
  const client = async (name = 'client') => (await signedIn(ctx, `${name}@test.example`, Role.CLIENT)).agent;
  type Agent = Awaited<ReturnType<typeof client>>;
  type Slot = { windowStart: string; windowEnd: string };

  const slots = async (agent: Agent, serviceId: string, day: string): Promise<Slot[]> =>
    (await agent.get(`${MINE}/slots?serviceId=${serviceId}&day=${day}`).expect(200)).body.slots;
  const book = (agent: Agent, serviceId: string, windowStart: string) => agent.post(MINE).send({ serviceId, windowStart });

  it('answers 401 without a session and 403 to staff', async () => {
    const { agent } = await signedIn(ctx, 'operator@test.example', Role.OPERATOR);

    await request(http()).get(MINE).expect(401);
    await request(http()).post(MINE).send({}).expect(401);
    await agent.get(MINE).expect(403);
    await agent.post(MINE).send({}).expect(403);
  });

  it('books a free slot of the length of the service, gives its code, and lists it', async () => {
    const a = await service('A', { appointmentMin: 30 });
    const agent = await client();
    const [first] = await slots(agent, a.id, weekday(2));

    const { body } = await book(agent, a.id, first.windowStart).expect(201);

    expect(body).toMatchObject({ ...first, service: { letter: 'A', name: 'Serviciul A' }, ticketCode: null, ticketToken: null });
    expect(body.code).toMatch(/^[0-9A-F]{6}$/);
    expect(Date.parse(first.windowEnd) - Date.parse(first.windowStart)).toBe(30 * 60_000);
    const mine = (await agent.get(MINE).expect(200)).body;
    expect(mine).toEqual({ appointments: [body], maxUpcoming: 3, canBook: true });
    expect((await slots(agent, a.id, weekday(2))).map((slot) => slot.windowStart)).not.toContain(first.windowStart);
  });

  it('gives a slot to exactly one of many clients who book it at once (R-13)', async () => {
    const a = await service('A');
    const agents = await Promise.all(Array.from({ length: 6 }, (_, i) => client(`client${i}`)));
    const [first] = await slots(agents[0], a.id, weekday(2));

    const answers = await Promise.all(agents.map((agent) => book(agent, a.id, first.windowStart)));

    expect(answers.map((answer) => answer.status).sort()).toEqual([201, 409, 409, 409, 409, 409]);
    const refused = answers.find((answer) => answer.status === 409);
    expect(refused?.body.message).toBe('Ora 08:00 tocmai a fost luată. Alege alta.');
    expect(await ctx.prisma.appointment.count()).toBe(1);
  });

  it('counts an appointment booked by staff as taken, but only for its own service', async () => {
    const a = await service('A');
    const b = await service('B');
    const agent = await client();
    const day = weekday(2);
    const [first, second] = await slots(agent, a.id, day);
    await ctx.prisma.appointment.create({ data: { serviceId: a.id, ...first } });

    expect((await slots(agent, a.id, day))[0]).toEqual(second);
    expect((await slots(agent, b.id, day))[0]).toEqual(first);
    await book(agent, a.id, first.windowStart).expect(409);
  });

  it('refuses a time off the grid, a weekend, a day too far, a past time, and a closed or unknown service', async () => {
    const a = await service('A');
    const closed = await service('B', { active: false });
    const agent = await client();
    const [first] = await slots(agent, a.id, weekday(2));
    const plus = (ms: number) => new Date(Date.parse(first.windowStart) + ms).toISOString();
    const saturday = (6 - new Date(first.windowStart).getUTCDay()) * DAY_MS;

    const offGrid = await book(agent, a.id, plus(60_000)).expect(400);
    expect(offGrid.body.message).toBe('Alege una dintre orele libere.');
    const weekend = await book(agent, a.id, plus(saturday)).expect(400);
    expect(weekend.body.message).toBe('Programări se fac de luni până vineri, între 08:00 și 20:00, cu cel mult 30 de zile înainte.');
    await book(agent, a.id, plus(35 * DAY_MS)).expect(400);
    await book(agent, a.id, plus(-7 * DAY_MS)).expect(400);
    await book(agent, closed.id, first.windowStart).expect(400);
    await book(agent, '00000000-0000-4000-8000-000000000000', first.windowStart).expect(400);
    expect(await ctx.prisma.appointment.count()).toBe(0);
  });

  it('says when a day cannot be booked, instead of an empty list', async () => {
    const a = await service('A');
    const agent = await client();
    const yesterday = serviceDay(new Date(Date.now() - DAY_MS));

    const { body } = await agent.get(`${MINE}/slots?serviceId=${a.id}&day=${yesterday}`).expect(200);
    expect(body).toEqual({ slots: [], closed: 'Programări se fac de luni până vineri, între 08:00 și 20:00, cu cel mult 30 de zile înainte.' });
    await agent.get(`${MINE}/slots?serviceId=${a.id}&day=mâine`).expect(400);
  });

  it('allows 3 upcoming appointments per client, also when they are booked at once; a cancelled one frees a place', async () => {
    const a = await service('A');
    const agent = await client();
    const free = await slots(agent, a.id, weekday(2));

    const answers = await Promise.all(free.slice(0, 5).map((slot) => book(agent, a.id, slot.windowStart)));

    expect(answers.filter((answer) => answer.status === 201)).toHaveLength(3);
    const refused = answers.find((answer) => answer.status === 409);
    expect(refused?.body.message).toBe('Ai 3 programări, cel mult câte se pot face. Anulează una ca să faci alta.');
    const mine = (await agent.get(MINE).expect(200)).body;
    expect(mine.canBook).toBe(false);
    await agent.delete(`${MINE}/${mine.appointments[0].id}`).expect(204);
    await book(agent, a.id, free[6].windowStart).expect(201);
  });

  it("shows and cancels only the client's own appointments", async () => {
    const a = await service('A');
    const [mine, other] = [await client('unu'), await client('doi')];
    const [first] = await slots(mine, a.id, weekday(2));
    const { body } = await book(mine, a.id, first.windowStart).expect(201);

    expect((await other.get(MINE).expect(200)).body.appointments).toEqual([]);
    await other.delete(`${MINE}/${body.id}`).expect(404);
    expect(await ctx.prisma.appointment.count()).toBe(1);
    await mine.delete(`${MINE}/${body.id}`).expect(204);
    expect((await slots(mine, a.id, weekday(2)))[0]).toEqual(first);
  });

  it('shows the ticket once it is taken with the code, and then refuses to cancel', async () => {
    const a = await service('A');
    const { agent, user } = await signedIn(ctx, 'client@test.example', Role.CLIENT);
    const now = Date.now();
    const booked = await ctx.prisma.appointment.create({
      data: { serviceId: a.id, clientUserId: user.id, windowStart: new Date(now), windowEnd: new Date(now + 60_000) },
    });
    const taken = await request(http()).post('/api/tickets/appointment').send({ code: booked.code }).expect(201);

    const mine = (await agent.get(MINE).expect(200)).body;
    expect(mine.appointments).toEqual([expect.objectContaining({ ticketCode: 'A001', ticketToken: taken.body.publicToken })]);
    const refused = await agent.delete(`${MINE}/${booked.id}`).expect(409);
    expect(refused.body.message).toBe('Ai luat deja bonul. Programarea nu mai poate fi anulată.');
  });

  it('shows staff the appointment with its code and nothing about the client', async () => {
    const a = await service('A');
    const agent = await client();
    const day = weekday(2);
    const [first] = await slots(agent, a.id, day);
    const booked = (await book(agent, a.id, first.windowStart).expect(201)).body;
    const operator = await signedIn(ctx, 'operator@test.example', Role.OPERATOR);

    const { body } = await operator.agent.get(`/api/appointments?day=${day}`).expect(200);

    expect(body).toHaveLength(1);
    expect(Object.keys(body[0]).sort()).toEqual(['code', 'id', 'service', 'ticketCode', 'windowEnd', 'windowStart']);
    expect(body[0].code).toBe(booked.code);
  });

  it('follows the hours and the days ahead that only an admin sets', async () => {
    const a = await service('A');
    const agent = await client();
    const admin = (await signedIn(ctx, 'admin@test.example', Role.ADMIN)).agent;
    await agent.get('/api/admin/settings/booking').expect(403);
    expect((await admin.get('/api/admin/settings/booking').expect(200)).body).toEqual({ opensAt: '08:00', closesAt: '20:00', daysAhead: 30 });

    await admin.put('/api/admin/settings/booking').send({ opensAt: '20:00', closesAt: '08:00', daysAhead: 30 }).expect(400);
    await admin.put('/api/admin/settings/booking').send({ opensAt: '25:00', closesAt: '26:00', daysAhead: 30 }).expect(400);
    await admin.put('/api/admin/settings/booking').send({ opensAt: '09:00', closesAt: '10:00', daysAhead: 7 }).expect(200);

    expect(await slots(agent, a.id, weekday(1))).toHaveLength(4);
  });
});

describe('The slot length of a service (D-031)', () => {
  it('starts at 15 minutes, is set by an admin between 15 and 30, and refused outside', async () => {
    const ctx = await createTestApp();
    try {
      await clearDatabase(ctx.prisma);
      const { agent } = await signedIn(ctx, 'admin@test.example', Role.ADMIN);
      const created = await agent.post('/api/admin/services').send({ letter: 'A', name: 'Analize', initialDurationSec: 180 }).expect(201);
      expect(created.body.appointmentMin).toBe(15);

      const changed = await agent.patch(`/api/admin/services/${created.body.id}`).send({ appointmentMin: 30 }).expect(200);
      expect(changed.body.appointmentMin).toBe(30);
      const refused = await agent.patch(`/api/admin/services/${created.body.id}`).send({ appointmentMin: 45 }).expect(400);
      expect(refused.body.message).toEqual(['O programare durează între 15 și 30 de minute.']);
      await agent.post('/api/admin/services').send({ letter: 'B', name: 'B', initialDurationSec: 180, appointmentMin: 10 }).expect(400);
    } finally {
      await ctx.close();
    }
  });
});
