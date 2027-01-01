// scripts/seo/indexacion-google.mjs
// Estado de indexación real en Google de cada URL del sitemap (pedido
// explícito del usuario, 2026-09-28: "cómo reviso las indexaciones de las
// páginas"). Hasta ahora el informe diario solo traía el RENDIMIENTO de
// Search Console (clics, impresiones); esto dice qué páginas ha indexado
// Google y, las que no, por qué.
//
// Usa la API de inspección de URLs (searchconsole v1, urlInspection) con la
// misma cuenta de servicio y la misma Workload Identity Federation que el
// paso "Search Console" de daily-report.yml — el workflow que llama a esto
// tiene que haber pasado antes por google-github-actions/auth.
//
// Cuota de Google: 2.000 inspecciones al día y 600 por minuto por propiedad.
// El sitemap tiene ~116 URLs, así que se pueden inspeccionar todas cada día
// sin rotar. Si algún día pasa de LIMITE_URLS, se inspeccionan las primeras
// y se dice explícitamente cuántas quedaron fuera.
//
// Lo llaman daily-report.yml (paso "Search Console -- indexación") y
// indexacion-google.yml (a mano). Escribe el resumen en $GITHUB_OUTPUT
// (resultado, indexadas, total) y en $GITHUB_STEP_SUMMARY si existen.
// Nunca sale con error: un fallo se cuenta en el propio resumen, igual que
// el resto de pasos del informe diario.

import { readFileSync, appendFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleAuth } from "google-auth-library";
import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";
import { semanaContraAnterior } from "./semana-anterior-lib.mjs";

const RAIZ_REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
// 300 (antes 500; 2026-11-21): la inspección de URLs de Search Console tiene
// una cuota diaria por propiedad que comparte con Mikel. El 20/11 se lanzó
// este robot 3 veces (3 x 500 inspecciones) y al día siguiente Search
// Console le dijo «Cuota superada» al ir a pedir indexaciones a mano. Con 300
// por pasada y no lanzarlo más de una vez al día queda sitio de sobra.
const LIMITE_URLS = 300;
const CONCURRENCIA = 4;
const MAX_NO_INDEXADAS_LISTADAS = 10;
const MAX_INDEXADAS_LISTADAS = 30;

// Traducción de los coverageState más habituales. Uno que no esté aquí se
// muestra tal cual lo da Google.
const ESTADOS = {
  "Submitted and indexed": "Enviada e indexada",
  "Indexed, not submitted in sitemap": "Indexada, no enviada en el sitemap",
  "Crawled - currently not indexed": "Rastreada: actualmente sin indexar",
  "Discovered - currently not indexed": "Descubierta: actualmente sin indexar",
  "URL is unknown to Google": "Google no conoce la URL",
  "Duplicate without user-selected canonical": "Duplicada sin canónica elegida",
  "Duplicate, Google chose different canonical than user": "Duplicada: Google eligió otra canónica",
  "Alternate page with proper canonical tag": "Página alternativa con canónica correcta",
  "Page with redirect": "Página con redirección",
  "Not found (404)": "No encontrada (404)",
  "Excluded by 'noindex' tag": "Excluida por noindex",
  "Blocked by robots.txt": "Bloqueada por robots.txt",
  "Soft 404": "Soft 404",
  "Server error (5xx)": "Error del servidor (5xx)",
};
const traducir = (estado) => ESTADOS[estado] || estado || "sin estado";

function urlsDelSitemap() {
  const xml = readFileSync(join(RAIZ_REPO, "sitemap.xml"), "utf8");
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
}

