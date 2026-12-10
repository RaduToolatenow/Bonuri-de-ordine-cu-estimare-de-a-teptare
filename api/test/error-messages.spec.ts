import type { ArgumentsHost } from '@nestjs/common';
import request from 'supertest';
import { ErrorMessagesFilter } from '../src/error-messages';
import { Role } from '../src/generated/prisma/enums';
import { clearDatabase, createTestApp, signedIn, TestApp } from './helpers';

describe('errors the framework raises reach the client in Romanian (C-001)', () => {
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

  it('answers a body that is not valid JSON with 400 and a Romanian message', async () => {
    const res = await request(http()).post('/api/auth/login').set('Content-Type', 'application/json').send('{rău');

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Cererea nu poate fi citită.');
  });

  it('answers an unknown field with 400 and a Romanian message', async () => {
    const res = await request(http()).post('/api/tickets').send({ serviceId: '00000000-0000-4000-8000-000000000000', extra: 1 });

    expect(res.status).toBe(400);
    expect(res.body.message).toEqual(['Cererea conține un câmp necunoscut.']);
  });

  it('answers a body over the size limit with 413 and a Romanian message', async () => {
    const res = await request(http()).post('/api/auth/login').send({ email: 'a@test.example', password: 'x'.repeat(200_000) });

    expect(res.status).toBe(413);
    expect(res.body.message).toBe('Cererea este prea mare.');
  });

  it('answers an unknown API route with 404 and a Romanian message, without echoing the path', async () => {
    const get = await request(http()).get('/api/nimic');
    const remove = await request(http()).delete('/api/services');

    expect(get.status).toBe(404);
    expect(get.body.message).toBe('Adresa nu există.');
    expect(remove.status).toBe(404);
    expect(remove.body.message).toBe('Adresa nu există.');
  });

  it('answers a bad id in an admin route with 400 and a Romanian message', async () => {
    const { agent } = await signedIn(ctx, 'admin@test.example', Role.ADMIN);

    const res = await agent.patch('/api/admin/services/nu-e-id').send({ active: false });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Id-ul nu este valid.');
  });

  it('passes the Romanian messages the app sets through unchanged', async () => {
    const unauthorized = await request(http()).get('/api/auth/me');
    const unknownTicket = await request(http()).get('/api/tickets/00000000-0000-4000-8000-000000000000');

    expect(unauthorized.status).toBe(401);
    expect(unauthorized.body.message).toBe('Autentifică-te.');
    expect(unknownTicket.status).toBe(404);
    expect(unknownTicket.body.message).toBe('Bonul nu există.');
  });

  it('answers an unexpected error with 500 and a Romanian message, never its details', () => {
    let status = 0;
    let body: unknown;
    const response = {
      status: (code: number) => {
        status = code;
        return response;
      },
      json: (sent: unknown) => {
        body = sent;
      },
    };
    const host = { switchToHttp: () => ({ getResponse: () => response, getRequest: () => ({ method: 'GET', url: '/api/x' }) }) } as unknown as ArgumentsHost;

    new ErrorMessagesFilter().catch(new Error('conexiunea la baza de date a căzut: parola=secret'), host);

    expect(status).toBe(500);
    expect(body).toEqual({ statusCode: 500, message: 'A apărut o eroare. Încearcă din nou.', error: 'Internal Server Error' });
  });
});
