// scripts/especies-preguntas/generar.mjs — genera datos/especies-preguntas.json
// (2026-12-02, Mikel: «busca en internet las preguntas típicas de cada especie
// y pon 2-3 en su ficha»; luego: «5-6 candidatas por especie para probar
// cuáles funcionan, la página enseña 3 y rota»).
//
// Dos orígenes:
//  - manual-1/2/3.mjs: preguntas escritas a mano tras buscar en la web qué se
//    pregunta de cada especie (fuentes = dónde aparece, solo trazabilidad).
//  - Derivadas de assets/datos/especies.json (cuándo, talla mínima, cebo):
//    salen de los datos de la ficha, sin cifras de tallas ni cupos (remiten a
//    la tabla oficial de la ficha). Si la especie ya tiene una pregunta
//    manual de ese tipo, la derivada no se añade.
//
// Uso: node scripts/especies-preguntas/generar.mjs
// test/especies-preguntas.test.js comprueba que el JSON está al día con esto.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { P, U, DEMANDAS } from "./comun.mjs";
import m1 from "./manual-1.mjs";
import m2 from "./manual-2.mjs";
import m3 from "./manual-3.mjs";

export const MANUAL = { ...m1, ...m2, ...m3 };
export const MAX = 6;
export const MIN = 5;

const MESES = {
  es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  pt: ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"],
};

const REGION = {
  cantabrico: { es: "el Cantábrico", en: "the Bay of Biscay (Cantabrian coast)", pt: "o Cantábrico" },
  atlantico_norte: { es: "Galicia y el Atlántico norte", en: "Galicia and the north Atlantic coast", pt: "a Galiza e o Atlântico norte" },
  portugal: { es: "Portugal", en: "Portugal", pt: "Portugal" },
  golfo_cadiz: { es: "el golfo de Cádiz", en: "the Gulf of Cádiz", pt: "o golfo de Cádis" },
  mediterraneo: { es: "el Mediterráneo", en: "the Mediterranean", pt: "o Mediterrâneo" },
  baleares: { es: "Baleares", en: "the Balearic Islands", pt: "as Baleares" },
  canarias: { es: "Canarias", en: "the Canary Islands", pt: "as Canárias" },
  azores: { es: "Azores", en: "the Azores", pt: "os Açores" },
  nz_auckland_kermadec: { es: "Auckland y Kermadec", en: "Auckland and Kermadec", pt: "Auckland e Kermadec" },
  nz_central: { es: "el área Central", en: "the Central area", pt: "a área Central" },
  nz_challenger: { es: "Challenger", en: "Challenger", pt: "Challenger" },
  nz_south_east: { es: "el Sureste (South-East)", en: "the South-East", pt: "o Sudeste (South-East)" },
  nz_kaikoura: { es: "Kaikōura", en: "Kaikōura", pt: "Kaikōura" },
  nz_southland: { es: "Southland", en: "Southland", pt: "Southland" },
  nz_fiordland: { es: "Fiordland", en: "Fiordland", pt: "Fiordland" },
};

const Y = { es: " y ", en: " and ", pt: " e " };

function lista(items, idioma) {
  if (items.length <= 1) return items.join("");
  return items.slice(0, -1).join(", ") + Y[idioma] + items[items.length - 1];
}

// Meses (1-12) → texto: «todo el año», «de septiembre a abril» (también si
// cruza el año) o una lista.
export function textoMeses(meses, idioma) {
  const set = [...new Set(meses)].filter((m) => m >= 1 && m <= 12);
  if (set.length >= 12) return { es: "todo el año", en: "all year round", pt: "todo o ano" }[idioma];
  const n = MESES[idioma];
  const dentro = (m) => set.includes(((m - 1 + 12) % 12) + 1);
  const inicio = set.find((m) => !dentro(m - 1));
  if (inicio !== undefined) {
    let fin = inicio, largo = 1;
    while (dentro(fin + 1) && largo < 12) { fin = (fin % 12) + 1; largo++; }
    if (largo === set.length) {
      if (largo === 1) return { es: `en ${n[inicio - 1]}`, en: `in ${n[inicio - 1]}`, pt: `em ${n[inicio - 1]}` }[idioma];
      return { es: `de ${n[inicio - 1]} a ${n[fin - 1]}`, en: `from ${n[inicio - 1]} to ${n[fin - 1]}`, pt: `de ${n[inicio - 1]} a ${n[fin - 1]}` }[idioma];
    }
  }
  const orden = [...set].sort((a, b) => a - b).map((m) => n[m - 1]);
  return { es: "en ", en: "in ", pt: "em " }[idioma] + lista(orden, idioma);
}

