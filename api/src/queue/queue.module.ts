import { Module } from '@nestjs/common';
import { AbsentSettingService } from './absent-setting';
import { ConsoleController } from './console.controller';
import { ConsoleService } from './console.service';
import { DisplayController } from './display.controller';
import { DisplayService } from './display.service';
import { EstimateSettingService } from './estimate-setting';
import { EstimateService } from './estimate.service';
import { KioskSettingService } from './kiosk-setting';
import { QueueEvents } from './queue-events';
import { StreamConnections } from './stream-connections';
import { StreamController } from './stream.controller';
import { TicketLimitService } from './ticket-limit';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';

@Module({
  controllers: [TicketsController, ConsoleController, DisplayController, StreamController],
  providers: [TicketsService, TicketLimitService, ConsoleService, AbsentSettingService, KioskSettingService, EstimateSettingService, EstimateService, DisplayService, QueueEvents, StreamConnections],
  exports: [TicketLimitService, AbsentSettingService, KioskSettingService, EstimateSettingService, QueueEvents],
})
export class QueueModule {}
