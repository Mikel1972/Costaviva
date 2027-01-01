// functions/novedades-2027-envio.js
// Envío ÚNICO del email «Crecemos contigo» (ID 2027-01; textos y a quién en
// _lib/novedades-2027.js). NUNCA lo llama un cron: solo el workflow manual
// .github/workflows/novedades-2027-envio.yml (workflow_dispatch), con
// X-Cron-Secret.
//
// POST /novedades-2027-envio?modo=contar  → cuántas lo recibirían y qué bloques salen (sin enviar)
// POST /novedades-2027-envio?modo=enviar  → envía un lote y apunta
//
// ESTO ESCRIBE A USUARIOS REALES. Por eso:
//   - Solo a mano, en dos pasos (contar y luego enviar escribiendo «enviar»).
//   - Lo enviado queda en app_metadata.novedades["2027-01"] SOLO tras
//     confirmar Resend (E8): repetirlo no envía dos veces.
//   - Por lotes de LOTE cuentas (límite de subpeticiones de Cloudflare y
//     tiempo); la respuesta dice cuántas quedan y el workflow repite.
//   - Guarda de volumen: más de TOPE_TOTAL cuentas en la lista = algo va mal,
//     no se envía ninguno.
//   - Solo recuentos en la respuesta y en el log: nunca emails.
//   - Remitente personal de Mikel (REMITENTE_PERSONAL), respuesta a datos@.
//   - Solo cuenta lo que está en producción: comprueba cada bloque (ver hay()).

import { secretoValido } from "./_lib/secreto.js";
import { enviarEmail } from "./_lib/email.js";
import { fetchConTiempo, TIEMPO } from "./_lib/fetch-con-tiempo.js";
import { spotGratisActivo, REMITENTE_PERSONAL, RESPONDER_A, ORIGEN } from "./_lib/spot-gratis.js";
import { htmlDesdeLineas, textoDesdeLineas } from "./_lib/email-html.js";
import { firmaBaja, enlaceBajaNovedades, escamasActivo } from "./_lib/novedades.js";
import { elegir2027, email2027, ID_2027, CAMPANA_2027 } from "./_lib/novedades-2027.js";

const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";
export const LOTE = 150;
export const TOPE_TOTAL = 5000;
const POR_PAGINA = 200;
const MAX_PAGINAS = 30;

function json(cuerpo, status = 200) {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
}

// ¿Qué está en producción? Un fichero de la web que solo existe con la
// función (y que se sirve como JavaScript, no la página de error) y, para el
// muro, que la tabla de reacciones existe.
export async function queHay({ env, fetchImpl = fetchConTiempo, origen = ORIGEN, cab }) {
  const fichero = async (ruta) => {
    try {
      const r = await fetchImpl(`${origen}${ruta}`, { method: "GET" }, TIEMPO.usuario);
      return r.ok && /javascript/.test(r.headers?.get?.("content-type") || "");
    } catch { return false; }
  };
  const tabla = async (nombre) => {
    try {
      const r = await fetchImpl(`${SUPABASE_URL}/rest/v1/${nombre}?select=*&limit=0`, { headers: cab }, TIEMPO.usuario);
      return r.ok;
    } catch { return false; }
  };
  const [voz, voyAPor, muro] = await Promise.all([
    fichero("/assets/js/voz-capturas.js"),
    fichero("/assets/js/voy-a-por-vista.js"),
    tabla("reacciones_captura_grupo"),
  ]);
  return { voz, voyAPor, muro, escamas: escamasActivo(env), spot: spotGratisActivo(env) };
}

