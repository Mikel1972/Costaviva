// functions/_lib/finde.js
// «El mar de tu finde» (2026-12-24, aprobado por Mikel; CLAUDE.md «El mar de
// tu finde y notificaciones push»). Lógica PURA, sin red ni IA: la usan
// functions/avisar-finde.js y test/finde.test.js.
//
// Los jueves por la tarde (17:00-20:59, hora local del spot: cada país a
// su hora), a quien lo activó: su spot (favorito o el más cercano a su base;
// en el plan gratis, su spot gratis), sábado y domingo por bloques de 3 h de
// luz (6-21 h) con el índice de mar (assets/js/indice-mar.js, la misma
// fórmula de la app) y el de pesca desde costa (VA.indiceSpotHoras, la misma
// cuenta de la ficha), el mejor momento, las mareas y, a quien no tiene
// Premium, una línea: «ve los 7 días y todos tus spots». es/en/pt.
import "../../assets/js/indice-mar.js";
import "../../assets/js/nivel-indice.js";
import { zonaDeSpot, isoLocal, paramZona, regionPorCoordenadas, paisDeRegion } from "../../assets/js/regiones.js";
import { serieHorariaSpot, contextoIndiceSpot } from "./seo/indice-hoy.js";
import { puntuacionesPorHora } from "./seo/mejor-hora.js";
import { vertice, sumarMinutos } from "./marea-extremo.js";
import { esc } from "./email.js";

export const ORIGEN = "https://costaviva.org";
export const DIA_JUEVES = 4;
export const HORA_DESDE = 17; // jueves de 17:00…
export const HORA_HASTA = 21; // …a 20:59, hora local del spot
export const HORAS_BLOQUE = [6, 9, 12, 15, 18]; // bloques de 3 h de luz
export const MAR_MINIMO_MOMENTO = 50; // por debajo («mala» o peor) no hay buen momento
export const RANGO_MAREA_MIN = 0.3; // m: con menos (Mediterráneo) no se cuentan mareas
export const TOKEN_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG_RE = /^[a-z0-9_-]{1,64}$/i;

export function findeActivo(env) {
  return env?.FINDE_ACTIVO === "true";
}
export function idiomaFinde(idioma) {
  return idioma === "en" || idioma === "pt" ? idioma : "es";
}

