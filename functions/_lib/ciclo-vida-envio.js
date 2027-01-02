// functions/_lib/ciclo-vida-envio.js
// Emails del ciclo de vida tras el alta (2027-01-02; lógica y textos en
// ciclo-vida.js; el endpoint es functions/avisar-ciclo-vida.js): «Tus primeros pasos» (día 1), «Lo que Premium te da
// en <spot>» (día 7) y «¿Saliste con la buena mar?» (tras un aviso de mar
// bueno). Sin IA, sin APIs de pago, sin SQL nuevo. Lo llama cada 30 min
// .github/workflows/notificar-altas.yml con X-Cron-Secret, en bucle mientras
// queden («restantes»).
//
// ESTO ESCRIBE A USUARIOS REALES. Por eso:
//   - Interruptor global CICLO_VIDA_ACTIVO (Cloudflare Pages, solo el texto
//     "true"). Apagado: 200 «apagado» sin leer nada.
//   - Nunca a quien se dio de baja de cualquier email nuestro (ver
//     cuentasBase), y cada email lleva baja en un clic + List-Unsubscribe.
//   - Como mucho un email de este ciclo cada 48 h por persona; cada tipo,
//     una vez (el del diario, uno cada 14 días y nunca más de 3 seguidos sin
//     respuesta). La marca (app_metadata.ciclo_vida) se pone SOLO tras
//     confirmar Resend (E8) y se relee justo antes de enviar.
//   - El del día 7 comprueba antes fin_prueba_fuera_de_ciclo() (suscriptor,
//     acceso permanente, invitación...) y solo sale con COBRO_ACTIVO.
//   - Guarda de volumen: más de LIMITE pendientes de golpe = no se envía
//     ninguno y la ejecución sale en rojo.
//   - Lotes de LOTE (50 subrequests por llamada en Pages).
//   - Solo recuentos en la respuesta y en el log: nunca emails, ids, spots.

import { enviarEmail } from "./email.js";
import { fetchConTiempo } from "./fetch-con-tiempo.js";
import { htmlDesdeLineas, textoDesdeLineas } from "./email-html.js";
import { cobroActivo } from "./precios.js";
import { avisoMarBuenoActivo } from "./mar-bueno.js";
import { finPrueba } from "./dato-spot.js";
import { FUENTE_POR_SPOT } from "./oleaje-camaras.js";
import {
  cicloVidaActivo, cuentasBase, posiblesTipos, decidir, spotYRegion, preciosPremium, firmaBaja, enlaceBaja,
  emailD1, emailD7, emailDiario, leerMarca, marcaTrasEnvio, MARCA, MARCA_BAJA, CAMPANAS, TIPOS,
} from "./ciclo-vida.js";

const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";
export const LIMITE = 40;
export const LOTE = 4;
const POR_PAGINA = 200;
const MAX_PAGINAS = 20;
const SIN_SUSCRIPCION = new Set(["", "incomplete", "incomplete_expired"]);

