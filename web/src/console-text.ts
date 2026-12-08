import type { ConsoleAction, ConsoleTicket } from './api';

// Romanian words of the counter console (DS-003). Numbers ending in 00 or 20–99 take "de".
function withDe(n: number): string {
  const lastTwo = n % 100;
  return lastTwo === 0 || lastTwo >= 20 ? `${n} de` : String(n);
}

export function waitingText(waiting: number): string {
  if (waiting === 0) return 'Niciun bon în așteptare';
  if (waiting === 1) return '1 bon în așteptare';
  return `${withDe(waiting)} bonuri în așteptare`;
}

export function callCountText(callCount: number): string {
  return callCount === 1 ? 'chemat o dată' : `chemat de ${withDe(callCount)} ori`;
}

export const STATUS_LABELS: Record<ConsoleTicket['status'], string> = {
  CALLED: 'Chemat',
  SERVING: 'În servire',
};

/** The button text while its action waits for the server. */
export const BUSY_LABELS: Record<ConsoleAction, string> = {
  call: 'Se cheamă…',
  recall: 'Se cheamă din nou…',
  start: 'Se începe…',
  finish: 'Se termină…',
  absent: 'Se marchează absent…',
  transfer: 'Se transferă…',
};
