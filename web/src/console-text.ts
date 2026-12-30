import type { ConsoleAction, ConsoleTicket } from './api';

// Romanian words of the counter console (DS-003). Numbers ending in 00 or 20–99 take "de".
export function withDe(n: number): string {
  const lastTwo = n % 100;
  return lastTwo === 0 || lastTwo >= 20 ? `${n} de` : String(n);
}

export function waitingText(waiting: number): string {
  if (waiting === 0) return 'Niciun bon în așteptare';
  if (waiting === 1) return '1 bon în așteptare';
  return `${withDe(waiting)} bonuri în așteptare`;
}

/** The home page speaks to clients, so it counts people, not tickets (DS-013). */
export function peopleWaitingText(waiting: number): string {
  if (waiting === 0) return 'Nu așteaptă nimeni';
  if (waiting === 1) return '1 persoană așteaptă';
  return `${withDe(waiting)} persoane așteaptă`;
}

export function callCountText(callCount: number): string {
  return callCount === 1 ? 'chemat o dată' : `chemat de ${withDe(callCount)} ori`;
}

/** The counter list when no counter is open: an admin can open one, anyone else asks for it. */
export const NO_OPEN_COUNTER = {
  staff: 'Niciun ghișeu nu este deschis. Cere administratorului să deschidă unul.',
  admin: 'Niciun ghișeu nu este deschis. Deschide unul din Administrare.',
};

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
