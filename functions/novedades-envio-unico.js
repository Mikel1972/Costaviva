// functions/novedades-envio-unico.js
// Envío ÚNICO del email de novedades (2026-12-24, Mikel: «Lanza todo»;
// textos y a quién en _lib/novedades.js). NUNCA lo llama un cron: solo el
// workflow manual .github/workflows/novedades-envio-unico.yml
// (workflow_dispatch), con X-Cron-Secret.
//
// POST /novedades-envio-unico?modo=contar  → cuántas lo recibirían (sin enviar)
// POST /novedades-envio-unico?modo=enviar  → envía y apunta
//
// ESTO ESCRIBE A USUARIOS REALES. Por eso:
//   - Solo a mano, en dos pasos (contar y luego enviar escribiendo «enviar»).
//   - Lo enviado queda en app_metadata.novedades.<ID> SOLO tras confirmar
//     Resend (E8): repetirlo no envía dos veces.
//   - Guarda de volumen: más de LIMITE_POR_PASADA = no se envía ninguno.
//   - Solo recuentos en la respuesta y en el log: nunca emails.
//   - Sin SQL: lee con service_role (API de admin de Auth + REST).

import { secretoValido } from "./_lib/secreto.js";
import { enviarEmail } from "./_lib/email.js";
import { fetchConTiempo } from "./_lib/fetch-con-tiempo.js";
import { spotGratisActivo } from "./_lib/spot-gratis.js";
import { htmlDesdeLineas, textoDesdeLineas } from "./_lib/email-html.js";
import { elegirNovedades, emailNovedades, firmaBaja, enlaceBajaNovedades, escamasActivo, ID_NOVEDADES } from "./_lib/novedades.js";

const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";
export const LIMITE_POR_PASADA = 80;
export const CAMPANA = `novedades-${ID_NOVEDADES}`;
const POR_PAGINA = 200;
const MAX_PAGINAS = 20;

function json(cuerpo, status = 200) {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
}

export async function ejecutarNovedades({ env, modo, ahora = Date.now(), fetchImpl = fetchConTiempo, enviar = enviarEmail, pausa = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  if (modo !== "contar" && modo !== "enviar") return { status: 400, cuerpo: { error: "modo: contar o enviar" } };
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || !env.RESEND_API_KEY || !env.CRON_SECRET) return { status: 501, cuerpo: { error: "no configurado todavía" } };
  const cab = { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" };

  const usuarios = [];
  for (let pagina = 1; pagina <= MAX_PAGINAS; pagina++) {
    const r = await fetchImpl(`${SUPABASE_URL}/auth/v1/admin/users?page=${pagina}&per_page=${POR_PAGINA}`, { headers: cab });
    if (!r.ok) {
      console.error(`novedades: usuarios HTTP ${r.status}`);
      return { status: 502, cuerpo: { error: "no se pudo leer la lista" } };
    }
    const lote = (await r.json())?.users || [];
    usuarios.push(...lote);
    if (lote.length < POR_PAGINA) break;
  }
  const leer = async (ruta) => {
    const r = await fetchImpl(`${SUPABASE_URL}/rest/v1/${ruta}`, { headers: cab });
    if (!r.ok) throw new Error(`${ruta.split("?")[0]} HTTP ${r.status}`);
    return r.json();
  };
  let perfiles, suscripciones;
  try {
    perfiles = await leer("perfiles?select=id,creado_en,aprobado,aviso_mar_bueno_baja_en,consejos_prueba_baja_en,aviso_temporal_baja_en,spot_gratis_recordatorio_baja_en,finde_baja_en&limit=10000");
    suscripciones = await leer("suscripciones?select=user_id,estado,metodo_pago,periodo_actual_fin&estado=in.(trialing,active)&limit=10000");
  } catch (e) {
    console.error(`novedades: ${String(e)}`);
    return { status: 502, cuerpo: { error: "no se pudo leer la lista" } };
  }

  const lista = elegirNovedades({ usuarios, perfiles, suscripciones, ahora, adminEmail: env.ADMIN_EMAIL });
  const recuento = {
    modo,
    cuentas: lista.length,
    en_prueba: lista.filter((u) => u.tipo === "prueba").length,
    premium: lista.filter((u) => u.tipo === "premium").length,
    idiomas: Object.fromEntries(["es", "en", "pt"].map((l) => [l, lista.filter((u) => u.idioma === l).length])),
    con_spot_gratis: spotGratisActivo(env),
    con_escamas: escamasActivo(env),
  };
  if (modo === "contar") return { status: 200, cuerpo: recuento };
  if (lista.length > LIMITE_POR_PASADA) {
    return { status: 502, cuerpo: { ...recuento, error: "guarda de volumen", limite: LIMITE_POR_PASADA, enviados: 0 } };
  }

  let enviados = 0, fallos = 0;
  for (const [i, u] of lista.entries()) {
    try {
      if (i) await pausa(700); // Resend: 2 peticiones/s
      const baja = enlaceBajaNovedades(u.id, await firmaBaja(u.id, env.CRON_SECRET), u.idioma);
      const e = emailNovedades({ idioma: u.idioma, tipo: u.tipo, conSpotGratis: recuento.con_spot_gratis, conEscamas: recuento.con_escamas, baja });
      const envio = await enviar(env, {
        to: u.email, subject: e.asunto, text: textoDesdeLineas(e.lineas),
        html: htmlDesdeLineas(e.lineas, { idioma: u.idioma, titulo: e.asunto }), headers: e.cabeceras, campana: CAMPANA,
      });
      if (!envio.ok) throw new Error(envio.error || "envío fallido");
      const m = await fetchImpl(`${SUPABASE_URL}/auth/v1/admin/users/${u.id}`, {
        method: "PUT", headers: cab,
        body: JSON.stringify({ app_metadata: { novedades: { ...u.novedades, [ID_NOVEDADES]: new Date(ahora).toISOString() } } }),
      });
      if (!m.ok) throw new Error(`marcar HTTP ${m.status}`);
      enviados++;
    } catch (err) {
      console.error(`novedades: ${u.id}: ${String(err?.message || err)}`);
      fallos++;
    }
  }
  return { status: fallos ? 502 : 200, cuerpo: { ...recuento, enviados, fallos } };
}

export async function onRequestPost(context) {
  const { env, request } = context;
  if (!secretoValido(request.headers.get("X-Cron-Secret"), env.CRON_SECRET)) return json({ error: "no autorizado" }, 401);
  const modo = new URL(request.url).searchParams.get("modo");
  const r = await ejecutarNovedades({ env, modo });
  return json(r.cuerpo, r.status);
}
