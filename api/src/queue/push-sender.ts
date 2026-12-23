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

// A message about the queue is useless after a few minutes; the push service drops it then.
const TTL_SEC = 600;
const TIMEOUT_MS = 10_000;

/** D-027: sends one encrypted message to a push service, signed with the VAPID keys of the environment. */
@Injectable()
export class PushSender {
  private readonly logger = new Logger(PushSender.name);
  private readonly vapidDetails = {
    subject: requireEnv('VAPID_SUBJECT'),
    publicKey: requireEnv('VAPID_PUBLIC_KEY'),
    privateKey: requireEnv('VAPID_PRIVATE_KEY'),
  };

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
