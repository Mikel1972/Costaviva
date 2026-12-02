// functions/_lib/seo/valor-marea.js
// Contenido propio de cada página pública de mareas de España y Portugal
// (/mareas/<spot>, /pt/mareas/<spot>, /en/tides/<spot>; 2026-12-02, Mikel:
// que cada página tenga lo que no tiene ninguna otra). SOLO datos que la app
// ya calcula, nunca texto inventado:
//
//   1. Mejor hora para pescar hoy: el índice de pesca desde costa de la app
//      (VA.indiceSpotHoras = VA.indiceSpot hora a hora) en las horas que
//      quedan de hoy, agrupado en tramos con VA.mejoresVentanas.
//   2. Sol y luna: amanecer/anochecer (VA.solDelDia, NOAA) y fase, iluminación
//      y salida/puesta de la luna (lunaCalculada de functions/luna.js).
//   3. Curva de la marea de hoy en SVG, a partir de las pleamares y bajamares
//      de /prevision (marea.hoyManana).
//   4. Especies de la zona de temporada este mes (desde costa), con su talla
//      mínima y la norma de especies.json.
//   5. Cerca de aquí: spots cercanos con la distancia en km.
//   6. Un primer párrafo compuesto con los datos de hoy del spot.
//
// Puro (sin red): la carga está en datosValorMarea (carga.js). Pruebas:
// test/valor-marea.test.js.

import * as VA from "../../../assets/js/ventana-actividad.js";
import { contextoFondo } from "../../../assets/js/capa-tipo-fondo.js";
import { zonaDeSpot, fechaLocalISO, horaLocalISO, isoLocal, desfaseMinutos } from "../../../assets/js/regiones.js";
import { lunaCalculada } from "../../luna.js";
import { esc } from "./base.js";
import { slugEspecie, nombreCortoSpot, RIOS_SPOT } from "./datos.js";
import { URL_BOE_RD347, URL_DGRM } from "./licencias.js";

const RUTAS = {
  es: { marea: (s) => `/mareas/${s}`, especie: (s) => `/especies/${s}`, spot: (s) => `/spots/${s}` },
  en: { marea: (s) => `/en/tides/${s}`, especie: (s) => `/en/species/${s}`, spot: (s) => `/en/spots/${s}` },
  pt: { marea: (s) => `/pt/mareas/${s}`, especie: (s) => `/pt/especies/${s}`, spot: (s) => `/pt/spots/${s}` },
};

