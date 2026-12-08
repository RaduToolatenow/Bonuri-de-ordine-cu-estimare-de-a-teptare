import { Module } from '@nestjs/common';
import { AbsentSettingService } from './absent-setting';
import { ConsoleController } from './console.controller';
import { ConsoleService } from './console.service';
import { TicketLimitService } from './ticket-limit';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';

@Module({
  controllers: [TicketsController, ConsoleController],
  providers: [TicketsService, TicketLimitService, ConsoleService, AbsentSettingService],
  exports: [TicketLimitService, AbsentSettingService],
})
export class QueueModule {}
