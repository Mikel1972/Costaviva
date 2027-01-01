// scripts/push/generar-claves-vapid.mjs — claves VAPID para las
// notificaciones push (CLAUDE.md «El mar de tu finde y notificaciones push»).
// Se ejecuta EN LOCAL (node scripts/push/generar-claves-vapid.mjs) y se
// pegan los dos valores como secrets de Cloudflare Pages (Production):
// VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY. Nunca en el repo ni en el chat.
// Si se cambian, los dispositivos ya suscritos dejan de recibir (hay que
// volver a pulsar «Avisarme en el móvil»): genéralas una sola vez.
import { webcrypto as c } from "node:crypto";

const b64url = (b) => Buffer.from(b).toString("base64url");
const par = await c.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
const pub = new Uint8Array(await c.subtle.exportKey("raw", par.publicKey));
const { d } = await c.subtle.exportKey("jwk", par.privateKey);
console.log(`VAPID_PUBLIC_KEY=${b64url(pub)}`);
console.log(`VAPID_PRIVATE_KEY=${d}`);
