import { ConflictException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Subscription } from 'rxjs';
import { TicketStatus } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { CallStateService, QUEUE_FIELDS, toQueueTicket } from './call-state';
import { nearTurnDue } from './domain/near-turn';
import { position } from './domain/position';
import { NotifySettingService } from './notify-setting';
import { PushMessage, PushSender, PushTarget } from './push-sender';
import { QueueEvents } from './queue-events';
import { dayColumn, ticketCode } from './tickets.service';

/** A subscription stays only while its ticket waits or is called (D-027). */
const NOTIFIABLE: TicketStatus[] = ['WAITING', 'CALLED'];

export interface PushConfig {
  publicKey: string;
  ahead: number;
}

/** "de" from 20 on, as in "20 de persoane" (the same rule as web/src/console-text.ts). */
function withDe(n: number): string {
  const lastTwo = n % 100;
  return lastTwo === 0 || lastTwo >= 20 ? `${n} de` : String(n);
}

function nearText(code: string, ahead: number): string {
  if (ahead === 0) return `Bonul ${code}: urmezi.`;
  if (ahead === 1) return `Bonul ${code}: mai este o persoană înaintea ta.`;
  return `Bonul ${code}: mai sunt ${withDe(ahead)} persoane înaintea ta.`;
}

const pageOf = (publicToken: string) => `/bon/${publicToken}`;

/**
 * D-027, R-08: phone notifications. After every committed change (the bus of D-017) one pass
 * deletes the subscriptions no longer useful and sends "turn is near" once; the console asks for
 * "your turn" after a call or a recall. Nothing here throws into a queue action.
 */
@Injectable()
export class PushNotifier implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PushNotifier.name);
  private listening?: Subscription;
  private running: Promise<void> | null = null;
  private again = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly sender: PushSender,
    private readonly events: QueueEvents,
    private readonly callState: CallStateService,
    private readonly setting: NotifySettingService,
  ) {}

  onModuleInit(): void {
    this.listening = this.events.stream().subscribe(() => void this.check());
  }

  async onModuleDestroy(): Promise<void> {
    this.listening?.unsubscribe();
    await this.running;
  }

  async config(): Promise<PushConfig> {
    return { publicKey: this.sender.publicKey(), ahead: (await this.setting.get()).count };
  }

  /** Saves the ticket's subscription, replacing an earlier one; a ticket already near hears at once. */
  async subscribe(publicToken: string, target: PushTarget): Promise<void> {
    const ticket = await this.prisma.ticket.findUnique({ where: { publicToken }, select: { id: true, status: true } });
    if (!ticket) {
      throw new NotFoundException('Bonul nu există.');
    }
    if (!NOTIFIABLE.includes(ticket.status)) {
      throw new ConflictException('Bonul nu mai este în coadă.');
    }
    await this.prisma.pushSubscription.upsert({ where: { ticketId: ticket.id }, create: { ticketId: ticket.id, ...target }, update: target });
    void this.check();
  }

  /** Runs one pass; changes that come during a pass run one more pass after it, not one each. */
  check(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = this.passes().finally(() => (this.running = null));
    return this.running;
  }

  /** "Your turn", after a call or a recall has committed. */
  async turn(ticketId: string): Promise<void> {
    try {
      const subscription = await this.prisma.pushSubscription.findUnique({
        where: { ticketId },
        include: { ticket: { include: { issuingService: true, counter: true } } },
      });
      const ticket = subscription?.ticket;
      if (!subscription || !ticket?.counter) return;
      const code = ticketCode(ticket.issuingService.letter, ticket.number);
      await this.deliver(subscription, { title: 'E rândul tău', body: `Bonul ${code}: mergi la ${ticket.counter.name}.`, url: pageOf(ticket.publicToken) });
    } catch (error) {
      this.logger.warn(`The "your turn" notification failed: ${(error as Error).message}`);
    }
  }

  private async passes(): Promise<void> {
    do {
      this.again = false;
      try {
        await this.pass();
      } catch (error) {
        this.logger.warn(`A notification pass failed: ${(error as Error).message}`);
      }
    } while (this.again);
  }

  private async pass(): Promise<void> {
    // Most changes come with nobody subscribed: one cheap read, and nothing else.
    if (!(await this.prisma.pushSubscription.findFirst({ select: { id: true } }))) return;
    const now = new Date();
    const day = dayColumn(now);
    await this.prisma.pushSubscription.deleteMany({
      where: { OR: [{ ticket: { status: { notIn: NOTIFIABLE } } }, { ticket: { serviceDay: { lt: day } } }] },
    });
    const due = await this.prisma.pushSubscription.findMany({
      where: { nearSentAt: null, ticket: { status: 'WAITING', serviceDay: day } },
      include: { ticket: { select: { ...QUEUE_FIELDS, publicToken: true, issuingService: { select: { letter: true } } } } },
    });
    if (due.length === 0) return;
    const [queue, state, limit] = await Promise.all([this.callState.waiting(day), this.callState.state(day), this.setting.get()]);
    for (const subscription of due) {
      const { ticket } = subscription;
      const ahead = position(toQueueTicket(ticket), queue, state, now);
      if (!nearTurnDue(ahead, limit.count)) continue;
      // The guard makes "once" hold even if another pass got here first.
      const claimed = await this.prisma.pushSubscription.updateMany({ where: { id: subscription.id, nearSentAt: null }, data: { nearSentAt: now } });
      if (claimed.count === 0) continue;
      const code = ticketCode(ticket.issuingService.letter, ticket.number);
      await this.deliver(subscription, { title: 'Rândul tău se apropie', body: nearText(code, ahead), url: pageOf(ticket.publicToken) });
    }
  }

  private async deliver(subscription: PushTarget & { id: string }, message: PushMessage): Promise<void> {
    const result = await this.sender.send(subscription, message);
    if (result === 'gone') {
      await this.prisma.pushSubscription.deleteMany({ where: { id: subscription.id } });
    }
  }
}
