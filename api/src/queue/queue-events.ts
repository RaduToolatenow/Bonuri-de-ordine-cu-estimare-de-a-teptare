import { Injectable } from '@nestjs/common';
import { Observable, Subject } from 'rxjs';

/**
 * D-017: the in-process bus of D-004. A write that changed tickets, counters or services calls
 * `changed()` once it has committed; the stream passes on a bare signal, never the data.
 */
@Injectable()
export class QueueEvents {
  private readonly changes = new Subject<void>();

  changed(): void {
    this.changes.next();
  }

  stream(): Observable<void> {
    return this.changes.asObservable();
  }
}
