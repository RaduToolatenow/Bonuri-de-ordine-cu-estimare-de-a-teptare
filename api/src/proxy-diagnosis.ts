import { BlockList, isIPv4 } from 'node:net';
import type { NextFunction, Request, Response } from 'express';

// TEMPORARY (plan of 2026-12-09, part A): shows which forwarding headers reach the app on live,
// so the client IP rule (D-006, D-012) is chosen from evidence. Removed by part B.

const PRIVATE = new BlockList();
PRIVATE.addSubnet('10.0.0.0', 8);
PRIVATE.addSubnet('172.16.0.0', 12);
PRIVATE.addSubnet('192.168.0.0', 16);
PRIVATE.addSubnet('127.0.0.0', 8);
PRIVATE.addSubnet('100.64.0.0', 10);
PRIVATE.addSubnet('fc00::', 7, 'ipv6');
PRIVATE.addAddress('::1', 'ipv6');

function isPrivate(address: string | undefined): boolean {
  if (!address) return false;
  const plain = address.startsWith('::ffff:') ? address.slice(7) : address;
  return isIPv4(plain) ? PRIVATE.check(plain, 'ipv4') : PRIVATE.check(plain, 'ipv6');
}

function header(request: Request, name: string): string | undefined {
  const value = request.headers[name];
  return Array.isArray(value) ? value.join(',') : value;
}

/** Logs the first `limit` requests' header shape (health checks skipped): counts, flags and positions only, never an address. */
export function proxyDiagnosis(log: (line: string) => void, limit: number) {
  let seen = 0;
  return (request: Request, _response: Response, next: NextFunction) => {
    // Render's health checks come often and would use up the limit before any client request.
    if (seen < limit && request.path !== '/api/health') {
      seen += 1;
      const forwarded = (header(request, 'x-forwarded-for') ?? '')
        .split(',')
        .map((entry) => entry.trim())
        .filter((entry) => entry !== '');
      const cf = header(request, 'cf-connecting-ip');
      const trueClient = header(request, 'true-client-ip');
      log(
        JSON.stringify({
          request: seen,
          xffEntries: forwarded.length,
          cfConnectingIp: cf !== undefined,
          cfConnectingIpAtXffIndex: cf === undefined ? -1 : forwarded.indexOf(cf.trim()),
          trueClientIp: trueClient !== undefined,
          trueClientIpEqualsCf: trueClient !== undefined && trueClient === cf,
          peerPrivate: isPrivate(request.socket.remoteAddress),
        }),
      );
    }
    next();
  };
}
