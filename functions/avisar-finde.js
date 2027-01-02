// functions/avisar-finde.js
// «El mar de tu finde» (2026-12-24, CLAUDE.md «El mar de tu finde y
// notificaciones push»): email y/o notificación de los jueves por la tarde.
// Sin IA ni APIs de pago: la previsión de /meteo/* (MET Norway y Copernicus,
// en caché en el edge) y las fórmulas de la app (functions/_lib/finde.js).
// Lo llama cada 30 min notificar-altas.yml (pg_cron, el robot que ya manda
// los avisos) con X-Cron-Secret; fuera del jueves por la tarde (hora local
// de cada spot) responde «fuera_de_hora» sin leer nada.
//
// ESTO ESCRIBE A USUARIOS REALES. Por eso:
//   - Interruptor FINDE_ACTIVO (Cloudflare Pages, solo el texto "true").
//     Apagado: 200 «apagado» sin leer nada.
//   - Solo a quien lo activó (perfiles.finde_email / finde_push, opt-in) y,
//     por email, con el email confirmado; las notificaciones solo con
//     PUSH_ACTIVO=true y las claves VAPID (web-push.js).
//   - Uno por finde y persona: reservar_finde() pone la marca ANTES de
//     enviar; si no sale nada (ni email ni notificación), se anula (E8).
//   - Por lotes de LOTE personas (subrequests del plan gratis de Pages: 50
//     por llamada); el workflow repite mientras queden («restantes»).
//   - Guarda de volumen: más de LIMITE pendientes de golpe = no se envía
//     ninguno y la ejecución sale en rojo.
//   - Sin la migración 20261224180000, 200 «migracion_pendiente».
// Respuesta y log: solo recuentos e ids (nunca emails ni spots).

import { secretoValido } from "./_lib/secreto.js";
import { enviarEmail } from "./_lib/email.js";
import { fetchConTiempo } from "./_lib/fetch-con-tiempo.js";
import { SPOTS } from "./prevision.js";
import { zonaDeSpot } from "../assets/js/regiones.js";
import { turbidezDeUsuario } from "../assets/js/agua-camaras.js";
import { datosEspeciesDePais } from "./_lib/regiones-activas.js";
import { rioDeSpot } from "./_lib/seo/datos.js";
import {
  findeActivo, findeEnCurso, algunaZonaEnHora, elegirSpotFinde, consultasFinde, resumenFinde,
  emailFinde, pushFinde, paisDeSpot, TOKEN_RE,
} from "./_lib/finde.js";
import { pushListo, enviarPushAUsuario } from "./_lib/web-push.js";

const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";
export const LOTE = 6;
export const LIMITE = 500;
export const ZONAS_FINDE = new Set(SPOTS.map((s) => zonaDeSpot(s)));

function json(cuerpo, status = 200) {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
}

