import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Ticket } from '../generated/prisma/client';
import { TicketEventKind } from '../generated/prisma/enums';
import { isUniqueViolation } from '../prisma/db-errors';
import { PrismaService } from '../prisma/prisma.service';
import { AbsentSettingService } from './absent-setting';
import { applyAction, ConsoleAction } from './domain/console-actions';
import { CallStateService } from './call-state';
import { laneOf } from './domain/call-order';
import { nextTicket } from './domain/next-ticket';
import { QueueTicket } from './domain/position';
import { serviceDay } from './domain/service-day';
import { PushNotifier } from './push-notifier.service';
import { QueueEvents } from './queue-events';
import { SessionCounter } from './counter-session';
import { dayColumn, ticketCode } from './tickets.service';

/** What the console shows about the ticket at the counter. */
export interface ConsoleTicket {
  id: string;
  code: string;
  serviceName: string;
  status: string;
  callCount: number;
  calledAt: Date | null;
  startedAt: Date | null;
}

export interface ConsoleOverview {
  counter: { id: string; name: string };
  current: ConsoleTicket | null;
  waiting: number;
}

const ACTIVE: Ticket['status'][] = ['CALLED', 'SERVING'];
const BUSY = 'Ai deja un bon la ghișeu. Termină-l sau transferă-l.';
const EVENT_OF: Record<ConsoleAction, TicketEventKind> = {
  recall: 'RECALLED',
  start: 'STARTED',
  finish: 'FINISHED',
  absent: 'ABSENT',
  transfer: 'TRANSFERRED',
};
const WITH_NAMES = { service: true, issuingService: true } as const;

type Tx = Prisma.TransactionClient;
type NamedTicket = Prisma.TicketGetPayload<{ include: typeof WITH_NAMES }>;

function toConsoleTicket(ticket: NamedTicket): ConsoleTicket {
  return {
    id: ticket.id,
    code: ticketCode(ticket.issuingService.letter, ticket.number),
    serviceName: ticket.service.name,
    status: ticket.status,
    callCount: ticket.callCount,
    calledAt: ticket.calledAt,
    startedAt: ticket.startedAt,
  };
}