// tabla: filas completas por URL, solo para el resumen del run (en el
// informe diario serían demasiadas líneas).
// rendimiento: clics/impresiones por página y búsqueda (28 días).
// Si existe SEO_ESTADO_FICHERO, todo se escribe además en ese fichero del
// repo (SEO_ESTADO.md): es lo que lee el robot de SEO y diseño (rutina en
// la nube, 2026-09-28), que no tiene acceso a Search Console por sí mismo.
function escribirSalida(lineas, indexadas, total, tabla = "", rendimiento = "") {
  const texto = lineas.join("\n");
  if (process.env.SEO_ESTADO_FICHERO) {
    writeFileSync(
      process.env.SEO_ESTADO_FICHERO,
      `# SEO_ESTADO.md — estado real en Google de costaviva.org\n\n` +
        `Generado por scripts/seo/indexacion-google.mjs (sin IA) el ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC. ` +
        `Se reescribe entero en cada pasada: no es historial.\n\n## Indexación\n\n${texto}\n${tabla}\n${rendimiento}`
    );
  }
  console.log(texto);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `resultado<<EOF\n${texto}\nEOF\nindexadas=${indexadas ?? ""}\ntotal=${total ?? ""}\n`
    );
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Indexación en Google\n\n${texto}\n${tabla}\n${rendimiento}`);
  }
}

// Rendimiento de búsqueda de los últimos 28 días, por página y por búsqueda.
// Best-effort: si falla, se dice en el propio texto y se sigue.
async function rendimiento(sitio, cabecera) {
  const dia = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  // fresco: dataState "all" (2026-11-20, Mikel: «¿no hay un dato de
  // impresiones más reciente?»): incluye los últimos 1-2 días, que Search
  // Console aún no ha cerrado (provisionales, pueden subir un poco).
  async function consulta(dimensions, rowLimit, { fresco = false, desde = 28, hasta = 1 } = {}) {
    const cuerpo = { startDate: dia(desde), endDate: dia(hasta), dimensions, rowLimit, ...(fresco ? { dataState: "all" } : {}) };
    const resp = await fetchConTiempo(
      `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(sitio)}/searchAnalytics/query`,
      { method: "POST", headers: cabecera, body: JSON.stringify(cuerpo) }
    , TIEMPO.lote);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return (await resp.json()).rows || [];
  }
  try {
    const [total] = await consulta([], 1);
    const paginas = await consulta(["page"], 25);
    const busquedas = await consulta(["query"], 25);
    // Día a día, con los datos más recientes (aún provisionales).
    const porDia = await consulta(["date"], 40, { fresco: true, desde: 28, hasta: 0 }).catch(() => []);
    // Total desde que la web sale en Google (2026-11-20, Mikel): Search
    // Console guarda 16 meses; se piden 480 días, con lo más reciente.
    const [acumulado] = await consulta([], 1, { fresco: true, desde: 480, hasta: 0 }).catch(() => []);
    const porMes = await consulta(["date"], 500, { fresco: true, desde: 480, hasta: 0 }).catch(() => []);
    const fila = (r) => `${r.clicks} | ${r.impressions} | ${(r.ctr * 100).toFixed(1)}% | ${r.position.toFixed(1)}`;
    const ruta = (u) => u.replace(/^https?:\/\/[^/]+/, "") || "/";
    const l = ["", "## Rendimiento en Google (últimos 28 días)", ""];
    l.push(total ? `Total: ${total.clicks} clics, ${total.impressions} impresiones, CTR ${(total.ctr * 100).toFixed(1)}%, posición media ${total.position.toFixed(1)}.` : "Sin datos de búsqueda en estos 28 días.");
    if (acumulado) {
      const primero = porMes.map((r) => r.keys[0]).sort()[0];
      l.push("", `Total desde el principio${primero ? ` (primer día con datos: ${primero})` : ""}: ${acumulado.clicks} clics y ${acumulado.impressions} impresiones.`);
      const meses = new Map();
      for (const r of porMes) { const m = r.keys[0].slice(0, 7); const x = meses.get(m) || { c: 0, i: 0 }; x.c += r.clicks; x.i += r.impressions; meses.set(m, x); }
      if (meses.size) {
        l.push("", "| Mes | Clics | Impresiones |", "|---|---|---|");
        for (const [m, x] of [...meses].sort()) l.push(`| ${m} | ${x.c} | ${x.i} |`);
      }
    }
    if (porDia.length) {
      const final = dia(3);
      l.push("", "### Día a día (lo más reciente que da Google)", "", "| Día | Clics | Impresiones | Posición |", "|---|---|---|---|");
      for (const r of porDia.slice().sort((a, b) => b.keys[0].localeCompare(a.keys[0])).slice(0, 14)) {
        l.push(`| ${r.keys[0]}${r.keys[0] > final ? " (provisional)" : ""} | ${r.clicks} | ${r.impressions} | ${r.position.toFixed(1)} |`);
      }
      const suma = (rs) => rs.reduce((t, r) => ({ c: t.c + r.clicks, i: t.i + r.impressions }), { c: 0, i: 0 });
      const orden = porDia.slice().sort((a, b) => a.keys[0].localeCompare(b.keys[0]));
      const ult = suma(orden.slice(-7)), prev = suma(orden.slice(-14, -7));
      if (orden.length >= 14) l.push("", `Últimos 7 días: ${ult.c} clics y ${ult.i} impresiones (los 7 anteriores: ${prev.c} y ${prev.i}).`);
    }
    // Esta semana (de lunes a ayer) frente a los mismos días de la anterior,
    // por página y por país (2026-12-04, Mikel: «vamos peor esta semana»,
    // «mira qué ha perdido clics»). Datos frescos: el final es provisional.
    const comparacion = await semanaContraAnterior(consulta, dia, ruta).catch(() => null);
    if (comparacion) l.push(...comparacion);
    if (paginas.length) {
      l.push("", "| Página | Clics | Impresiones | CTR | Posición |", "|---|---|---|---|---|");
      for (const r of paginas) l.push(`| ${ruta(r.keys[0])} | ${fila(r)} |`);
    }
    if (busquedas.length) {
      l.push("", "| Búsqueda | Clics | Impresiones | CTR | Posición |", "|---|---|---|---|---|");
      for (const r of busquedas) l.push(`| ${r.keys[0]} | ${fila(r)} |`);
    } else if (total && total.impressions > 0) {
      l.push("", "Google no desglosa las búsquedas concretas con tan poco volumen (umbral de privacidad).");
    }
    return l.join("\n") + "\n";
  } catch (e) {
    return `\n## Rendimiento en Google\n\nNo se pudo consultar: ${e.message}\n`;
  }
}

