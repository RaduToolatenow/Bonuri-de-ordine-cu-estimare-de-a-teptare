// The web side of contract C-001 (docs/API.md): same origin, session cookie.

export type Role = 'CLIENT' | 'OPERATOR' | 'SUPERVISOR' | 'ADMIN';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: Role;
}

/** A refused request: the HTTP status and the server's message for the user. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const NETWORK_ERROR = 'Nu am putut ajunge la server. Încearcă din nou.';

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, NETWORK_ERROR);
  }
  const data: unknown = response.status === 204 ? undefined : await response.json().catch(() => undefined);
  if (!response.ok) {
    throw new ApiError(response.status, messageOf(data));
  }
  return data as T;
}

/** The server's message; a 400 from validation sends a list, of which the first is shown. */
function messageOf(data: unknown): string {
  const message = (data as { message?: unknown } | undefined)?.message;
  if (Array.isArray(message) && typeof message[0] === 'string') return message[0];
  return typeof message === 'string' ? message : NETWORK_ERROR;
}

/** Any failure as an ApiError: `request` throws only ApiError, but a caught value is `unknown`. */
export function asApiError(error: unknown): ApiError {
  return error instanceof ApiError ? error : new ApiError(0, NETWORK_ERROR);
}

export const login = (email: string, password: string) => request<User>('POST', '/api/auth/login', { email, password });
export const register = (account: { fullName: string; email: string; password: string }) =>
  request<User>('POST', '/api/auth/register', account);
export const logout = () => request<void>('POST', '/api/auth/logout');
export const me = () => request<User>('GET', '/api/auth/me');

// The phone page (DS-005, R-04): public, by the ticket's token.

export type TicketStatus = 'WAITING' | 'CALLED' | 'SERVING' | 'DONE' | 'ABSENT' | 'CANCELLED';

export interface PublicTicket {
  code: string;
  serviceName: string;
  status: TicketStatus;
  ahead: number | null;
  counterName: string | null;
  /** D-021: while WAITING; null when no open counter serves the service. */
  estimate: { lowMin: number; highMin: number } | null;
  /** D-031: while WAITING, when a late appointment lost its priority. */
  late: boolean;
}

export const ticket = (token: string) => request<PublicTicket>('GET', `/api/tickets/${encodeURIComponent(token)}`);

// Phone notifications (D-027): the server's key, and how many ahead trigger "turn is near".
export interface PushConfig {
  publicKey: string;
  ahead: number;
}

