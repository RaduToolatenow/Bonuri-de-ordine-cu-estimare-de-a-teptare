import { createECDH } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { generateRequestDetails } from 'web-push';
import { requireEnv } from '../env';

/** A saved browser subscription: where to send, and the keys to encrypt for. */
export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** What the service worker shows (web/public/sw.js). */
export interface PushMessage {
  title: string;
  body: string;
  url: string;
}

/** gone: the push service no longer knows the subscription (404 or 410), so it can be deleted. */
export type SendResult = 'sent' | 'gone' | 'failed';

interface VapidDetails {
  subject: string;
  publicKey: string;
  privateKey: string;
}

const BASE64URL = /^[A-Za-z0-9_-]+$/;
const SEE = 'Make a pair with npx web-push generate-vapid-keys (docs/DEPLOY.md).';

/** The private key's public half, or null when it is not a P-256 private key. */
function publicHalf(privateKey: string): Buffer | null {
  const bytes = Buffer.from(privateKey, 'base64url');
  if (!BASE64URL.test(privateKey) || bytes.length !== 32) return null;
  try {
    const curve = createECDH('prime256v1');
    curve.setPrivateKey(bytes);
    return curve.getPublicKey();
  } catch {
    return null;
  }
}

/** D-027: the keys of the environment, checked now, so a wrong value stops the deploy instead of every phone. */
function vapidFromEnv(): VapidDetails {
  const details = { subject: requireEnv('VAPID_SUBJECT'), publicKey: requireEnv('VAPID_PUBLIC_KEY'), privateKey: requireEnv('VAPID_PRIVATE_KEY') };
  if (!/^(https|mailto):/.test(details.subject)) {
    throw new Error('VAPID_SUBJECT is not an https: or mailto: address. Use the site address.');
  }
  // An uncompressed P-256 point: 65 bytes, starting with 0x04.
  const publicBytes = Buffer.from(details.publicKey, 'base64url');
  if (!BASE64URL.test(details.publicKey) || publicBytes.length !== 65 || publicBytes[0] !== 4) {
    throw new Error(`VAPID_PUBLIC_KEY is not a VAPID public key. ${SEE}`);
  }
  const derived = publicHalf(details.privateKey);
  if (!derived) {
    throw new Error(`VAPID_PRIVATE_KEY is not a VAPID private key. ${SEE}`);
  }
  if (!derived.equals(publicBytes)) {
    throw new Error(`VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are not one pair. ${SEE}`);
  }
  return details;
}

// A message about the queue is useless after a few minutes; the push service drops it then.
const TTL_SEC = 600;
const TIMEOUT_MS = 10_000;

/** D-027: sends one encrypted message to a push service, signed with the VAPID keys of the environment. */
@Injectable()
export class PushSender {
  private readonly logger = new Logger(PushSender.name);
  private readonly vapidDetails = vapidFromEnv();

  publicKey(): string {
    return this.vapidDetails.publicKey;
  }

  /** Never throws: a failed message must not fail the queue action that caused it. */
  async send(target: PushTarget, message: PushMessage): Promise<SendResult> {
    try {
      const details = generateRequestDetails(
        { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
        JSON.stringify(message),
        { vapidDetails: this.vapidDetails, TTL: TTL_SEC },
      );
      const headers = Object.fromEntries(Object.entries(details.headers).map(([name, value]) => [name, String(value)]));
      const response = await fetch(details.endpoint, {
        method: details.method,
        headers,
        body: details.body ? new Uint8Array(details.body) : undefined,
        redirect: 'error',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.status === 404 || response.status === 410) return 'gone';
      if (response.ok) return 'sent';
      this.logger.warn(`The push service answered ${response.status}.`);
      return 'failed';
    } catch (error) {
      this.logger.warn(`A push message could not be sent: ${(error as Error).message}`);
      return 'failed';
    }
  }
}
