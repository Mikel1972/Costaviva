// functions/dato-spot-envio-unico.js
// «El dato de tu spot» (2026-12-25, Mikel: «Monta el email con el dato de su
// spot»; textos, spot y resumen en _lib/dato-spot.js). Dos formas de mandarlo,
// con el MISMO código y la misma marca:
//
//   - Paso del cron de la prueba (avisar-fin-prueba.js, modo "cron"): desde
//     el día 12 de la prueba hasta su fin, una vez por cuenta, solo con
//     DATO_SPOT_ACTIVO=true y de 9:00 a 20:59 (hora de Madrid).
//   - Envío ÚNICO a la cohorte actual (workflow manual
//     .github/workflows/dato-spot-envio-unico.yml, X-Cron-Secret):
//       POST /dato-spot-envio-unico?modo=contar  → cuántas (sin enviar)
//       POST /dato-spot-envio-unico?modo=enviar  → envía un lote y apunta
//     A las pruebas que acaban en los próximos 10 días.
//
// ESTO ESCRIBE A USUARIOS REALES. Por eso:
//   - Solo email confirmado, nunca fuera del ciclo de la prueba
//     (fin_prueba_fuera_de_ciclo(), comprobada una a una antes de enviar),
//     nunca suscriptores ni ex-suscriptores, ni el admin y sus alias, ni
//     quien se dio de baja de cualquier email nuestro.
//   - Una vez por cuenta: app_metadata.dato_spot_prueba, puesta SOLO tras
//     confirmar Resend (E8). Se vuelve a leer justo antes de enviar.
//   - Guarda de volumen: más de LIMITE_CRON (cron) o LIMITE_UNICO (envío
//     único) pendientes = no se envía ninguno.
//   - Por lotes (50 subrequests por llamada en el plan gratis de Pages): el
//     workflow repite mientras queden («restantes»); el cron, en la pasada
//     siguiente.
//   - Solo recuentos en la respuesta y en el log: nunca emails, spots ni
//     nombres (el repo es público y los logs de Actions también).
//   - Sin SQL nuevo: lee con service_role (API de admin de Auth + REST).
// Sin IA ni APIs de pago: /prevision y /meteo/* (MET Norway y Copernicus, en
// caché; nunca Open-Meteo).

import { secretoValido } from "./_lib/secreto.js";
import { enviarEmail } from "./_lib/email.js";
import { fetchConTiempo } from "./_lib/fetch-con-tiempo.js";
import { SPOTS_ES } from "./prevision.js";
import { datosEspeciesDePais } from "./_lib/regiones-activas.js";
import { rioDeSpot } from "./_lib/seo/datos.js";
import { spotGratisActivo } from "./_lib/spot-gratis.js";
import { cargadorPorDefecto } from "./avisar-finde.js";
import { isoLocal } from "../assets/js/regiones.js";
import { turbidezDeUsuario } from "../assets/js/agua-camaras.js";
import {
  MARCA, CAMPANA, elegirCandidatos, elegirSpotDato, diasResumen, consultasDato, resumenDato, emailDatoSpot,
} from "./_lib/dato-spot.js";

const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";
export const LIMITE_CRON = 10;
export const LIMITE_UNICO = 80;
export const LOTE_CRON = 2;
export const LOTE_UNICO = 4;
export const HORA_DESDE = 9; // el cron solo envía de 9:00…
export const HORA_HASTA = 21; // …a 20:59, hora de Madrid (ZONA_NEGOCIO)
const POR_PAGINA = 200;
const MAX_PAGINAS = 20;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(cuerpo, status = 200) {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
}

export function enHoraDeEnvio(ahora = Date.now()) {
  const h = Number(isoLocal(ahora, "Europe/Madrid").slice(11, 13)); // a propósito (ZONA_NEGOCIO)
  return h >= HORA_DESDE && h < HORA_HASTA;
}

