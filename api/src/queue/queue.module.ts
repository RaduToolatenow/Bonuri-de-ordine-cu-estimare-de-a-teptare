import { Module } from '@nestjs/common';
import { TicketLimitService } from './ticket-limit';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';

@Module({
  controllers: [TicketsController],
  providers: [TicketsService, TicketLimitService],
  exports: [TicketLimitService],
})
export class QueueModule {}
