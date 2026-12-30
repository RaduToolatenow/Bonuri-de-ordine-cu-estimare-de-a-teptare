import { act, waitFor } from '@testing-library/react';
import { expect, vi } from 'vitest';

/** One answer the fake server gives: a status and a JSON body (D-011: only fetch is replaced). */
export interface FakeResponse {
  status: number;
  body?: unknown;
}

/**
 * Replaces fetch with answers per "METHOD /path". Each route answers its list in order and
 * keeps repeating the last one. Returns the mock, to check which calls were made.
 */
export function fakeServer(routes: Record<string, FakeResponse[]>) {
  const used: Record<string, number> = {};
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${String(input)}`;
    const answers = routes[key];
    if (!answers) {
      throw new Error(`Unexpected request ${key}`);
    }
    const index = Math.min(used[key] ?? 0, answers.length - 1);
    used[key] = (used[key] ?? 0) + 1;
    const { status, body } = answers[index];
    if (status === 0) {
      throw new TypeError('Failed to fetch');
    }
    return new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('EventSource', FakeEventSource);
  FakeEventSource.opened = [];
  return fetchMock;
}

type StreamEvent = 'open' | 'changed' | 'error';

/** The live stream (D-017, D-011): it never fires on its own; a test sends what the server would. */
class FakeEventSource {
  static opened: FakeEventSource[] = [];
  private readonly listeners: Record<string, (() => void)[]> = {};
  closed = false;

  constructor(readonly url: string) {
    FakeEventSource.opened.push(this);
  }

  addEventListener(type: string, listener: () => void) {
    (this.listeners[type] ??= []).push(listener);
  }

  removeEventListener(type: string, listener: () => void) {
    this.listeners[type] = (this.listeners[type] ?? []).filter((each) => each !== listener);
  }

  close() {
    this.closed = true;
  }

  fire(type: StreamEvent) {
    if (!this.closed) (this.listeners[type] ?? []).forEach((listener) => listener());
  }
}

/**
 * Sends one stream event to every open connection, once a screen has opened one: screens open it
 * in an effect, which can run just after the screen shows its data. Answers the URLs they opened.
 */
export const liveStream = {
  send: async (type: StreamEvent) => {
    await waitFor(() => expect(liveStream.urls()).not.toHaveLength(0));
    act(() => FakeEventSource.opened.forEach((source) => source.fire(type)));
  },
  urls: () => FakeEventSource.opened.filter((source) => !source.closed).map((source) => source.url),
};

export const OPERATOR = { id: 'u1', email: 'operator@bonuri.test', fullName: 'Cont test operator', role: 'OPERATOR' } as const;
export const SUPERVISOR = { id: 'u2', email: 'supervizor@bonuri.test', fullName: 'Cont test supervizor', role: 'SUPERVISOR' } as const;
export const ADMIN = { id: 'u3', email: 'admin@bonuri.test', fullName: 'Cont test admin', role: 'ADMIN' } as const;
export const CLIENT = { id: 'u4', email: 'client@bonuri.test', fullName: 'Cont test client', role: 'CLIENT' } as const;
export const NO_SESSION: FakeResponse = { status: 401, body: { statusCode: 401, message: 'Autentifică-te.' } };
/** fetch itself fails: the server cannot be reached. */
export const NETWORK_DOWN: FakeResponse = { status: 0 };

// The counter console (DS-003, docs/API.md).
export const NO_COUNTER: FakeResponse = { status: 409, body: { statusCode: 409, message: 'Alege ghișeul.' } };
export const COUNTERS = [
  { id: 'c1', name: 'Ghișeul 1', active: true, serviceIds: ['s1'] },
  { id: 'c2', name: 'Ghișeul 2', active: false, serviceIds: ['s1'] },
  { id: 'c3', name: 'Ghișeul 3', active: true, serviceIds: ['s2'] },
];
export const SERVICES = [
  { id: 's1', letter: 'A', name: 'Recoltare analize' },
  { id: 's2', letter: 'B', name: 'Consultație' },
  { id: 's3', letter: 'C', name: 'Eliberare documente' },
];

export function consoleTicket(status: 'CALLED' | 'SERVING', callCount = 1) {
  return {
    id: 't1',
    code: 'A047',
    serviceName: 'Recoltare analize',
    status,
    callCount,
    calledAt: '2026-12-08T08:00:00.000Z',
    startedAt: status === 'SERVING' ? '2026-12-08T08:01:00.000Z' : null,
  };
}

/** A GET /api/console answer for Ghișeul 1. */
export function overview(current: ReturnType<typeof consoleTicket> | null, waiting: number): FakeResponse {
  return { status: 200, body: { counter: { id: 'c1', name: 'Ghișeul 1' }, current, waiting } };
}

// The admin screen (DS-004, docs/API.md): every service, active or not.
export const ADMIN_SERVICES = [
  { id: 's1', letter: 'A', name: 'Recoltare analize', initialDurationSec: 300, appointmentMin: 15, active: true },
  { id: 's2', letter: 'B', name: 'Consultație', initialDurationSec: 900, appointmentMin: 30, active: true },
  { id: 's3', letter: 'C', name: 'Eliberare documente', initialDurationSec: 180, appointmentMin: 15, active: false },
];