// "1.5" -> "1,5" en español y portugués.
function num(x, idioma, dec = 1) {
  const f = 10 ** dec;
  const s = String(Math.round(x * f) / f);
  return idioma === "en" ? s : s.replace(".", ",");
}
const lista = (xs, y) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} ${y} ${xs[xs.length - 1]}`);

// ---------------------------------------------------------------------------
// 1. Mejor hora para pescar hoy
// ---------------------------------------------------------------------------

// Horas de hoy que quedan (desde la hora actual hasta las 23:00) con el índice
// de pesca desde costa, y los 1-2 mejores tramos. null si no hay serie, ni
// horas de hoy, ni especies de temporada.
export function mejoresHorasHoy(especiesDatos, spotPrev, horas, { ahoraISO, tipoFondoEntrada = null, batimetria = null, turbidez = null, caudalRio = null } = {}) {
  if (!especiesDatos || !spotPrev || !Array.isArray(horas) || !horas.length || !ahoraISO) return null;
  const hoy = ahoraISO.slice(0, 10);
  const hAhora = ahoraISO.slice(0, 13);
  const idx = [];
  horas.forEach((h, i) => { if (h.hora.slice(0, 10) === hoy && h.hora.slice(0, 13) >= hAhora) idx.push(i); });
  if (!idx.length) return null;
  // Solo lo que hace falta: las reglas miran hasta 24 h atrás (lluvia) y la
  // marea ±12 h. Mismo resultado que con la serie entera, menos CPU.
  const desde = Math.max(0, idx[0] - 24);
  const hasta = Math.min(horas.length, idx[idx.length - 1] + 13);
  const serie = horas.slice(desde, hasta);
  const rio = RIOS_SPOT[spotPrev.slug] ? { nombre: RIOS_SPOT[spotPrev.slug].rio, distancia_desembocadura_km: null } : null;
  const contexto = {
    lat: spotPrev.lat, lon: spotPrev.lon, modalidad: "costa",
    reglasModalidad: especiesDatos.reglas_por_modalidad, reglasExpertas: especiesDatos.reglas_expertas,
    b0: especiesDatos.indice?.b0_logodds ?? 0,
    fondo: contextoFondo(tipoFondoEntrada, "costa"),
    turbidez, caudalRio, rio, batimetria, horaActual: `${hAhora}:00`,
  };
  let res;
  try {
    res = VA.indiceSpotHoras(especiesDatos, serie, idx.map((i) => i - desde), contexto);
  } catch {
    return null;
  }
  const validas = res.filter((r) => r && Number.isFinite(r.puntuacion));
  if (!validas.length || validas.length !== res.length) return null;
  const tramos = VA.mejoresVentanas(validas.map((r) => ({ hora: r.hora, puntuacion: Math.round(r.puntuacion), razones: r.resultado?.razones, avisoOla: r.avisoOla })), { umbral: 0, margen: 10, max: 2 });
  const ventanas = tramos.map((t) => {
    const dentro = validas.filter((r) => r.hora.slice(11, 16) >= t.desde && r.hora.slice(11, 16) < t.hasta);
    const mejor = dentro.reduce((a, b) => (b.puntuacion > a.puntuacion ? b : a), dentro[0]);
    const { motivos } = VA.paraUsuario(mejor.resultado?.razones);
    return {
      desde: t.desde, hasta: t.hasta, puntuacion: t.media, nivel: t.media >= 60 ? "bueno" : t.media >= 40 ? "medio" : "malo",
      especieId: mejor.especie?.id || null, avisoOla: t.avisoOla,
      motivos: motivos.filter((m) => m.sube).slice(0, 2).map((m) => ({ texto: m.texto, ...(m.clave ? { clave: m.clave, vars: m.vars } : {}) })),
    };
  });
  return ventanas.length ? { ventanas } : null;
}

// ---------------------------------------------------------------------------
// 2. Sol y luna
// ---------------------------------------------------------------------------
export function solYLuna(spot, ahora = new Date()) {
  if (!Number.isFinite(spot?.lat) || !Number.isFinite(spot?.lon)) return null;
  const zona = zonaDeSpot(spot);
  const hoy = fechaLocalISO(zona, ahora);
  const sol = VA.solDelDia(hoy, spot.lat, spot.lon);
  const offset = Math.round(desfaseMinutos(+ahora, zona) / 60);
  let luna = null;
  try {
    luna = lunaCalculada(hoy, offset, spot.lat, spot.lon);
  } catch {
    luna = null;
  }
  return {
    fecha: hoy,
    amanecer: sol ? isoLocal(sol.amanecer, zona).slice(11, 16) : null,
    anochecer: sol ? isoLocal(sol.anochecer, zona).slice(11, 16) : null,
    fase: luna?.curphase || null,
    iluminacion: Number.isFinite(luna?.fracillum) ? luna.fracillum : null,
    salidaLuna: luna?.horaSalida || null,
    puestaLuna: luna?.horaPuesta || null,
  };
}

// ---------------------------------------------------------------------------
// 3. Curva de la marea de hoy
// ---------------------------------------------------------------------------
const aMin = (e) => {
  const [h, m] = String(e.hora).split(":").map(Number);
  return (e.manana ? 1440 : 0) + h * 60 + m;
};

// Puntos de la curva de hoy (minutos 0-1440) entre pleamares y bajamares
// consecutivas, con la forma de coseno de una marea semidiurna. Fuera del
// primer y último extremo conocido no se dibuja (no se inventa). null con
// menos de 2 extremos útiles.
export function curvaMareaHoy(marea, paso = 15) {
  const ev = (Array.isArray(marea?.hoyManana) ? marea.hoyManana : [])
    .filter((e) => Number.isFinite(e.altura) && /^\d{2}:\d{2}$/.test(e.hora))
    .map((e) => ({ tipo: e.tipo, hora: e.hora, altura: e.altura, manana: !!e.manana, min: aMin(e) }))
    .sort((a, b) => a.min - b.min);
  const hoy = ev.filter((e) => !e.manana);
  if (!hoy.length) return null;
  // Un extremo de mañana para cerrar la curva hasta medianoche.
  const siguiente = ev.find((e) => e.manana);
  const usados = siguiente ? [...hoy, siguiente] : hoy;
  if (usados.length < 2) return null;
  const puntos = [];
  for (let k = 0; k < usados.length - 1; k++) {
    const a = usados[k], b = usados[k + 1];
    for (let t = a.min; t < b.min && t <= 1440; t += paso) {
      const f = (1 - Math.cos((Math.PI * (t - a.min)) / (b.min - a.min))) / 2;
      puntos.push({ min: t, altura: a.altura + (b.altura - a.altura) * f });
    }
  }
  const ult = usados[usados.length - 1];
  if (ult.min <= 1440) puntos.push({ min: ult.min, altura: ult.altura });
  else {
    const a = usados[usados.length - 2];
    const f = (1 - Math.cos((Math.PI * (1440 - a.min)) / (ult.min - a.min))) / 2;
    puntos.push({ min: 1440, altura: a.altura + (ult.altura - a.altura) * f });
  }
  return { eventos: hoy, puntos };
}

const T_CURVA = {
  es: { pleamar: "pleamar", bajamar: "bajamar", titulo: (n) => `Curva de la marea de hoy en ${n}`, a: "a las", forma: "Forma aproximada entre las pleamares y bajamares calculadas." },
  en: { pleamar: "high tide", bajamar: "low tide", titulo: (n) => `Today's tide curve at ${n}`, a: "at", forma: "Approximate shape between the calculated high and low tides." },
  pt: { pleamar: "preia-mar", bajamar: "baixa-mar", titulo: (n) => `Curva da maré de hoje em ${n}`, a: "às", forma: "Forma aproximada entre as preia-mares e baixa-mares calculadas." },
};

