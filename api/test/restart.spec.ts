import request from 'supertest';
import { Role } from '../src/generated/prisma/enums';
import { clearDatabase, createTestApp, signedIn, TestApp } from './helpers';

describe('a server restart (T-04)', () => {
  let ctx: TestApp;

  afterEach(async () => {
    await ctx.close();
  });

  it('loses no ticket and no order: the called ticket stays called and the next call follows arrival order', async () => {
    ctx = await createTestApp();
    await clearDatabase(ctx.prisma);
    const a = await ctx.prisma.service.create({ data: { letter: 'A', name: 'Serviciul A', initialDurationSec: 180 } });
    const desk = await ctx.prisma.counter.create({ data: { name: 'Ghișeul 1', services: { create: [{ serviceId: a.id }] } } });
    const taken: { publicToken: string }[] = [];
    for (let n = 0; n < 3; n++) {
      taken.push((await request(ctx.app.getHttpServer()).post('/api/tickets').send({ serviceId: a.id }).expect(201)).body);
    }
    const before = await signedIn(ctx, 'operator@test.example', Role.OPERATOR);
    await before.agent.put('/api/console/counter').send({ counterId: desk.id }).expect(200);
    await before.agent.post('/api/console/call').expect(200);
    await ctx.close();

    ctx = await createTestApp();
    const firstPage = await request(ctx.app.getHttpServer()).get(`/api/tickets/${taken[0].publicToken}`).expect(200);
    expect(firstPage.body).toMatchObject({ code: 'A001', status: 'CALLED', counterName: 'Ghișeul 1' });
    const lastPage = await request(ctx.app.getHttpServer()).get(`/api/tickets/${taken[2].publicToken}`).expect(200);
    expect(lastPage.body).toMatchObject({ code: 'A003', status: 'WAITING', ahead: 1 });

    const after = await signedIn(ctx, 'operator2@test.example', Role.OPERATOR);
    await after.agent.put('/api/console/counter').send({ counterId: desk.id }).expect(200);
    const current = await after.agent.get('/api/console').expect(200);
    expect(current.body.current).toMatchObject({ code: 'A001', status: 'CALLED' });
    await after.agent.post('/api/console/start').expect(200);
    await after.agent.post('/api/console/finish').expect(200);
    const next = await after.agent.post('/api/console/call').expect(200);
    expect(next.body.code).toBe('A002');
  });
});