// Nota corta por URL: solo lo que se sale de lo normal.
function notaFila(r) {
  const n = [];
  if (r.canonicaGoogle && r.canonicaNuestra && r.canonicaGoogle !== r.canonicaNuestra) n.push(`Google prefiere ${r.canonicaGoogle}`);
  if (r.descarga && r.descarga !== "SUCCESSFUL" && r.descarga !== "PAGE_FETCH_STATE_UNSPECIFIED") n.push(`descarga: ${r.descarga}`);
  if (r.robots === "DISALLOWED") n.push("robots.txt");
  if (!r.enSitemap && !r.enlazadaDesde && r.veredicto !== "PASS") n.push("ni sitemap ni enlaces vistos");
  return n.join("; ");
}

async function main() {
  const auth = new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/webmasters.readonly"] });
  const token = (await (await auth.getClient()).getAccessToken()).token;
  const cabecera = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

  const sites = await (await fetchConTiempo("https://www.googleapis.com/webmasters/v3/sites", { headers: cabecera }, TIEMPO.lote)).json();
  const sitio = sites.siteEntry?.[0]?.siteUrl;
  if (!sitio) throw new Error("la cuenta de servicio no ve ninguna propiedad en Search Console");

  const lineas = [];

  // Estado del sitemap tal como lo ve Google.
  try {
    const resp = await fetchConTiempo(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(sitio)}/sitemaps`, { headers: cabecera }, TIEMPO.lote);
    const { sitemap = [] } = await resp.json();
    if (!sitemap.length) {
      lineas.push("  - ⚠️ Sitemap: Google no tiene ningún sitemap enviado para esta propiedad. Envíalo en Search Console → Sitemaps.");
    } else {
      for (const s of sitemap) {
        const enviadas = (s.contents || []).reduce((n, c) => n + Number(c.submitted || 0), 0);
        const leido = s.lastDownloaded ? s.lastDownloaded.slice(0, 10) : "nunca";
        const problemas = Number(s.errors || 0) + Number(s.warnings || 0);
        lineas.push(`  - Sitemap ${s.path}: ${enviadas} URLs, leído por última vez ${leido}${s.isPending ? " (pendiente de procesar)" : ""}${problemas ? `, ⚠️ ${s.errors || 0} errores y ${s.warnings || 0} avisos` : ""}`);
      }
    }
  } catch (e) {
    lineas.push(`  - Sitemap: no se pudo consultar (${e.message})`);
  }

  const todas = urlsDelSitemap();
  const urls = todas.slice(0, LIMITE_URLS);

  async function inspeccionar(url) {
    const resp = await fetchConTiempo("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", {
      method: "POST",
      headers: cabecera,
      body: JSON.stringify({ inspectionUrl: url, siteUrl: sitio, languageCode: "es-ES" }),
    }, TIEMPO.lote);
    const datos = await resp.json();
    if (!resp.ok) {
      const error = new Error(datos.error?.message || `HTTP ${resp.status}`);
      error.status = resp.status;
      throw error;
    }
    const r = datos.inspectionResult?.indexStatusResult || {};
    // Además del estado (2026-10-11, diagnóstico de "descubierta sin
    // indexar"): si Google llegó a bajarla y cómo (pageFetchState), qué
    // canónica eligió frente a la nuestra, y si la conoce por el sitemap o
    // por enlaces. Con eso se separa "no la rastrea" (autoridad/presupuesto)
    // de "la rastrea y no la quiere" (calidad/duplicado).
    return {
      url, veredicto: r.verdict, estado: r.coverageState, rastreo: r.lastCrawlTime,
      descarga: r.pageFetchState || null, robots: r.robotsTxtState || null, comoRastreo: r.crawledAs || null,
      canonicaGoogle: r.googleCanonical || null, canonicaNuestra: r.userCanonical || null,
      enSitemap: (r.sitemap || []).length > 0, enlazadaDesde: (r.referringUrls || []).length,
    };
  }

  // La primera sola: si la cuenta no tiene permiso para inspeccionar, se ve
  // aquí con un mensaje claro en vez de 116 errores iguales.
  const resultados = [];
  try {
    resultados.push(await inspeccionar(urls[0]));
  } catch (e) {
    if (e.status === 403) {
      lineas.push(`  - ❌ La cuenta de servicio no tiene permiso para inspeccionar URLs (${e.message}). En Search Console → Configuración → Usuarios y permisos, sube costaviva-search-console-reade@… de "Restringido" a "Completo". Este script solo pide permiso de lectura (webmasters.readonly), así que no puede cambiar nada aunque el rol lo permitiera.`);
      escribirSalida(lineas);
      return;
    }
    throw e;
  }

  const fallos = [];
  let siguiente = 1;
  async function trabajador() {
    while (siguiente < urls.length) {
      const url = urls[siguiente++];
      try {
        resultados.push(await inspeccionar(url));
      } catch (e) {
        fallos.push({ url, motivo: e.message });
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCIA }, trabajador));

  const indexadas = resultados.filter((r) => r.veredicto === "PASS");
  const noIndexadas = resultados.filter((r) => r.veredicto !== "PASS");
  const porcentaje = resultados.length ? Math.round((indexadas.length / resultados.length) * 100) : 0;

  lineas.unshift(`  - Indexadas en Google: ${indexadas.length} de ${resultados.length} URLs del sitemap (${porcentaje}%)`);

  const ruta = (u) => u.replace(/^https?:\/\/[^/]+/, "") || "/";
  // Las indexadas se listan TODAS (pedido del usuario: "no puedo ver cuáles
  // son"). Mientras sean pocas caben en el informe; si algún día son
  // muchas, a partir de MAX_INDEXADAS_LISTADAS se remite a la tabla.
  if (indexadas.length) {
    const lista = indexadas.map((r) => ruta(r.url)).sort();
    const mostradas = lista.slice(0, MAX_INDEXADAS_LISTADAS);
    lineas.push(`  - Páginas indexadas: ${mostradas.join(", ")}${lista.length > mostradas.length ? ` y ${lista.length - mostradas.length} más (lista completa en el workflow "Comprobar indexación en Google")` : ""}`);
  }

  const porEstado = {};
  for (const r of noIndexadas) porEstado[traducir(r.estado)] = (porEstado[traducir(r.estado)] || 0) + 1;
  const estadosOrdenados = Object.entries(porEstado).sort((a, b) => b[1] - a[1]);
  if (estadosOrdenados.length) {
    lineas.push("  - No indexadas, por motivo:");
    for (const [estado, n] of estadosOrdenados) lineas.push(`    - ${estado}: ${n}`);
    const listadas = noIndexadas.slice(0, MAX_NO_INDEXADAS_LISTADAS).map((r) => ruta(r.url));
    lineas.push(`  - Ejemplos sin indexar: ${listadas.join(", ")}${noIndexadas.length > listadas.length ? ` y ${noIndexadas.length - listadas.length} más` : ""}`);
  }
  // Diagnóstico (2026-10-11): rastreada o no, canónica elegida, errores.
  const rastreadas = resultados.filter((r) => r.rastreo);
  lineas.push(`  - Rastreadas alguna vez por Google: ${rastreadas.length} de ${resultados.length}. Sin rastrear nunca: ${resultados.length - rastreadas.length} (si son casi todas las no indexadas, el freno es la autoridad o el presupuesto de rastreo, no la calidad).`);
  const otraCanonica = resultados.filter((r) => r.canonicaGoogle && r.canonicaNuestra && r.canonicaGoogle !== r.canonicaNuestra);
  if (otraCanonica.length) lineas.push(`  - ⚠️ Google eligió otra canónica en ${otraCanonica.length}: ${otraCanonica.slice(0, 5).map((r) => `${ruta(r.url)} → ${r.canonicaGoogle}`).join(", ")}`);
  const malDescargadas = resultados.filter((r) => r.descarga && r.descarga !== "SUCCESSFUL" && r.descarga !== "PAGE_FETCH_STATE_UNSPECIFIED");
  if (malDescargadas.length) lineas.push(`  - ⚠️ Googlebot no pudo bajar ${malDescargadas.length}: ${malDescargadas.slice(0, 5).map((r) => `${ruta(r.url)} (${r.descarga})`).join(", ")}`);
  const bloqueadas = resultados.filter((r) => r.robots === "DISALLOWED");
  if (bloqueadas.length) lineas.push(`  - ⚠️ Bloqueadas por robots.txt: ${bloqueadas.map((r) => ruta(r.url)).join(", ")}`);
  // Por tipo de página (en vez de partir el sitemap: mismo dato, sin tocar
  // la URL ya enviada).
  const tipo = (u) => { const p = ruta(u).split("/").filter(Boolean); return p.length <= 1 ? `/${p[0] || ""}` : p[0] === "en" ? `/en/${p[1]}${p.length > 2 ? (p[2] === "region" ? "/region" : "/*") : ""}` : `/${p[0]}${p[1] === "region" ? "/region" : "/*"}`; };
  const porTipo = {};
  for (const r of resultados) { const t = (porTipo[tipo(r.url)] ||= { n: 0, idx: 0, rastr: 0 }); t.n++; if (r.veredicto === "PASS") t.idx++; if (r.rastreo) t.rastr++; }
  lineas.push(`  - Por tipo (indexadas / rastreadas / total): ${Object.entries(porTipo).sort((x, y) => y[1].n - x[1].n).map(([t, v]) => `${t} ${v.idx}/${v.rastr}/${v.n}`).join(" · ")}`);
  const conocidas = resultados.filter((r) => r.enSitemap || r.enlazadaDesde);
  lineas.push(`  - Google las conoce por el sitemap: ${resultados.filter((r) => r.enSitemap).length}; con enlaces que Google ha visto: ${resultados.filter((r) => r.enlazadaDesde).length}; por ninguna de las dos: ${resultados.length - conocidas.length}.`);
  if (fallos.length) {
    lineas.push(`  - ⚠️ ${fallos.length} URLs no se pudieron inspeccionar (primer motivo: ${fallos[0].motivo})`);
  }
  if (todas.length > urls.length) {
    lineas.push(`  - El sitemap tiene ${todas.length} URLs; solo se inspeccionan las ${urls.length} primeras (límite de cuota).`);
  }

  // Tabla completa, URL por URL, para el resumen del run: indexadas primero.
  const orden = (r) => (r.veredicto === "PASS" ? 0 : 1);
  const filas = [...resultados]
    .sort((a, b) => orden(a) - orden(b) || a.url.localeCompare(b.url))
    .map((r) => `| ${r.veredicto === "PASS" ? "✅" : "—"} | ${ruta(r.url)} | ${traducir(r.estado)} | ${r.rastreo ? r.rastreo.slice(0, 10) : "nunca"} | ${notaFila(r)} |`);
  const tabla = ["", "| | URL | Estado en Google | Último rastreo | Nota |", "|---|---|---|---|---|", ...filas, ""].join("\n");

  escribirSalida(lineas, indexadas.length, resultados.length, tabla, await rendimiento(sitio, cabecera));
}

main().catch((e) => {
  escribirSalida([`  - No se pudo consultar la indexación (${e.message || e})`]);
});