export function svgCurvaMarea(curva, nombre, idioma = "es") {
  if (!curva) return "";
  const T = T_CURVA[idioma];
  const W = 320, H = 130, IZQ = 8, DER = 8, ARR = 22, ABA = 22;
  const alturas = curva.puntos.map((p) => p.altura);
  const min = Math.min(...alturas), max = Math.max(...alturas);
  const rango = max - min || 1;
  const x = (m) => +(IZQ + (m / 1440) * (W - IZQ - DER)).toFixed(1);
  const y = (h) => +(ARR + (1 - (h - min) / rango) * (H - ARR - ABA)).toFixed(1);
  const d = curva.puntos.map((p, i) => `${i ? "L" : "M"}${x(p.min)} ${y(p.altura)}`).join(" ");
  const descr = curva.eventos.map((e) => `${T[e.tipo]} ${T.a} ${e.hora} (${num(e.altura, idioma, 2)} m)`).join(", ");
  const etiqueta = `${T.titulo(nombre)}: ${descr}.`;
  const marcas = curva.eventos.map((e) => {
    const cx = x(e.min), cy = y(e.altura);
    const ty = e.tipo === "pleamar" ? cy - 7 : cy + 15;
    const anc = cx < 30 ? "start" : cx > W - 30 ? "end" : "middle";
    return `<circle cx="${cx}" cy="${cy}" r="3.5" fill="#D4A24C"/><text x="${cx}" y="${ty}" text-anchor="${anc}" font-size="10" fill="currentColor">${esc(e.hora)} · ${esc(num(e.altura, idioma, 1))} m</text>`;
  }).join("");
  const eje = [0, 6, 12, 18, 24].map((h) => `<text x="${x(h * 60)}" y="${H - 4}" text-anchor="${h === 0 ? "start" : h === 24 ? "end" : "middle"}" font-size="10" fill="currentColor" opacity="0.7">${String(h).padStart(2, "0")}h</text>`).join("");
  return `<figure class="curva-marea" style="margin:0"><svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(etiqueta)}" style="max-width:520px;display:block"><title>${esc(etiqueta)}</title><line x1="${IZQ}" y1="${H - ABA}" x2="${W - DER}" y2="${H - ABA}" stroke="currentColor" stroke-opacity="0.25"/><path d="${d}" fill="none" stroke="#2A8FA3" stroke-width="2.5" stroke-linejoin="round"/>${marcas}${eje}</svg><figcaption class="nota">${esc(T.forma)}</figcaption></figure>`;
}

// ---------------------------------------------------------------------------
// 4. Especies de la zona
// ---------------------------------------------------------------------------

// De temporada este mes en la región del spot y que se pescan desde costa,
// primero las de temporada corta; con la talla mínima de su jurisdicción.
export function especiesDeLaZona(especiesDatos, spot, mes, max = 5) {
  if (!especiesDatos?.especies || !spot) return [];
  const region = VA.regionPorCoordenadas(spot.lat, spot.lon);
  const euskadi = VA.enEuskadi(spot.lat, spot.lon);
  return VA.especiesDeTemporada(especiesDatos, region, mes, "costa")
    .filter((e) => !String(e.id).startsWith("nz-"))
    .map((e) => ({ e, n: e.presencia[region].meses.length }))
    .sort((a, b) => a.n - b.n || especiesDatos.especies.indexOf(a.e) - especiesDatos.especies.indexOf(b.e))
    .slice(0, max)
    .map(({ e }) => {
      const t = VA.tallasParaRegion(e, region, euskadi).find((x) => Number.isFinite(x.valor_cm));
      return {
        id: e.id, slug: slugEspecie(e.id), nombres: e.nombres || {}, cientifico: e.cientifico || null, emoji: e.emoji || "🐟",
        talla: t ? { cm: t.valor_cm, ambito: { es: t.ambito_corto || t.ambito || null, en: t.ambito_corto_en || null, pt: t.ambito_corto_pt || null }, url: t.url || null } : null,
      };
    });
}

