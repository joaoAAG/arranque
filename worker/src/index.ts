/**
 * Arranque push worker (Cloudflare Workers, free plan).
 * Stores ONLY: push subscription + reminder schedule + time zone. Never workout data.
 * Cron (every 5 min) sends due reminders.
 */
import { buildPushRequest, type PushSubscriptionJSON, type VapidKeys } from './webpush';
import { dueReminders, localTime, pickMessage, validReminders, type Reminder } from './schedule';

export interface Env {
  SUBS: KVNamespace;
  VAPID_PUBLIC_KEY: string;
  VAPID_PRIVATE_KEY: string;
  VAPID_SUBJECT: string;
  APP_TOKEN: string;
  ALLOWED_ORIGIN: string;
}

interface Stored {
  subscription: PushSubscriptionJSON;
  reminders: Reminder[];
  tz: string;
  /** reminder time → last local date sent */
  sent: Record<string, string>;
}

const vapid = (env: Env): VapidKeys => ({ publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject: env.VAPID_SUBJECT });

async function keyFor(endpoint: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint)));
  return `sub:${[...h].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}

function cors(env: Env, res: Response): Response {
  res.headers.set('Access-Control-Allow-Origin', env.ALLOWED_ORIGIN);
  res.headers.set('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.headers.set('Vary', 'Origin');
  return res;
}

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

function authorised(req: Request, env: Env): boolean {
  const got = req.headers.get('Authorization') ?? '';
  const want = `Bearer ${env.APP_TOKEN}`;
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got.charCodeAt(i) ^ want.charCodeAt(i);
  return diff === 0;
}

function validSubscription(s: unknown): s is PushSubscriptionJSON {
  const x = s as PushSubscriptionJSON;
  return !!x && typeof x.endpoint === 'string' && x.endpoint.startsWith('https://') && typeof x.keys?.p256dh === 'string' && typeof x.keys?.auth === 'string';
}

function validTimeZone(tz: unknown): tz is string {
  if (typeof tz !== 'string') return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Sends one notification; deletes the subscription if the browser revoked it. */
async function send(env: Env, key: string, s: Stored, message: { title: string; body: string }): Promise<number> {
  const res = await fetch(await buildPushRequest(s.subscription, JSON.stringify({ ...message, url: './#/' }), vapid(env)));
  if (res.status === 404 || res.status === 410) await env.SUBS.delete(key);
  return res.status;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method === 'OPTIONS') return cors(env, new Response(null, { status: 204 }));
    const url = new URL(req.url);

    if (req.method === 'GET' && url.pathname === '/vapid') return cors(env, json({ publicKey: env.VAPID_PUBLIC_KEY }));
    if (!authorised(req, env)) return cors(env, json({ error: 'unauthorised' }, 401));

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;

    if (req.method === 'POST' && url.pathname === '/subscribe') {
      if (!body || !validSubscription(body.subscription) || !validReminders(body.reminders) || !validTimeZone(body.tz)) {
        return cors(env, json({ error: 'invalid' }, 400));
      }
      const key = await keyFor(body.subscription.endpoint);
      const prev = (await env.SUBS.get<Stored>(key, 'json')) ?? null;
      const stored: Stored = { subscription: body.subscription, reminders: body.reminders, tz: body.tz, sent: prev?.sent ?? {} };
      await env.SUBS.put(key, JSON.stringify(stored));
      return cors(env, json({ ok: true }));
    }

    if (req.method === 'DELETE' && url.pathname === '/subscribe') {
      if (!body || typeof body.endpoint !== 'string') return cors(env, json({ error: 'invalid' }, 400));
      await env.SUBS.delete(await keyFor(body.endpoint));
      return cors(env, json({ ok: true }));
    }

    if (req.method === 'POST' && url.pathname === '/test') {
      if (!body || typeof body.endpoint !== 'string') return cors(env, json({ error: 'invalid' }, 400));
      const key = await keyFor(body.endpoint);
      const s = await env.SUBS.get<Stored>(key, 'json');
      if (!s) return cors(env, json({ error: 'not-found' }, 404));
      const status = await send(env, key, s, { title: 'Teste do Arranque ✅', body: 'Os lembretes estão a funcionar. Bora treinar!' });
      return cors(env, json({ ok: status < 300, status }, status < 300 ? 200 : 502));
    }

    return cors(env, json({ error: 'not-found' }, 404));
  },

  async scheduled(_event: ScheduledEvent, env: Env): Promise<void> {
    const now = new Date();
    let cursor: string | undefined;
    do {
      const page = await env.SUBS.list({ prefix: 'sub:', cursor });
      for (const { name } of page.keys) {
        const s = await env.SUBS.get<Stored>(name, 'json');
        if (!s) continue;
        const due = dueReminders(s.reminders, s.tz, now, s.sent);
        if (!due.length) continue;
        const today = localTime(now, s.tz).date;
        const status = await send(env, name, s, pickMessage(today));
        if (status === 404 || status === 410) continue;
        for (const k of due) s.sent[k] = today;
        await env.SUBS.put(name, JSON.stringify(s));
      }
      cursor = page.list_complete ? undefined : page.cursor;
    } while (cursor);
  },
};