export async function ejecutarCicloVida({ env, ahora = Date.now(), fetchImpl = fetchConTiempo, enviar = enviarEmail, pausa = (ms) => new Promise((r) => setTimeout(r, ms)), config }) {
  if (!cicloVidaActivo(env)) return { status: 200, cuerpo: { omitido: "apagado" } };
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || !env.RESEND_API_KEY || !env.CRON_SECRET) return { status: 501, cuerpo: { error: "no configurado todavía" } };
  const cab = { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" };
  const leer = async (ruta) => {
    const r = await fetchImpl(`${SUPABASE_URL}/rest/v1/${ruta}`, { headers: cab });
    if (!r.ok) throw new Error(`${ruta.split("?")[0]} HTTP ${r.status}`);
    return r.json();
  };
  const cobro = cobroActivo(env);
  const conAviso = avisoMarBuenoActivo(env);

  // 1. Cuentas y a cuáles les puede tocar algo ahora.
  let base;
  try {
    const usuarios = [];
    for (let pagina = 1; pagina <= MAX_PAGINAS; pagina++) {
      const r = await fetchImpl(`${SUPABASE_URL}/auth/v1/admin/users?page=${pagina}&per_page=${POR_PAGINA}`, { headers: cab });
      if (!r.ok) throw new Error(`usuarios HTTP ${r.status}`);
      const lote = (await r.json())?.users || [];
      usuarios.push(...lote);
      if (lote.length < POR_PAGINA) break;
    }
    // select=*: las columnas de migraciones sin aplicar simplemente no vienen.
    const perfiles = await leer("perfiles?select=*&limit=10000");
    base = cuentasBase({ usuarios, perfiles, ahora, adminEmail: env.ADMIN_EMAIL }).filter((c) => posiblesTipos(c, ahora).length);
  } catch (e) {
    console.error(`ciclo-vida: ${String(e?.message || e)}`);
    return { status: 502, cuerpo: { error: "no se pudo leer la lista" } };
  }

  // 2. Lo de sus tablas, solo para esas cuentas.
  let favoritos = [], propios = [], salidas = [], eventos = [], suscripciones = [], permanentes = [], invitados = [];
  if (base.length) {
    const en = `in.(${base.map((c) => c.id).join(",")})`;
    const desde = new Date(ahora - 200 * 864e5).toISOString();
    try {
      [favoritos, propios, salidas, eventos, suscripciones, permanentes, invitados] = await Promise.all([
        leer(`spots_favoritos?select=user_id,spot_slug,creado_en&user_id=${en}&order=creado_en`),
        leer(`spots_usuario?select=user_id&user_id=${en}`),
        leer(`salidas_pesca?select=user_id,creado_en&user_id=${en}&creado_en=gte.${desde}&limit=5000`),
        leer(`eventos_uso?select=user_id,creado_en&user_id=${en}&creado_en=gte.${new Date(ahora - 11 * 864e5).toISOString()}&limit=10000`),
        leer(`suscripciones?select=user_id,estado&user_id=${en}`),
        leer("accesos_permanentes?select=email&limit=10000"),
        leer(`invitaciones?select=user_id&descuento=eq.100&inscrito_en=not.is.null&user_id=${en}`),
      ]);
    } catch (e) {
      console.error(`ciclo-vida: ${String(e?.message || e)}`);
      return { status: 502, cuerpo: { error: "no se pudieron leer los datos" } };
    }
  }
  const de = (filas, id) => filas.filter((f) => f.user_id === id);
  const subs = new Set(suscripciones.filter((s) => !SIN_SUSCRIPCION.has(String(s.estado || ""))).map((s) => s.user_id));
  const perm = new Set(permanentes.map((p) => String(p.email || "").toLowerCase()));
  const inv = new Set(invitados.map((i) => i.user_id));

  const pendientes = [];
  const motivos = {};
  for (const c of base) {
    const d = decidir(c, {
      ahora, favoritos: de(favoritos, c.id), propios: de(propios, c.id), salidas: de(salidas, c.id), eventos: de(eventos, c.id),
      conSuscripcion: subs.has(c.id), excluidaPremium: perm.has(c.email.toLowerCase()) || inv.has(c.id), cobroActivo: cobro, avisoMarBuenoActivo: conAviso,
    });
    if (d.tipo) pendientes.push({ c, d });
    else motivos[d.motivo] = (motivos[d.motivo] || 0) + 1;
  }
  const porTipo = Object.fromEntries(TIPOS.map((t) => [t, pendientes.filter((x) => x.d.tipo === t).length]));
  const recuento = { cuentas: base.length, pendientes: porTipo, sin_envio: motivos, cobro_activo: cobro };
  if (pendientes.length > LIMITE) {
    console.error(`ciclo-vida: ${pendientes.length} pendientes, por encima del límite (${LIMITE}); no se envía ninguno`);
    return { status: 502, cuerpo: { ...recuento, error: "guarda de volumen", limite: LIMITE, enviados: 0 } };
  }

  // 3. Envío de un lote.
  const lote = pendientes.slice(0, LOTE);
  const resultado = { ...recuento, lote: lote.length, enviados: { d1: 0, d7: 0, diario: 0 }, ya_enviados: 0, fuera_de_ciclo: 0, sin_region: 0, fallos: 0, restantes: pendientes.length - lote.length };
  let plazas = null;
  if (lote.some((x) => x.d.tipo === "d7")) {
    try {
      const r = await fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/plazas_fundador_restantes`, { method: "POST", headers: cab, body: "{}" });
      plazas = r.ok ? Number(await r.json()) : null;
    } catch { plazas = null; } // sin el dato, el email no menciona el precio de fundador
  }
  let enviadosAntes = 0;
  for (const { c, d } of lote) {
    try {
      // Justo antes de enviar: ¿baja o ya enviado (otra pasada)?
      const u = await fetchImpl(`${SUPABASE_URL}/auth/v1/admin/users/${c.id}`, { headers: cab });
      if (!u.ok) throw new Error(`usuario HTTP ${u.status}`);
      const usuario = await u.json();
      const app = usuario?.app_metadata || {};
      const marca = leerMarca(app);
      if (app[MARCA_BAJA] || app.baja_novedades || (d.tipo !== "diario" && marca[d.tipo]) || (d.tipo === "diario" && marca.diario_aviso === d.aviso_en)) { resultado.ya_enviados++; continue; }
      const baja = enlaceBaja(c.id, await firmaBaja(c.id, env.CRON_SECRET), c.idioma);
      let e;
      if (d.tipo === "d1") {
        e = emailD1({ idioma: c.idioma, faltan: d.faltan, tokenMarBueno: c.perfil.aviso_mar_bueno_token, baja });
      } else if (d.tipo === "d7") {
        const f = await fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/fin_prueba_fuera_de_ciclo`, { method: "POST", headers: cab, body: JSON.stringify({ p_user_id: c.id }) });
        if (!f.ok) throw new Error(`ciclo HTTP ${f.status}`);
        if ((await f.json()) !== false) { resultado.fuera_de_ciclo++; continue; }
        const { spot, region, zona } = spotYRegion(c, de(favoritos, c.id));
        const precios = region ? preciosPremium(config, region, c.idioma, plazas) : null;
        if (!precios) { resultado.sin_region++; continue; }
        e = emailD7({ idioma: c.idioma, spot, region, precios, finPrueba: finPrueba(c.perfil), zona: zona || c.zona, camara: !!(spot && FUENTE_POR_SPOT[spot.slug]), baja });
      } else {
        e = emailDiario({ idioma: c.idioma, baja });
      }
      if (enviadosAntes++) await pausa(700); // Resend: 2 peticiones/s
      // El detalle de Resend se queda en el log de email.js (puede llevar el email).
      const envio = await enviar(env, {
        to: c.email, subject: e.asunto, text: textoDesdeLineas(e.lineas), html: htmlDesdeLineas(e.lineas, { idioma: c.idioma, titulo: e.asunto }),
        headers: e.cabeceras, campana: CAMPANAS[d.tipo],
      });
      if (!envio.ok) throw new Error("email no enviado");
      const m = await fetchImpl(`${SUPABASE_URL}/auth/v1/admin/users/${c.id}`, {
        method: "PUT", headers: cab, body: JSON.stringify({ app_metadata: { [MARCA]: marcaTrasEnvio(marca, d.tipo, ahora, d.aviso_en) } }),
      });
      if (!m.ok) throw new Error(`marcar HTTP ${m.status}`);
      resultado.enviados[d.tipo]++;
    } catch (err) {
      console.error(`ciclo-vida: ${d.tipo}: ${String(err?.message || err)}`);
      resultado.fallos++;
    }
  }
  return { status: resultado.fallos ? 502 : 200, cuerpo: resultado };
}
