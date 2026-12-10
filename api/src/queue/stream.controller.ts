import { Controller, HttpException, HttpStatus, MessageEvent, Req, Sse } from '@nestjs/common';
import type { Request } from 'express';
import { finalize, map, Observable } from 'rxjs';
import { clientIp } from '../client-ip';
import { QueueEvents } from './queue-events';
import { StreamConnections } from './stream-connections';

/** T-01, D-017: one public stream; each `changed` tells a screen to reload its own route. */
@Controller('stream')
export class StreamController {
  constructor(
    private readonly events: QueueEvents,
    private readonly connections: StreamConnections,
  ) {}

  @Sse()
  stream(@Req() request: Request): Observable<MessageEvent> {
    // D-024: a limit per IP and in total; the place is freed when the stream closes.
    const ip = clientIp(request);
    if (!this.connections.open(ip)) {
      throw new HttpException(
        { statusCode: HttpStatus.TOO_MANY_REQUESTS, message: 'Prea multe conexiuni de aici. Reîncarcă pagina mai târziu.', error: 'Too Many Requests' },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return this.events.stream().pipe(
      map((): MessageEvent => ({ type: 'changed', data: '' })),
      finalize(() => this.connections.close(ip)),
    );
  }
}
