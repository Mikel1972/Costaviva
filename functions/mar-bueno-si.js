// functions/mar-bueno-si.js
// Botón del email de bienvenida «¿Te avisamos cuando haya buena mar en tu
// spot?» (experimento 1, 2026-12-24; lógica y páginas en
// _lib/mar-bueno-si.js).
//
// GET  /mar-bueno-si?t=<aviso_mar_bueno_token>&l=es|en|pt
//        enseña la pregunta y el spot, con el botón «Sí, avisadme». NO activa
//        nada (los antivirus del correo abren los enlaces). Apunta el evento
//        email_mar_bueno_vista para medir el experimento.
// POST /mar-bueno-si   (formulario: t, s, l)
//        con el «Sí» explícito: guarda el spot como favorito si no tenía
//        ninguno y enciende el aviso (aviso_mar_bueno, con la fecha del
//        consentimiento, como fijar_aviso_mar_bueno() de la app), y apunta
//        aviso_mar_bueno_si {origen: "email_bienvenida"}.
// Sin SQL nuevo: lee y escribe con service_role por REST, solo en la fila
// del token (UUID aleatorio, no se puede adivinar) y solo para ENCENDER el
// aviso que la persona pide. El spot se vuelve a calcular en el servidor:
// el `s` del formulario solo vale si coincide.

import { fetchConTiempo } from "./_lib/fetch-con-tiempo.js";
import { TOKEN_RE } from "./_lib/mar-bueno.js";
import { utmDeConsulta } from "./_lib/utm.js";
import {
  spotParaAviso, paginaPregunta, paginaHecho, paginaYaActivo, paginaSinSpot, paginaNoValido, ORIGEN_EVENTO,
} from "./_lib/mar-bueno-si.js";

const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";
const CABECERAS_HTML = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" };

function cliente(env, fetchImpl) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return null;
  const cab = { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" };
  return async (ruta, { method = "GET", body, prefer } = {}) => {
    const r = await fetchImpl(`${SUPABASE_URL}/rest/v1/${ruta}`, {
      method, headers: prefer ? { ...cab, Prefer: prefer } : cab, body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!r.ok) throw new Error(`${method} ${ruta.split("?")[0]} HTTP ${r.status}`);
    const texto = await r.text();
    return texto ? JSON.parse(texto) : null;
  };
}

async function evento(db, userId, tipo, detalle) {
  try {
    await db("eventos_uso", { method: "POST", body: { user_id: userId, tipo, detalle }, prefer: "return=minimal" });
  } catch (e) { console.error(`mar-bueno-si: evento ${tipo}: ${String(e)}`); }
}

// { html, status }. Red inyectable (test/mar-bueno-si.test.js).
export async function resolverMarBuenoSi({ env, metodo, token, slug, idioma, consulta = "", fetchImpl = fetchConTiempo }) {
  if (!TOKEN_RE.test(String(token || ""))) return { html: paginaNoValido(idioma), status: 400 };
  const db = cliente(env, fetchImpl);
  if (!db) return { html: paginaNoValido(idioma), status: 503 };
  try {
    const [perfil] = (await db(`perfiles?aviso_mar_bueno_token=eq.${encodeURIComponent(token)}&select=id,aviso_mar_bueno,base_lat,base_lon`)) || [];
    if (!perfil?.id) return { html: paginaNoValido(idioma), status: 400 };
    const favs = (await db(`spots_favoritos?user_id=eq.${perfil.id}&spot_slug=not.is.null&select=spot_slug&order=creado_en.asc&limit=1`)) || [];
    const { spot, nuevoFavorito } = spotParaAviso({ favorito_slug: favs[0]?.spot_slug, base_lat: perfil.base_lat, base_lon: perfil.base_lon });

    if (perfil.aviso_mar_bueno) return { html: paginaYaActivo({ idioma, spot, consulta }), status: 200 };
    if (!spot) {
      if (metodo === "GET") await evento(db, perfil.id, "email_mar_bueno_vista", { origen: ORIGEN_EVENTO, spot: false });
      return { html: paginaSinSpot({ idioma, consulta }), status: 200 };
    }
    if (metodo === "GET") {
      await evento(db, perfil.id, "email_mar_bueno_vista", { origen: ORIGEN_EVENTO, spot: true, nuevo_favorito: nuevoFavorito });
      return { html: paginaPregunta({ idioma, token, spot, nuevoFavorito, consulta }), status: 200 };
    }

    // POST: el «Sí» explícito. El spot del formulario tiene que ser el que
    // se le enseñó (si su favorito cambió entretanto, se le vuelve a preguntar).
    if (slug !== spot.slug) return { html: paginaPregunta({ idioma, token, spot, nuevoFavorito, consulta }), status: 200 };
    if (nuevoFavorito) {
      // Solo llega aquí sin ningún favorito fijo; si otra pestaña lo acaba de
      // guardar, el índice único parcial contesta 409 y vale igual.
      try {
        await db("spots_favoritos", { method: "POST", body: { user_id: perfil.id, spot_slug: spot.slug }, prefer: "return=minimal" });
      } catch (e) {
        if (!/HTTP 409/.test(String(e))) throw e;
      }
      await evento(db, perfil.id, "marcar_favorito", { slug: spot.slug, origen: ORIGEN_EVENTO });
    }
    await db(`perfiles?id=eq.${perfil.id}`, {
      method: "PATCH",
      body: { aviso_mar_bueno: true, aviso_mar_bueno_consentido_en: new Date().toISOString(), aviso_mar_bueno_baja_en: null },
      prefer: "return=minimal",
    });
    await evento(db, perfil.id, "aviso_mar_bueno_si", { slug: spot.slug, origen: ORIGEN_EVENTO });
    return { html: paginaHecho({ idioma, spot, consulta }), status: 200 };
  } catch (e) {
    console.error(`mar-bueno-si: ${String(e)}`);
    return { html: paginaNoValido(idioma), status: 502 };
  }
}

function responder(r) {
  return new Response(r.html, { status: r.status, headers: CABECERAS_HTML });
}

export async function onRequestGet({ env, request }) {
  const p = new URL(request.url).searchParams;
  return responder(await resolverMarBuenoSi({ env, metodo: "GET", token: p.get("t"), idioma: p.get("l"), consulta: utmDeConsulta(p) }));
}

export async function onRequestPost({ env, request }) {
  const url = new URL(request.url);
  let form;
  try { form = new URLSearchParams(await request.text()); } catch { form = new URLSearchParams(); }
  return responder(await resolverMarBuenoSi({
    env, metodo: "POST", token: form.get("t"), slug: form.get("s"), idioma: form.get("l"), consulta: utmDeConsulta(url.searchParams),
  }));
}
