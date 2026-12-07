import { Module } from '@nestjs/common';
import { QueueModule } from '../queue/queue.module';
import { AdminController } from './admin.controller';
import { CountersController } from './counters.controller';

@Module({ imports: [QueueModule], controllers: [AdminController, CountersController] })
export class AdminModule {}
