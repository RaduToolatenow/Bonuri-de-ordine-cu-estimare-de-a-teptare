import { vi } from 'vitest';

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
    return new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

export const OPERATOR = { id: 'u1', email: 'operator@bonuri.test', fullName: 'Cont test operator', role: 'OPERATOR' };
export const NO_SESSION: FakeResponse = { status: 401, body: { statusCode: 401, message: 'Autentifică-te.' } };