async function jsonDe(fetchImpl, url) {
  try {
    const r = await fetchImpl(url);
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

// Carga por defecto (red): /prevision (por región), /meteo/* y los JSON de
// assets (env.ASSETS, sin cuota). Inyectable en los tests.
export function cargadorPorDefecto(env, origen, fetchImpl) {
  const memo = new Map();
  const una = (clave, f) => { if (!memo.has(clave)) memo.set(clave, f()); return memo.get(clave); };
  const asset = (ruta) => una(ruta, async () => {
    try {
      const url = new URL(ruta, origen);
      const r = env?.ASSETS ? await env.ASSETS.fetch(url) : await fetchImpl(url);
      return r.ok ? await r.json() : null;
    } catch {
      return null;
    }
  });
  return {
    prevision: (region) => una(`prevision:${region}`, () => jsonDe(fetchImpl, `${origen}/prevision${region === "nz" ? "?region=nz" : ""}`)),
    meteo: (ruta) => jsonDe(fetchImpl, new URL(ruta, origen).toString()),
    especies: () => asset("/assets/datos/especies.json"),
    tipoFondo: () => asset("/assets/datos/tipo-fondo.json"),
    profundidad: () => asset("/assets/datos/profundidad-spots.json"),
  };
}

export async function ejecutarAvisoFinde({ env, ahora = Date.now(), origen = "https://costaviva.org", fetchImpl = fetchConTiempo, cargar = null, enviar = enviarEmail, enviarPush = enviarPushAUsuario, spots = SPOTS }) {
  if (!findeActivo(env)) return { status: 200, cuerpo: { omitido: "apagado" } };
  const zonas = new Set(spots.map((s) => zonaDeSpot(s)));
  if (!algunaZonaEnHora(zonas, ahora)) return { status: 200, cuerpo: { omitido: "fuera_de_hora" } };
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return { status: 501, cuerpo: { error: "no configurado todavía" } };
  const cab = { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" };
  const rpc = (nombre, args = {}) => fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/${nombre}`, { method: "POST", headers: cab, body: JSON.stringify(args) });
  const datos = cargar || cargadorPorDefecto(env, origen, fetchImpl);
  const conPush = pushListo(env);

  // El finde (sábado) de las zonas que están ahora en su jueves por la tarde.
  const semanas = [...new Set([...zonas].map((z) => findeEnCurso(z, ahora)).filter(Boolean))];
  const pendientes = [];
  let candidatos = 0;
  let sinSpot = 0;
  for (const semana of semanas) {
    const r = await rpc("usuarios_finde_pendientes", { p_semana: semana });
    if (!r.ok) {
      const detalle = await r.text();
      if (/PGRST202|42883|42703|does not exist|Could not find/.test(detalle)) return { status: 200, cuerpo: { omitido: "migracion_pendiente" } };
      console.error(`avisar-finde: candidatos HTTP ${r.status}`);
      return { status: 502, cuerpo: { error: "no se pudo leer la lista" } };
    }
    const lista = await r.json();
    candidatos += lista.length;
    for (const c of lista) {
      const eleccion = elegirSpotFinde(c, spots);
      if (!eleccion) { sinSpot++; continue; }
      // Solo cuando en SU spot es jueves por la tarde (cada país a su hora).
      if (findeEnCurso(zonaDeSpot(eleccion.spot), ahora) !== semana) continue;
      const porEmail = c.finde_email === true && !!c.email && TOKEN_RE.test(String(c.token || ""));
      const porPush = c.finde_push === true && conPush && Number(c.dispositivos) > 0;
      if (!porEmail && !porPush) continue;
      pendientes.push({ c, semana, ...eleccion, porEmail, porPush });
    }
  }
  if (pendientes.length > LIMITE) {
    console.error(`avisar-finde: ${pendientes.length} pendientes, por encima del límite; no se envía ninguno`);
    return { status: 502, cuerpo: { error: "por encima del límite", pendientes: pendientes.length } };
  }
  const lote = pendientes.slice(0, LOTE);
  const resultado = {
    semanas, candidatos, sin_spot: sinSpot, pendientes: pendientes.length, lote: lote.length,
    emails: 0, notificaciones: 0, ya_avisados: 0, sin_prevision: 0, fallos: 0, restantes: pendientes.length - lote.length,
  };
  if (!lote.length) return { status: 200, cuerpo: resultado };

  // Previsión de cada spot del lote (una vez por spot y por «con pesca»).
  const resumenes = new Map();
  const resumenDe = async (p) => {
    const clave = `${p.spot.slug}|${p.conPesca}|${p.semana}`;
    if (!resumenes.has(clave)) {
      resumenes.set(clave, (async () => {
        const region = p.spot.lat < 0 ? "nz" : "es";
        const q = consultasFinde(p.spot);
        const [prev, marino, tiempo, especies, tipoFondo, profundidad] = await Promise.all([
          datos.prevision(region), datos.meteo(q.marine), datos.meteo(q.forecast),
          p.conPesca ? datos.especies() : null, p.conPesca ? datos.tipoFondo() : null, p.conPesca ? datos.profundidad() : null,
        ]);
        if (!marino || !tiempo) return null;
        const spotPrev = prev?.spots?.find((s) => s.slug === p.spot.slug && !s.error) || null;
        const especiesDatos = especies ? datosEspeciesDePais(especies, paisDeSpot(p.spot)) : null;
        const rio = rioDeSpot(p.spot.slug, prev?.caudales);
        const res = resumenFinde({
          spot: p.spot, spotPrev, marino, tiempo, especiesDatos, conPesca: p.conPesca, semana: p.semana,
          turbidez: turbidezDeUsuario(prev?.turbidez)[p.spot.slug]?.etiqueta || null, caudalRio: rio?.caudal?.categoria || null,
          tipoFondoEntrada: tipoFondo?.spots?.[p.spot.slug] || null, batimetria: profundidad?.spots?.[p.spot.slug] || null,
        });
        return res ? { res, especiesDatos } : null;
      })());
    }
    return resumenes.get(clave);
  };

  for (const p of lote) {
    const { c } = p;
    try {
      const r = await resumenDe(p);
      if (!r) { resultado.sin_prevision++; continue; }
      const rr = await rpc("reservar_finde", { p_user_id: c.id, p_semana: p.semana });
      if (!rr.ok) throw new Error(`reservar HTTP ${rr.status}`);
      const reserva = await rr.json();
      if (!reserva) { resultado.ya_avisados++; continue; }
      let salio = false;
      if (p.porEmail) {
        const e = emailFinde(r.res, { idioma: c.idioma, token: c.token, premium: c.premium === true, especiesDatos: r.especiesDatos });
        // El detalle de Resend se queda en el log de email.js (puede llevar el email).
        const envio = await enviar(env, { to: c.email, subject: e.asunto, html: e.html, text: e.texto, headers: e.cabeceras, campana: "finde" });
        if (envio.ok) { resultado.emails++; salio = true; } else console.error(`avisar-finde: ${c.id}: email no enviado`);
      }
      if (p.porPush) {
        const n = await enviarPush(env, rpc, c.id, pushFinde(r.res, { idioma: c.idioma }));
        if (n.ok > 0) { resultado.notificaciones += n.ok; salio = true; }
      }
      if (!salio) {
        const a = await rpc("anular_reserva_finde", { p_user_id: c.id, p_semana: p.semana, p_reserva: reserva });
        if (!a.ok) console.error(`avisar-finde: ${c.id}: no se pudo anular la reserva (HTTP ${a.status})`);
        resultado.fallos++;
      }
    } catch (e) {
      console.error(`avisar-finde: ${c.id}: ${String(e)}`);
      resultado.fallos++;
    }
  }
  return { status: resultado.fallos || resultado.sin_prevision ? 502 : 200, cuerpo: resultado };
}

// Envío de PRUEBA (workflow email-finde-prueba.yml, solo a mano): UN email a
// la dirección dada con el spot dado, para el próximo finde, como si fuera
// jueves. No toca usuarios ni la base de datos y vale con FINDE_ACTIVO
// apagado. Sin enlace de baja personal (lleva la página de la cuenta).
export async function ejecutarPruebaFinde({ env, prueba, ahora = Date.now(), origen = "https://costaviva.org", fetchImpl = fetchConTiempo, cargar = null, enviar = enviarEmail, spots = SPOTS }) {
  const email = String(prueba?.email || "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 200) return { status: 400, cuerpo: { error: "email no válido" } };
  const spot = spots.find((s) => s.slug === prueba?.spot);
  if (!spot) return { status: 400, cuerpo: { error: "spot desconocido" } };
  const zona = zonaDeSpot(spot);
  // El sábado que viene en la hora del spot (hoy, si ya es sábado).
  const hoy = new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: zona }).format(new Date(ahora))}T12:00:00Z`);
  const semana = new Date(+hoy + ((6 - hoy.getUTCDay() + 7) % 7) * 864e5).toISOString().slice(0, 10);
  const premium = prueba?.premium !== false;
  const datos = cargar || cargadorPorDefecto(env, origen, fetchImpl);
  const q = consultasFinde(spot);
  const [prev, marino, tiempo, especies] = await Promise.all([
    datos.prevision(spot.lat < 0 ? "nz" : "es"), datos.meteo(q.marine.replace("forecast_days=4", "forecast_days=8")), datos.meteo(q.forecast.replace("forecast_days=4", "forecast_days=8")), datos.especies(),
  ]);
  if (!marino || !tiempo) return { status: 502, cuerpo: { error: "sin_prevision" } };
  const especiesDatos = especies ? datosEspeciesDePais(especies, paisDeSpot(spot)) : null;
  const res = resumenFinde({ spot, spotPrev: prev?.spots?.find((s) => s.slug === spot.slug && !s.error) || null, marino, tiempo, especiesDatos, conPesca: true, semana });
  if (!res) return { status: 502, cuerpo: { error: "sin_prevision" } };
  const e = emailFinde(res, { idioma: prueba?.idioma, token: null, premium, especiesDatos });
  const envio = await enviar(env, { to: email, subject: `[Prueba] ${e.asunto}`, html: e.html, text: e.texto, campana: "finde" });
  return envio.ok ? { status: 200, cuerpo: { prueba: "enviada", semana } } : { status: 502, cuerpo: { error: "no se pudo enviar" } };
}

export async function onRequestPost(context) {
  const { env, request } = context;
  if (!secretoValido(request.headers.get("X-Cron-Secret"), env.CRON_SECRET)) {
    return json({ error: "no autorizado" }, 401);
  }
  const origen = new URL(request.url).origin;
  let cuerpoPeticion = null;
  try { cuerpoPeticion = await request.json(); } catch { cuerpoPeticion = null; }
  const { status, cuerpo } = cuerpoPeticion?.prueba
    ? await ejecutarPruebaFinde({ env, prueba: cuerpoPeticion.prueba, origen })
    : await ejecutarAvisoFinde({ env, origen });
  return json(cuerpo, status);
}
