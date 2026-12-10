import { isIP } from 'node:net';
import type { Request } from 'express';

/** The Express setting that turns the D-019 rule on; `configureApp` sets it in production. */
export const CLIENT_IP_FROM_CLOUDFLARE = 'client ip from cloudflare';

/**
 * D-019: the client's address for the per-IP limits (D-022, D-012). On live, Cloudflare sets
 * CF-Connecting-IP and refuses requests that try to set it; `request.ip` would be a proxy's.
 */
export function clientIp(request: Request): string {
  if (request.app.get(CLIENT_IP_FROM_CLOUDFLARE) === true) {
    const header = request.headers['cf-connecting-ip'];
    const value = typeof header === 'string' ? header.trim() : '';
    if (isIP(value) !== 0) return value;
  }
  return request.ip ?? '';
}
