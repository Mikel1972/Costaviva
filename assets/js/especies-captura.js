// assets/js/especies-captura.js
//
// Desplegable de especie de la captura del diario (2026-12-04, Mikel: «Ayer
// que pesqué pintarrojas debe aparecer ya en Lemoiz… No tiene sentido que
// algo que se puede pescar habitualmente en una zona tenga que ir a "otros"»).
//
// Tres bloques:
//   1. «En este spot»: primero lo que el propio usuario ya ha capturado en
//      ese spot o a menos de RADIO_SPOT_KM (las más frecuentes antes), y
//      después las que la ficha pública del spot da como de temporada allí
//      (misma regla: VA.especiesDeTemporada = región, mes y modalidad, como
//      especiesDeSpot() de functions/_lib/seo/datos.js), quitando las que el
//      fondo del sitio descarta (VA.topeHabitat) si hay dato de fondo.
//   2. «Resto de especies»: el resto de especies.json y de especies_comunidad,
//      por orden alfabético.
//   3. «Otra», sola y la última (la pinta diario.html).
//
// Puro (sin red ni DOM): test/diario-especies-spot.test.js.

import * as VA from "./ventana-actividad.js";
import { paisDeRegion } from "./regiones.js";
import { TIPO_SALIDA_A_MODALIDAD } from "./condiciones-salida.js";

export const OTRA = "Otra";
export const RADIO_SPOT_KM = 2;

// Las 7 de siempre, con su nombre EXACTO: hay capturas guardadas con ese
// texto. Nombre científico entre paréntesis, verificado por especie (no de
// memoria). `ids` = las especies de especies.json que cubre cada una (no
// salen dos veces). «Txitxarro / verdel» se separó en jurel y caballa
// (2026-12-04, Mikel: «sepáralos en jurel y caballa»): ahora salen como
// «Jurel / chicharro» y «Caballa / verdel» de especies.json; las capturas
// antiguas con ese texto se siguen viendo y editando (ver diario.html).
export const ESPECIES_LEGADO = [
  { nombre: "Lubina", cientifico: "Dicentrarchus labrax", ids: ["lubina"] },
  { nombre: "Sargo", cientifico: "Diplodus sargus", ids: ["sargo"] },
  { nombre: "Abadejo", cientifico: "Pollachius pollachius", ids: ["abadejo"] },
  { nombre: "Calamar / chipirón", cientifico: "Loligo vulgaris", ids: ["calamar"] },
  { nombre: "Congrio", cientifico: "Conger conger", ids: ["congrio"] },
  { nombre: "Bonito del norte", cientifico: "Thunnus alalunga", ids: ["bonito_norte"] },
];

export const normNombre = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

// "Pargo (bocinegro en Canarias)" -> "pargo", "bocinegro en canarias";
// "Jurel / chicharro" -> "jurel / chicharro", "jurel", "chicharro".
function variantes(texto) {
  const n = normNombre(texto);
  if (!n) return [];
  const sinParentesis = normNombre(n.replace(/\([^)]*\)/g, ""));
  const dentro = [...n.matchAll(/\(([^)]*)\)/g)].map((m) => normNombre(m[1]));
  const partes = [n, sinParentesis, ...dentro].flatMap((x) => [x, ...x.split("/").map(normNombre)]);
  return [...new Set(partes.filter(Boolean))];
}

// Otros nombres que no están en especies.json (un nombre por idioma) y que la
// foto o el pescador usan de verdad (2026-12-13, Mikel: dos brecas que la
// foto llamó «Pandora» y «Pagel / Breca» se quedaron sin reconocer).
// «Pandora» es el nombre inglés y el de la FAO; «pagel»/«pagell», el de la
// costa mediterránea. Solo nombres que no son de otra especie de la lista.
export const ALIAS_EXTRA = {
  breca: ["pandora", "pagel", "pagell", "pagel comun", "pargo breca"],
};

function entradaDeDatos(e) {
  const alias = new Set([...Object.values(e.nombres || {}).flatMap(variantes), ...variantes(e.cientifico), ...(ALIAS_EXTRA[e.id] || []).flatMap(variantes)]);
  return { nombre: e.nombres?.es || e.id, cientifico: e.cientifico || null, ids: [e.id], pais: VA.paisEspecie(e), alias };
}

// Catálogo sin duplicados: las 7 de siempre (absorben sus ids de
// especies.json), el resto de especies.json con su nombre en español y las
// de la comunidad que no estén ya. Con `region`, solo las de su país
// (las de Nueva Zelanda no salen en Bizkaia ni al revés).
export function catalogoEspecies(datos, comunidad = [], { region = null } = {}) {
  const especies = Array.isArray(datos) ? datos : datos?.especies || [];
  const porId = new Map(especies.map((e) => [e.id, e]));
  const catalogo = ESPECIES_LEGADO.map((l) => {
    const alias = new Set([...variantes(l.nombre), ...variantes(l.cientifico)]);
    for (const id of l.ids) {
      const e = porId.get(id);
      if (e) for (const a of entradaDeDatos(e).alias) alias.add(a);
    }
    return { nombre: l.nombre, cientifico: l.cientifico, ids: [...l.ids], pais: "es", alias, legado: true };
  });
  const cubiertos = new Set(ESPECIES_LEGADO.flatMap((l) => l.ids));
  for (const e of especies) {
    if (!cubiertos.has(e.id)) catalogo.push(entradaDeDatos(e));
  }
  for (const c of comunidad || []) {
    if (!c?.nombre || normNombre(c.nombre) === normNombre(OTRA)) continue;
    if (buscarEspecie(catalogo, c.nombre)) continue;
    catalogo.push({ nombre: c.nombre, cientifico: c.cientifico || null, ids: [], pais: null, alias: new Set(variantes(c.nombre)), comunidad: true });
  }
  if (!region) return catalogo;
  const pais = paisDeRegion(region);
  return catalogo.filter((e) => !e.pais || e.pais === pais);
}

