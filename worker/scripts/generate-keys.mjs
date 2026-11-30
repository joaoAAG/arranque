// Generates the VAPID key pair and a random app token. Run: npm run keys
// Works on Windows/Linux/macOS with Node 20+ (no extra packages).
import { webcrypto as crypto } from 'node:crypto';

const b64u = (bytes) => Buffer.from(bytes).toString('base64url');

const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const publicKey = b64u(new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey)));
const privateKey = (await crypto.subtle.exportKey('jwk', kp.privateKey)).d;
const token = b64u(crypto.getRandomValues(new Uint8Array(24)));

console.log(`
Guarda estes valores (não os partilhes, exceto a chave pública):

VAPID_PUBLIC_KEY  = ${publicKey}
VAPID_PRIVATE_KEY = ${privateKey}
APP_TOKEN         = ${token}

Próximo passo: npx wrangler secret put VAPID_PUBLIC_KEY   (e cola o valor), e o mesmo para os outros.
`);
