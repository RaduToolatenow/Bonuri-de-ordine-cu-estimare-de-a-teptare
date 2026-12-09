import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import { Request } from 'express';
import { clientIp } from '../client-ip';
import { KioskSettingService } from './kiosk-setting';
import { TakeTicketDto } from './tickets.dto';
import { PublicTicket, TakenTicket, TicketsService } from './tickets.service';

const TOKEN_PIPE = new ParseUUIDPipe({ exceptionFactory: () => new BadRequestException('Linkul bonului nu este valid.') });

/** Public routes: the kiosk and the phone page need no account (Q-007, D-012). */
@Controller()
export class TicketsController {
  constructor(
    private readonly tickets: TicketsService,
    private readonly kioskSetting: KioskSettingService,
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

  @Get('tickets/:token')
  show(@Param('token', TOKEN_PIPE) token: string): Promise<PublicTicket> {
    return this.tickets.byToken(token);
  }
}
