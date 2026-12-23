import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CallState, Lane, normalCallsSincePriority } from './domain/call-order';
import { QueueTicket } from './domain/position';
import { PrioritySettingsService } from './priority-settings';

type Db = PrismaService | Prisma.TransactionClient;

/** What a waiting ticket needs for the call order (D-026), with Prisma. */
export const QUEUE_FIELDS = {
  id: true,
  serviceId: true,
  number: true,
  createdAt: true,
  status: true,
  urgent: true,
  priorityCategoryId: true,
  priorityCategory: { select: { active: true } },
  appointment: { select: { windowStart: true } },
} as const;

type QueueRow = Prisma.TicketGetPayload<{ select: typeof QUEUE_FIELDS }>;

/** D-026: an inactive category does not count, so it is left out here. */
export function toQueueTicket(row: QueueRow): QueueTicket {
  return {
    id: row.id,
    serviceId: row.serviceId,
    number: row.number,
    createdAt: row.createdAt,
    status: row.status,
    urgent: row.urgent,
    priorityCategoryId: row.priorityCategory?.active ? row.priorityCategoryId : null,
    appointmentStart: row.appointment?.windowStart ?? null,
  };
}

/** D-026: loads the waiting tickets with their marks, and the state the call order starts from. */
@Injectable()
export class CallStateService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: PrioritySettingsService,
  ) {}

  async waiting(day: Date): Promise<QueueTicket[]> {
    const rows = await this.prisma.ticket.findMany({ where: { serviceDay: day, status: 'WAITING' }, select: QUEUE_FIELDS });
    return rows.map(toQueueTicket);
  }

  /** The rule, and per service the normal calls of the day since its last priority call. */
  async state(day: Date, db: Db = this.prisma): Promise<CallState> {
    const [rule, events] = await Promise.all([
      this.settings.rule(),
      db.ticketEvent.findMany({
        where: { kind: 'CALLED', ticket: { serviceDay: day } },
        orderBy: { id: 'asc' },
        select: { serviceId: true, lane: true },
      }),
    ]);
    const lanes = new Map<string, (Lane | null)[]>();
    for (const { serviceId, lane } of events) {
      if (!serviceId) continue;
      const list = lanes.get(serviceId) ?? [];
      list.push(lane);
      lanes.set(serviceId, list);
    }
    const counts = [...lanes].map(([serviceId, list]) => [serviceId, normalCallsSincePriority(list)]);
    return { rule, normalCallsSincePriority: Object.fromEntries(counts) };
  }
}
