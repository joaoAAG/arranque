import { describe, expect, it } from 'vitest';
import { b64uDecode, b64uEncode, buildPushRequest, deriveKeys, encryptPayload, generateVapidKeys, vapidJwt } from './webpush';

/** Simulates the browser: its key pair + auth secret, and RFC 8291 decryption. */
async function fakeBrowser() {
  const kp = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const sub = { endpoint: 'https://web.push.apple.com/QWERTY', keys: { p256dh: b64uEncode(pub), auth: b64uEncode(auth) } };
  const decrypt = async (body: Uint8Array) => {
    const salt = body.slice(0, 16);
    const rs = new DataView(body.buffer, body.byteOffset + 16, 4).getUint32(0);
    const idlen = body[20]!;
    const asPublic = body.slice(21, 21 + idlen);
    const ct = body.slice(21 + idlen);
    const asKey = await crypto.subtle.importKey('raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, kp.privateKey, 256));
    const { cek, nonce } = await deriveKeys(secret, auth, pub, asPublic, salt);
    const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
    const pt = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, ct));
    expect(pt.at(-1)).toBe(2); // last-record delimiter
    return { rs, text: new TextDecoder().decode(pt.slice(0, -1)) };
  };
  return { sub, decrypt };
}

describe('web push encryption (RFC 8291)', () => {
  it('the browser can decrypt what we encrypt', async () => {
    const b = await fakeBrowser();
    const msg = JSON.stringify({ title: 'Hora de treinar 💪', body: 'Bora!' });
    const out = await b.decrypt(await encryptPayload(b.sub, msg));
    expect(out.text).toBe(msg);
    expect(out.rs).toBe(4096);
  });

  it('each message uses a fresh salt and key', async () => {
    const b = await fakeBrowser();
    const a1 = await encryptPayload(b.sub, 'x');
    const a2 = await encryptPayload(b.sub, 'x');
    expect(b64uEncode(a1.slice(0, 16))).not.toBe(b64uEncode(a2.slice(0, 16)));
  });
});

describe('VAPID (RFC 8292)', () => {
  it('JWT is ES256-signed and verifiable with the public key', async () => {
    const keys = await generateVapidKeys();
    const jwt = await vapidJwt('https://web.push.apple.com', { ...keys, subject: 'mailto:eu@example.com' }, 1_800_000_000);
    const [h, p, s] = jwt.split('.');
    expect(JSON.parse(new TextDecoder().decode(b64uDecode(h!)))).toEqual({ typ: 'JWT', alg: 'ES256' });
    expect(JSON.parse(new TextDecoder().decode(b64uDecode(p!)))).toEqual({
      aud: 'https://web.push.apple.com',
      exp: 1_800_000_000 + 12 * 3600,
      sub: 'mailto:eu@example.com',
    });
    const pub = await crypto.subtle.importKey('raw', b64uDecode(keys.publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, b64uDecode(s!), new TextEncoder().encode(`${h}.${p}`));
    expect(ok).toBe(true);
    expect(b64uDecode(keys.publicKey)).toHaveLength(65);
    expect(b64uDecode(keys.privateKey)).toHaveLength(32);
  });

  it('push request has the right headers', async () => {
    const b = await fakeBrowser();
    const keys = await generateVapidKeys();
    const req = await buildPushRequest(b.sub, '{"title":"t"}', { ...keys, subject: 'mailto:a@b.c' });
    expect(req.url).toBe(b.sub.endpoint);
    expect(req.headers.get('Content-Encoding')).toBe('aes128gcm');
    expect(req.headers.get('Authorization')).toMatch(new RegExp(`^vapid t=[\\w-]+\\.[\\w-]+\\.[\\w-]+, k=${keys.publicKey}$`));
    expect(req.headers.get('TTL')).toBe('3600');
    const body = new Uint8Array(await req.arrayBuffer());
    expect((await b.decrypt(body)).text).toBe('{"title":"t"}');
  });
});