export function nombreCorto(e, idioma) {
  const base = (e.nombres?.[idioma] && e.nombres[idioma] !== e.cientifico) ? e.nombres[idioma] : e.nombres.es;
  return base.split(" / ")[0].trim();
}

const esNZ = (e) => e.pais === "nz";

function derivadaCuando(e) {
  const pres = e.presencia || {};
  const grupos = [];
  for (const [region, v] of Object.entries(pres)) {
    if (!REGION[region] || !Array.isArray(v?.meses) || !v.meses.length) continue;
    const clave = [...new Set(v.meses)].sort((a, b) => a - b).join(",");
    const g = grupos.find((x) => x.clave === clave);
    if (g) g.regiones.push(region); else grupos.push({ clave, meses: v.meses, regiones: [region] });
  }
  if (!grupos.length) return null;
  const frase = (idioma) => grupos.map((g) => {
    const donde = lista(g.regiones.map((r) => REGION[r][idioma]), idioma);
    return { es: `en ${donde}, ${textoMeses(g.meses, "es")}`, en: `in ${donde}, ${textoMeses(g.meses, "en")}`, pt: `em ${donde}, ${textoMeses(g.meses, "pt")}` }[idioma];
  }).join("; ");
  const nz = esNZ(e);
  const cierre = nz
    ? { es: " Son meses orientativos de presencia según MPI y criterio experto, no fechas legales: las vedas y normas de cada área las fija MPI.",
        en: " These are indicative months of presence based on MPI and expert judgement, not legal dates: closures and rules for each area are set by MPI.",
        pt: " São meses indicativos de presença segundo o MPI e critério de especialista, não datas legais: os defesos e regras de cada área são fixados pelo MPI." }
    : { es: " Son meses orientativos de presencia y actividad, no fechas legales: si hay veda o cierre, manda la norma de tu zona.",
        en: " These are indicative months of presence and activity, not legal dates: if there is a closed season, the local rules apply.",
        pt: " São meses indicativos de presença e atividade, não datas legais: se houver defeso, aplica-se a norma da tua zona." };
  const inicio = { es: "Depende de la zona. Según los datos de esta ficha: ", en: "It depends on the area. According to this page's data: ", pt: "Depende da zona. Segundo os dados desta ficha: " };
  return P("cuando", "media",
    [`${nombreCorto(e, "es")}: ¿cuándo se pesca?`, `${nombreCorto(e, "en")}: when is the season?`, `${nombreCorto(e, "pt")}: quando se pesca?`],
    ["es", "en", "pt"].map((i) => inicio[i] + frase(i) + "." + cierre[i]),
    [nz ? U.mpi_popular : U.leurre_cuando]);
}

