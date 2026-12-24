// functions/_lib/web-push.js
// Notificaciones push web (2026-12-24, CLAUDE.md «El mar de tu finde y
// notificaciones push»). Sin librerías ni servicios de pago: Web Push con
// VAPID (RFC 8292) y el cifrado aes128gcm (RFC 8291 + RFC 8188) con la
// WebCrypto de Cloudflare (y de Node en los tests). Cada envío es UNA
// petición HTTPS al servicio de notificaciones del navegador del usuario
// (FCM de Google, Mozilla, Apple), gratis.
//
// Claves: VAPID_PUBLIC_KEY (65 bytes sin comprimir, base64url) y
// VAPID_PRIVATE_KEY (los 32 bytes de «d», base64url), las dos SOLO como
// secrets de Cloudflare Pages, nunca en el repo. Se generan en local con
// `node scripts/push/generar-claves-vapid.mjs`. Sin ellas, o con
// PUSH_ACTIVO distinto de "true", no se envía nada (pushListo() = false).
//
// Nunca lanza: enviarPush devuelve { ok, status?, caducada?, error? }.
import { fetchConTiempo, TIEMPO } from "./fetch-con-tiempo.js";

export const CONTACTO_VAPID = "mailto:avisos@costaviva.org";
export const TTL_S = 12 * 3600; // si el móvil está apagado, la guarda 12 h
export const MAX_PAYLOAD = 3000; // el límite del estándar es 4096 bytes cifrados

const te = new TextEncoder();

export function b64url(bytes) {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function deB64url(texto) {
  const s = String(texto || "").replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(s + "=".repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
function unir(...partes) {
  const total = partes.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let i = 0;
  for (const p of partes) { out.set(p, i); i += p.length; }
  return out;
}

// Interruptor + claves. La clave pública tiene que ser un punto P-256 sin
// comprimir (65 bytes, empieza por 0x04) y la privada, 32 bytes. Se quitan
// espacios y saltos de línea de los bordes (2026-12-24: al pegarlas en el
// panel de Cloudflare es fácil que se cuele uno y el push se queda apagado).
const limpio = (v) => (typeof v === "string" ? v.trim() : v);
export function clavesVapid(env) {
  try {
    const publica = limpio(env?.VAPID_PUBLIC_KEY);
    const pub = deB64url(publica);
    const priv = deB64url(limpio(env?.VAPID_PRIVATE_KEY));
    if (pub.length !== 65 || pub[0] !== 4 || priv.length !== 32) return null;
    return { publica, pub, priv };
  } catch {
    return null;
  }
}
export function pushListo(env) {
  return limpio(env?.PUSH_ACTIVO) === "true" && clavesVapid(env) !== null;
}
// Por qué está apagado, sin enseñar ningún valor (solo qué comprobación
// falla), para poder arreglarlo sin pedir las claves: interruptor,
// publica_falta, publica_formato, privada_falta o privada_formato.
export function motivoPushApagado(env) {
  if (limpio(env?.PUSH_ACTIVO) !== "true") return "interruptor";
  const tam = (v) => { try { return deB64url(limpio(v)).length; } catch { return -1; } };
  if (!limpio(env?.VAPID_PUBLIC_KEY)) return "publica_falta";
  let pub; try { pub = deB64url(limpio(env.VAPID_PUBLIC_KEY)); } catch { pub = null; }
  if (!pub || pub.length !== 65 || pub[0] !== 4) return "publica_formato";
  if (!limpio(env?.VAPID_PRIVATE_KEY)) return "privada_falta";
  if (tam(env.VAPID_PRIVATE_KEY) !== 32) return "privada_formato";
  return null;
}

// JWT ES256 de VAPID para el origen del servicio de notificaciones.
export async function jwtVapid(endpoint, claves, ahora = Date.now()) {
  const aud = new URL(endpoint).origin;
  const cab = b64url(te.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const cuerpo = b64url(te.encode(JSON.stringify({ aud, exp: Math.floor(ahora / 1000) + TTL_S, sub: CONTACTO_VAPID })));
  const clave = await crypto.subtle.importKey("jwk", {
    kty: "EC", crv: "P-256", ext: true,
    x: b64url(claves.pub.slice(1, 33)), y: b64url(claves.pub.slice(33, 65)), d: b64url(claves.priv),
  }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  // WebCrypto firma en formato r||s (64 bytes), el que pide JWS.
  const firma = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, clave, te.encode(`${cab}.${cuerpo}`));
  return `${cab}.${cuerpo}.${b64url(firma)}`;
}

async function hkdf(salt, ikm, info, bytes) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, bytes * 8));
}

// Cifrado aes128gcm de RFC 8291 para la suscripción { p256dh, auth }.
// `efimera` y `salt` solo para los tests (vectores fijos).
export async function cifrar(texto, { p256dh, auth }, { efimera = null, salt = null } = {}) {
  const uaPub = deB64url(p256dh);
  const secreto = deB64url(auth);
  if (uaPub.length !== 65 || secreto.length < 16) throw new Error("suscripción no válida");
  const par = efimera || await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", par.publicKey));
  const uaClave = await crypto.subtle.importKey("raw", uaPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaClave }, par.privateKey, 256));
  const ikm = await hkdf(secreto, ecdh, unir(te.encode("WebPush: info\0"), uaPub, asPub), 32);
  const sal = salt || crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(sal, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(sal, ikm, te.encode("Content-Encoding: nonce\0"), 12);
  const claveAes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  // Un solo registro: el texto y el delimitador 0x02 («último registro»).
  const plano = unir(te.encode(texto), new Uint8Array([2]));
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce, tagLength: 128 }, claveAes, plano));
  const rs = new Uint8Array([0, 0, 16, 0]); // 4096
  return unir(sal, rs, new Uint8Array([asPub.length]), asPub, cifrado);
}

