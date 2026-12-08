import { Controller, MessageEvent, Sse } from '@nestjs/common';
import { map, Observable } from 'rxjs';
import { QueueEvents } from './queue-events';

/** T-01, D-017: one public stream; each `changed` tells a screen to reload its own route. */
@Controller('stream')
export class StreamController {
  constructor(private readonly events: QueueEvents) {}

  @Sse()
  stream(): Observable<MessageEvent> {
    return this.events.stream().pipe(map((): MessageEvent => ({ type: 'changed', data: '' })));
  }
}
