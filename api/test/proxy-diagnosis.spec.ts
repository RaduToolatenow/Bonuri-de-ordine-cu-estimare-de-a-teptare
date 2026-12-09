import type { Request, Response } from 'express';
import { proxyDiagnosis } from '../src/proxy-diagnosis';

const CLIENT = '203.0.113.9';
const CLOUDFLARE = '198.51.100.20';
const PEER = '10.1.2.3';

function fakeRequest(headers: Record<string, string>, remoteAddress = PEER, path = '/api/services'): Request {
  return { headers, socket: { remoteAddress }, path } as unknown as Request;
}

/** Runs the middleware on one request; answers whether it passed the request on. */
function run(middleware: ReturnType<typeof proxyDiagnosis>, request: Request): boolean {
  let passed = false;
  middleware(request, {} as Response, () => {
    passed = true;
  });
  return passed;
}

describe('proxy diagnosis (temporary, for the client IP fix)', () => {
  it('logs the shape of the forwarding headers as counts, flags and positions, never an address', () => {
    const lines: string[] = [];
    const middleware = proxyDiagnosis((line) => lines.push(line), 20);

    const passed = run(
      middleware,
      fakeRequest({ 'x-forwarded-for': `${CLIENT}, ${CLOUDFLARE}`, 'cf-connecting-ip': CLIENT, 'true-client-ip': CLIENT }),
    );

    expect(passed).toBe(true);
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0])).toEqual({
      request: 1,
      xffEntries: 2,
      cfConnectingIp: true,
      cfConnectingIpAtXffIndex: 0,
      trueClientIp: true,
      trueClientIpEqualsCf: true,
      peerPrivate: true,
    });
    for (const address of [CLIENT, CLOUDFLARE, PEER]) expect(lines[0]).not.toContain(address);
  });

  it('reports missing headers and a public peer without failing', () => {
    const lines: string[] = [];
    const middleware = proxyDiagnosis((line) => lines.push(line), 20);

    run(middleware, fakeRequest({}, '::ffff:203.0.113.50'));

    expect(JSON.parse(lines[0])).toEqual({
      request: 1,
      xffEntries: 0,
      cfConnectingIp: false,
      cfConnectingIpAtXffIndex: -1,
      trueClientIp: false,
      trueClientIpEqualsCf: false,
      peerPrivate: false,
    });
  });

  it('stops logging after the limit, and still passes every request on', () => {
    const lines: string[] = [];
    const middleware = proxyDiagnosis((line) => lines.push(line), 2);

    const passed = [1, 2, 3].map(() => run(middleware, fakeRequest({ 'x-forwarded-for': CLIENT })));

    expect(passed).toEqual([true, true, true]);
    expect(lines.map((line) => JSON.parse(line).request)).toEqual([1, 2]);
  });

  it('skips the health checks, which Render sends often and would use up the limit', () => {
    const lines: string[] = [];
    const middleware = proxyDiagnosis((line) => lines.push(line), 1);

    const passed = run(middleware, fakeRequest({}, PEER, '/api/health'));
    run(middleware, fakeRequest({ 'x-forwarded-for': CLIENT }));

    expect(passed).toBe(true);
    expect(lines.map((line) => JSON.parse(line).xffEntries)).toEqual([1]);
  });
});
