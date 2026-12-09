import { clearDatabase, createTestApp, TestApp } from './helpers';

describe('rules held by the database', () => {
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

  async function serviceAndCounter() {
    const service = await ctx.prisma.service.create({ data: { letter: 'A', name: 'Adeverințe', initialDurationSec: 180 } });
    const counter = await ctx.prisma.counter.create({ data: { name: 'Ghișeul 1' } });
    return { service, counter };
  }

  const today = new Date('2026-12-04');

  it('rejects a second ticket with the same number for the same service and day', async () => {
    const { service } = await serviceAndCounter();
    await ctx.prisma.ticket.create({ data: { serviceId: service.id, issuingServiceId: service.id, serviceDay: today, number: 1 } });

    await expect(
      ctx.prisma.ticket.create({ data: { serviceId: service.id, issuingServiceId: service.id, serviceDay: today, number: 1 } }),
    ).rejects.toThrow();
  });

  it('lets a counter have only one called or serving ticket at a time', async () => {
    const { service, counter } = await serviceAndCounter();
    await ctx.prisma.ticket.create({
      data: { serviceId: service.id, issuingServiceId: service.id, serviceDay: today, number: 1, status: 'CALLED', counterId: counter.id },
    });

    await expect(
      ctx.prisma.ticket.create({
        data: { serviceId: service.id, issuingServiceId: service.id, serviceDay: today, number: 2, status: 'SERVING', counterId: counter.id },
      }),
    ).rejects.toThrow();
    // A finished ticket at the same counter is fine.
    await ctx.prisma.ticket.create({
      data: { serviceId: service.id, issuingServiceId: service.id, serviceDay: today, number: 3, status: 'DONE', counterId: counter.id },
    });
  });

  it('keeps the ticket history append-only (D-009)', async () => {
    const { service } = await serviceAndCounter();
    const ticket = await ctx.prisma.ticket.create({ data: { serviceId: service.id, issuingServiceId: service.id, serviceDay: today, number: 1 } });
    const event = await ctx.prisma.ticketEvent.create({ data: { ticketId: ticket.id, kind: 'CREATED' } });

    await expect(ctx.prisma.ticketEvent.update({ where: { id: event.id }, data: { kind: 'CALLED' } })).rejects.toThrow(
      /append-only/,
    );
    await expect(ctx.prisma.ticketEvent.delete({ where: { id: event.id } })).rejects.toThrow(/append-only/);
  });

  it('rejects a break that ends before it starts', async () => {
    const { counter } = await serviceAndCounter();

    await expect(
      ctx.prisma.counterBreak.create({
        data: { counterId: counter.id, startsAt: new Date('2026-12-04T12:00:00Z'), endsAt: new Date('2026-12-04T11:00:00Z') },
      }),
    ).rejects.toThrow();
  });

  it('rejects a service with a duration that is not positive', async () => {
    await expect(
      ctx.prisma.service.create({ data: { letter: 'B', name: 'Burse', initialDurationSec: 0 } }),
    ).rejects.toThrow();
  });

  it('pins the search_path of every function it defines, so no caller can redirect its lookups', async () => {
    const functions = await ctx.prisma.$queryRaw<{ name: string; config: string[] | null }[]>`
      SELECT p.proname AS name, p.proconfig AS config
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'`;

    expect(functions.map(({ name }) => name)).toContain('ticket_events_append_only');
    for (const { name, config } of functions) {
      expect({ name, pinned: (config ?? []).some((setting) => setting.startsWith('search_path=')) }).toEqual({ name, pinned: true });
    }
  });
});
