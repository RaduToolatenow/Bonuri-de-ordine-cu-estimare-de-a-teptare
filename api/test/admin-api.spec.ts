import request from 'supertest';
import { Role } from '../src/generated/prisma/enums';
import { clearDatabase, createTestApp, signedIn, TestApp } from './helpers';

describe('admin configuration: services, counters, breaks (R-01)', () => {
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

  const admin = () => signedIn(ctx, 'admin@test.example', Role.ADMIN);

  it('lets only an ADMIN change the configuration', async () => {
    await request(ctx.app.getHttpServer()).post('/api/admin/services').send({}).expect(401);
    for (const role of [Role.CLIENT, Role.OPERATOR, Role.SUPERVISOR]) {
      const { agent } = await signedIn(ctx, `${role.toLowerCase()}@test.example`, role);
      await agent.post('/api/admin/services').send({ letter: 'A', name: 'Recoltare', initialDurationSec: 180 }).expect(403);
    }
  });

  it('creates and edits a service; the public list shows only active ones', async () => {
    const { agent } = await admin();
    const created = await agent
      .post('/api/admin/services')
      .send({ letter: 'A', name: 'Recoltare analize', initialDurationSec: 180 })
      .expect(201);
    await agent.post('/api/admin/services').send({ letter: 'B', name: 'Internări', initialDurationSec: 600 }).expect(201);

    await agent.patch(`/api/admin/services/${created.body.id}`).send({ active: false }).expect(200);

    const list = await request(ctx.app.getHttpServer()).get('/api/services').expect(200);
    expect(list.body).toEqual([expect.objectContaining({ letter: 'B', name: 'Internări' })]);
  });

  it('refuses a duplicate letter with 409 and a bad service with 400', async () => {
    const { agent } = await admin();
    await agent.post('/api/admin/services').send({ letter: 'A', name: 'Recoltare', initialDurationSec: 180 }).expect(201);

    await agent.post('/api/admin/services').send({ letter: 'A', name: 'Altceva', initialDurationSec: 60 }).expect(409);
    await agent.post('/api/admin/services').send({ letter: 'ab', name: 'X', initialDurationSec: 60 }).expect(400);
    await agent.post('/api/admin/services').send({ letter: 'C', name: 'X', initialDurationSec: 0 }).expect(400);
  });

  it('sets the services a counter serves, and staff can list counters with them', async () => {
    const { agent } = await admin();
    const a = await agent.post('/api/admin/services').send({ letter: 'A', name: 'Recoltare', initialDurationSec: 180 });
    const b = await agent.post('/api/admin/services').send({ letter: 'B', name: 'Internări', initialDurationSec: 600 });
    const counter = await agent.post('/api/admin/counters').send({ name: 'Ghișeul 1' }).expect(201);

    await agent.put(`/api/admin/counters/${counter.body.id}/services`).send({ serviceIds: [a.body.id, b.body.id] }).expect(200);

    const operator = await signedIn(ctx, 'operator@test.example', Role.OPERATOR);
    const counters = await operator.agent.get('/api/counters').expect(200);
    expect(counters.body).toEqual([
      expect.objectContaining({ name: 'Ghișeul 1', active: true, serviceIds: expect.arrayContaining([a.body.id, b.body.id]) }),
    ]);
  });

  it('adds and removes a break, and refuses one that ends before it starts', async () => {
    const { agent } = await admin();
    const counter = await agent.post('/api/admin/counters').send({ name: 'Ghișeul 1' });

    const added = await agent
      .post(`/api/admin/counters/${counter.body.id}/breaks`)
      .send({ startsAt: '2026-12-08T10:00:00Z', endsAt: '2026-12-08T10:30:00Z' })
      .expect(201);
    await agent
      .post(`/api/admin/counters/${counter.body.id}/breaks`)
      .send({ startsAt: '2026-12-08T11:00:00Z', endsAt: '2026-12-08T10:00:00Z' })
      .expect(400);
    await agent.delete(`/api/admin/counters/${counter.body.id}/breaks/${added.body.id}`).expect(204);

    expect(await ctx.prisma.counterBreak.count()).toBe(0);
  });

  it("lists a counter's breaks that end at or after `from`, by start time (D-020)", async () => {
    const { agent } = await admin();
    const one = (await agent.post('/api/admin/counters').send({ name: 'Ghișeul 1' })).body.id as string;
    const two = (await agent.post('/api/admin/counters').send({ name: 'Ghișeul 2' })).body.id as string;
    const add = (counterId: string, startsAt: string, endsAt: string) =>
      agent.post(`/api/admin/counters/${counterId}/breaks`).send({ startsAt, endsAt }).expect(201);
    await add(one, '2026-12-09T10:00:00Z', '2026-12-09T10:30:00Z');
    await add(one, '2026-12-11T08:00:00Z', '2026-12-11T08:15:00Z');
    await add(one, '2026-12-09T21:45:00Z', '2026-12-09T22:00:00Z');
    await add(one, '2026-12-10T10:00:00Z', '2026-12-10T10:30:00Z');
    await add(two, '2026-12-10T09:00:00Z', '2026-12-10T09:30:00Z');

    const listed = await agent.get(`/api/admin/counters/${one}/breaks`).query({ from: '2026-12-09T22:00:00.000Z' }).expect(200);

    expect(listed.body).toEqual([
      { id: expect.any(String), startsAt: '2026-12-09T21:45:00.000Z', endsAt: '2026-12-09T22:00:00.000Z' },
      { id: expect.any(String), startsAt: '2026-12-10T10:00:00.000Z', endsAt: '2026-12-10T10:30:00.000Z' },
      { id: expect.any(String), startsAt: '2026-12-11T08:00:00.000Z', endsAt: '2026-12-11T08:15:00.000Z' },
    ]);
  });

  it('refuses to list breaks without a valid `from`, for an unknown counter, or for anyone but an ADMIN (D-020)', async () => {
    const { agent } = await admin();
    const counterId = (await agent.post('/api/admin/counters').send({ name: 'Ghișeul 1' })).body.id as string;
    const { agent: operator } = await signedIn(ctx, 'operator@test.example', Role.OPERATOR);

    await agent.get(`/api/admin/counters/${counterId}/breaks`).expect(400);
    await agent.get(`/api/admin/counters/${counterId}/breaks`).query({ from: 'azi' }).expect(400);
    await agent.get('/api/admin/counters/00000000-0000-4000-8000-000000000000/breaks').query({ from: '2026-12-10T00:00:00Z' }).expect(404);
    await operator.get(`/api/admin/counters/${counterId}/breaks`).query({ from: '2026-12-10T00:00:00Z' }).expect(403);
  });

  it('lets an ADMIN change the ticket limit per IP, within sane bounds (D-012)', async () => {
    const { agent } = await admin();

    await agent.put('/api/admin/settings/ticket-rate-limit').send({ max: 50, windowMinutes: 15 }).expect(200);
    await agent.put('/api/admin/settings/ticket-rate-limit').send({ max: 0, windowMinutes: 15 }).expect(400);

    const shown = await agent.get('/api/admin/settings/ticket-rate-limit').expect(200);
    expect(shown.body).toEqual({ max: 50, windowMinutes: 15 });
  });

  it('lets only an ADMIN set after how many calls a ticket may be marked absent, default 2 (D-015)', async () => {
    const { agent: operator } = await signedIn(ctx, 'operator@test.example', Role.OPERATOR);
    await operator.put('/api/admin/settings/absent-after-calls').send({ calls: 3 }).expect(403);
    const { agent } = await admin();

    const shownDefault = await agent.get('/api/admin/settings/absent-after-calls').expect(200);
    expect(shownDefault.body).toEqual({ calls: 2 });
    await agent.put('/api/admin/settings/absent-after-calls').send({ calls: 0 }).expect(400);
    await agent.put('/api/admin/settings/absent-after-calls').send({ calls: 11 }).expect(400);
    await agent.put('/api/admin/settings/absent-after-calls').send({ calls: 3 }).expect(200);

    const shown = await agent.get('/api/admin/settings/absent-after-calls').expect(200);
    expect(shown.body).toEqual({ calls: 3 });
  });
  it('lets only an ADMIN set after how many seconds the kiosk goes back to the services, default 20 (D-018)', async () => {
    const { agent: operator } = await signedIn(ctx, 'operator@test.example', Role.OPERATOR);
    await operator.put('/api/admin/settings/kiosk-reset').send({ seconds: 30 }).expect(403);
    const { agent } = await admin();

    const shownDefault = await agent.get('/api/admin/settings/kiosk-reset').expect(200);
    expect(shownDefault.body).toEqual({ seconds: 20 });
    await agent.put('/api/admin/settings/kiosk-reset').send({ seconds: 9 }).expect(400);
    await agent.put('/api/admin/settings/kiosk-reset').send({ seconds: 301 }).expect(400);
    await agent.put('/api/admin/settings/kiosk-reset').send({ seconds: 30 }).expect(200);

    const shown = await agent.get('/api/admin/settings/kiosk-reset').expect(200);
    expect(shown.body).toEqual({ seconds: 30 });
  });
  it('lets only an ADMIN set the estimate rule, default 14 days, 10 times, 25th–75th percentile, ± 50% (D-021)', async () => {
    const rule = { windowDays: 28, minSamples: 5, lowPercentile: 10, highPercentile: 90, initialSpreadPercent: 25 };
    const { agent: operator } = await signedIn(ctx, 'operator@test.example', Role.OPERATOR);
    await operator.put('/api/admin/settings/estimate').send(rule).expect(403);
    const { agent } = await admin();

    const shownDefault = await agent.get('/api/admin/settings/estimate').expect(200);
    expect(shownDefault.body).toEqual({ windowDays: 14, minSamples: 10, lowPercentile: 25, highPercentile: 75, initialSpreadPercent: 50 });
    await agent.put('/api/admin/settings/estimate').send({ ...rule, windowDays: 0 }).expect(400);
    await agent.put('/api/admin/settings/estimate').send({ ...rule, minSamples: 0 }).expect(400);
    await agent.put('/api/admin/settings/estimate').send({ ...rule, highPercentile: 101 }).expect(400);
    await agent.put('/api/admin/settings/estimate').send({ ...rule, initialSpreadPercent: 100 }).expect(400);
    const reversed = await agent.put('/api/admin/settings/estimate').send({ ...rule, lowPercentile: 75, highPercentile: 75 }).expect(400);
    expect(reversed.body.message).toBe('Percentila de jos trebuie să fie mai mică decât cea de sus.');
    await agent.put('/api/admin/settings/estimate').send(rule).expect(200);

    const shown = await agent.get('/api/admin/settings/estimate').expect(200);
    expect(shown.body).toEqual(rule);
  });
});
