import { BadRequestException, Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Req } from '@nestjs/common';
import { Request } from 'express';
import { clientIp } from '../client-ip';
import { AppointmentCodeDto } from './appointments.dto';
import { KioskSettingService } from './kiosk-setting';
import { PushConfig, PushNotifier } from './push-notifier.service';
import { PushSubscriptionDto, TakeTicketDto } from './tickets.dto';
import { AppointmentTicket, PublicTicket, TakenTicket, TicketsService } from './tickets.service';

const TOKEN_PIPE = new ParseUUIDPipe({ exceptionFactory: () => new BadRequestException('Linkul bonului nu este valid.') });

/** Public routes: the kiosk and the phone page need no account (Q-007, D-012). */
@Controller()
export class TicketsController {
  constructor(
    private readonly tickets: TicketsService,
    private readonly kioskSetting: KioskSettingService,
    private readonly notifier: PushNotifier,
  ) {}

  /** D-018: what the kiosk needs before anyone signs in. */
  @Get('kiosk')
  async kiosk(): Promise<{ resetAfterSec: number }> {
    return { resetAfterSec: (await this.kioskSetting.get()).seconds };
  }

  @Get('services')
  services() {
    return this.tickets.activeServices();
  }

  @Post('tickets')
  take(@Body() body: TakeTicketDto, @Req() request: Request): Promise<TakenTicket> {
    return this.tickets.take(body.serviceId, clientIp(request));
  }

  /** D-028: the ticket of an appointment, for the code staff gave the client. */
  @Post('tickets/appointment')
  takeForAppointment(@Body() body: AppointmentCodeDto, @Req() request: Request): Promise<AppointmentTicket> {
    return this.tickets.takeForAppointment(body.code, clientIp(request));
  }

  @Get('tickets/:token')
  show(@Param('token', TOKEN_PIPE) token: string): Promise<PublicTicket> {
    return this.tickets.byToken(token);
  }

  /** D-027: what the ticket page needs to subscribe, and the number it promises. */
  @Get('push')
  push(): Promise<PushConfig> {
    return this.notifier.config();
  }

  @Put('tickets/:token/push')
  @HttpCode(204)
  subscribe(@Param('token', TOKEN_PIPE) token: string, @Body() body: PushSubscriptionDto): Promise<void> {
    return this.notifier.subscribe(token, { endpoint: body.endpoint, p256dh: body.keys.p256dh, auth: body.keys.auth });
  }
}
