import { Module } from '@nestjs/common';
import { AbsentSettingService } from './absent-setting';
import { ConsoleController } from './console.controller';
import { ConsoleService } from './console.service';
import { DisplayController } from './display.controller';
import { DisplayService } from './display.service';
import { KioskSettingService } from './kiosk-setting';
import { QueueEvents } from './queue-events';
import { StreamController } from './stream.controller';
import { TicketLimitService } from './ticket-limit';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';

@Module({
  controllers: [TicketsController, ConsoleController, DisplayController, StreamController],
  providers: [TicketsService, TicketLimitService, ConsoleService, AbsentSettingService, KioskSettingService, DisplayService, QueueEvents],
  exports: [TicketLimitService, AbsentSettingService, KioskSettingService, QueueEvents],
})
export class QueueModule {}
