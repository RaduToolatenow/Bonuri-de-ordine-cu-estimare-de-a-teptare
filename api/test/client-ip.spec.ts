import type { Request } from 'express';
import { CLIENT_IP_FROM_CLOUDFLARE, clientIp } from '../src/client-ip';

const CLIENT = '203.0.113.9';
const PROXY = '10.1.2.3';

function fakeRequest(headers: Record<string, string>, fromCloudflare: boolean): Request {
  const settings: Record<string, unknown> = { [CLIENT_IP_FROM_CLOUDFLARE]: fromCloudflare };
  return { headers, ip: PROXY, app: { get: (name: string) => settings[name] } } as unknown as Request;
}

describe('clientIp (D-019)', () => {
  it("answers Cloudflare's CF-Connecting-IP in production", () => {
    expect(clientIp(fakeRequest({ 'cf-connecting-ip': CLIENT }, true))).toBe(CLIENT);
    expect(clientIp(fakeRequest({ 'cf-connecting-ip': '2001:db8::7' }, true))).toBe('2001:db8::7');
  });

  it('ignores a forged X-Forwarded-For and True-Client-IP', () => {
    const forged = { 'cf-connecting-ip': CLIENT, 'x-forwarded-for': '198.51.100.1, 198.51.100.2', 'true-client-ip': '198.51.100.3' };

    expect(clientIp(fakeRequest(forged, true))).toBe(CLIENT);
  });

  it('falls back to the request address when the header is missing, a list, or not an address', () => {
    const shapes: Record<string, string>[] = [{}, { 'cf-connecting-ip': `${CLIENT}, 198.51.100.1` }, { 'cf-connecting-ip': 'not-an-ip' }, { 'cf-connecting-ip': '' }];
    for (const headers of shapes) {
      expect(clientIp(fakeRequest(headers, true))).toBe(PROXY);
    }
  });

  it('uses only the request address outside production, where nobody sets the header', () => {
    expect(clientIp(fakeRequest({ 'cf-connecting-ip': CLIENT }, false))).toBe(PROXY);
  });
});