/** R-05: the counter console. Rules come from domain/; one transaction per action, with its event (D-009). */
@Injectable()
export class ConsoleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly absentSetting: AbsentSettingService,
    private readonly events: QueueEvents,
    private readonly callState: CallStateService,
    private readonly notifier: PushNotifier,
  ) {}

  /** D-013: the counter must exist and be open. */
  async pickCounter(counterId: string): Promise<{ id: string; name: string }> {
    const counter = await this.prisma.counter.findUnique({ where: { id: counterId } });
    if (!counter) {
      throw new NotFoundException('Ghișeul nu există.');
    }
    if (!counter.active) {
      throw new BadRequestException('Ghișeul nu este deschis.');
    }
    return { id: counter.id, name: counter.name };
  }

  async overview(counter: SessionCounter): Promise<ConsoleOverview> {
    const current = await this.prisma.ticket.findFirst({
      where: { counterId: counter.id, status: { in: ACTIVE } },
      include: WITH_NAMES,
    });
    const waiting = await this.prisma.ticket.count({
      where: { status: 'WAITING', serviceDay: dayColumn(new Date()), serviceId: { in: counter.serviceIds } },
    });
    return { counter: { id: counter.id, name: counter.name }, current: current && toConsoleTicket(current), waiting };
  }

  /** T-02: the WAITING rows are locked, so a second counter waits and then no longer sees the ticket taken. */
  async call(counter: SessionCounter, actorUserId: string): Promise<ConsoleTicket> {
    try {
      const outcome = await this.prisma.$transaction(async (tx) => {
        if (await tx.ticket.count({ where: { counterId: counter.id, status: { in: ACTIVE } } })) {
          throw new ConflictException(BUSY);
        }
        const now = new Date();
        const waiting = await this.lockWaiting(tx, counter.serviceIds);
        // Read after the lock: a counter calling at the same moment has committed its lane (D-026).
        const state = await this.callState.state(dayColumn(now), tx);
        const next = nextTicket(counter.serviceIds, waiting, state, now);
        if (!next) {
          throw new NotFoundException('Nu este niciun bon în așteptare.');
        }
        const called = await tx.ticket.update({
          where: { id: next.id },
          data: { status: 'CALLED', counterId: counter.id, callCount: 1, calledAt: now },
          include: WITH_NAMES,
        });
        const lane = laneOf(next, state.rule, now);
        await tx.ticketEvent.create({
          data: { ticketId: next.id, kind: 'CALLED', counterId: counter.id, serviceId: next.serviceId, actorUserId, lane, at: now },
        });
        return toConsoleTicket(called);
      });
      this.events.changed();
      void this.notifier.turn(outcome.id);
      return outcome;
    } catch (error) {
      // The index tickets_one_active_per_counter: the same counter called twice at once.
      throw isUniqueViolation(error) ? new ConflictException(BUSY) : error;
    }
  }

  private lockWaiting(tx: Tx, serviceIds: string[]): Promise<QueueTicket[]> {
    if (serviceIds.length === 0) return Promise.resolve([]);
    // D-026: the marks the call order needs; a category counts only while active.
    return tx.$queryRaw<QueueTicket[]>`
      SELECT t.id, t.service_id AS "serviceId", t.number, t.created_at AS "createdAt", t.status::text AS status, t.urgent,
        CASE WHEN c.active THEN t.priority_category_id END AS "priorityCategoryId", a.window_start AS "appointmentStart"
      FROM tickets t
      LEFT JOIN priority_categories c ON c.id = t.priority_category_id
      LEFT JOIN appointments a ON a.id = t.appointment_id
      WHERE t.status = 'WAITING' AND t.service_day = ${serviceDay(new Date())}::date AND t.service_id IN (${Prisma.join(serviceIds.map((id) => Prisma.sql`${id}::uuid`))})
      FOR UPDATE OF t`;
  }

  /** D-015: recall, start, finish, absent or transfer the ticket at the counter. */
  async act(counter: SessionCounter, actorUserId: string, action: ConsoleAction, transferTo?: string): Promise<ConsoleTicket> {
    if (action === 'transfer') await this.mustBeOpenService(transferTo);
    const { calls } = await this.absentSetting.get();
    const outcome = await this.prisma.$transaction(async (tx) => {
      const ticket = await tx.ticket.findFirst({ where: { counterId: counter.id, status: { in: ACTIVE } } });
      if (!ticket) {
        throw new ConflictException('Nu ai niciun bon la ghișeu.');
      }
      const result = applyAction(action, ticket, calls, transferTo);
      if (!result.ok) {
        throw new ConflictException(result.reason);
      }
      const now = new Date();
      const data: Prisma.TicketUncheckedUpdateManyInput = { status: result.status, callCount: result.callCount };
      if (action === 'start') data.startedAt = now;
      if (action === 'finish') data.finishedAt = now;
      if (action === 'transfer') Object.assign(data, { serviceId: transferTo, counterId: null, calledAt: null, startedAt: null });
      // Guarded by the state read above: a double click finds the ticket changed and is refused.
      const changed = await tx.ticket.updateMany({ where: { id: ticket.id, status: ticket.status, callCount: ticket.callCount }, data });
      if (changed.count === 0) {
        throw new ConflictException('Bonul s-a schimbat între timp. Reîncarcă.');
      }
      const serviceId = action === 'transfer' ? transferTo : ticket.serviceId;
      await tx.ticketEvent.create({ data: { ticketId: ticket.id, kind: EVENT_OF[action], counterId: counter.id, serviceId, actorUserId, at: now } });
      return toConsoleTicket(await tx.ticket.findUniqueOrThrow({ where: { id: ticket.id }, include: WITH_NAMES }));
    });
    this.events.changed();
    if (action === 'recall') void this.notifier.turn(outcome.id);
    return outcome;
  }

  private async mustBeOpenService(serviceId: string | undefined): Promise<void> {
    const service = serviceId ? await this.prisma.service.findUnique({ where: { id: serviceId } }) : null;
    if (!service?.active) {
      throw new BadRequestException('Serviciul ales nu este disponibil.');
    }
  }
}
