import { AddressInfo } from 'node:net';
import { Subscription } from 'rxjs';
import request from 'supertest';
import { Role } from '../src/generated/prisma/enums';
import { QueueEvents } from '../src/queue/queue-events';
import { MAX_STREAMS, MAX_STREAMS_PER_IP, StreamConnections } from '../src/queue/stream-connections';
import { clearDatabase, createTestApp, signedIn, TestApp } from './helpers';

describe('live events: one bare signal after every committed write (T-01, D-017)', () => {
  let ctx: TestApp;
  let subscription: Subscription;
  let signals = 0;
  const http = () => ctx.app.getHttpServer();

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await clearDatabase(ctx.prisma);
    signals = 0;
    subscription = ctx.app.get(QueueEvents).stream().subscribe(() => (signals += 1));
  });

  afterEach(() => subscription.unsubscribe());

  afterAll(async () => {
    await ctx.close();
  });

  const service = (letter: string) =>
    ctx.prisma.service.create({ data: { letter, name: `Serviciul ${letter}`, initialDurationSec: 180 } });

  const counter = (name: string, serviceIds: string[]) =>
    ctx.prisma.counter.create({ data: { name, services: { create: serviceIds.map((serviceId) => ({ serviceId })) } } });

  /** Counts the signals one step sends. */
  async function signalsOf(step: () => Promise<unknown>): Promise<number> {
    const before = signals;
    await step();
    return signals - before;
  }

  it('sends one signal when a ticket is taken', async () => {
    const a = await service('A');

    expect(await signalsOf(() => request(http()).post('/api/tickets').send({ serviceId: a.id }).expect(201))).toBe(1);
  });

  it('sends one signal for a call and for each console action', async () => {
    const a = await service('A');
    const b = await service('B');
    const desk = await counter('Ghișeul 1', [a.id]);
    await request(http()).post('/api/tickets').send({ serviceId: a.id }).expect(201);
    await request(http()).post('/api/tickets').send({ serviceId: a.id }).expect(201);
    const { agent } = await signedIn(ctx, 'operator@test.example', Role.OPERATOR);
    await agent.put('/api/console/counter').send({ counterId: desk.id }).expect(200);

    expect(await signalsOf(() => agent.post('/api/console/call').expect(200))).toBe(1);
    expect(await signalsOf(() => agent.post('/api/console/recall').expect(200))).toBe(1);
    expect(await signalsOf(() => agent.post('/api/console/absent').expect(200))).toBe(1);
    await agent.post('/api/console/call').expect(200);
    expect(await signalsOf(() => agent.post('/api/console/start').expect(200))).toBe(1);
    expect(await signalsOf(() => agent.post('/api/console/transfer').send({ serviceId: b.id }).expect(200))).toBe(1);
  });

  it('sends one signal when a service is finished', async () => {
    const a = await service('A');
    const desk = await counter('Ghișeul 1', [a.id]);
    await request(http()).post('/api/tickets').send({ serviceId: a.id }).expect(201);
    const { agent } = await signedIn(ctx, 'operator@test.example', Role.OPERATOR);
    await agent.put('/api/console/counter').send({ counterId: desk.id }).expect(200);
    await agent.post('/api/console/call').expect(200);
    await agent.post('/api/console/start').expect(200);

    expect(await signalsOf(() => agent.post('/api/console/finish').expect(200))).toBe(1);
  });

  it('sends nothing when the server refuses', async () => {
    const a = await service('A');
    const desk = await counter('Ghișeul 1', [a.id]);
    const { agent } = await signedIn(ctx, 'operator@test.example', Role.OPERATOR);
    await agent.put('/api/console/counter').send({ counterId: desk.id }).expect(200);

    expect(await signalsOf(() => agent.post('/api/console/call').expect(404))).toBe(0);
    expect(await signalsOf(() => agent.post('/api/console/start').expect(409))).toBe(0);
    expect(await signalsOf(() => request(http()).post('/api/tickets').send({ serviceId: 'not-a-uuid' }).expect(400))).toBe(0);
  });

  it('sends one signal for each admin change to services, counters and the services a counter serves', async () => {
    const { agent } = await signedIn(ctx, 'admin@test.example', Role.ADMIN);
    let serviceId = '';
    let counterId = '';

    expect(
      await signalsOf(async () => {
        serviceId = (await agent.post('/api/admin/services').send({ letter: 'A', name: 'Recoltare', initialDurationSec: 180 }).expect(201)).body.id;
      }),
    ).toBe(1);
    expect(await signalsOf(() => agent.patch(`/api/admin/services/${serviceId}`).send({ active: false }).expect(200))).toBe(1);
    expect(
      await signalsOf(async () => {
        counterId = (await agent.post('/api/admin/counters').send({ name: 'Ghișeul 1' }).expect(201)).body.id;
      }),
    ).toBe(1);
    expect(await signalsOf(() => agent.patch(`/api/admin/counters/${counterId}`).send({ active: false }).expect(200))).toBe(1);
    expect(await signalsOf(() => agent.put(`/api/admin/counters/${counterId}/services`).send({ serviceIds: [serviceId] }).expect(200))).toBe(1);
    expect(await signalsOf(() => agent.post('/api/admin/counters').send({ name: 'Ghișeul 1' }).expect(409))).toBe(0);
  });

  it('refuses a stream past the per-IP limit with 429, and accepts one again after a stream closes (D-024)', async () => {
    const server = http().listening ? http() : http().listen(0);
    const { port } = server.address() as AddressInfo;
    const url = `http://127.0.0.1:${port}/api/stream`;
    const streams = Array.from({ length: MAX_STREAMS_PER_IP }, () => new AbortController());
    try {
      const opened = await Promise.all(streams.map((abort) => fetch(url, { signal: abort.signal })));
      expect(opened.every((response) => response.status === 200)).toBe(true);

      const refused = await fetch(url);
      expect(refused.status).toBe(429);
      expect((await refused.json()).message).toBe('Prea multe conexiuni de aici. Reîncarcă pagina mai târziu.');

      // The server learns of a closed stream a moment later, so the new one is retried briefly.
      streams[0].abort();
      streams[0] = new AbortController();
      let again = await fetch(url, { signal: streams[0].signal });
      for (let attempt = 0; again.status === 429 && attempt < 20; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 50));
        again = await fetch(url, { signal: streams[0].signal });
      }
      expect(again.status).toBe(200);
    } finally {
      streams.forEach((abort) => abort.abort());
    }
  });

  it('serves the signals as an event stream anyone can open, with no data in them', async () => {
    const a = await service('A');
    const server = http().listening ? http() : http().listen(0);
    const { port } = server.address() as AddressInfo;
    const abort = new AbortController();
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/stream`, { signal: abort.signal });
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toContain('text/event-stream');

      const reader = response.body!.getReader();
      await request(server).post('/api/tickets').send({ serviceId: a.id }).expect(201);
      let text = '';
      while (!text.includes('\n\n')) {
        const { value, done } = await reader.read();
        if (done) break;
        text += new TextDecoder().decode(value);
      }
      const lines = text.split('\n').map((line) => line.trim());
      expect(lines).toContain('event: changed');
      expect(lines.filter((line) => line.startsWith('data:'))).toEqual(['data:']);
    } finally {
      // The app closes the server in afterAll; here only the stream is ended.
      abort.abort();
    }
  });
});

describe('stream connections counted per IP and in total (D-024)', () => {
  it('refuses past the total limit across IPs, and frees a place when a stream closes', () => {
    const connections = new StreamConnections();
    for (let index = 0; index < MAX_STREAMS; index += 1) {
      expect(connections.open(`ip-${index % 100}`)).toBe(true);
    }

    expect(connections.open('another-ip')).toBe(false);
    connections.close('ip-0');
    expect(connections.open('another-ip')).toBe(true);
  });

  it('refuses past the per-IP limit without affecting another IP', () => {
    const connections = new StreamConnections();
    for (let index = 0; index < MAX_STREAMS_PER_IP; index += 1) {
      expect(connections.open('203.0.113.9')).toBe(true);
    }

    expect(connections.open('203.0.113.9')).toBe(false);
    expect(connections.open('203.0.113.10')).toBe(true);
  });

  it('keeps the limits approved in D-024', () => {
    expect(MAX_STREAMS_PER_IP).toBe(200);
    expect(MAX_STREAMS).toBe(2000);
  });
});