// Solo servicios de notificaciones conocidos (nada de URL arbitrarias:
// el endpoint lo manda el navegador del usuario).
const SERVICIOS = [/^https:\/\/fcm\.googleapis\.com\//, /^https:\/\/updates\.push\.services\.mozilla\.com\//, /^https:\/\/web\.push\.apple\.com\//, /^https:\/\/[a-z0-9.-]+\.push\.apple\.com\//, /^https:\/\/[a-z0-9.-]+\.notify\.windows\.com\//, /^https:\/\/push\.services\.mozilla\.com\//];
export function endpointValido(endpoint) {
  return typeof endpoint === "string" && endpoint.length <= 1000 && SERVICIOS.some((re) => re.test(endpoint));
}

// mensaje: { titulo, cuerpo, url, etiqueta } (lo pinta sw.js).
export async function enviarPush(env, sub, mensaje, { fetchImpl = fetchConTiempo, ahora = Date.now() } = {}) {
  const claves = clavesVapid(env);
  if (!pushListo(env) || !claves) return { ok: false, error: "apagado" };
  if (!endpointValido(sub?.endpoint)) return { ok: false, caducada: true, error: "endpoint no válido" };
  try {
    const texto = JSON.stringify(mensaje);
    if (te.encode(texto).length > MAX_PAYLOAD) return { ok: false, error: "mensaje demasiado largo" };
    const cuerpo = await cifrar(texto, sub);
    const jwt = await jwtVapid(sub.endpoint, claves, ahora);
    const r = await fetchImpl(sub.endpoint, {
      method: "POST",
      headers: {
        Authorization: `vapid t=${jwt}, k=${claves.publica}`,
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: String(TTL_S),
        Urgency: "normal",
      },
      body: cuerpo,
    }, TIEMPO.proveedor);
    // 404/410: ese navegador ya no tiene la suscripción (se borra).
    if (r.status === 404 || r.status === 410) return { ok: false, status: r.status, caducada: true };
    if (!r.ok) return { ok: false, status: r.status, error: `servicio de notificaciones ${r.status}` };
    return { ok: true, status: r.status };
  } catch (e) {
    return { ok: false, error: String(e?.message || e) };
  }
}

// Envía a todos los dispositivos de una persona y apunta el resultado de
// cada uno (resultado_push). Devuelve cuántos llegaron. `rpc(nombre, args)`
// es la llamada a Supabase con la service_role.
export async function enviarPushAUsuario(env, rpc, userId, mensaje, opciones = {}) {
  const res = { dispositivos: 0, ok: 0, caducadas: 0, fallos: 0 };
  if (!pushListo(env)) return res;
  const r = await rpc("push_suscripciones_de", { p_user_id: userId });
  if (!r.ok) { res.fallos++; return res; }
  const subs = await r.json();
  res.dispositivos = subs.length;
  for (const s of subs) {
    const e = await enviarPush(env, s, mensaje, opciones);
    if (e.ok) res.ok++;
    else if (e.caducada) res.caducadas++;
    else res.fallos++;
    const a = await rpc("resultado_push", { p_endpoint: s.endpoint, p_ok: !!e.ok, p_caducada: !!e.caducada });
    if (!a.ok) console.error(`push: no se pudo apuntar el resultado (HTTP ${a.status})`);
  }
  return res;
}