// Sin especies de temporada este mes: el próximo mes en que vuelven y cuáles
// (para no dejar el bloque vacío). null si en todo el año no hay ninguna.
export function proximasEspecies(especiesDatos, spot, mes, max = 4) {
  if (!especiesDatos?.especies || !spot) return null;
  for (let k = 1; k <= 11; k++) {
    const m = ((mes - 1 + k) % 12) + 1;
    const lista = especiesDeLaZona(especiesDatos, spot, m, max);
    if (lista.length) return { mes: m, especies: lista };
  }
  return null;
}

// Norma general a la que mandar cuando una especie no tiene talla con fuente:
// la pesca recreativa en España (RD 347/2011, BOE) o la DGRM en Portugal.
export function normaGeneral(spot) {
  const region = VA.regionPorCoordenadas(spot.lat, spot.lon);
  return ["portugal", "azores", "madeira"].includes(region)
    ? { url: URL_DGRM, nombre: { es: "la DGRM (Portugal)", en: "the DGRM (Portugal)", pt: "a DGRM" } }
    : { url: URL_BOE_RD347, nombre: { es: "pesca marítima de recreo (RD 347/2011, BOE)", en: "recreational sea fishing (Royal Decree 347/2011, BOE)", pt: "pesca marítima de recreio (RD 347/2011, BOE)" } };
}