export interface SavedPush {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export const pushConfig = () => request<PushConfig>('GET', '/api/push');
export const savePush = (token: string, subscription: SavedPush) =>
  request<void>('PUT', `/api/tickets/${encodeURIComponent(token)}/push`, subscription);

// Taking a ticket at the kiosk or on the phone (DS-007, R-02, D-018): public.

export interface TakenTicket {
  code: string;
  publicToken: string;
}

export const takeTicket = (serviceId: string) => request<TakenTicket>('POST', '/api/tickets', { serviceId });

/** D-031: the ticket of an appointment, with the service the client did not pick on the screen. */
export interface AppointmentTicket extends TakenTicket {
  serviceName: string;
  /** The client came after the tolerance, so the ticket is a normal one. */
  late: boolean;
}

export const takeAppointmentTicket = (code: string) => request<AppointmentTicket>('POST', '/api/tickets/appointment', { code });
export const kioskSettings = () => request<{ resetAfterSec: number }>('GET', '/api/kiosk');

// The room display and the home page (DS-006, DS-013, R-03): public, codes only.

export interface DisplayState {
  counters: { name: string; ticket: { code: string; status: 'CALLED' | 'SERVING'; calledAt: string | null } | null }[];
  services: { letter: string; name: string; next: string[] }[];
  /** DS-013: how many tickets wait for each active service, by its letter. */
  waiting: Record<string, number>;
  /** D-030: when today's newest call or recall was made. */
  lastCallAt: string | null;
}

export const display = () => request<DisplayState>('GET', '/api/display');

// The counter console (DS-003, R-05).

export interface Counter {
  id: string;
  name: string;
  active: boolean;
  serviceIds: string[];
}

export interface Service {
  id: string;
  letter: string;
  name: string;
}

export interface ConsoleTicket {
  id: string;
  code: string;
  serviceName: string;
  status: 'CALLED' | 'SERVING';
  callCount: number;
}

export interface ConsoleOverview {
  counter: { id: string; name: string };
  current: ConsoleTicket | null;
  waiting: number;
}

export type ConsoleAction = 'call' | 'recall' | 'start' | 'finish' | 'absent' | 'transfer';

export const consoleOverview = () => request<ConsoleOverview>('GET', '/api/console');
export const counters = () => request<Counter[]>('GET', '/api/counters');
export const services = () => request<Service[]>('GET', '/api/services');
export const pickCounter = (counterId: string) => request<void>('PUT', '/api/console/counter', { counterId });
export const consoleAction = (action: ConsoleAction, serviceId?: string) =>
  request<void>('POST', `/api/console/${action}`, action === 'transfer' ? { serviceId } : undefined);

// The admin screen (DS-004, R-01). Only an ADMIN may call these; the server checks.

export interface AdminService extends Service {
  initialDurationSec: number;
  /** D-031: how long an online appointment lasts. */
  appointmentMin: number;
  active: boolean;
}

export interface NewService {
  letter: string;
  name: string;
  initialDurationSec: number;
  appointmentMin?: number;
}

export const adminServices = () => request<AdminService[]>('GET', '/api/admin/services');
export const createService = (service: NewService) => request<AdminService>('POST', '/api/admin/services', service);
export const updateService = (id: string, change: Partial<Pick<AdminService, 'name' | 'initialDurationSec' | 'appointmentMin' | 'active'>>) =>
  request<AdminService>('PATCH', `/api/admin/services/${id}`, change);
export const createCounter = (name: string) => request<Counter>('POST', '/api/admin/counters', { name });
export const updateCounter = (id: string, change: Partial<Pick<Counter, 'name' | 'active'>>) =>
  request<Counter>('PATCH', `/api/admin/counters/${id}`, change);
export const setCounterServices = (id: string, serviceIds: string[]) =>
  request<void>('PUT', `/api/admin/counters/${id}/services`, { serviceIds });

/** A break of a counter (D-020): instants in UTC, shown in Bucharest time. */
export interface CounterBreak {
  id: string;
  startsAt: string;
  endsAt: string;
}

export const counterBreaks = (id: string, from: string) =>
  request<CounterBreak[]>('GET', `/api/admin/counters/${id}/breaks?from=${encodeURIComponent(from)}`);
export const addBreak = (id: string, interval: Omit<CounterBreak, 'id'>) =>
  request<CounterBreak>('POST', `/api/admin/counters/${id}/breaks`, interval);
export const removeBreak = (id: string, breakId: string) =>
  request<void>('DELETE', `/api/admin/counters/${id}/breaks/${breakId}`);

// Priorities (D-026): staff mark a waiting ticket; the admin manages the categories.

export interface PriorityCategory {
  id: string;
  name: string;
}

export interface AdminPriorityCategory extends PriorityCategory {
  active: boolean;
}

export interface PriorityMark {
  urgent: boolean;
  priorityCategoryId: string | null;
}

export const priorityCategories = () => request<PriorityCategory[]>('GET', '/api/console/priority-categories');
export const markPriority = (code: string, mark: PriorityMark) =>
  request<PriorityMark & { code: string }>('PUT', `/api/console/tickets/${encodeURIComponent(code)}/priority`, mark);
export const adminPriorityCategories = () => request<AdminPriorityCategory[]>('GET', '/api/admin/priority-categories');
export const createPriorityCategory = (name: string) => request<AdminPriorityCategory>('POST', '/api/admin/priority-categories', { name });
export const updatePriorityCategory = (id: string, change: Partial<Pick<AdminPriorityCategory, 'name' | 'active'>>) =>
  request<AdminPriorityCategory>('PATCH', `/api/admin/priority-categories/${id}`, change);

// Appointments (DS-011, D-031): staff only.

export interface Appointment {
  id: string;
  code: string;
  windowStart: string;
  windowEnd: string;
  service: { letter: string; name: string };
  /** The client's ticket, once taken. */
  ticketCode: string | null;
}

export const appointments = (day: string) => request<Appointment[]>('GET', `/api/appointments?day=${encodeURIComponent(day)}`);
export const addAppointment = (body: { serviceId: string; windowStart: string; windowEnd: string }) =>
  request<Appointment>('POST', '/api/appointments', body);
export const removeAppointment = (id: string) => request<void>('DELETE', `/api/appointments/${id}`);

// A client's own appointments (DS-015, D-031): clients only.

export interface MyAppointment extends Appointment {
  /** The link to the ticket page, once the ticket is taken. */
  ticketToken: string | null;
}

export interface MyAppointments {
  appointments: MyAppointment[];
  maxUpcoming: number;
  canBook: boolean;
}

export interface BookingSlots {
  slots: { windowStart: string; windowEnd: string }[];
  /** Why the day cannot be booked at all; null on a day that can, even when it is full. */
  closed: string | null;
}

export const myAppointments = () => request<MyAppointments>('GET', '/api/my-appointments');
export const bookingSlots = (serviceId: string, day: string) =>
  request<BookingSlots>('GET', `/api/my-appointments/slots?serviceId=${encodeURIComponent(serviceId)}&day=${encodeURIComponent(day)}`);
export const bookAppointment = (body: { serviceId: string; windowStart: string }) => request<MyAppointment>('POST', '/api/my-appointments', body);
export const cancelAppointment = (id: string) => request<void>('DELETE', `/api/my-appointments/${id}`);

// The reports (DS-012, D-029): supervisor and admin only.

/** Whole minutes; null when nothing was measured. */
interface ReportMeans {
  meanWaitMin: number | null;
  meanServiceMin: number | null;
}

export interface Report {
  from: string;
  to: string;
  totals: { taken: number; absent: number; neverCalled: number };
  /** Several when they tie. */
  peakHours: number[];
  services: ({ id: string; letter: string; name: string; taken: number; absent: number; neverCalled: number } & ReportMeans)[];
  counters: ({ id: string; name: string; called: number } & ReportMeans)[];
  hours: ({ hour: number; taken: number } & ReportMeans)[];
}

export const report = (from: string, to: string) => request<Report>('GET', `/api/reports?${new URLSearchParams({ from, to })}`);
