import request from 'supertest';
import { Role } from '../src/generated/prisma/enums';
import { serviceDay } from '../src/queue/domain/service-day';
import { PushNotifier } from '../src/queue/push-notifier.service';
import { PushMessage, PushSender, PushTarget, SendResult } from '../src/queue/push-sender';
import { clearDatabase, createTestApp, signedIn, TestApp } from './helpers';

/** Stands in for the push services, which are outside the app; the code under test is the notifier. */
class RecordingSender {
  readonly sent: (PushMessage & { endpoint: string })[] = [];
  readonly answers = new Map<string, SendResult>();

  publicKey(): string {
    return 'cheia-publica-de-test';
  }

  send(target: PushTarget, message: PushMessage): Promise<SendResult> {
    this.sent.push({ endpoint: target.endpoint, ...message });
    return Promise.resolve(this.answers.get(target.endpoint) ?? 'sent');
  }
}

const today = () => new Date(`${serviceDay(new Date())}T00:00:00Z`);
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);
const KEYS = { p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM', auth: 'tBHItJI5svbpez7KI4CCXg' };
const endpointOf = (name: string) => `https://fcm.googleapis.com/fcm/send/${name}`;

/** Waits for something the notifier does after the response, such as the "your turn" message. */
async function until(check: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error('The expected notification did not come.');
}

describe('phone notifications by Web Push (D-027, R-08)', () => {
  let ctx: TestApp;
  const sender = new RecordingSender();
  const http = () => ctx.app.getHttpServer();
  const notifier = () => ctx.app.get(PushNotifier);
  const titled = (title: string) => sender.sent.filter((message) => message.title === title);

  beforeAll(async () => {
    ctx = await createTestApp((builder) => builder.overrideProvider(PushSender).useValue(sender));
  });

  beforeEach(async () => {
    await clearDatabase(ctx.prisma);
    sender.sent.length = 0;
    sender.answers.clear();
  });

  afterAll(async () => {
    await ctx.close();
  });

  const service = (letter: string) =>
    ctx.prisma.service.create({ data: { letter, name: `Serviciul ${letter}`, initialDurationSec: 180 } });

  const counter = (name: string, serviceIds: string[]) =>
    ctx.prisma.counter.create({ data: { name, services: { create: serviceIds.map((serviceId) => ({ serviceId })) } } });

  const waiting = (serviceId: string, number: number, taken: number, marks: { urgent?: boolean; serviceDay?: Date } = {}) =>
    ctx.prisma.ticket.create({
      data: { serviceId, issuingServiceId: serviceId, serviceDay: marks.serviceDay ?? today(), number, createdAt: minutesAgo(taken), urgent: marks.urgent },
    });

  const optIn = (token: string, name = 'telefon') =>
    request(http()).put(`/api/tickets/${token}/push`).send({ endpoint: endpointOf(name), keys: KEYS });

  const operatorAt = async (counterId: string) => {
    const { agent } = await signedIn(ctx, 'operator@test.example', Role.OPERATOR);
    await agent.put('/api/console/counter').send({ counterId }).expect(200);
    return agent;
  };

  /** Five waiting tickets of service A, A001 oldest; answers them and the counter serving A. */
  const fiveWaiting = async () => {
    const a = await service('A');
    const desk = await counter('Ghișeul 1', [a.id]);
    const tickets = [];
    for (let n = 1; n <= 5; n++) tickets.push(await waiting(a.id, n, 60 - n));
    return { a, desk, tickets };
  };

  describe('opting in', () => {
    it('gives the page the public key and how many ahead trigger the warning', async () => {
      const response = await request(http()).get('/api/push').expect(200);

      expect(response.body).toEqual({ publicKey: 'cheia-publica-de-test', ahead: 3 });
    });

    it('saves the subscription of a waiting ticket, and replaces it on a second opt-in', async () => {
      const { tickets } = await fiveWaiting();

      await optIn(tickets[4].publicToken, 'vechi').expect(204);
      await optIn(tickets[4].publicToken, 'nou').expect(204);

      const saved = await ctx.prisma.pushSubscription.findMany();
      expect(saved).toHaveLength(1);
      expect(saved[0]).toMatchObject({ ticketId: tickets[4].id, endpoint: endpointOf('nou'), p256dh: KEYS.p256dh, auth: KEYS.auth });
    });

    it('refuses an unknown ticket, a bad link and a ticket no longer in the queue', async () => {
      const { tickets } = await fiveWaiting();
      await ctx.prisma.ticket.update({ where: { id: tickets[0].id }, data: { status: 'DONE' } });

      const unknown = await optIn('7b0c1a52-58e4-4f43-9d55-0f1f5f0f5f5f').expect(404);
      expect(unknown.body.message).toBe('Bonul nu există.');
      const badLink = await optIn('nu-este-un-link').expect(400);
      expect(badLink.body.message).toBe('Linkul bonului nu este valid.');
      const done = await optIn(tickets[0].publicToken).expect(409);
      expect(done.body.message).toBe('Bonul nu mai este în coadă.');
      expect(await ctx.prisma.pushSubscription.count()).toBe(0);
    });

    it('refuses an endpoint that is not https on a known push service, and bad keys', async () => {
      const { tickets } = await fiveWaiting();
      const token = tickets[4].publicToken;
      const put = (body: object) => request(http()).put(`/api/tickets/${token}/push`).send(body).expect(400);

      for (const endpoint of ['http://fcm.googleapis.com/fcm/send/x', 'https://evil.example/push', 'https://127.0.0.1/push', 'nu-este-o-adresa']) {
        expect((await put({ endpoint, keys: KEYS })).body.message).toEqual(['Adresa de notificare nu este validă.']);
      }
      expect((await put({ endpoint: endpointOf('x'), keys: { p256dh: 'nu e cheie!', auth: KEYS.auth } })).body.message).toEqual(['Cheile de notificare nu sunt valide.']);
      expect((await put({ endpoint: endpointOf('x') })).body.message).toEqual(['Cheile de notificare nu sunt valide.']);
      expect(await ctx.prisma.pushSubscription.count()).toBe(0);
    });

    it('accepts the push services of Chrome, Firefox, Safari and Edge', async () => {
      const { tickets } = await fiveWaiting();
      for (const endpoint of [
        'https://fcm.googleapis.com/fcm/send/abc',
        'https://updates.push.services.mozilla.com/wpush/v2/abc',
        'https://web.push.apple.com/abc',
        'https://wns2-db5p.notify.windows.com/w/?token=abc',
      ]) {
        await request(http()).put(`/api/tickets/${tickets[4].publicToken}/push`).send({ endpoint, keys: KEYS }).expect(204);
      }
    });
  });

  describe('"turn is near"', () => {
    it('is sent once when 3 are ahead in the call order, and not again on later calls', async () => {
      const { desk, tickets } = await fiveWaiting();
      await optIn(tickets[4].publicToken).expect(204);
      await notifier().check();
      expect(sender.sent).toHaveLength(0);

      const agent = await operatorAt(desk.id);
      await agent.post('/api/console/call').expect(200);
      await notifier().check();

      expect(sender.sent).toEqual([
        { endpoint: endpointOf('telefon'), title: 'Rândul tău se apropie', body: 'Bonul A005: mai sunt 3 persoane înaintea ta.', url: `/bon/${tickets[4].publicToken}` },
      ]);
      await agent.post('/api/console/start').expect(200);
      await agent.post('/api/console/finish').expect(200);
      await agent.post('/api/console/call').expect(200);
      await notifier().check();
      expect(titled('Rândul tău se apropie')).toHaveLength(1);
    });

    it('is sent at once when the ticket is already near at opt-in', async () => {
      const { tickets } = await fiveWaiting();

      await optIn(tickets[1].publicToken).expect(204);
      await notifier().check();

      expect(titled('Rândul tău se apropie').map((message) => message.body)).toEqual(['Bonul A002: mai este o persoană înaintea ta.']);
    });

    it('counts an urgent ticket that arrived later as ahead (D-026)', async () => {
      const a = await service('A');
      await waiting(a.id, 1, 30);
      await waiting(a.id, 2, 29);
      const mine = await waiting(a.id, 3, 28);
      await waiting(a.id, 4, 1, { urgent: true });

      await optIn(mine.publicToken).expect(204);
      await notifier().check();

      expect(titled('Rândul tău se apropie').map((message) => message.body)).toEqual(['Bonul A003: mai sunt 3 persoane înaintea ta.']);
    });

    it('follows the number the admin set', async () => {
      const { tickets } = await fiveWaiting();
      const { agent } = await signedIn(ctx, 'admin@test.example', Role.ADMIN);
      await agent.put('/api/admin/settings/notify-ahead').send({ count: 1 }).expect(200);

      await optIn(tickets[2].publicToken).expect(204);
      await notifier().check();

      expect(sender.sent).toHaveLength(0);
    });

    it('is sent only once when two checks run at the same moment', async () => {
      const { tickets } = await fiveWaiting();
      const subscription = { ticketId: tickets[0].id, endpoint: endpointOf('telefon'), p256dh: KEYS.p256dh, auth: KEYS.auth };
      await ctx.prisma.pushSubscription.create({ data: subscription });

      await Promise.all([notifier().check(), notifier().check(), notifier().check()]);

      expect(titled('Rândul tău se apropie').map((message) => message.body)).toEqual(['Bonul A001: urmezi.']);
    });
  });

  describe('"your turn"', () => {
    it('is sent with the counter on the call and on each recall', async () => {
      const { desk, tickets } = await fiveWaiting();
      await optIn(tickets[0].publicToken).expect(204);
      const agent = await operatorAt(desk.id);

      await agent.post('/api/console/call').expect(200);
      await until(() => titled('E rândul tău').length === 1);
      await agent.post('/api/console/recall').expect(200);
      await until(() => titled('E rândul tău').length === 2);

      expect(titled('E rândul tău')).toEqual([
        { endpoint: endpointOf('telefon'), title: 'E rândul tău', body: 'Bonul A001: mergi la Ghișeul 1.', url: `/bon/${tickets[0].publicToken}` },
        { endpoint: endpointOf('telefon'), title: 'E rândul tău', body: 'Bonul A001: mergi la Ghișeul 1.', url: `/bon/${tickets[0].publicToken}` },
      ]);
    });

    it('never fails the call when the push service has an error', async () => {
      const { desk, tickets } = await fiveWaiting();
      await optIn(tickets[0].publicToken).expect(204);
      sender.answers.set(endpointOf('telefon'), 'failed');
      const agent = await operatorAt(desk.id);

      const called = await agent.post('/api/console/call').expect(200);

      expect(called.body.code).toBe('A001');
      await until(() => titled('E rândul tău').length === 1);
      expect(await ctx.prisma.pushSubscription.count()).toBe(1);
    });
  });

  describe('keeping subscriptions only while useful', () => {
    it('deletes a subscription the push service says is gone', async () => {
      const { tickets } = await fiveWaiting();
      sender.answers.set(endpointOf('telefon'), 'gone');

      await optIn(tickets[0].publicToken).expect(204);
      await notifier().check();

      expect(sender.sent).toHaveLength(1);
      expect(await ctx.prisma.pushSubscription.count()).toBe(0);
    });

    it('deletes the subscriptions of tickets no longer waiting or called, and of earlier days', async () => {
      const { a, tickets } = await fiveWaiting();
      const yesterday = await waiting(a.id, 1, 60 * 24, { serviceDay: new Date(today().getTime() - 86_400_000) });
      const kept = [tickets[3], tickets[4]];
      const gone = [tickets[0], tickets[1], tickets[2], yesterday];
      for (const ticket of [...kept, ...gone]) {
        await ctx.prisma.pushSubscription.create({ data: { ticketId: ticket.id, endpoint: endpointOf(ticket.id), p256dh: KEYS.p256dh, auth: KEYS.auth } });
      }
      await ctx.prisma.ticket.update({ where: { id: tickets[0].id }, data: { status: 'SERVING' } });
      await ctx.prisma.ticket.update({ where: { id: tickets[1].id }, data: { status: 'DONE' } });
      await ctx.prisma.ticket.update({ where: { id: tickets[2].id }, data: { status: 'ABSENT' } });

      await notifier().check();

      const left = await ctx.prisma.pushSubscription.findMany({ select: { ticketId: true } });
      expect(left.map((row) => row.ticketId).sort()).toEqual(kept.map((ticket) => ticket.id).sort());
    });
  });

  describe('the setting', () => {
    it('lets only an ADMIN read and set how many ahead trigger the warning', async () => {
      const { agent: admin } = await signedIn(ctx, 'admin@test.example', Role.ADMIN);
      const { agent: operator } = await signedIn(ctx, 'operator@test.example', Role.OPERATOR);

      expect((await admin.get('/api/admin/settings/notify-ahead').expect(200)).body).toEqual({ count: 3 });
      expect((await admin.put('/api/admin/settings/notify-ahead').send({ count: 5 }).expect(200)).body).toEqual({ count: 5 });
      expect((await request(http()).get('/api/push').expect(200)).body.ahead).toBe(5);
      const refused = await admin.put('/api/admin/settings/notify-ahead').send({ count: 0 }).expect(400);
      expect(refused.body.message).toEqual(['Anunțul vine când mai este cel puțin un bon înainte.']);
      await operator.put('/api/admin/settings/notify-ahead').send({ count: 2 }).expect(403);
    });
  });
});