// Entrada del catálogo para un nombre, sin distinguir mayúsculas ni acentos
// (nombre exacto primero; después cualquiera de sus nombres o el científico).
// Si el nombre entero no está, se prueba cada parte («Pagel / Breca» →
// «pagel», «breca»; «Breca (pandora)» → «breca», «pandora»), en orden.
export function buscarEspecie(catalogo, nombre) {
  const n = normNombre(nombre);
  if (!n || n === normNombre(OTRA)) return null;
  const exacta = catalogo.find((e) => normNombre(e.nombre) === n) || catalogo.find((e) => e.alias?.has(n));
  if (exacta) return exacta;
  for (const parte of variantes(n)) {
    if (parte === n || parte === normNombre(OTRA)) continue;
    const e = catalogo.find((x) => normNombre(x.nombre) === parte) || catalogo.find((x) => x.alias?.has(parte));
    if (e) return e;
  }
  return null;
}

// Especie de la lista para lo que devolvió la foto (identificar-captura):
// primero por el nombre científico, que no depende de cómo se llame en cada
// puerto, y si no, por el nombre común.
export function especieDeIdentificacion(catalogo, { especie = null, cientifico = null } = {}) {
  const c = normNombre(cientifico);
  if (c) {
    const e = catalogo.find((x) => normNombre(x.cientifico) === c) || buscarEspecie(catalogo, cientifico);
    if (e) return e;
  }
  return especie ? buscarEspecie(catalogo, especie) : null;
}

// Nombre con el que se guarda lo escrito bajo «Otra»: el de la lista si ya
// está en especies.json, en las 7 de siempre o en la comunidad; null si es
// nueva de verdad.
export function nombreDeLista(datos, texto, comunidad = []) {
  const e = buscarEspecie(catalogoEspecies(datos, comunidad), texto);
  return e ? e.nombre : null;
}

const porNombre = (a, b) => a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" });
const numero = (v) => (v === null || v === undefined || v === "" ? NaN : Number(v));

function cerca(salida, c) {
  if (salida.spot_slug && c.spot_slug && salida.spot_slug === c.spot_slug) return true;
  const [la1, lo1, la2, lo2] = [salida.lat, salida.lon, c.lat, c.lon].map(numero);
  if (![la1, lo1, la2, lo2].every(Number.isFinite)) return false;
  return VA.distanciaKm(la1, lo1, la2, lo2) <= RADIO_SPOT_KM;
}

// opts:
//   datos      especies.json (o null si aún no se ha podido cargar)
//   comunidad  [{ nombre, cientifico }] de especies_comunidad
//   salida     { lat, lon, tipo_salida, spot_slug } de la entrada del diario
//   capturas   [{ especie, lat, lon, spot_slug }] del usuario (con el sitio de su salida)
//   mes        1-12
//   fondo      contextoFondo() del sitio, o null
// Devuelve { enSpot, resto } con entradas { nombre, cientifico }.
export function ordenarEspeciesCaptura({ datos = null, comunidad = [], salida = null, capturas = [], mes = null, fondo = null } = {}) {
  const lat = numero(salida?.lat), lon = numero(salida?.lon);
  const region = Number.isFinite(lat) && Number.isFinite(lon) ? VA.regionPorCoordenadas(lat, lon) : null;
  const catalogo = catalogoEspecies(datos, comunidad, { region });
  const catalogoTodo = region ? catalogoEspecies(datos, comunidad) : catalogo;
  const enSpot = [];
  const usados = new Set();
  const poner = (e) => {
    const k = normNombre(e.nombre);
    if (usados.has(k)) return;
    usados.add(k);
    enSpot.push(e);
  };

  // 1. Lo que el usuario ya ha pescado aquí, de más a menos veces.
  if (salida) {
    const cuenta = new Map();
    for (const c of capturas || []) {
      const texto = String(c?.especie || "").trim();
      if (!texto || normNombre(texto) === normNombre(OTRA) || !cerca(salida, c)) continue;
      const e = buscarEspecie(catalogoTodo, texto) || { nombre: texto, cientifico: null, ids: [] };
      const k = normNombre(e.nombre);
      const previo = cuenta.get(k);
      cuenta.set(k, { e, n: (previo?.n || 0) + 1 });
    }
    [...cuenta.values()].sort((a, b) => b.n - a.n || porNombre(a.e, b.e)).forEach(({ e }) => poner(e));
  }

  // 2. Las que la ficha del spot da como de temporada aquí.
  const especies = Array.isArray(datos) ? datos : datos?.especies;
  if (region && especies && Number.isInteger(mes)) {
    const modalidad = TIPO_SALIDA_A_MODALIDAD[salida?.tipo_salida] || "costa";
    const deTemporada = VA.especiesDeTemporada({ especies }, region, mes, modalidad)
      .filter((e) => !VA.topeHabitat(e, fondo, modalidad, region))
      .map((e) => catalogo.find((x) => x.ids.includes(e.id)))
      .filter(Boolean);
    [...new Set(deTemporada)].sort(porNombre).forEach(poner);
  }

  const resto = catalogo.filter((e) => !usados.has(normNombre(e.nombre))).sort(porNombre);
  const limpio = (e) => ({ nombre: e.nombre, cientifico: e.cientifico || null });
  return { enSpot: enSpot.map(limpio), resto: resto.map(limpio) };
}
