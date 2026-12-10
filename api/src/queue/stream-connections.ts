import { Injectable } from '@nestjs/common';

// D-024: one IP covers a whole waiting room on the clinic's Wi-Fi (D-012), with a wide margin.
export const MAX_STREAMS_PER_IP = 200;
export const MAX_STREAMS = 2000;

/**
 * D-024: the open live streams, per IP and in total. Kept in memory because the streams live in
 * this process (D-004): a restart drops them and this count together.
 */
@Injectable()
export class StreamConnections {
  private readonly perIp = new Map<string, number>();
  private total = 0;

  /** Counts a new stream, or answers false when a limit is reached. */
  open(ip: string): boolean {
    const forIp = this.perIp.get(ip) ?? 0;
    if (forIp >= MAX_STREAMS_PER_IP || this.total >= MAX_STREAMS) {
      return false;
    }
    this.perIp.set(ip, forIp + 1);
    this.total += 1;
    return true;
  }

  close(ip: string): void {
    const forIp = this.perIp.get(ip) ?? 0;
    if (forIp === 0) return;
    if (forIp === 1) this.perIp.delete(ip);
    else this.perIp.set(ip, forIp - 1);
    this.total -= 1;
  }
}