// modo: "cron" (paso de avisar-fin-prueba.js), "contar" o "enviar".
export async function ejecutarDatoSpot({
  env, modo, ahora = Date.now(), origen = "https://costaviva.org", fetchImpl = fetchConTiempo, cargar = null,
  enviar = enviarEmail, pausa = (ms) => new Promise((r) => setTimeout(r, ms)), spots = SPOTS_ES,
}) {
  if (!["cron", "contar", "enviar"].includes(modo)) return { status: 400, cuerpo: { error: "modo: contar o enviar" } };
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || !env.RESEND_API_KEY) return { status: 501, cuerpo: { error: "no configurado todavía" } };
  if (modo === "cron" && !enHoraDeEnvio(ahora)) return { status: 200, cuerpo: { modo, omitido: "fuera_de_hora" } };
  const cab = { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" };
  const leer = async (ruta) => {
    const r = await fetchImpl(`${SUPABASE_URL}/rest/v1/${ruta}`, { headers: cab });
    if (!r.ok) throw new Error(`${ruta.split("?")[0]} HTTP ${r.status}`);
    return r.json();
  };

  // 1. Quién está en la prueba (filtros locales; el ciclo se confirma luego).
  let candidatos;
  try {
    const usuarios = [];
    for (let pagina = 1; pagina <= MAX_PAGINAS; pagina++) {
      const r = await fetchImpl(`${SUPABASE_URL}/auth/v1/admin/users?page=${pagina}&per_page=${POR_PAGINA}`, { headers: cab });
      if (!r.ok) throw new Error(`usuarios HTTP ${r.status}`);
      const lote = (await r.json())?.users || [];
      usuarios.push(...lote);
      if (lote.length < POR_PAGINA) break;
    }
    // select=*: las columnas de baja que aún no existan en producción
    // (migraciones sin aplicar) simplemente no vienen.
    const [perfiles, suscripciones, permanentes, invitados] = await Promise.all([
      leer("perfiles?select=*&limit=10000"),
      leer("suscripciones?select=user_id,estado&limit=10000"),
      leer("accesos_permanentes?select=email&limit=10000"),
      leer("invitaciones?select=user_id&descuento=eq.100&inscrito_en=not.is.null&limit=10000"),
    ]);
    candidatos = elegirCandidatos({
      usuarios, perfiles, suscripciones, ahora, adminEmail: env.ADMIN_EMAIL, modo: modo === "cron" ? "cron" : "unico",
      permanentes: permanentes.map((p) => p.email), invitados: invitados.map((i) => i.user_id),
    });
  } catch (e) {
    console.error(`dato-spot: ${String(e?.message || e)}`);
    return { status: 502, cuerpo: { modo, error: "no se pudo leer la lista" } };
  }
  const limite = modo === "cron" ? LIMITE_CRON : LIMITE_UNICO;
  const idiomas = Object.fromEntries(["es", "en", "pt"].map((l) => [l, candidatos.filter((c) => c.idioma === l).length]));
  const recuento = { modo, cuentas: candidatos.length, idiomas, con_spot_gratis: spotGratisActivo(env) };
  if (candidatos.length > limite) {
    console.error(`dato-spot: ${candidatos.length} cuentas, por encima del límite (${limite}); no se envía ninguna`);
    return { status: 502, cuerpo: { ...recuento, error: "guarda de volumen", limite, enviados: 0 } };
  }

  // 2. Spot de cada una. Quien no tiene ninguno razonable (p. ej. en inglés
  // sin base: lo normal es Nueva Zelanda, sin /hoy-especie) no entra en el
  // lote, para no tapar a las demás.
  const datos = cargar || cargadorPorDefecto(env, origen, fetchImpl);
  let favoritos = [], propios = [], origenes = [], prevision = null;
  if (candidatos.length) {
    const ids = candidatos.map((c) => c.id).filter((id) => UUID_RE.test(id));
    const en = `in.(${ids.join(",")})`;
    try {
      [favoritos, propios, origenes, prevision] = await Promise.all([
        leer(`spots_favoritos?select=user_id,spot_slug,spot_usuario_id,creado_en&user_id=${en}&order=creado_en`),
        leer(`spots_usuario?select=id,user_id,nombre,tipo,lat,lon,creado_en&user_id=${en}&order=creado_en`),
        leer(`origen_altas?select=user_id,campana&user_id=${en}`),
        datos.prevision("es"),
      ]);
    } catch (e) {
      console.error(`dato-spot: ${String(e?.message || e)}`);
      return { status: 502, cuerpo: { ...recuento, error: "no se pudieron leer los spots" } };
    }
  }
  const campanaDe = new Map(origenes.map((o) => [o.user_id, o.campana]));
  const conSpot = candidatos.map((c) => ({
    c,
    eleccion: elegirSpotDato({
      c: { ...c, campana: campanaDe.get(c.id) || c.campana },
      favoritos: favoritos.filter((f) => f.user_id === c.id),
      propios: propios.filter((p) => p.user_id === c.id),
      spots, spotsPrev: prevision?.spots || [], ahora: new Date(ahora),
    }),
  }));
  const origenesSpot = { favorito: 0, propio: 0, campana: 0, region: 0, sin_spot: 0 };
  for (const x of conSpot) origenesSpot[x.eleccion?.origen || "sin_spot"]++;
  recuento.spot = origenesSpot;
  if (modo === "contar") return { status: 200, cuerpo: recuento };
  const pendientes = conSpot.filter((x) => x.eleccion);
  const lote = pendientes.slice(0, modo === "cron" ? LOTE_CRON : LOTE_UNICO);

  // 3. Envío del lote.
  const resultado = { ...recuento, lote: lote.length, enviados: 0, ya_enviados: 0, fuera_de_ciclo: 0, sin_prevision: 0, fallos: 0, restantes: pendientes.length - lote.length };
  const [especies, tipoFondo, profundidad] = lote.length ? await Promise.all([datos.especies(), datos.tipoFondo(), datos.profundidad()]) : [];
  const especiesDatos = especies ? datosEspeciesDePais(especies, "es") : null;
  const resumenes = new Map();
  const resumenDe = (eleccion, idioma) => {
    const s = eleccion.spot;
    const clave = `${s.slug}|${eleccion.especie || ""}|${idioma}`;
    if (!resumenes.has(clave)) {
      resumenes.set(clave, (async () => {
        const q = consultasDato(s);
        const [marino, tiempo] = await Promise.all([datos.meteo(q.marine), datos.meteo(q.forecast)]);
        if (!marino || !tiempo || !especiesDatos) return null;
        const spotPrev = s.propio ? null : prevision?.spots?.find((x) => x.slug === s.slug && !x.error) || null;
        const rio = s.propio ? null : rioDeSpot(s.slug, prevision?.caudales);
        return resumenDato({
          spot: s, spotPrev, marino, tiempo, especiesDatos, especie: eleccion.especie, dias: diasResumen(s, ahora), idioma,
          opciones: {
            turbidez: s.propio ? null : turbidezDeUsuario(prevision?.turbidez)[s.slug]?.etiqueta || null, caudalRio: rio?.caudal?.categoria || null,
            tipoFondoEntrada: s.propio ? null : tipoFondo?.spots?.[s.slug] || null, batimetria: s.propio ? null : profundidad?.spots?.[s.slug] || null,
          },
        });
      })());
    }
    return resumenes.get(clave);
  };

  let enviadosAntes = 0;
  for (const { c, eleccion } of lote) {
    try {
      // Justo antes de enviar: ¿ya lo tiene (otra pasada)? ¿sigue en el ciclo?
      const u = await fetchImpl(`${SUPABASE_URL}/auth/v1/admin/users/${c.id}`, { headers: cab });
      if (!u.ok) throw new Error(`usuario HTTP ${u.status}`);
      const usuario = await u.json();
      if (usuario?.app_metadata?.[MARCA]) { resultado.ya_enviados++; continue; }
      const f = await fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/fin_prueba_fuera_de_ciclo`, { method: "POST", headers: cab, body: JSON.stringify({ p_user_id: c.id }) });
      if (!f.ok) throw new Error(`ciclo HTTP ${f.status}`);
      if ((await f.json()) !== false) { resultado.fuera_de_ciclo++; continue; }
      const r = await resumenDe(eleccion, c.idioma);
      if (!r) { resultado.sin_prevision++; continue; }
      const e = emailDatoSpot(r, { eleccion, idioma: c.idioma, fin: c.fin, conSpotGratis: recuento.con_spot_gratis });
      if (enviadosAntes++) await pausa(700); // Resend: 2 peticiones/s
      // El detalle de Resend se queda en el log de email.js (puede llevar el email).
      const envio = await enviar(env, { to: c.email, subject: e.asunto, text: e.texto, html: e.html, campana: CAMPANA });
      if (!envio.ok) throw new Error("email no enviado");
      const m = await fetchImpl(`${SUPABASE_URL}/auth/v1/admin/users/${c.id}`, {
        method: "PUT", headers: cab, body: JSON.stringify({ app_metadata: { [MARCA]: new Date(ahora).toISOString() } }),
      });
      if (!m.ok) throw new Error(`marcar HTTP ${m.status}`);
      resultado.enviados++;
    } catch (err) {
      console.error(`dato-spot: ${c.id}: ${String(err?.message || err)}`);
      resultado.fallos++;
    }
  }
  return { status: resultado.fallos ? 502 : 200, cuerpo: resultado };
}

export async function onRequestPost(context) {
  const { env, request } = context;
  if (!secretoValido(request.headers.get("X-Cron-Secret"), env.CRON_SECRET)) return json({ error: "no autorizado" }, 401);
  const url = new URL(request.url);
  const modo = url.searchParams.get("modo");
  if (modo !== "contar" && modo !== "enviar") return json({ error: "modo: contar o enviar" }, 400);
  const r = await ejecutarDatoSpot({ env, modo, origen: url.origin });
  return json(r.cuerpo, r.status);
}