export async function ejecutar2027({ env, modo, ahora = Date.now(), fetchImpl = fetchConTiempo, enviar = enviarEmail, pausa = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  if (modo !== "contar" && modo !== "enviar") return { status: 400, cuerpo: { error: "modo: contar o enviar" } };
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || !env.RESEND_API_KEY || !env.CRON_SECRET) return { status: 501, cuerpo: { error: "no configurado todavía" } };
  const cab = { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" };

  const usuarios = [];
  for (let pagina = 1; pagina <= MAX_PAGINAS; pagina++) {
    const r = await fetchImpl(`${SUPABASE_URL}/auth/v1/admin/users?page=${pagina}&per_page=${POR_PAGINA}`, { headers: cab }, TIEMPO.lote);
    if (!r.ok) {
      console.error(`novedades-2027: usuarios HTTP ${r.status}`);
      return { status: 502, cuerpo: { error: "no se pudo leer la lista" } };
    }
    const lote = (await r.json())?.users || [];
    usuarios.push(...lote);
    if (lote.length < POR_PAGINA) break;
  }
  const leer = async (ruta) => {
    const r = await fetchImpl(`${SUPABASE_URL}/rest/v1/${ruta}`, { headers: cab }, TIEMPO.lote);
    if (!r.ok) throw new Error(`${ruta.split("?")[0]} HTTP ${r.status}`);
    return r.json();
  };
  let perfiles, suscripciones;
  try {
    perfiles = await leer("perfiles?select=id,creado_en,aprobado,aviso_mar_bueno_baja_en,consejos_prueba_baja_en,aviso_temporal_baja_en,spot_gratis_recordatorio_baja_en,finde_baja_en&limit=20000");
    suscripciones = await leer("suscripciones?select=user_id,estado,metodo_pago,periodo_actual_fin&estado=in.(trialing,active)&limit=20000");
  } catch (e) {
    console.error(`novedades-2027: ${String(e)}`);
    return { status: 502, cuerpo: { error: "no se pudo leer la lista" } };
  }

  const lista = elegir2027({ usuarios, perfiles, suscripciones, ahora, adminEmail: env.ADMIN_EMAIL });
  const hay = await queHay({ env, fetchImpl, cab });
  const recuento = {
    modo,
    cuentas: lista.length,
    gratis: lista.filter((u) => u.tipo === "gratis").length,
    premium: lista.filter((u) => u.tipo === "premium").length,
    idiomas: Object.fromEntries(["es", "en", "pt"].map((l) => [l, lista.filter((u) => u.idioma === l).length])),
    bloques: hay,
  };
  if (modo === "contar") return { status: 200, cuerpo: recuento };
  if (lista.length > TOPE_TOTAL) {
    return { status: 502, cuerpo: { ...recuento, error: "guarda de volumen", tope: TOPE_TOTAL, enviados: 0 } };
  }

  const lote = lista.slice(0, LOTE);
  let enviados = 0, fallos = 0;
  for (const [i, u] of lote.entries()) {
    try {
      if (i) await pausa(600); // Resend: 2 peticiones/s
      const baja = enlaceBajaNovedades(u.id, await firmaBaja(u.id, env.CRON_SECRET), u.idioma);
      const e = email2027({ idioma: u.idioma, tipo: u.tipo, hay, baja });
      const envio = await enviar(env, {
        from: REMITENTE_PERSONAL, replyTo: RESPONDER_A,
        to: u.email, subject: e.asunto, text: textoDesdeLineas(e.lineas),
        html: htmlDesdeLineas(e.lineas, { idioma: u.idioma, titulo: e.asunto, previa: e.previa }), headers: e.cabeceras, campana: CAMPANA_2027,
      });
      if (!envio.ok) throw new Error(envio.error || "envío fallido");
      const m = await fetchImpl(`${SUPABASE_URL}/auth/v1/admin/users/${u.id}`, {
        method: "PUT", headers: cab,
        body: JSON.stringify({ app_metadata: { novedades: { ...u.novedades, [ID_2027]: new Date(ahora).toISOString() } } }),
      }, TIEMPO.usuario);
      if (!m.ok) throw new Error(`marcar HTTP ${m.status}`);
      enviados++;
    } catch (err) {
      console.error(`novedades-2027: ${u.id}: ${String(err?.message || err)}`);
      fallos++;
    }
  }
  return { status: fallos ? 502 : 200, cuerpo: { ...recuento, enviados, fallos, quedan: lista.length - enviados } };
}

export async function onRequestPost(context) {
  const { env, request } = context;
  if (!secretoValido(request.headers.get("X-Cron-Secret"), env.CRON_SECRET)) return json({ error: "no autorizado" }, 401);
  const modo = new URL(request.url).searchParams.get("modo");
  const r = await ejecutar2027({ env, modo });
  return json(r.cuerpo, r.status);
}