// ---------------------------------------------------------------------------
// 5. Cerca de aquí
// ---------------------------------------------------------------------------
export function cercaDeAqui(todos, spot, n = 6) {
  return (todos || [])
    .filter((s) => s.slug !== spot.slug && Number.isFinite(s.lat) && Number.isFinite(s.lon))
    .map((s) => ({ slug: s.slug, nombre: nombreCortoSpot(s.nombre), km: VA.distanciaKm(spot.lat, spot.lon, s.lat, s.lon) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, n);
}

// Cámara más cercana (la del propio spot o la del spot con cámara más cerca).
// conCamara: Set de slugs con cámara (app o externa con enlace).
export function camaraMasCercana(todos, spot, conCamara) {
  if (!conCamara?.size) return null;
  if (conCamara.has(spot.slug)) return { propia: true, km: 0 };
  const c = (todos || []).filter((s) => conCamara.has(s.slug) && Number.isFinite(s.lat))
    .map((s) => ({ slug: s.slug, nombre: nombreCortoSpot(s.nombre), km: VA.distanciaKm(spot.lat, spot.lon, s.lat, s.lon) }))
    .sort((a, b) => a.km - b.km)[0];
  return c && c.km <= 50 ? { propia: false, ...c } : null;
}

// ---------------------------------------------------------------------------
// 6. Primer párrafo con los datos de hoy
// ---------------------------------------------------------------------------

// Hechos del día (todo de /prevision): rango de la marea de hoy, coeficiente,
// oleaje (dirección y si el spot es de mar abierto o abrigado), agua y cámara.
export function hechosDelDia(spot, camara = null) {
  const m = spot?.marea || null;
  const hoy = (Array.isArray(m?.hoyManana) ? m.hoyManana : []).filter((e) => !e.manana && Number.isFinite(e.altura));
  const ple = hoy.filter((e) => e.tipo === "pleamar").map((e) => e.altura);
  const baj = hoy.filter((e) => e.tipo === "bajamar").map((e) => e.altura);
  const rango = ple.length && baj.length ? Math.max(...ple) - Math.min(...baj) : null;
  const b = Array.isArray(spot?.bloques) ? spot.bloques[0] : null;
  const dir = b?.dirOla ? String(b.dirOla).split(" ")[0] : null;
  return {
    rango: rango != null && rango >= 0 ? +rango.toFixed(2) : null,
    coeficiente: Number.isFinite(m?.coeficiente) ? m.coeficiente : null,
    coeficienteSpot: m?.coeficienteSpot === true,
    dirOla: dir && /^[NSEW]{1,3}$/.test(dir) ? dir : null,
    ola: Array.isArray(b?.altura) ? b.altura : null,
    exposicion: spot?.zonaOleaje?.tipo === "abrigada" ? "abrigada" : spot?.zonaOleaje?.tipo === "abierta" ? "abierta" : null,
    tempAgua: Number.isFinite(b?.tempAgua) ? b.tempAgua : null,
    camara,
  };
}

const RUMBO = {
  en: { N: "N", S: "S", E: "E", W: "W" },
  es: { N: "N", S: "S", E: "E", W: "O" },
  pt: { N: "N", S: "S", E: "E", W: "O" },
};
const rumbo = (d, idioma) => d.split("").map((c) => RUMBO[idioma][c] || c).join("");

// Plantillas: la variante sale de los datos (marea grande, media o pequeña;
// coeficiente; mar abierto o abrigado), nunca al azar.
const P = {
  es: {
    grande: (n, r) => `Hoy en ${n} la marea sube y baja ${r} m entre la bajamar más baja y la pleamar más alta: hay que tenerlo en cuenta al elegir la piedra o la playa.`,
    media: (n, r) => `Hoy hay ${r} m de diferencia entre la bajamar y la pleamar en ${n}.`,
    pequena: (n, r) => `En ${n} la marea apenas se nota hoy: ${r} m entre la bajamar y la pleamar.`,
    coefVivas: (c) => `El coeficiente de este spot es ${c}, de mareas vivas.`,
    coefMuertas: (c) => `El coeficiente de este spot es ${c}, de mareas muertas.`,
    coefMedio: (c) => `El coeficiente de este spot es ${c}.`,
    coefAprox: (c) => `Coeficiente aproximado por la luna: ${c}.`,
    ola: (d, exp) => `El mar entra del ${d}${exp === "abierta" ? " y el spot está a mar abierto" : exp === "abrigada" ? ", pero el spot está abrigado" : ""}`,
    olaSin: (exp) => (exp === "abierta" ? "El spot está a mar abierto" : exp === "abrigada" ? "El spot está abrigado del mar de fondo" : ""),
    aguaSola: (t) => `El agua está a ${t} °C.`,
    camPropia: "Tiene cámara para ver el mar antes de salir.",
    camCerca: (n, km) => `Este spot no tiene cámara; la más cercana está en ${n}, a ${km} km.`,
  },
  en: {
    grande: (n, r) => `Today at ${n} the tide rises and falls ${r} m between the lowest low tide and the highest high tide: worth keeping in mind when choosing a rock or a beach.`,
    media: (n, r) => `Today there are ${r} m between low and high tide at ${n}.`,
    pequena: (n, r) => `At ${n} the tide is barely noticeable today: ${r} m between low and high tide.`,
    coefVivas: (c) => `This spot's tidal coefficient is ${c}, spring tides.`,
    coefMuertas: (c) => `This spot's tidal coefficient is ${c}, neap tides.`,
    coefMedio: (c) => `This spot's tidal coefficient is ${c}.`,
    coefAprox: (c) => `Tidal coefficient approximated from the moon: ${c}.`,
    ola: (d, exp) => `The swell comes from the ${d}${exp === "abierta" ? " and the spot faces the open sea" : exp === "abrigada" ? ", but the spot is sheltered" : ""}`,
    olaSin: (exp) => (exp === "abierta" ? "The spot faces the open sea" : exp === "abrigada" ? "The spot is sheltered from the swell" : ""),
    aguaSola: (t) => `The water is ${t} °C.`,
    camPropia: "It has a camera to check the sea before you go.",
    camCerca: (n, km) => `This spot has no camera; the nearest one is at ${n}, ${km} km away.`,
  },
  pt: {
    grande: (n, r) => `Hoje em ${n} a maré sobe e desce ${r} m entre a baixa-mar mais baixa e a preia-mar mais alta: convém tê-lo em conta ao escolher a pedra ou a praia.`,
    media: (n, r) => `Hoje há ${r} m de diferença entre a baixa-mar e a preia-mar em ${n}.`,
    pequena: (n, r) => `Em ${n} a maré quase não se nota hoje: ${r} m entre a baixa-mar e a preia-mar.`,
    coefVivas: (c) => `O coeficiente deste pesqueiro é ${c}, de marés vivas.`,
    coefMuertas: (c) => `O coeficiente deste pesqueiro é ${c}, de marés mortas.`,
    coefMedio: (c) => `O coeficiente deste pesqueiro é ${c}.`,
    coefAprox: (c) => `Coeficiente aproximado pela lua: ${c}.`,
    ola: (d, exp) => `O mar entra de ${d}${exp === "abierta" ? " e o pesqueiro está virado ao mar aberto" : exp === "abrigada" ? ", mas o pesqueiro está abrigado" : ""}`,
    olaSin: (exp) => (exp === "abierta" ? "O pesqueiro está virado ao mar aberto" : exp === "abrigada" ? "O pesqueiro está abrigado da ondulação" : ""),
    aguaSola: (t) => `A água está a ${t} °C.`,
    camPropia: "Tem câmara para ver o mar antes de sair.",
    camCerca: (n, km) => `Este pesqueiro não tem câmara; a mais próxima fica em ${n}, a ${km} km.`,
  },
};

const textoKm = (km, idioma) => (km < 10 ? num(km, idioma, 1) : String(Math.round(km)));

// Devuelve HTML (todo escapado); `enlace(slug, nombre)` da el HTML del enlace
// al spot con cámara más cercano.
export function parrafoInicial(nombre, h, idioma = "es", enlace = (slug, n) => esc(n)) {
  const T = P[idioma];
  const frases = [];
  if (h.rango != null) {
    const r = num(h.rango, idioma, 1);
    frases.push(h.rango >= 3 ? T.grande(nombre, r) : h.rango < 1 ? T.pequena(nombre, r) : T.media(nombre, r));
  }
  if (h.coeficiente != null && h.rango != null) {
    frases.push(!h.coeficienteSpot ? T.coefAprox(h.coeficiente) : h.coeficiente >= 90 ? T.coefVivas(h.coeficiente) : h.coeficiente <= 45 ? T.coefMuertas(h.coeficiente) : T.coefMedio(h.coeficiente));
  }
  const mar = h.dirOla ? T.ola(rumbo(h.dirOla, idioma), h.exposicion) : T.olaSin(h.exposicion);
  const agua = h.tempAgua != null ? num(h.tempAgua, idioma, 1) : null;
  if (mar) frases.push(`${mar}.`);
  if (agua) frases.push(T.aguaSola(agua));
  const html = frases.map(esc);
  if (h.camara?.propia) html.push(esc(T.camPropia));
  else if (h.camara) html.push(T.camCerca(enlace(h.camara.slug, h.camara.nombre), esc(textoKm(h.camara.km, idioma))));
  // Con lo que haya (más corto si falta algo), nunca relleno.
  return html.join(" ");
}

// ---------------------------------------------------------------------------
// Todo junto y su HTML por idioma
// ---------------------------------------------------------------------------
export function calcularValorMarea({ spot, todos, especiesDatos = null, horas = null, tipoFondo = null, profundidad = null, turbidez = null, caudalRio = null, conCamara = null, ahora = new Date() }) {
  if (!spot) return null;
  const zona = zonaDeSpot(spot);
  const ahoraISO = `${horaLocalISO(zona, ahora)}:00`;
  const mes = Number(ahoraISO.slice(5, 7));
  const camara = camaraMasCercana(todos, spot, conCamara);
  const especies = especiesDeLaZona(especiesDatos, spot, mes);
  return {
    pesca: horas ? mejoresHorasHoy(especiesDatos, spot, horas, {
      ahoraISO, tipoFondoEntrada: tipoFondo?.spots?.[spot.slug] || null, batimetria: profundidad?.spots?.[spot.slug] || null, turbidez, caudalRio,
    }) : null,
    solLuna: solYLuna(spot, ahora),
    curva: curvaMareaHoy(spot.marea),
    especies,
    proximas: especies.length ? null : proximasEspecies(especiesDatos, spot, mes),
    norma: normaGeneral(spot),
    mes,
    cercanos: cercaDeAqui(todos, spot),
    hechos: hechosDelDia(spot, camara),
  };
}

const FASES = {
  "New Moon": { es: "luna nueva", en: "new moon", pt: "lua nova", emoji: "🌑" },
  "Waxing Crescent": { es: "creciente", en: "waxing crescent", pt: "crescente", emoji: "🌒" },
  "First Quarter": { es: "cuarto creciente", en: "first quarter", pt: "quarto crescente", emoji: "🌓" },
  "Waxing Gibbous": { es: "gibosa creciente", en: "waxing gibbous", pt: "gibosa crescente", emoji: "🌔" },
  "Full Moon": { es: "luna llena", en: "full moon", pt: "lua cheia", emoji: "🌕" },
  "Waning Gibbous": { es: "gibosa menguante", en: "waning gibbous", pt: "gibosa minguante", emoji: "🌖" },
  "Last Quarter": { es: "cuarto menguante", en: "last quarter", pt: "quarto minguante", emoji: "🌗" },
  "Waning Crescent": { es: "menguante", en: "waning crescent", pt: "minguante", emoji: "🌘" },
};

const H = {
  es: {
    pesca: (n) => `Mejor hora para pescar hoy en ${n}`,
    pescaNota: "Índice de pesca desde costa de Costaviva (0-100) en las horas que quedan de hoy, con la especie que mejor sale y por qué.",
    nivel: { bueno: "bueno", medio: "medio", malo: "flojo" }, de100: (p) => `${p}/100`, ola: "⚠️ con ola peligrosa para pescar desde costa",
    solLuna: (n) => `Sol y luna hoy en ${n}`, amanecer: "Amanecer", anochecer: "Anochecer", luna: "Luna", iluminada: (p) => `${p} % iluminada`,
    salida: "sale", puesta: "se pone",
    curva: (n) => `Marea de hoy en ${n}`,
    especies: (n) => `Especies de la zona de ${n} este mes`, especiesNota: "De temporada este mes en esta zona y que se pescan desde costa. Tallas orientativas: manda la norma en vigor.",
    talla: (cm) => `talla mínima ${cm} cm`,
    noDisponible: "Temporalmente no disponible: vuelve a mirar en un rato.",
    sinTalla: "talla mínima: consulta la normativa de",
    sinTemporada: (mes) => `Este mes no hay especies de nuestra lista en temporada aquí; en ${mes} vuelven`,
    meses: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"], y: "y",
    cerca: "Cerca de aquí", km: (k) => `${k} km`,
  },
  en: {
    pesca: (n) => `Best time to fish today at ${n}`,
    pescaNota: "Costaviva's shore fishing index (0-100) for the hours left today, with the species that scores best and why.",
    nivel: { bueno: "good", medio: "fair", malo: "poor" }, de100: (p) => `${p}/100`, ola: "⚠️ with dangerous waves for shore fishing",
    solLuna: (n) => `Sun and moon today at ${n}`, amanecer: "Sunrise", anochecer: "Sunset", luna: "Moon", iluminada: (p) => `${p}% illuminated`,
    salida: "rises", puesta: "sets",
    curva: (n) => `Today's tide at ${n}`,
    especies: (n) => `Species around ${n} this month`, especiesNota: "In season this month in this area and caught from the shore. Sizes are a guide: the rules in force prevail.",
    talla: (cm) => `minimum size ${cm} cm`,
    noDisponible: "Temporarily unavailable: check again in a while.",
    sinTalla: "minimum size: check the rules on",
    sinTemporada: (mes) => `No species from our list are in season here this month; in ${mes} these come back:`,
    meses: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], y: "and",
    cerca: "Near here", km: (k) => `${k} km`,
  },
  pt: {
    pesca: (n) => `Melhor hora para pescar hoje em ${n}`,
    pescaNota: "Índice de pesca de terra da Costaviva (0-100) nas horas que faltam de hoje, com a espécie que melhor sai e porquê.",
    nivel: { bueno: "bom", medio: "médio", malo: "fraco" }, de100: (p) => `${p}/100`, ola: "⚠️ com onda perigosa para pescar de terra",
    solLuna: (n) => `Sol e lua hoje em ${n}`, amanecer: "Nascer do sol", anochecer: "Pôr do sol", luna: "Lua", iluminada: (p) => `${p} % iluminada`,
    salida: "nasce", puesta: "põe-se",
    curva: (n) => `Maré de hoje em ${n}`,
    especies: (n) => `Espécies da zona de ${n} este mês`, especiesNota: "Da época este mês nesta zona e que se pescam de terra. Tamanhos orientativos: prevalece a norma em vigor.",
    talla: (cm) => `tamanho mínimo ${cm} cm`,
    noDisponible: "Temporariamente indisponível: volte a ver daqui a pouco.",
    sinTalla: "tamanho mínimo: consulte a norma de",
    sinTemporada: (mes) => `Este mês não há espécies da nossa lista na época aqui; em ${mes} voltam`,
    meses: ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"], y: "e",
    cerca: "Perto daqui", km: (k) => `${k} km`,
  },
};

function nombreEspecie(e, idioma) {
  return e.nombres?.[idioma] || (idioma === "es" ? null : String(e.cientifico || "").split(" (")[0].trim()) || e.nombres?.es || e.id;
}

// Texto de un motivo del índice en el idioma (clave traducible) o, en
// español, el texto tal cual. Sin traducción, no sale.
function textoMotivo(m, idioma, especiesDatos) {
  if (m.clave) return VA.textoMotivo(m.clave, m.vars, idioma, true);
  if (idioma === "es") return m.texto;
  const regla = (especiesDatos?.reglas_expertas?.reglas || []).find((r) => r.texto === m.texto);
  return regla?.[`texto_${idioma}`] || null;
}

// Las secciones en HTML (cada una vacía si no hay datos). `intro` va justo
// después del h1; `bloques` debajo de la tabla de mareas.
export function htmlValorMarea(valor, { nombre, idioma = "es", especiesDatos = null } = {}) {
  if (!valor) return { intro: "", bloques: "" };
  const T = H[idioma];
  const R = RUTAS[idioma];
  const partes = [];
  const sec = (id, titulo, cuerpo) => `<section class="valor-marea" aria-labelledby="${id}"><h2 id="${id}">${esc(titulo)}</h2>${cuerpo}</section>`;
  const noDisp = `<p class="nota">${esc(T.noDisponible)}</p>`;

  // 1. Mejor hora: sin índice hoy (serie que no llega, sin horas), aviso temporal.
  if (valor.pesca?.ventanas?.length) {
    const items = valor.pesca.ventanas.map((v) => {
      const e = especiesDatos?.especies?.find((x) => x.id === v.especieId);
      const porque = v.motivos.map((m) => textoMotivo(m, idioma, especiesDatos)).filter(Boolean);
      return `<li><strong>${esc(v.desde)}–${esc(v.hasta)}</strong>: ${esc(T.de100(v.puntuacion))} (${esc(T.nivel[v.nivel])})${e ? `, ${esc(idioma === "en" ? nombreEspecie(e, idioma) : nombreEspecie(e, idioma).toLowerCase())}` : ""}${porque.length ? ` — ${esc(porque.join(", "))}` : ""}${v.avisoOla ? ` ${esc(T.ola)}` : ""}</li>`;
    }).join("");
    partes.push(sec("t-mejor-hora", T.pesca(nombre), `<ul class="lista-valor">${items}</ul><p class="nota">${esc(T.pescaNota)}</p>`));
  } else partes.push(sec("t-mejor-hora", T.pesca(nombre), noDisp));

  // 2. Sol y luna.
  const sl = valor.solLuna;
  if (sl && (sl.amanecer || sl.fase)) {
    const f = sl.fase ? FASES[sl.fase] : null;
    const luna = [f ? `${f.emoji} ${f[idioma]}` : null, sl.iluminacion != null ? T.iluminada(sl.iluminacion) : null,
      sl.salidaLuna ? `${T.salida} ${sl.salidaLuna}` : null, sl.puestaLuna ? `${T.puesta} ${sl.puestaLuna}` : null].filter(Boolean).join(" · ");
    const filas = [sl.amanecer ? `<li><strong>☀️ ${esc(T.amanecer)}</strong>: ${esc(sl.amanecer)}</li>` : "", sl.anochecer ? `<li><strong>🌇 ${esc(T.anochecer)}</strong>: ${esc(sl.anochecer)}</li>` : "",
      luna ? `<li><strong>${esc(T.luna)}</strong>: ${esc(luna)}</li>` : ""].join("");
    partes.push(sec("t-sol-luna", T.solLuna(nombre), `<ul class="lista-valor">${filas}</ul>`));
  } else partes.push(sec("t-sol-luna", T.solLuna(nombre), noDisp));

  // 3. Curva de la marea.
  partes.push(sec("t-curva", T.curva(nombre), valor.curva ? svgCurvaMarea(valor.curva, nombre, idioma) : noDisp));

  // 4. Especies: sin datos de especies (fallo), aviso temporal; sin especies
  // de temporada (estructural), cuándo vuelven.
  const norma = valor.norma;
  const enlaceNorma = norma ? `<a href="${esc(norma.url)}" rel="noopener nofollow">${esc(norma.nombre[idioma])}</a>` : null;
  let cuerpoEsp;
  if (valor.especies?.length) {
    const items = valor.especies.map((e) => {
      const n = nombreEspecie(e, idioma);
      const amb = e.talla ? e.talla.ambito[idioma] || e.talla.ambito.es : null;
      const talla = e.talla
        ? ` — ${esc(T.talla(e.talla.cm))}${amb ? ` (${e.talla.url ? `<a href="${esc(e.talla.url)}" rel="noopener nofollow">${esc(amb)}</a>` : esc(amb)})` : ""}`
        : enlaceNorma ? ` — ${esc(T.sinTalla)} ${enlaceNorma}` : "";
      return `<li><a href="${esc(R.especie(e.slug))}">${esc(e.emoji)} ${esc(n)}</a>${talla}</li>`;
    }).join("");
    cuerpoEsp = `<ul class="lista-valor">${items}</ul><p class="nota">${esc(T.especiesNota)}</p>`;
  } else if (valor.proximas) {
    const ls = valor.proximas.especies.map((e) => `<a href="${esc(R.especie(e.slug))}">${esc(idioma === "en" ? nombreEspecie(e, idioma) : nombreEspecie(e, idioma).toLowerCase())}</a>`);
    cuerpoEsp = `<p>${esc(T.sinTemporada(T.meses[valor.proximas.mes - 1]))} ${lista(ls, T.y)}.</p>`;
  } else cuerpoEsp = noDisp;
  partes.push(sec("t-especies-zona", T.especies(nombre), cuerpoEsp));

  // 5. Cerca de aquí.
  if (valor.cercanos?.length) {
    const items = valor.cercanos.map((s) => `<li><a href="${esc(R.marea(s.slug))}">${esc(s.nombre)}</a> <span class="nota">${esc(T.km(textoKm(s.km, idioma)))}</span></li>`).join("");
    partes.push(sec("t-cerca", T.cerca, `<ul class="lista-valor">${items}</ul>`));
  } else partes.push(sec("t-cerca", T.cerca, noDisp));

  // 6. Primer párrafo.
  const p = valor.hechos ? parrafoInicial(nombre, valor.hechos, idioma, (slug, n) => `<a href="${esc(R.spot(slug))}">${esc(n)}</a>`) : "";
  return { intro: p ? `<p class="intro">${p}</p>` : "", bloques: partes.join("\n") };
}

export const CSS_VALOR_MAREA = ".lista-valor{padding-left:18px;margin:6px 0;line-height:1.6}.lista-valor li{margin:2px 0}.valor-marea .nota{margin-top:4px}";

// Para las rutas: conjunto de slugs con cámara (app o externa con enlace).
export function slugsConCamara(webcams, camarasPrev, externas) {
  const s = new Set(Object.keys(webcams || {}));
  for (const [k, v] of Object.entries(camarasPrev || {})) if (v && v.sinSenal === false) s.add(k);
  for (const c of externas || []) if (c.spot) s.add(c.spot);
  return s;
}

