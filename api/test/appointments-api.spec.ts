import request from 'supertest';
import { Role } from '../src/generated/prisma/enums';
import { serviceDay } from '../src/queue/domain/service-day';
import { clearDatabase, createTestApp, signedIn, TestApp } from './helpers';

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
const minutesFromNow = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
const DAY = 24 * 60;

describe('Appointments: booked by staff, claimed with a code (D-028)', () => {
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
  const operator = async () => (await signedIn(ctx, 'operator@test.example', Role.OPERATOR)).agent;
  type Agent = Awaited<ReturnType<typeof operator>>;

  /** Books an appointment whose window starts `startsIn` minutes from now and lasts one minute. */
  const book = async (agent: Agent, serviceId: string, startsIn = 0) => {
    const body = { serviceId, windowStart: minutesFromNow(startsIn), windowEnd: minutesFromNow(startsIn + 1) };
    return (await agent.post('/api/appointments').send(body).expect(201)).body;
  };
  const claim = (code: string) => request(http()).post('/api/tickets/appointment').send({ code });

  describe('booking, for staff', () => {
    it('answers 401 without a session and 403 to a client', async () => {
      const { agent } = await signedIn(ctx, 'client@test.example', Role.CLIENT);

      await request(http()).get('/api/appointments?day=2027-01-08').expect(401);
      await agent.get('/api/appointments?day=2027-01-08').expect(403);
      await agent.post('/api/appointments').send({}).expect(403);
      await agent.delete(`/api/appointments/${UNKNOWN_ID}`).expect(403);
    });

    it.each([Role.OPERATOR, Role.SUPERVISOR, Role.ADMIN])('lets a %s book, with a 6-character code from the database', async (role) => {
      const a = await service('A');
      const { agent } = await signedIn(ctx, 'staff@test.example', role);

      const first = await book(agent, a.id);
      const second = await book(agent, a.id);

      expect(first).toMatchObject({ service: { letter: 'A', name: 'Serviciul A' }, ticketCode: null });
      expect(first.code).toMatch(/^[0-9A-F]{6}$/);
      expect(second.code).not.toBe(first.code);
    });

    it('lists the appointments of one Bucharest day by start time, with the ticket of a client who came', async () => {
      const a = await service('A');
      const agent = await operator();
      // 23:30 and 00:30 in Bucharest (UTC+2 in January) are the same UTC day, but two service days.
      const at = (windowStart: string, windowEnd: string) => ctx.prisma.appointment.create({ data: { serviceId: a.id, windowStart, windowEnd } });
      const late = await at('2027-01-08T21:30:00Z', '2027-01-08T21:45:00Z');
      const early = await at('2027-01-07T22:30:00Z', '2027-01-07T22:45:00Z');
      await at('2027-01-08T22:30:00Z', '2027-01-08T22:45:00Z');
      await ctx.prisma.ticket.create({
        data: { serviceId: a.id, issuingServiceId: a.id, serviceDay: new Date('2027-01-08'), number: 12, appointmentId: early.id },
      });

      const { body } = await agent.get('/api/appointments?day=2027-01-08').expect(200);

      expect(body.map((row: { id: string; ticketCode: string | null }) => [row.id, row.ticketCode])).toEqual([
        [early.id, 'A012'],
        [late.id, null],
      ]);
      expect(Object.keys(body[0]).sort()).toEqual(['code', 'id', 'service', 'ticketCode', 'windowEnd', 'windowStart']);
    });

    it('refuses a bad day, a window that ends before it starts or crosses midnight, and a closed or unknown service', async () => {
      const a = await service('A');
      const closed = await service('B', false);
      const agent = await operator();
      const post = async (body: object) => (await agent.post('/api/appointments').send(body).expect(400)).body.message;
      const window = { windowStart: '2027-01-08T08:00:00Z', windowEnd: '2027-01-08T08:20:00Z' };

      await agent.get('/api/appointments?day=').expect(400);
      await agent.get('/api/appointments?day=2027-02-31').expect(400);
      expect(await post({ serviceId: a.id, ...window, windowEnd: '2027-01-08T07:00:00Z' })).toBe('Programarea trebuie să se termine după ce începe.');
      expect(await post({ serviceId: a.id, ...window, windowEnd: '2027-01-09T08:00:00Z' })).toBe('Programarea trebuie să înceapă și să se termine în aceeași zi.');
      expect(await post({ serviceId: a.id, windowStart: '', windowEnd: '' })).toContain('Scrie ora de început.');
      expect(await post({ serviceId: closed.id, ...window })).toBe('Serviciul ales nu este disponibil.');
      expect(await post({ serviceId: UNKNOWN_ID, ...window })).toBe('Serviciul ales nu este disponibil.');
    });

    it('deletes an unused appointment, whose code then no longer works; an unknown one answers 404', async () => {
      const a = await service('A');
      const agent = await operator();
      const { id, code } = await book(agent, a.id);

      await agent.delete(`/api/appointments/${id}`).expect(204);
      await agent.delete(`/api/appointments/${id}`).expect(404);
      await claim(code).expect(404);
    });

    it('refuses to delete an appointment whose client took a ticket', async () => {
      const a = await service('A');
      const agent = await operator();
      const { id, code } = await book(agent, a.id);
      await claim(code).expect(201);

      const { body } = await agent.delete(`/api/appointments/${id}`).expect(409);

      expect(body.message).toBe('Clientul a luat deja bonul. Programarea nu mai poate fi ștearsă.');
      expect(await ctx.prisma.ticket.count({ where: { appointmentId: id } })).toBe(1);
    });
  });

  describe('claiming, for the client', () => {
    it('gives a ticket of the service, linked to the appointment, for the code typed with a space and small letters', async () => {
      const a = await service('A');
      const { id, code } = await book(await operator(), a.id);

      const { body } = await claim(` ${code.slice(0, 3).toLowerCase()} ${code.slice(3)}`).expect(201);

      expect(body).toEqual({ code: 'A001', publicToken: expect.any(String), serviceName: 'Serviciul A', late: false });
      const ticket = await ctx.prisma.ticket.findUniqueOrThrow({ where: { publicToken: body.publicToken }, include: { events: true } });
      expect(ticket).toMatchObject({ appointmentId: id, status: 'WAITING', serviceId: a.id });
      expect(ticket.events.map((event) => event.kind)).toEqual(['CREATED']);
    });

    it('refuses an unknown code with 404 and a badly written one with 400', async () => {
      expect((await claim('000000').expect(404)).body.message).toBe('Nu am găsit programarea. Verifică codul sau întreabă la ghișeu.');
      expect((await claim('A12').expect(400)).body.message).toContain('Codul programării are 6 litere și cifre, de exemplu 3F7 A9C.');
      await request(http()).post('/api/tickets/appointment').send({}).expect(400);
    });

    it('refuses a code on another day than its own, and says which day it is', async () => {
      const a = await service('A');
      const agent = await operator();
      const ahead = await book(agent, a.id, 2 * DAY);
      const past = await book(agent, a.id, -2 * DAY);

      expect((await claim(ahead.code).expect(400)).body.message).toMatch(/^Programarea ta este \S+, \d+ \S+\. Vei putea lua bonul în ziua aceea\.$/);
      expect((await claim(past.code).expect(400)).body.message).toMatch(/^Programarea ta a fost \S+, \d+ \S+\. Întreabă la ghișeu\.$/);
      expect(await ctx.prisma.ticket.count()).toBe(0);
    });

    it('refuses a code whose service is closed now', async () => {
      const a = await service('A');
      const { code } = await book(await operator(), a.id);
      await ctx.prisma.service.update({ where: { id: a.id }, data: { active: false } });

      expect((await claim(code).expect(400)).body.message).toBe('Serviciul ales nu este disponibil.');
    });

    it('gives one ticket when the same code arrives many times at once, and 409 to the others', async () => {
      const a = await service('A');
      const { code } = await book(await operator(), a.id);

      const answers = await Promise.all(Array.from({ length: 6 }, () => claim(code)));

      expect(answers.map(({ status }) => status).sort()).toEqual([201, 409, 409, 409, 409, 409]);
      const refused = answers.find(({ status }) => status === 409);
      expect(refused?.body.message).toBe('Pentru această programare s-a luat deja un bon. Întreabă la ghișeu.');
      expect(await ctx.prisma.ticket.count()).toBe(1);
    });

    it('never leaves a ticket without its appointment when a delete arrives at the same moment', async () => {
      const a = await service('A');
      const agent = await operator();
      for (let round = 0; round < 8; round++) {
        const { id, code } = await book(agent, a.id);
        const [claimed, removed] = await Promise.all([claim(code), agent.delete(`/api/appointments/${id}`)]);
        expect([
          [201, 409],
          [404, 204],
        ]).toContainEqual([claimed.status, removed.status]);
      }
      expect(await ctx.prisma.ticket.count({ where: { appointmentId: null } })).toBe(0);
    });

    it('tells a client who came after the tolerance, on the kiosk answer and on the ticket page while waiting', async () => {
      const a = await service('A');
      const agent = await operator();
      const page = async (token: string) => (await request(http()).get(`/api/tickets/${token}`).expect(200)).body;
      const late = (await claim((await book(agent, a.id, -20)).code).expect(201)).body;
      const onTime = (await claim((await book(agent, a.id, -5)).code).expect(201)).body;

      expect([late.late, onTime.late]).toEqual([true, false]);
      expect((await page(late.publicToken)).late).toBe(true);
      expect((await page(onTime.publicToken)).late).toBe(false);

      await agent.put(`/api/console/tickets/${late.code}/priority`).send({ urgent: true, priorityCategoryId: null }).expect(200);
      expect((await page(late.publicToken)).late).toBe(false);
      await agent.put(`/api/console/tickets/${late.code}/priority`).send({ urgent: false, priorityCategoryId: null }).expect(200);
      await ctx.prisma.ticket.updateMany({ data: { status: 'ABSENT' } });
      expect((await page(late.publicToken)).late).toBe(false);
    });

    it('decides who is late by the tolerance the admin set', async () => {
      const a = await service('A');
      await ctx.prisma.setting.create({ data: { key: 'appointmentTolerance', value: { minutes: 30 } } });
      const { code } = await book(await operator(), a.id, -20);

      expect((await claim(code).expect(201)).body.late).toBe(false);
    });

    it('counts wrong codes toward the ticket limit per IP (D-012)', async () => {
      await ctx.prisma.setting.create({ data: { key: 'ticketRateLimit', value: { max: 2, windowMinutes: 10 } } });

      await claim('000000').expect(404);
      await claim('000001').expect(404);
      await claim('000002').expect(429);
    });
  });

  describe('in the call order (D-026), through the routes', () => {
    /** Two normal tickets, then the client with the appointment; answers the codes in the order called. */
    async function callOrder(startsIn: number): Promise<string[]> {
      const a = await service('A');
      const agent = await operator();
      const desk = await ctx.prisma.counter.create({ data: { name: 'Ghișeul 1', services: { create: { serviceId: a.id } } } });
      await agent.put('/api/console/counter').send({ counterId: desk.id }).expect(200);
      for (let i = 0; i < 2; i++) await request(http()).post('/api/tickets').send({ serviceId: a.id }).expect(201);
      const { code } = await book(agent, a.id, startsIn);
      await claim(code).expect(201);
      const called: string[] = [];
      for (let i = 0; i < 3; i++) {
        called.push((await agent.post('/api/console/call').expect(200)).body.code);
        await agent.post('/api/console/start').expect(200);
        await agent.post('/api/console/finish').expect(200);
      }
      return called;
    }

    it('calls a client who came on time before the normal tickets', async () => {
      expect(await callOrder(-5)).toEqual(['A003', 'A001', 'A002']);
    });

    it('calls a client who came later than the tolerance as a normal ticket, by arrival (W-02)', async () => {
      // Needs the window start, 20 minutes ago, to be today.
      expect(serviceDay(new Date(minutesFromNow(-20)))).toBe(serviceDay(new Date()));
      expect(await callOrder(-20)).toEqual(['A001', 'A002', 'A003']);
    });
  });
});