function derivadaTalla(e) {
  const tallas = Array.isArray(e.talla_minima) ? e.talla_minima : [];
  const q = [`${nombreCorto(e, "es")}: ¿cuál es la talla mínima?`, `${nombreCorto(e, "en")}: what is the minimum size?`, `${nombreCorto(e, "pt")}: qual é o tamanho mínimo?`];
  const oficial = tallas.find((t) => t.url)?.url;
  if (esNZ(e)) {
    return P("talla_legal", "media", q,
      ["En Nueva Zelanda la talla mínima y el cupo diario los fija MPI (Fisheries New Zealand) y cambian según el área de pesca. En esta ficha enlazamos la página oficial de cada área; también puedes consultarlos en la app oficial NZ Fishing Rules.",
       "In New Zealand minimum sizes and daily limits are set by MPI (Fisheries New Zealand) and vary by fishing area. This page links to the official page for each area; you can also check them in the official NZ Fishing Rules app.",
       "Na Nova Zelândia o tamanho mínimo e a quota diária são fixados pelo MPI (Fisheries New Zealand) e mudam com a área de pesca. Nesta ficha ligamos para a página oficial de cada área; também podes consultá-los na app oficial NZ Fishing Rules."],
      [oficial || U.mpi_popular]);
  }
  const conValor = tallas.some((t) => typeof t.valor_cm === "number");
  const medir = e.grupo === "pez"
    ? { es: " Se mide del morro al extremo de la cola; si no llega, devuelve el ejemplar al agua con cuidado.", en: " It is measured from snout tip to tail tip; if it is short, return it carefully.", pt: " Mede-se da ponta do focinho à ponta da cauda; se não chegar, devolve o exemplar à água com cuidado." }
    : { es: "", en: "", pt: "" };
  if (conValor) {
    return P("talla_legal", "media", q,
      ["No hay una única talla: la fijan la Unión Europea, el Estado y algunas comunidades autónomas, y Portugal tiene la suya, así que cambia según la zona. En esta ficha tienes la tabla por zona con el enlace a cada norma oficial; compruébala antes de salir porque se actualiza." + medir.es,
       "There is no single size: it is set by the EU, the Spanish state and some regions, and Portugal has its own, so it varies by area. This page has the table by area with a link to each official rule; check it before going out because it gets updated." + medir.en,
       "Não há um tamanho único: é fixado pela União Europeia, por Espanha e algumas comunidades autónomas, e Portugal tem o seu, por isso muda com a zona. Nesta ficha tens a tabela por zona com a ligação para cada norma oficial; confirma-a antes de sair porque é atualizada." + medir.pt],
      [U.mapa_faq, oficial].filter(Boolean));
  }
  return P("talla_legal", "baja", q,
    ["En las tablas oficiales que hemos revisado no aparece una talla mínima propia de esta especie, pero eso no significa que valga cualquiera: puede haber cupos, vedas o normas de tu comunidad o de Portugal. Consulta la normativa de pesca recreativa de tu zona antes de quedártela.",
     "The official tables we reviewed list no specific minimum size for this species, but that does not mean anything goes: there may be bag limits, closed seasons or regional rules in Spain or Portugal. Check your area's recreational fishing rules before keeping one.",
     "Nas tabelas oficiais que revimos não aparece um tamanho mínimo próprio desta espécie, mas isso não quer dizer que valha tudo: pode haver quotas, defesos ou normas regionais. Consulta a regulamentação de pesca lúdica da tua zona antes de o guardar."],
    [U.mapa_faq]);
}

const minus = (s) => s ? s.charAt(0).toLowerCase() + s.slice(1) : s;

function derivadaCebo(e) {
  const cebos = (e.cebos || []).filter((c) => c?.nombre);
  if (!cebos.length) return null;
  const nombres = (i) => cebos.map((c) => minus(i === "es" ? c.nombre : (c[`nombre_${i}`] || c.nombre)));
  const naturales = cebos.some((c) => c.tipo === "natural");
  const cierre = naturales
    ? { es: " Con cebo natural, mejor fresco y de la propia zona.", en: " With natural bait, fresh and local works best.", pt: " Com isco natural, melhor fresco e da própria zona." }
    : { es: " Ajusta el tamaño y el color del señuelo al pescado pequeño que haya en la zona.", en: " Match lure size and colour to the local baitfish.", pt: " Ajusta o tamanho e a cor da amostra ao peixe miúdo da zona." };
  return P("cebo_senuelo", "media",
    [`${nombreCorto(e, "es")}: ¿qué cebo o señuelo usar?`, `${nombreCorto(e, "en")}: what bait or lure works?`, `${nombreCorto(e, "pt")}: que isco ou amostra usar?`],
    [`Los que recoge esta ficha, de guías oficiales de pesca recreativa y de la práctica habitual: ${nombres("es").join("; ")}.${cierre.es}`,
     `The ones listed on this page, from official recreational fishing guides and common practice: ${nombres("en").join("; ")}.${cierre.en}`,
     `Os que esta ficha recolhe, de guias oficiais de pesca lúdica e da prática habitual: ${nombres("pt").join("; ")}.${cierre.pt}`],
    [cebos.find((c) => c.url)?.url || U.euskadi_cebos]);
}

