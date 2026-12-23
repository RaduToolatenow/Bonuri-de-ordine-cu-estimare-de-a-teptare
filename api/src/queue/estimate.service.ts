import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CallState } from './domain/call-order';
import { QueueTicket } from './domain/position';
import { ServiceTimeSample, serviceTimes } from './domain/service-times';
import { EstimateCounter, waitEstimate, WaitEstimate } from './domain/wait-estimate';
import { EstimateSettingService } from './estimate-setting';

const DAY_MS = 24 * 60 * 60 * 1000;

/** D-021: loads what the wait estimate needs and runs it. */
@Injectable()
export class EstimateService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly setting: EstimateSettingService,
  ) {}

  async forTicket(ticket: QueueTicket, waiting: QueueTicket[], state: CallState, now: Date): Promise<WaitEstimate | null> {
    const rule = await this.setting.get();
    const [counters, samples, services] = await Promise.all([
      this.openCounters(now),
      this.samples(new Date(now.getTime() - rule.windowDays * DAY_MS)),
      this.prisma.service.findMany({ select: { id: true, initialDurationSec: true } }),
    ]);
    const initial = Object.fromEntries(services.map((service) => [service.id, service.initialDurationSec]));
    return waitEstimate(ticket, waiting, counters, serviceTimes(samples, initial, rule), state, now);
  }

  private async openCounters(now: Date): Promise<EstimateCounter[]> {
    const counters = await this.prisma.counter.findMany({
      where: { active: true },
      include: {
        services: true,
        breaks: { where: { endsAt: { gt: now } } },
        tickets: { where: { status: { in: ['CALLED', 'SERVING'] } }, select: { serviceId: true, startedAt: true } },
      },
    });
    return counters.map((counter) => ({
      id: counter.id,
      serviceIds: counter.services.map((link) => link.serviceId),
      current: counter.tickets[0] ?? null,
      breaks: counter.breaks,
    }));
  }

  private async samples(from: Date): Promise<ServiceTimeSample[]> {
    const done = await this.prisma.ticket.findMany({
      where: { status: 'DONE', finishedAt: { gte: from }, startedAt: { not: null }, counterId: { not: null } },
      select: { serviceId: true, counterId: true, startedAt: true, finishedAt: true },
    });
    return done.flatMap(({ serviceId, counterId, startedAt, finishedAt }) =>
      counterId && startedAt && finishedAt ? [{ serviceId, counterId, startedAt, finishedAt }] : [],
    );
  }
}
