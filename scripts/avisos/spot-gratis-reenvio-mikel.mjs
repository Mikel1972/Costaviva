// scripts/avisos/spot-gratis-reenvio-mikel.mjs — reenvío ÚNICO del email
// personal de Mikel «Te regalamos tu spot, gratis y para siempre» a quien
// recibió el anterior del día 14 («Tu prueba ha terminado: quédate un spot
// gratis…») y aún no ha elegido su spot (2026-12-26, Mikel: «sí» a reenviarlo).
// Lo lanza a mano spot-gratis-reenvio-mikel.yml: primero «contar», luego
// «enviar». Sin IA ni API de pago: Supabase (service_role) y Resend.
//
// A quién:
//   - perfiles con spot_gratis_email_en en [desde, hasta) (por defecto el
//     26/12, el único día en que salió el email anterior del día 14) y
//     spot_gratis_elegido_en vacío;
//   - y que lo recibieran al pasar a gratis (desactivado_en a menos de
//     VENTANA_MIN de spot_gratis_email_en): así no entran las del envío único
//     (spot-gratis-envio-unico.yml), que ya estaban en gratis de antes;
//   - y sin app_metadata.spot_gratis_mikel (marca de este reenvío: una vez).
// Mismo enlace de siempre (perfiles.spot_gratis_token): nunca uno nuevo.
// Repo público: la salida y el log solo llevan números, nunca emails.
import { pathToFileURL } from "node:url";
import { enviarEmail } from "../../functions/_lib/email.js";
import { SUPABASE_URL } from "../../functions/_lib/admin.js";
import { fetchConTiempo } from "../../functions/_lib/fetch-con-tiempo.js";
import { emailOfertaSpotGratis, idiomaSpot, TOKEN_RE } from "../../functions/_lib/spot-gratis.js";

export const DESDE = "2026-12-26T00:00:00Z";
export const HASTA = "2026-12-27T00:00:00Z";
export const VENTANA_MIN = 30;
export const LIMITE = 20;
export const MARCA = "spot_gratis_mikel";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// El email anterior lo mandó el paso «paso a gratis» de avisar-fin-prueba.js:
// desactiva y marca en la misma pasada.
export function recibioElDelDia14(p, ventanaMin = VENTANA_MIN) {
  if (!p?.spot_gratis_email_en || !p?.desactivado_en || p.spot_gratis_elegido_en) return false;
  const d = Math.abs(Date.parse(p.spot_gratis_email_en) - Date.parse(p.desactivado_en));
  return Number.isFinite(d) && d <= ventanaMin * 60_000;
}

function fecha(s, nombre) {
  const t = Date.parse(s);
  if (!Number.isFinite(t)) throw new Error(`${nombre} no es una fecha`);
  return new Date(t).toISOString();
}

export async function reenviar({ modo, desde = DESDE, hasta = HASTA, env = process.env, fetchImpl = fetchConTiempo, enviar = enviarEmail, ahora = new Date() }) {
  if (modo !== "contar" && modo !== "enviar") throw new Error("modo: contar o enviar");
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY");
  const d = fecha(desde, "desde"), h = fecha(hasta, "hasta");
  const cab = { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" };

  const q = new URLSearchParams();
  q.set("select", "id,spot_gratis_token,spot_gratis_email_en,spot_gratis_elegido_en,desactivado_en");
  q.append("spot_gratis_email_en", `gte.${d}`);
  q.append("spot_gratis_email_en", `lt.${h}`);
  q.set("spot_gratis_elegido_en", "is.null");
  const r = await fetchImpl(`${SUPABASE_URL}/rest/v1/perfiles?${q}`, { headers: cab });
  if (!r.ok) throw new Error(`perfiles HTTP ${r.status}`);
  const filas = (await r.json()) || [];
  const candidatos = filas.filter((p) => recibioElDelDia14(p) && UUID.test(String(p.id || "")) && TOKEN_RE.test(String(p.spot_gratis_token || "")));

  const res = { modo, desde: d, hasta: h, con_email_en_el_rango: filas.length, cuentas: 0, ya_reenviado: 0, sin_email: 0, enviados: 0, fallos: 0, sin_marcar: 0 };
  const pendientes = [];
  for (const p of candidatos) {
    const u = await fetchImpl(`${SUPABASE_URL}/auth/v1/admin/users/${p.id}`, { headers: cab });
    if (!u.ok) { res.fallos++; console.error(`usuario ${p.id}: HTTP ${u.status}`); continue; }
    const user = await u.json();
    if (user?.app_metadata?.[MARCA]) { res.ya_reenviado++; continue; }
    if (!user?.email) { res.sin_email++; continue; }
    pendientes.push({ p, user });
  }
  res.cuentas = pendientes.length;
  if (modo === "contar") return res;
  if (pendientes.length > LIMITE) return { ...res, error: "guarda de volumen", limite: LIMITE };

  for (const { p, user } of pendientes) {
    const meta = user.user_metadata || {};
    const idioma = idiomaSpot(meta.idioma || meta.condiciones_alta_idioma);
    const e = emailOfertaSpotGratis({ tipo: "fin", idioma, token: p.spot_gratis_token });
    const envio = await enviar(env, {
      from: e.remitente, replyTo: e.responderA, to: user.email, subject: e.asunto,
      text: e.cuerpo, html: e.html, headers: e.cabeceras, campana: "spot-gratis-fin",
    });
    if (!envio.ok) { res.fallos++; console.error(`envío ${p.id}: ${envio.error}`); continue; }
    res.enviados++;
    const m = await fetchImpl(`${SUPABASE_URL}/auth/v1/admin/users/${p.id}`, {
      method: "PUT", headers: cab,
      body: JSON.stringify({ app_metadata: { ...(user.app_metadata || {}), [MARCA]: ahora.toISOString() } }),
    });
    if (!m.ok) { res.sin_marcar++; console.error(`marca ${p.id}: HTTP ${m.status}`); }
  }
  return res;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [modo, desde, hasta] = process.argv.slice(2);
  reenviar({ modo, desde: desde || DESDE, hasta: hasta || HASTA })
    .then((res) => { console.log(JSON.stringify(res, null, 2)); if (res.error || res.fallos || res.sin_marcar) process.exit(1); })
    .catch((e) => { console.error(e.message); process.exit(1); });
}