// Demanda y fuentes propias de algunas derivadas (consultas reales).
const DEMANDA_DERIVADA = {
  lubina: { cebo_senuelo: ["alta", [U.palabras_lubina_cebo, U.gsc_lubina]], talla_legal: ["alta", [U.gsc_lubina_medida, U.mapa_faq]] },
  caballa: { cuando: ["alta", [U.palabras_caballa]] },
  calamar: { cuando: ["alta", [U.gsc_calamar, U.gsc_calamar_temporada]] },
  sepia: { cuando: ["alta", [U.palabras_sepia]] },
  cabracho: { cuando: ["alta", [U.palabras_cabracho]] },
  dorada: { cebo_senuelo: ["alta", [U.palabras_dorada, U.rodhouse_dorada]] },
  sargo: { cebo_senuelo: ["media", [U.palabras_sargo_pt, U.euskadi_cebos]] },
  corvina: { cebo_senuelo: ["media", [U.palabras_corvina, U.euskadi_cebos]] },
};

const RANGO = Object.fromEntries(DEMANDAS.map((d, i) => [d, i]));

export function construir(especiesDatos, manual = MANUAL) {
  const salida = {};
  for (const e of especiesDatos.especies) {
    const propias = (manual[e.id] || []).map((p) => ({ ...p }));
    const tipos = new Set(propias.map((p) => p.tipo));
    const derivadas = [derivadaCuando(e), derivadaTalla(e), derivadaCebo(e)]
      .filter((d) => d && !tipos.has(d.tipo))
      .map((d) => {
        const extra = DEMANDA_DERIVADA[e.id]?.[d.tipo];
        return extra ? { ...d, demanda: extra[0], fuentes: extra[1] } : d;
      });
    const todas = [...propias, ...derivadas]
      .map((p, i) => ({ p, i }))
      .sort((a, b) => (RANGO[a.p.demanda] - RANGO[b.p.demanda]) || (a.i - b.i))
      .slice(0, MAX)
      .map(({ p }) => p);
    salida[e.id] = todas;
  }
  return salida;
}

export function jsonPreguntas(especiesDatos) {
  return {
    version: 1,
    generado_por: "scripts/especies-preguntas/generar.mjs",
    descripcion: "Preguntas frecuentes candidatas por especie (5-6), para enseñar 3 en la ficha y rotarlas. tipo: cuando|como|donde|cebo_senuelo|hora|talla_legal|comer|diferencia|otro. demanda: alta|media|baja (fuerza de la evidencia de que se pregunta). fuentes: dónde aparece la pregunta (trazabilidad, no se enseña). Sin cifras de tallas ni cupos: remiten a la tabla oficial de la ficha.",
    especies: construir(especiesDatos),
  };
}

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const RUTA_SALIDA = join(RAIZ, "datos", "especies-preguntas.json");

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const datos = JSON.parse(readFileSync(join(RAIZ, "assets", "datos", "especies.json"), "utf8"));
  const json = jsonPreguntas(datos);
  writeFileSync(RUTA_SALIDA, JSON.stringify(json, null, 1) + "\n");
  const n = Object.values(json.especies);
  console.log(`${n.length} especies, ${n.reduce((s, x) => s + x.length, 0)} preguntas → datos/especies-preguntas.json`);
}
