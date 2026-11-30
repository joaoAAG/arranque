/** Web Push reminders: subscribe this device on the user's Cloudflare Worker. */

export type PushSupport = 'ok' | 'not-installed' | 'unsupported';
export type PushError = 'denied' | 'bad-token' | 'bad-url' | 'network' | 'unsupported' | 'server';

export class PushFail extends Error {
  constructor(public code: PushError) {
    super(code);
  }
}

export interface Reminder {
  days: number[]; // 0 = Monday
  time: string; // HH:MM
}

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && 'ontouchend' in document);

/** On iOS, push only exists for the app installed on the home screen (iOS 16.4+). */
export function pushSupport(): PushSupport {
  const has = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (isIOS() && !isStandalone()) return 'not-installed';
  return has ? 'ok' : 'unsupported';
}

function b64uToBytes(s: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function base(url: string): string {
  try {
    const u = new URL(url.trim());
    if (u.protocol !== 'https:') throw new Error();
    return u.origin;
  } catch {
    throw new PushFail('bad-url');
  }
}

async function call(url: string, token: string, path: string, method: string, body?: unknown): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${base(url)}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token.trim()}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    if (e instanceof PushFail) throw e;
    throw new PushFail('network');
  }
  if (res.status === 401) throw new PushFail('bad-token');
  if (!res.ok) throw new PushFail('server');
  return res;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

/** Must be called from a tap (iOS asks for permission). Returns the subscription endpoint. */
export async function enableReminders(url: string, token: string, reminders: Reminder[]): Promise<string> {
  if (pushSupport() !== 'ok') throw new PushFail('unsupported');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new PushFail('denied');

  let publicKey: string;
  try {
    const res = await fetch(`${base(url)}/vapid`);
    if (!res.ok) throw new Error();
    publicKey = ((await res.json()) as { publicKey: string }).publicKey;
  } catch (e) {
    throw e instanceof PushFail ? e : new PushFail('network');
  }

  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(publicKey) });

  await call(url, token, '/subscribe', 'POST', {
    subscription: sub.toJSON(),
    reminders,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Lisbon',
  });
  return sub.endpoint;
}

export async function sendTestReminder(url: string, token: string): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) throw new PushFail('unsupported');
  await call(url, token, '/test', 'POST', { endpoint: sub.endpoint });
}

export async function disableReminders(url: string, token: string): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  await call(url, token, '/subscribe', 'DELETE', { endpoint: sub.endpoint }).catch(() => undefined);
  await sub.unsubscribe();
}

export function pushErrorMessage(code: PushError): string {
  switch (code) {
    case 'denied':
      return 'As notificações estão bloqueadas. No iPhone: Definições → Notificações → Arranque → Permitir.';
    case 'bad-token':
      return 'O código secreto (APP_TOKEN) não coincide com o do serviço.';
    case 'bad-url':
      return 'O endereço do serviço não parece certo (deve começar por https://).';
    case 'network':
      return 'Não consegui contactar o serviço. Confirma o endereço e a ligação.';
    case 'unsupported':
      return 'Este dispositivo não suporta notificações aqui. No iPhone, abre a app pelo ícone do ecrã principal.';
    case 'server':
      return 'O serviço respondeu com um erro. Confirma o passo a passo (chaves e KV).';
  }
}
