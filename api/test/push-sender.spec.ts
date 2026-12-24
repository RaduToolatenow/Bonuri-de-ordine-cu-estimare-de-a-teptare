import { createServer, IncomingHttpHeaders, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { generateVAPIDKeys } from 'web-push';
import { PushSender } from '../src/queue/push-sender';

/** A stand-in for a push service on this machine: records each request and answers `status`. */
async function fakePushService() {
  const received: { method: string; headers: IncomingHttpHeaders; bytes: number }[] = [];
  let status = 201;
  const server: Server = createServer((request, response) => {
    let bytes = 0;
    request.on('data', (chunk: Buffer) => (bytes += chunk.length));
    request.on('end', () => {
      received.push({ method: request.method ?? '', headers: request.headers, bytes });
      response.statusCode = status;
      response.end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    endpoint: `http://127.0.0.1:${port}/push/abc`,
    received,
    answer: (code: number) => (status = code),
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

// A real browser subscription's keys: an ECDH P-256 public key and 16 random bytes, base64url.
const BROWSER_KEYS = {
  p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
  auth: 'tBHItJI5svbpez7KI4CCXg',
};
const MESSAGE = { title: 'E rândul tău', body: 'Bonul A001: mergi la Ghișeul 1.', url: '/bon/x' };

describe('PushSender (D-027)', () => {
  const saved = { ...process.env };
  let service: Awaited<ReturnType<typeof fakePushService>>;

  beforeEach(async () => {
    const keys = generateVAPIDKeys();
    Object.assign(process.env, { VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey, VAPID_SUBJECT: 'https://bonuri.test' });
    service = await fakePushService();
  });

  afterEach(async () => {
    process.env = { ...saved };
    await service.close();
  });

  const target = () => ({ endpoint: service.endpoint, ...BROWSER_KEYS });

  it('sends an encrypted message signed with the VAPID key', async () => {
    const result = await new PushSender().send(target(), MESSAGE);

    expect(result).toBe('sent');
    expect(service.received).toHaveLength(1);
    const [sent] = service.received;
    expect(sent.method).toBe('POST');
    expect(sent.headers['content-encoding']).toBe('aes128gcm');
    expect(sent.headers.authorization).toMatch(/^vapid t=.+, k=.+$/);
    expect(Number(sent.headers.ttl)).toBeGreaterThan(0);
    expect(sent.bytes).toBeGreaterThan(JSON.stringify(MESSAGE).length);
  });

  it('answers gone when the push service no longer knows the subscription', async () => {
    service.answer(410);
    expect(await new PushSender().send(target(), MESSAGE)).toBe('gone');
    service.answer(404);
    expect(await new PushSender().send(target(), MESSAGE)).toBe('gone');
  });

  it('answers failed, without throwing, when the push service has an error or cannot be reached', async () => {
    service.answer(500);
    expect(await new PushSender().send(target(), MESSAGE)).toBe('failed');
    await service.close();
    expect(await new PushSender().send(target(), MESSAGE)).toBe('failed');
    service = await fakePushService();
  });

  it('refuses to start without the VAPID keys in the environment', () => {
    delete process.env.VAPID_PRIVATE_KEY;
    expect(() => new PushSender()).toThrow('Missing environment variable VAPID_PRIVATE_KEY');
  });

  it('refuses to start with a public key that is not a VAPID key, such as a random hex value', () => {
    process.env.VAPID_PUBLIC_KEY = '2037ffb3351d8c0ba409a0d015c7e6a1';
    expect(() => new PushSender()).toThrow('VAPID_PUBLIC_KEY is not a VAPID public key');
  });

  it('refuses to start with a private key that is not a VAPID key', () => {
    process.env.VAPID_PRIVATE_KEY = 'nu-este-o-cheie';
    expect(() => new PushSender()).toThrow('VAPID_PRIVATE_KEY is not a VAPID private key');
  });

  it('refuses to start when the two keys are not one pair', () => {
    process.env.VAPID_PRIVATE_KEY = generateVAPIDKeys().privateKey;
    expect(() => new PushSender()).toThrow('VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are not one pair');
  });

  it('refuses to start with a subject that is not an https address or a mailto', () => {
    process.env.VAPID_SUBJECT = 'bonuri';
    expect(() => new PushSender()).toThrow('VAPID_SUBJECT is not an https: or mailto: address');
  });
});
