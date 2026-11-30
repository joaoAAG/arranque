import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker, { type Env } from './index';
import { b64uEncode, deriveKeys, generateVapidKeys } from './webpush';

/** Minimal in-memory KV with the methods the worker uses. */
function memoryKV() {
  const m = new Map<string, string>();
  return {
    map: m,
    async get(k: string, type?: string) {
      const v = m.get(k);
      return v === undefined ? null : type === 'json' ? JSON.parse(v) : v;
    },
    async put(k: string, v: string) {
      m.set(k, v);
    },
    async delete(k: string) {
      m.delete(k);
    },
    async list({ prefix }: { prefix: string }) {
      return { keys: [...m.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true, cursor: '' };
    },
  };
}

async function browser() {
  const kp = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const pub = new Uint8Array((await crypto.subtle.exportKey('raw', kp.publicKey)) as ArrayBuffer);
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const subscription = { endpoint: 'https://web.push.apple.com/abc123', keys: { p256dh: b64uEncode(pub), auth: b64uEncode(auth) } };
  const decrypt = async (body: Uint8Array) => {
    const salt = body.slice(0, 16);
    const asPublic = body.slice(21, 21 + body[20]!);
    const asKey = await crypto.subtle.importKey('raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey } as never, kp.privateKey, 256));
    const { cek, nonce } = await deriveKeys(secret, auth, pub, asPublic, salt);
    const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
    const pt = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, body.slice(21 + body[20]!)));
    return JSON.parse(new TextDecoder().decode(pt.slice(0, -1)));
  };
  return { subscription, decrypt };
}

let env: Env;
let kv: ReturnType<typeof memoryKV>;
let sent: Request[];
let pushStatus: number;

beforeEach(async () => {
  kv = memoryKV();
  const keys = await generateVapidKeys();
  env = {
    SUBS: kv as unknown as KVNamespace,
    VAPID_PUBLIC_KEY: keys.publicKey,
    VAPID_PRIVATE_KEY: keys.privateKey,
    VAPID_SUBJECT: 'mailto:eu@example.com',
    APP_TOKEN: 'segredo-123',
    ALLOWED_ORIGIN: 'https://joaoaag.github.io',
  };
  sent = [];
  pushStatus = 201;
  vi.stubGlobal('fetch', async (req: Request) => {
    sent.push(req);
    return new Response(null, { status: pushStatus });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const call = (path: string, method: string, body?: unknown, token = 'segredo-123') =>
  worker.fetch(
    new Request(`https://arranque-push.x.workers.dev${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Origin: 'https://joaoaag.github.io' },
      body: body ? JSON.stringify(body) : undefined,
    }),
    env,
  );
const tick = (iso: string) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(iso));
  return worker.scheduled({} as ScheduledEvent, env);
};

describe('push worker', () => {
  it('publishes the VAPID key and answers CORS for the app', async () => {
    const res = await worker.fetch(new Request('https://w/vapid'), env);
    expect(await res.json()).toEqual({ publicKey: env.VAPID_PUBLIC_KEY });
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://joaoaag.github.io');
    const pre = await worker.fetch(new Request('https://w/subscribe', { method: 'OPTIONS' }), env);
    expect(pre.status).toBe(204);
  });

  it('rejects a wrong token and invalid data', async () => {
    expect((await call('/subscribe', 'POST', {}, 'nope')).status).toBe(401);
    expect((await call('/subscribe', 'POST', { subscription: {}, reminders: [], tz: 'Europe/Lisbon' })).status).toBe(400);
    expect((await call('/subscribe', 'POST', { subscription: (await browser()).subscription, reminders: [], tz: 'Mars/Base' })).status).toBe(400);
  });

  it('stores only subscription + schedule, sends at the right local time, once', async () => {
    const b = await browser();
    const res = await call('/subscribe', 'POST', { subscription: b.subscription, reminders: [{ days: [0, 2, 4], time: '18:30' }], tz: 'Europe/Lisbon' });
    expect(res.status).toBe(200);
    const stored = JSON.parse([...kv.map.values()][0]!);
    expect(Object.keys(stored).sort()).toEqual(['reminders', 'sent', 'subscription', 'tz']);

    await tick('2026-11-30T18:25:00Z'); // Mon 18:25 Lisbon — too early
    expect(sent).toHaveLength(0);
    await tick('2026-11-30T18:30:00Z'); // due
    expect(sent).toHaveLength(1);
    expect(sent[0]!.url).toBe(b.subscription.endpoint);
    const msg = await b.decrypt(new Uint8Array(await sent[0]!.arrayBuffer()));
    expect(msg.title).toBeTruthy();
    expect(msg.url).toBe('./#/');
    await tick('2026-11-30T18:35:00Z'); // same slot: no duplicate
    expect(sent).toHaveLength(1);
    await tick('2026-12-01T18:30:00Z'); // Tuesday: not chosen
    expect(sent).toHaveLength(1);
    await tick('2026-12-02T18:31:00Z'); // Wednesday
    expect(sent).toHaveLength(2);
  });

  it('test endpoint sends immediately; revoked subscriptions are deleted', async () => {
    const b = await browser();
    await call('/subscribe', 'POST', { subscription: b.subscription, reminders: [{ days: [0], time: '07:00' }], tz: 'Europe/Lisbon' });
    const t = await call('/test', 'POST', { endpoint: b.subscription.endpoint });
    expect(t.status).toBe(200);
    expect((await b.decrypt(new Uint8Array(await sent[0]!.arrayBuffer()))).title).toMatch(/Teste/);

    pushStatus = 410; // user removed the app / revoked
    await call('/test', 'POST', { endpoint: b.subscription.endpoint });
    expect(kv.map.size).toBe(0);
  });

  it('unsubscribe deletes the record', async () => {
    const b = await browser();
    await call('/subscribe', 'POST', { subscription: b.subscription, reminders: [{ days: [0], time: '07:00' }], tz: 'Europe/Lisbon' });
    await call('/subscribe', 'DELETE', { endpoint: b.subscription.endpoint });
    expect(kv.map.size).toBe(0);
  });
});