// Día de la semana (0 domingo … 6 sábado) de una fecha local AAAA-MM-DD.
const diaSemana = (fecha) => new Date(`${fecha}T12:00:00Z`).getUTCDay();
const sumarDias = (fecha, n) => new Date(Date.parse(`${fecha}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

// ¿Es jueves por la tarde en esta zona? Devuelve el sábado de ese finde
// (AAAA-MM-DD local: el id del finde, uno por persona) o null.
export function findeEnCurso(zona, ahora = Date.now()) {
  const local = isoLocal(ahora, zona);
  const fecha = local.slice(0, 10);
  const hora = Number(local.slice(11, 13));
  if (diaSemana(fecha) !== DIA_JUEVES || hora < HORA_DESDE || hora >= HORA_HASTA) return null;
  return sumarDias(fecha, 2);
}

// ¿Alguna de estas zonas está ahora en su jueves por la tarde? (para no
// leer nada el resto de la semana).
export function algunaZonaEnHora(zonas, ahora = Date.now()) {
  return [...zonas].some((z) => findeEnCurso(z, ahora) !== null);
}

function distanciaKm(a, b) {
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Qué spot va en el email de una persona (c: fila de usuarios_finde_pendientes).
//   Premium: su primer favorito fijo; si no tiene, el más cercano a su base.
//   Plan gratis: su spot gratis (con índice de pesca); si no, el favorito o
//   la base, solo con el índice de mar.
// { spot, conPesca, origen: favorito | base | spot_gratis } o null.
export function elegirSpotFinde(c, spots) {
  const porSlug = new Map(spots.map((s) => [s.slug, s]));
  const premium = c?.premium === true;
  if (!premium && c?.spot_gratis && porSlug.has(c.spot_gratis)) {
    return { spot: porSlug.get(c.spot_gratis), conPesca: true, origen: "spot_gratis" };
  }
  const fav = (c?.spots || []).find((s) => porSlug.has(s));
  if (fav) return { spot: porSlug.get(fav), conPesca: premium, origen: "favorito" };
  if (Number.isFinite(c?.base_lat) && Number.isFinite(c?.base_lon)) {
    let mejor = null;
    for (const s of spots) {
      const km = distanciaKm({ lat: c.base_lat, lon: c.base_lon }, s);
      if (!mejor || km < mejor.km) mejor = { s, km };
    }
    if (mejor && mejor.km <= 150) return { spot: mejor.s, conPesca: premium, origen: "base" };
  }
  return null;
}

// Consultas a /meteo/* para el finde (de hoy, jueves, al domingo: 4 días).
export function consultasFinde(spot) {
  const coord = `latitude=${spot.lat}&longitude=${spot.lon}&${paramZona(zonaDeSpot(spot))}`;
  return {
    marine: `/meteo/marine?${coord}&forecast_days=4&hourly=wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_peak_period,sea_surface_temperature,sea_level_height_msl`,
    forecast: `/meteo/forecast?${coord}&forecast_days=4&hourly=windspeed_10m,winddirection_10m,pressure_msl,precipitation&windspeed_unit=kmh`,
  };
}

const media = (xs) => {
  const v = xs.filter(Number.isFinite);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

// Pleamares y bajamares de un día (horas locales al minuto) de la serie del
// nivel del mar; [] sin marea que contar.
export function mareasDelDia(horas, fecha) {
  const niveles = horas.map((h) => h.nivelMar);
  const delDia = horas.map((h, i) => [h, i]).filter(([h]) => h.hora.slice(0, 10) === fecha && Number.isFinite(h.nivelMar));
  if (delDia.length < 12) return [];
  const vals = delDia.map(([h]) => h.nivelMar);
  if (Math.max(...vals) - Math.min(...vals) < RANGO_MAREA_MIN) return [];
  const out = [];
  for (const [h, i] of delDia) {
    const a = niveles[i - 1], b = niveles[i], c = niveles[i + 1];
    if (![a, b, c].every(Number.isFinite)) continue;
    const tipo = b > a && b >= c ? "pleamar" : b < a && b <= c ? "bajamar" : null;
    if (!tipo) continue;
    const v = vertice(a, b, c);
    const exacta = sumarMinutos(h.hora, v?.desfaseMin || 0);
    // Un extremo de las 00:xx que el ajuste al minuto lleva al día anterior
    // (o de las 23:xx al siguiente) es de ese otro día.
    if (exacta.slice(0, 10) !== fecha) continue;
    out.push({ tipo, hora: exacta.slice(11, 16) });
  }
  return out;
}

// Índice de mar (assets/js/indice-mar.js, la fórmula de la app) de cada hora
// de la serie de serieHorariaSpot, con lo que esa serie no trae (mar abierto,
// periodo, mar de fondo, dirección de la ola). Lo comparte el email «El dato
// de tu spot» (functions/_lib/dato-spot.js).
export function indicesMarPorHora(horas, marino) {
  const extra = {};
  (marino?.hourly?.time || []).forEach((t, i) => {
    extra[t] = {
      abierto: marino.hourly.wave_height?.[i] ?? null,
      periodo: marino.hourly.wave_period?.[i] ?? null,
      fondo: marino.hourly.swell_wave_height?.[i] ?? null,
      fondoT: marino.hourly.swell_wave_peak_period?.[i] ?? null,
      dirOla: marino.hourly.wave_direction?.[i] ?? null,
    };
  });
  return horas.map((h) => {
    const x = extra[h.hora] || {};
    return globalThis.IndiceMar.calcular({
      ola: h.ola, olaReferencia: x.abierto, periodo: x.periodo, fondoAltura: x.fondo, fondoPeriodo: x.fondoT,
      viento: h.viento, dirOla: x.dirOla, dirViento: h.vientoDir,
    });
  });
}

// Resumen del finde de un spot. spotPrev: el spot de /prevision (abrigo,
// cámara, turbidez); marino/tiempo: las respuestas de /meteo/*;
// especiesDatos: especies.json (solo con conPesca). semana: el sábado.
export function resumenFinde({ spot, spotPrev = null, marino, tiempo, especiesDatos = null, conPesca = false, semana, turbidez = null, caudalRio = null, tipoFondoEntrada = null, batimetria = null }) {
  const base = { ...spot, ...(spotPrev || {}), slug: spot.slug, nombre: spot.nombre, lat: spot.lat, lon: spot.lon };
  const horas = serieHorariaSpot(base, marino, tiempo);
  if (!horas.length) return null;
  const mar = indicesMarPorHora(horas, marino);
  const dias = [semana, sumarDias(semana, 1)];
  const idxLuz = horas.map((h, i) => [h, i])
    .filter(([h]) => dias.includes(h.hora.slice(0, 10)) && Number(h.hora.slice(11, 13)) >= HORAS_BLOQUE[0] && Number(h.hora.slice(11, 13)) < HORAS_BLOQUE.at(-1) + 3)
    .map(([, i]) => i);
  if (!idxLuz.length) return null;
  let pesca = new Map();
  if (conPesca && especiesDatos) {
    try {
      const ctx = contextoIndiceSpot(especiesDatos, base, { ahoraISO: horas[idxLuz[0]].hora, turbidez, caudalRio, tipoFondoEntrada, batimetria });
      pesca = new Map(puntuacionesPorHora(especiesDatos, horas, ctx, idxLuz).map((r) => [r.hora, r]));
    } catch (e) {
      console.error(`finde: índice de pesca de ${spot.slug}: ${String(e)}`);
      pesca = new Map();
    }
  }
  const resumenDias = dias.map((fecha) => {
    const bloques = HORAS_BLOQUE.map((h0) => {
      const idx = horas.map((h, i) => [h, i]).filter(([h]) => h.hora.slice(0, 10) === fecha && Number(h.hora.slice(11, 13)) >= h0 && Number(h.hora.slice(11, 13)) < h0 + 3).map(([, i]) => i);
      if (!idx.length) return null;
      const m = media(idx.map((i) => mar[i]));
      const ps = idx.map((i) => pesca.get(horas[i].hora)).filter(Boolean);
      const p = conPesca ? media(ps.map((r) => r.puntuacion)) : null;
      // La especie que más horas gana en el bloque.
      const cuenta = {};
      for (const r of ps) if (r.especieId) cuenta[r.especieId] = (cuenta[r.especieId] || 0) + 1;
      const especieId = Object.entries(cuenta).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
      const olas = idx.map((i) => horas[i].ola).filter(Number.isFinite);
      const vientos = idx.map((i) => horas[i].viento).filter(Number.isFinite);
      return {
        desde: h0, hasta: h0 + 3,
        mar: m === null ? null : Math.round(m),
        pesca: p === null ? null : Math.round(p),
        especieId,
        ola: olas.length ? Math.max(...olas) : null,
        viento: vientos.length ? Math.max(...vientos) : null,
      };
    }).filter(Boolean);
    return { fecha, bloques, mareas: mareasDelDia(horas, fecha) };
  });
  if (!resumenDias.some((d) => d.bloques.length)) return null;
  return { slug: spot.slug, nombre: spot.nombre, zona: zonaDeSpot(spot), semana, conPesca, dias: resumenDias, mejor: mejorMomento(resumenDias, conPesca) };
}

// El mejor bloque del finde: con pesca, el de más pesca entre los que tienen
// el mar en 50 o más; sin pesca, el de mejor mar. null si el mar no llega a
// 50 en ningún bloque (finde complicado).
export function mejorMomento(dias, conPesca) {
  let mejor = null;
  for (const d of dias) {
    for (const b of d.bloques) {
      if (!Number.isFinite(b.mar) || b.mar < MAR_MINIMO_MOMENTO) continue;
      const nota = conPesca && Number.isFinite(b.pesca) ? b.pesca * 1000 + b.mar : b.mar;
      if (!mejor || nota > mejor.nota) mejor = { nota, fecha: d.fecha, ...b };
    }
  }
  if (!mejor) return null;
  const { nota, ...resto } = mejor;
  return resto;
}

// Textos -----------------------------------------------------------------
const LOCALE = { es: "es-ES", en: "en-US", pt: "pt-PT" };
export const TEXTOS = {
  es: {
    asunto: (n) => `🌊 El mar de tu finde en ${n}`,
    titulo: "El mar de tu finde",
    dias: (a, b) => `${a} y ${b}`,
    mejor: "Mejor momento",
    mejorTexto: (d, a, b) => `${d}, de ${a} a ${b}`,
    sinMejor: "Mar complicado todo el finde: ningún bloque de luz llega a «con ojo» (50). Mejor en tierra o en un sitio muy abrigado.",
    franja: "Hora", mar: "Mar", pesca: "Pesca", olaViento: "Ola · viento",
    candado: "🔒",
    mareas: "Mareas", pleamar: "Pleamar", bajamar: "Bajamar", sinMareas: "Sin mareas que contar",
    leyendaMar: "Índice de mar (0 = no salgas, 100 = perfecta) · Índice de pesca desde costa (0-100).",
    especie: (e) => `Mejor especie: ${e}`,
    gratisPesca: "El índice de pesca va solo en tu spot gratis.",
    premium: "Con Premium ves los 7 días y todos tus spots.",
    premiumBoton: "Ver Premium",
    ver: "Ver la previsión hora a hora",
    hola: "Hola,",
    intro: (n) => `Así viene el mar el fin de semana en ${n}:`,
    por: "Te llega este email porque activaste «El mar de tu finde» en tu cuenta de Costaviva: uno cada jueves por la tarde. Es una previsión: confirma siempre las condiciones antes de salir.",
    baja: "Para no recibir más este email (un clic):",
    gracias: "¡Buena pesca!",
    pushTitulo: (n) => `🌊 Tu finde en ${n}`,
    pushMejor: (d, a, b, m, p) => `Mejor: ${d} de ${a} a ${b} · mar ${m}${p === null ? "" : ` · pesca ${p}`}`,
    pushSin: "Mar complicado todo el finde: mejor en tierra.",
  },
  en: {
    asunto: (n) => `🌊 Your weekend sea at ${n}`,
    titulo: "Your weekend sea",
    dias: (a, b) => `${a} and ${b}`,
    mejor: "Best time",
    mejorTexto: (d, a, b) => `${d}, ${a} to ${b}`,
    sinMejor: "Rough sea all weekend: no daylight block reaches «take care» (50). Better stay ashore or pick a very sheltered spot.",
    franja: "Time", mar: "Sea", pesca: "Fishing", olaViento: "Waves · wind",
    candado: "🔒",
    mareas: "Tides", pleamar: "High", bajamar: "Low", sinMareas: "No tides to speak of",
    leyendaMar: "Sea index (0 = stay ashore, 100 = perfect) · Shore fishing index (0-100).",
    especie: (e) => `Best species: ${e}`,
    gratisPesca: "The fishing index is only for your free spot.",
    premium: "With Premium you see all 7 days and all your spots.",
    premiumBoton: "See Premium",
    ver: "See the hour-by-hour forecast",
    hola: "Hi,",
    intro: (n) => `Here is how the sea looks this weekend at ${n}:`,
    por: "You are getting this email because you turned on \"Your weekend sea\" in your Costaviva account: one every Thursday afternoon. It is a forecast: always check the conditions before you go out.",
    baja: "To stop this email (one click):",
    gracias: "Tight lines!",
    pushTitulo: (n) => `🌊 Your weekend at ${n}`,
    pushMejor: (d, a, b, m, p) => `Best: ${d} ${a}–${b} · sea ${m}${p === null ? "" : ` · fishing ${p}`}`,
    pushSin: "Rough sea all weekend: better stay ashore.",
  },
  pt: {
    asunto: (n) => `🌊 O mar do seu fim de semana em ${n}`,
    titulo: "O mar do seu fim de semana",
    dias: (a, b) => `${a} e ${b}`,
    mejor: "Melhor momento",
    mejorTexto: (d, a, b) => `${d}, das ${a} às ${b}`,
    sinMejor: "Mar difícil todo o fim de semana: nenhum período de luz chega a «com cuidado» (50). Melhor ficar em terra ou num sítio muito abrigado.",
    franja: "Hora", mar: "Mar", pesca: "Pesca", olaViento: "Onda · vento",
    candado: "🔒",
    mareas: "Marés", pleamar: "Preia-mar", bajamar: "Baixa-mar", sinMareas: "Sem marés a assinalar",
    leyendaMar: "Índice de mar (0 = não saia, 100 = perfeito) · Índice de pesca de terra (0-100).",
    especie: (e) => `Melhor espécie: ${e}`,
    gratisPesca: "O índice de pesca é só no seu pesqueiro grátis.",
    premium: "Com o Premium vê os 7 dias e todos os seus pesqueiros.",
    premiumBoton: "Ver o Premium",
    ver: "Ver a previsão hora a hora",
    hola: "Olá,",
    intro: (n) => `Assim vem o mar no fim de semana em ${n}:`,
    por: "Recebe este email porque ativou «O mar do seu fim de semana» na sua conta Costaviva: um por semana, à quinta-feira à tarde. É uma previsão: confirme sempre as condições antes de sair.",
    baja: "Para deixar de receber este email (um clique):",
    gracias: "Boa pesca!",
    pushTitulo: (n) => `🌊 O seu fim de semana em ${n}`,
    pushMejor: (d, a, b, m, p) => `Melhor: ${d} das ${a} às ${b} · mar ${m}${p === null ? "" : ` · pesca ${p}`}`,
    pushSin: "Mar difícil todo o fim de semana: melhor ficar em terra.",
  },
};

const hh = (h) => `${h}:00`;
const mayus = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function nombreDia(fecha, l, { largo = false } = {}) {
  return new Date(`${fecha}T12:00:00Z`).toLocaleDateString(LOCALE[l], { weekday: "long", ...(largo ? { day: "numeric", month: "long" } : {}), timeZone: "UTC" });
}
const num1 = (x, l) => {
  const s = String(Math.round(x * 10) / 10);
  return l === "en" ? s : s.replace(".", ",");
};
const nombreEspecie = (especiesDatos, id, l) => {
  const e = especiesDatos?.especies?.find((x) => x.id === id);
  return e ? (e.nombres?.[l] || e.nombres?.es || id) : null;
};

export function enlaceBajaFinde(token, idioma = "es") {
  return `${ORIGEN}/baja-finde?t=${encodeURIComponent(token)}&l=${idiomaFinde(idioma)}`;
}
export function enlaceSpot(slug, canal = "email") {
  const utm = `utm_source=${canal}&utm_medium=${canal}&utm_campaign=finde`;
  return SLUG_RE.test(String(slug || "")) ? `${ORIGEN}/?spot=${encodeURIComponent(slug)}&${utm}` : `${ORIGEN}/?${utm}`;
}

export const colorMar = (v) => globalThis.NivelIndice.colorNivel(globalThis.NivelIndice.nivelMar(v));
export const colorPesca = (v) => globalThis.NivelIndice.colorNivel(globalThis.NivelIndice.nivelPesca(v));
export const pastilla = (v, color) => `<span style="display:inline-block;min-width:30px;padding:3px 6px;border-radius:8px;background:${color};color:#0A1745;font:800 14px/1.2 Arial,Helvetica,sans-serif;text-align:center;">${v}</span>`;

// { asunto, html, texto, cabeceras }. token null = envío de prueba (sin baja
// personal: lleva la página de la cuenta).
export function emailFinde(r, { idioma = "es", token = null, premium = false, especiesDatos = null } = {}) {
  const l = idiomaFinde(idioma);
  const T = TEXTOS[l];
  const baja = token ? enlaceBajaFinde(token, l) : `${ORIGEN}/suscripcion#finde`;
  const app = enlaceSpot(r.slug);
  const sab = nombreDia(r.dias[0].fecha, l, { largo: true });
  const dom = nombreDia(r.dias[1].fecha, l, { largo: true });
  const subtitulo = mayus(T.dias(sab, dom));
  const m = r.mejor;
  const mejorTxt = m ? T.mejorTexto(mayus(nombreDia(m.fecha, l)), hh(m.desde), hh(m.hasta)) : null;
  const mejorEspecie = m?.especieId ? nombreEspecie(especiesDatos, m.especieId, l) : null;
  const notas = m ? [`${T.mar} ${m.mar}`, ...(r.conPesca && Number.isFinite(m.pesca) ? [`${T.pesca} ${m.pesca}`] : [])].join(" · ") : "";

  const tablaDia = (d) => {
    const filas = d.bloques.map((b) => `<tr>
<td style="padding:7px 8px;font:700 13px/1.3 Arial,Helvetica,sans-serif;color:#0A1745;border-bottom:1px solid #E3E8F5;white-space:nowrap;">${hh(b.desde)}–${hh(b.hasta)}</td>
<td align="center" style="padding:7px 4px;border-bottom:1px solid #E3E8F5;">${Number.isFinite(b.mar) ? pastilla(b.mar, colorMar(b.mar)) : "–"}</td>
<td align="center" style="padding:7px 4px;border-bottom:1px solid #E3E8F5;">${r.conPesca ? (Number.isFinite(b.pesca) ? pastilla(b.pesca, colorPesca(b.pesca)) : "–") : `<span style="font:14px Arial,Helvetica,sans-serif;">${T.candado}</span>`}</td>
<td align="right" style="padding:7px 8px;font:12px/1.3 Arial,Helvetica,sans-serif;color:#5A6690;border-bottom:1px solid #E3E8F5;white-space:nowrap;">${Number.isFinite(b.ola) ? `${num1(b.ola, l)} m` : "–"} · ${Number.isFinite(b.viento) ? `${Math.round(b.viento)} km/h` : "–"}</td>
</tr>`).join("\n");
    const mareas = d.mareas.length
      ? d.mareas.map((x) => `${x.tipo === "pleamar" ? "▲" : "▼"} ${esc(x.tipo === "pleamar" ? T.pleamar : T.bajamar)} ${x.hora}`).join(" &nbsp;·&nbsp; ")
      : esc(T.sinMareas);
    return `<tr><td style="padding:16px 24px 4px;">
<div style="font:700 15px/1.3 Arial,Helvetica,sans-serif;color:#0A1745;margin:0 0 6px;">${esc(mayus(nombreDia(d.fecha, l, { largo: true })))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
<tr><td style="padding:0 8px 4px;font:700 11px/1.2 Arial,Helvetica,sans-serif;letter-spacing:.05em;text-transform:uppercase;color:#5A6690;">${esc(T.franja)}</td><td align="center" style="padding:0 4px 4px;font:700 11px/1.2 Arial,Helvetica,sans-serif;letter-spacing:.05em;text-transform:uppercase;color:#5A6690;">${esc(T.mar)}</td><td align="center" style="padding:0 4px 4px;font:700 11px/1.2 Arial,Helvetica,sans-serif;letter-spacing:.05em;text-transform:uppercase;color:#5A6690;">${esc(T.pesca)}</td><td align="right" style="padding:0 8px 4px;font:700 11px/1.2 Arial,Helvetica,sans-serif;letter-spacing:.05em;text-transform:uppercase;color:#5A6690;">${esc(T.olaViento)}</td></tr>
${filas}
</table>
<div style="font:13px/1.5 Arial,Helvetica,sans-serif;color:#0A1745;margin:8px 0 0;padding:8px 10px;background:#F4F6FC;border-radius:10px;">🌙 <strong>${esc(T.mareas)}:</strong> ${mareas}</div>
</td></tr>`;
  };

  const premiumHtml = premium ? "" : `<tr><td style="padding:16px 24px 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFF6DC;border:1px solid #FFC94D;border-radius:12px;"><tr>
<td style="padding:12px 14px;font:700 14px/1.4 Arial,Helvetica,sans-serif;color:#1B1300;">⭐ ${esc(T.premium)}${r.conPesca ? `<br><span style="font-weight:400;font-size:12px;">${esc(T.gratisPesca)}</span>` : ""}</td>
<td align="right" style="padding:12px 14px 12px 0;"><a href="${ORIGEN}/suscripcion?utm_source=email&amp;utm_medium=email&amp;utm_campaign=finde" style="display:inline-block;background:#0D2A4A;color:#FFFFFF;font:700 13px/1 Arial,Helvetica,sans-serif;text-decoration:none;padding:10px 14px;border-radius:999px;white-space:nowrap;">${esc(T.premiumBoton)}</a></td>
</tr></table></td></tr>`;

  const html = `<!doctype html>
<html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(T.asunto(r.nombre))}</title></head>
<body style="margin:0;padding:0;background:#EEF2FB;">
<div style="display:none;max-height:0;overflow:hidden;">${esc(m ? `${T.mejor}: ${mejorTxt} · ${notas}` : T.sinMejor)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#EEF2FB;">
<tr><td align="center" style="padding:20px 10px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#FFFFFF;border-radius:16px;overflow:hidden;">
<tr><td bgcolor="#0D2A4A" style="background:#0D2A4A;background-image:linear-gradient(170deg,#071426 0%,#0D2A4A 60%,#163D63 100%);padding:24px 24px 20px;">
<div style="font:700 13px/1.2 Arial,Helvetica,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#9FC3EA;margin:0 0 6px;">🌊 ${esc(T.titulo)}</div>
<div style="font:700 26px/1.2 Georgia,'Times New Roman',serif;color:#FFFFFF;margin:0 0 4px;">${esc(r.nombre)}</div>
<div style="font:14px/1.4 Arial,Helvetica,sans-serif;color:#D6E4F5;">${esc(subtitulo)}</div>
</td></tr>
<tr><td style="padding:18px 24px 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${m ? "#E9F8F0" : "#FDECEA"};border-radius:12px;"><tr><td style="padding:12px 14px;font:15px/1.45 Arial,Helvetica,sans-serif;color:#0A1745;">
${m ? `<div style="font:700 11px/1.2 Arial,Helvetica,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#1F7A4A;margin:0 0 4px;">★ ${esc(T.mejor)}</div>
<div style="font:800 18px/1.3 Arial,Helvetica,sans-serif;">${esc(mejorTxt)}</div>
<div style="font:14px/1.4 Arial,Helvetica,sans-serif;margin:2px 0 0;">${esc(notas)}${mejorEspecie && r.conPesca ? ` · ${esc(T.especie(mejorEspecie))}` : ""}</div>` : `<div style="font:700 15px/1.4 Arial,Helvetica,sans-serif;">⚠️ ${esc(T.sinMejor)}</div>`}
</td></tr></table></td></tr>
${r.dias.map(tablaDia).join("\n")}
<tr><td style="padding:6px 24px 0;font:12px/1.4 Arial,Helvetica,sans-serif;color:#5A6690;">${esc(T.leyendaMar)}</td></tr>
${premiumHtml}
<tr><td align="center" style="padding:20px 24px 8px;">
<a href="${esc(app)}" style="display:inline-block;background:#FFC94D;color:#1B1300;font:700 15px/1 Arial,Helvetica,sans-serif;text-decoration:none;padding:14px 22px;border-radius:999px;">${esc(T.ver)}</a>
</td></tr>
<tr><td style="padding:8px 24px 20px;font:12px/1.5 Arial,Helvetica,sans-serif;color:#5A6690;">
<p style="margin:0 0 10px;">${esc(T.gracias)}<br>Costaviva</p>
<p style="margin:0;border-top:1px solid #E3E8F5;padding-top:10px;">${esc(T.por)}<br>${esc(T.baja)} <a href="${esc(baja)}" style="color:#1636B0;">${esc(baja)}</a></p>
</td></tr>
</table>
</td></tr></table>
</body></html>`;

  const lineaBloque = (b) => `  ${hh(b.desde)}–${hh(b.hasta)}: ${T.mar} ${Number.isFinite(b.mar) ? b.mar : "–"}${r.conPesca ? ` · ${T.pesca} ${Number.isFinite(b.pesca) ? b.pesca : "–"}` : ""} (${Number.isFinite(b.ola) ? `${num1(b.ola, l)} m` : "–"}, ${Number.isFinite(b.viento) ? `${Math.round(b.viento)} km/h` : "–"})`;
  const texto = [
    T.hola, "", T.intro(r.nombre), "",
    m ? `★ ${T.mejor}: ${mejorTxt} (${notas}${mejorEspecie && r.conPesca ? ` · ${T.especie(mejorEspecie)}` : ""})` : `⚠️ ${T.sinMejor}`, "",
    ...r.dias.flatMap((d) => [
      mayus(nombreDia(d.fecha, l, { largo: true })),
      ...d.bloques.map(lineaBloque),
      `  ${T.mareas}: ${d.mareas.length ? d.mareas.map((x) => `${x.tipo === "pleamar" ? T.pleamar : T.bajamar} ${x.hora}`).join(", ") : T.sinMareas}`,
      "",
    ]),
    T.leyendaMar, "",
    ...(premium ? [] : [`⭐ ${T.premium} ${ORIGEN}/suscripcion`, ""]),
    `${T.ver}: ${app}`, "", T.gracias, "", "—", T.por, "", T.baja, baja, "",
  ].join("\n");

  return {
    asunto: T.asunto(r.nombre),
    html,
    texto,
    cabeceras: token ? { "List-Unsubscribe": `<${baja}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } : {},
  };
}

// Notificación push del finde (la pinta sw.js).
export function pushFinde(r, { idioma = "es" } = {}) {
  const l = idiomaFinde(idioma);
  const T = TEXTOS[l];
  const m = r.mejor;
  return {
    titulo: T.pushTitulo(r.nombre),
    cuerpo: m ? T.pushMejor(nombreDia(m.fecha, l), hh(m.desde), hh(m.hasta), m.mar, r.conPesca && Number.isFinite(m.pesca) ? m.pesca : null) : T.pushSin,
    url: enlaceSpot(r.slug, "push").replace(ORIGEN, ""),
    etiqueta: `finde-${r.semana}`,
  };
}

// Página que ve quien pulsa el enlace de baja.
export function paginaBajaFinde(ok, idioma = "es") {
  const l = idiomaFinde(idioma);
  const T = {
    es: { t: "El mar de tu finde", ok: "Hecho: ya no te enviaremos el email del finde.", mal: "Este enlace de baja no es válido. Puedes apagarlo en tu cuenta.", vuelve: "Puedes volver a activarlo (o recibirlo como notificación) cuando quieras en tu cuenta.", cuenta: "Ir a mi cuenta" },
    en: { t: "Your weekend sea", ok: "Done: we will not send you the weekend email any more.", mal: "This unsubscribe link is not valid. You can turn it off in your account.", vuelve: "You can turn it back on (or get it as a notification) at any time in your account.", cuenta: "Go to my account" },
    pt: { t: "O mar do seu fim de semana", ok: "Feito: já não lhe enviaremos o email do fim de semana.", mal: "Este link de cancelamento não é válido. Pode desligá-lo na sua conta.", vuelve: "Pode voltar a ativá-lo (ou recebê-lo como notificação) quando quiser na sua conta.", cuenta: "Ir para a minha conta" },
  }[l];
  return `<!doctype html><html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${T.t}</title>`
    + `<style>body{font-family:system-ui,sans-serif;background:#0b1b2b;color:#f2f5fa;margin:0;padding:40px 16px}main{max-width:480px;margin:0 auto}a{color:#ffc24b}</style></head>`
    + `<body><main><h1>🌊 ${T.t}</h1><p>${ok ? T.ok : T.mal}</p>${ok ? `<p>${T.vuelve}</p>` : ""}<p><a href="/suscripcion#finde">${T.cuenta}</a></p></main></body></html>`;
}

// País de las especies de un spot (las de España y Portugal o las de NZ).
export function paisDeSpot(spot) {
  return paisDeRegion(regionPorCoordenadas(spot.lat, spot.lon)) || "es";
}
