// scripts/marketing/reels-datos/robot.mjs — robot de reels con datos reales
// (2026-12-12, Mikel: «hay que hacer de otras zonas también. Pon un robot a
// generar cosas de estas constantemente, sobre todo las ideas que vemos que
// funcionan»). Sin IA ni APIs de pago. Lo corre reels-datos-robot.yml.
//
//   node robot.mjs plan [--mercados es,nz,pt]   (la misma secuencia en los tres países: secuencia.mjs)
//   node robot.mjs preparar --mercado es|nz|pt [--candidatas z1,z2] [--fecha AAAA-MM-DD] [--zona id] [--formato id] [--gancho id] [--semilla n] [--ensayo dir] [--datos dir] [--solo-disparadores]
//       (--solo-disparadores: solo si algún disparador salta —temporal, afloramiento,
//        pluma de río, viento del finde—; si no, nada)
//       (--fecha AAAA-MM-DD [--hora HH:MM]: día (y hora) pedidos; mandan sobre lo
//        aprendido. Sin ellos, franjas.mjs elige día y hora con lo aprendido)
//       (--hasta AAAA-MM-DD: datos hasta ese día, para ensayos fuera de temporada;
//        --ignorar-disparador, solo con --ensayo: monta el vídeo con los datos
//        de hoy aunque el disparador no salte, para ver cómo queda)
//       elige formato y zona (aprendizaje.mjs), descarga los datos, escribe el
//       guion, monta el MP4 y la hoja de contactos en assets/marketing/reels/datos/
//       y deja la pieza en $RUNNER_TEMP/reel-datos-pieza.json. Con --ensayo no
//       toca el repo ni mira Issues: deja todo en esa carpeta.
//   node robot.mjs issue --pieza ruta
//       abre el Issue de borrador (etiqueta marketing) y apunta su número.
//
// NUNCA publica: el Issue lleva la pieza con soloManual y la publica a mano
// el workflow «Publicar post de Instagram» cuando Mikel dice sí.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, appendFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { elegir, azar, preferenciasGancho, bloqueadosPorRevision, empujon } from "./aprendizaje.mjs";
import { elegirFranja } from "./franjas.mjs";
import { medirVideo, revisar } from "./revision.mjs";
import { FORMATOS, formato as formatoPorId } from "./formatos/index.mjs";
import { sello, sellos } from "./formatos/textos.mjs";
import { diasEntre } from "./calendario.mjs";
import { proponerHueco, construirPieza, cuerpoIssue, tituloIssue, ocupadasDeIssues, nombreFichero, campana, momentoUtc, fechaLocal, CARPETA, ZONA_HORARIA } from "./pieza.mjs";
import { permitido, repiteFormato } from "./calendario.mjs";
import { RUTA_METRICAS, RUTA_REGISTRO, RUTA_APRENDIZAJE, leerJson } from "./metricas.mjs";
// «Qué reels funcionan» (efectos.mjs, los lunes): empujón suave al elegir.
const RUTA_EFECTOS = join(dirname(RUTA_METRICAS), "aprendizaje-reels.json");
const conEfectos = (resumen) => ({ ...(resumen || {}), efectos: leerJson(RUTA_EFECTOS, {}).prior_robot || null });
import { extraerPieza } from "../pieza-issue.mjs";
import { planComun, diaComun, MERCADOS_SECUENCIA } from "./secuencia.mjs";
import { conAvisoMusica, esDeAce, leerInformeMusica } from "../musica-ace/aviso.mjs";
import { FRESCURA, diasVentana, datosHastaDe, comprobarFrescura, lineaFechaDatos, conFechaDatos } from "../frescura-datos.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, "..", "..", "..");
const PY = process.env.PYTHON || "python3";
const REPO = process.env.GITHUB_REPOSITORY || "Mikel1972/costaviva";
const TMP = process.env.RUNNER_TEMP || tmpdir();
// Borradores que no pasaron la revisión (revision.mjs): esa combinación
// formato|zona no se vuelve a proponer en 60 días, salvo a mano.
const RUTA_REVISION = join(RAIZ, "datos-robots", "marketing", "reels-revision-fallida.json");
const GUARDAR = 6;
// Portada de los reels de video.py: a 1,5 s, con la pregunta, la cifra y el
// mapa ya en movimiento (sin portada, Instagram usa el fotograma 0).
const PORTADA_VIDEO_MS = 1500; // MP4 que se quedan en el árbol además de los de Issues abiertos

function args() {
  const a = {};
  const v = process.argv.slice(3);
  for (let i = 0; i < v.length; i++) {
    if (v[i].startsWith("--")) {
      const k = v[i].slice(2);
      a[k] = v[i + 1] && !v[i + 1].startsWith("--") ? v[++i] : true;
    }
  }
  return a;
}

function salida(clave, valor) {
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${clave}=${valor}\n`);
}

function py(script, argumentos) {
  execFileSync(PY, ["-I", join(AQUI, script), ...argumentos], { stdio: "inherit" });
}

function gh(argumentos, entrada) {
  return execFileSync("gh", argumentos, { encoding: "utf8", input: entrada, maxBuffer: 50 * 1024 * 1024 });
}

function issuesMarketingAbiertos() {
  return JSON.parse(gh(["api", `repos/${REPO}/issues?labels=marketing&state=open&per_page=100`]));
}

// Deja en el árbol los MP4 (y hojas) de Issues abiertos, los GUARDAR más nuevos
// y el que se acaba de montar (`nuevo`): su Issue aún no existe y, si ya hay
// borradores con fechas posteriores, por nombre no estaría entre los GUARDAR
// (2026-12-17: se borró el del temporal del 18/12 antes de comitearlo).
function limpiar(issues, nuevo = null, dir = join(RAIZ, CARPETA)) {
  if (!existsSync(dir)) return;
  const textos = issues.map((i) => i.body || "").join("\n");
  const mp4 = readdirSync(dir).filter((f) => f.endsWith(".mp4")).sort();
  const quedan = new Set(mp4.slice(-GUARDAR));
  for (const f of mp4) {
    const base = f.replace(/\.mp4$/, "");
    if (quedan.has(f) || f === nuevo || textos.includes(base)) continue;
    for (const x of [f, `${base}-hoja.jpg`]) if (existsSync(join(dir, x))) rmSync(join(dir, x));
    console.log(`Borrado del árbol (sigue en el historial de git): ${f}`);
  }
}

// Baja y analiza los datos de un formato en una zona; null si no hay datos.
function cifrasDe(f, zona, trabajo, a, fecha) {
  if (f.cifras) {   // formatos sin descarga (vacia): los datos ya están en el repo
    try { return { npz: null, cifras: f.cifras(zona) }; } catch (e) {
      console.log(`::warning::${f.id}/${zona.id}: ${String(e.message).split("\n")[0]}; sigo.`);
      return null;
    }
  }
  // --datos dir: usar un .npz ya descargado (pruebas en local, sin credenciales).
  const previo = typeof a.datos === "string" ? join(a.datos, `${zona.id}${f.id === "sst" ? "" : `-${f.id}`}.npz`) : null;
  const npz = previo && existsSync(previo) ? previo : join(trabajo, `${zona.id}-${f.id}.npz`);
  const cifrasRuta = join(trabajo, `${zona.id}-${f.id}-cifras.json`);
  try {
    const hasta = typeof a.hasta === "string" && /^\d{4}-\d{2}-\d{2}$/.test(a.hasta) ? ["--hasta", a.hasta] : [];
    if (npz !== previo) py(f.scripts.descargar, ["--zona", zona.id, "--salida", npz, ...(f.necesitaFecha ? ["--fecha", fecha] : hasta)]);
    py(f.scripts.analizar, ["--zona", zona.id, "--datos", npz, "--salida", cifrasRuta]);
  } catch (e) {
    console.log(`::warning::${f.id}/${zona.id}: sin datos (${String(e.message).split("\n")[0]}); sigo.`);
    return null;
  }
  return { npz, cifras: JSON.parse(readFileSync(cifrasRuta, "utf8")) };
}

// Guarda de frescura (2027-01-02, #1030): sin borrador si el día y la hora de
// publicación los datos tendrían más horas de las que aguanta su variable
// (frescura-datos.mjs). Devuelve { ok, datosHasta, ... }.
// En un ensayo (datos de fechas pasadas a propósito: --hasta) solo avisa.
function frescuraDe(f, cifras, publicacion, { ensayo = false, ahora = new Date() } = {}) {
  const datosHasta = datosHastaDe(f.id, cifras, { ahora });
  const r = comprobarFrescura({ formato: f.id, datosHasta, publicacion });
  if (!r.ok) console.log(ensayo ? `::warning::Ensayo, frescura: ${r.motivo} (en un borrador de verdad, NO saldría).` : `${f.id}: ${r.motivo}; no hay borrador con estos datos.`);
  return { ...r, ok: r.ok || Boolean(ensayo), fallo: r.ok ? null : r.motivo, datosHasta };
}

async function preparar() {
  const a = args();
  const mercado = ["nz", "pt"].includes(a.mercado) ? a.mercado : "es";
  const ensayo = typeof a.ensayo === "string" ? a.ensayo : null;
  const zonasJson = JSON.parse(readFileSync(join(AQUI, "zonas.json"), "utf8"));
  const metricas = leerJson(RUTA_METRICAS, { resumen: {} });
  metricas.resumen = conEfectos(metricas.resumen);
  const registro = leerJson(RUTA_REGISTRO, []);
  const semilla = Number.isFinite(+a.semilla) && a.semilla !== true ? +a.semilla : Math.floor(Date.now() / 3600000);
  const forzar = { zona: typeof a.zona === "string" && a.zona ? a.zona : undefined, formato: typeof a.formato === "string" && a.formato ? a.formato : undefined };
  const trabajo = ensayo || join(TMP, "reels-datos");
  mkdirSync(trabajo, { recursive: true });
  const issues = ensayo ? [] : issuesMarketingAbiertos();
  const ocupadas = ocupadasDeIssues(issues, extraerPieza);
  // Formatos con `cadaDias` (vacia, frentes, faros): la fecha de publicación
  // también respeta esos días desde la última pieza del formato en el mercado
  // (aunque se pida a mano), para que no salgan dos en la misma semana.
  // --fecha (la secuencia común de los tres países): ese día, a la hora del mercado.
  const fechaFija = typeof a.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(a.fecha) ? a.fecha : null;
  const candidatas = typeof a.candidatas === "string" ? a.candidatas.split(",").filter((z) => /^[a-z0-9-]+$/.test(z)) : null;
  const horaFija = fechaFija && typeof a.hora === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(a.hora) ? a.hora : null;
  const aprendido = leerJson(RUTA_APRENDIZAJE, {});
  // Día y hora con lo aprendido (franjas.mjs, 2026-12-17): desde el primer
  // día posible (antelación, cadaDias), la mejor franja de los 7 siguientes
  // libres; los disparadores, el primer día libre (tienen que salir antes del
  // pico), a la mejor hora. --fecha (y --hora) mandan.
  const hueco = (f, z) => {
    let desde = f.antelacionDias ?? 2;
    const hoyZ = fechaLocal(new Date(), ZONA_HORARIA[z.mercado]);
    const previa = f.cadaDias ? registro.filter((p) => p.formato === f.id && (p.mercado || "es") === z.mercado && p.fecha).map((p) => p.fecha).sort().at(-1) : null;
    if (previa) desde = Math.max(desde, diasEntre(hoyZ, previa) + f.cadaDias);
    const primero = proponerHueco({ mercado: z.mercado, ocupadas, desde }).fecha;
    // Ventana recortada a lo que aguantan los datos (frescura-datos.mjs): sin
    // eso elegía la mejor franja de 7 días y los datos caducaban (#1030).
    return elegirFranja({ formato: f.id, nombreFormato: f.nombre?.es || f.id, mercado: z.mercado, desde: primero, dias: f.disparador ? 1 : diasVentana(f.id, diasEntre(hoyZ, primero)), ocupadas, aprendido, fecha: fechaFija, hora: horaFija });
  };
  const bloqueados = bloqueadosPorRevision(leerJson(RUTA_REVISION, []).filter((x) => (x.mercado || "es") === mercado), fechaLocal(new Date(), ZONA_HORARIA[mercado]));
  const ultimaZona = registro.at(-1)?.zona ?? null;
  const hoy = typeof a.hasta === "string" ? a.hasta : fechaLocal(new Date(), ZONA_HORARIA[mercado]);
  const ignorarDisparador = Boolean(ensayo && a["ignorar-disparador"]);
  let elegido = null;
  let eleccion = { modo: "disparador", candidatos: [] };

  // 1. Disparadores (temporal, afloramiento, pluma de río, viento del finde):
  // si los datos de alguna zona lo piden, van primero. Nunca dos seguidos del
  // mismo formato; cada formato dice qué días mira (activo) y su temporada.
  if (!forzar.formato && !forzar.zona) {
    for (const f of FORMATOS.filter((x) => x.disparador)) {
      if (repiteFormato(f.id, registro, mercado)) {
        console.log(`${f.id}: el último borrador de ${mercado} ya fue de este formato; lo salto.`);
        continue;
      }
      const hallazgos = [];
      // Zonas `soloAMano` (costa-norte, 2026-12-17): nunca por disparador, solo pedidas.
      const zonasF = zonasJson.zonas.filter((z) => z.mercado === mercado && f.zonas(z) && z.id !== ultimaZona && !z.soloAMano
        && (!f.activo || f.activo(z, hoy)) && permitido(f, z, { historial: registro, hoy, mercado }));
      for (const zona of zonasF) {
        const h = hueco(f, zona);
        const publicacion = momentoUtc(h.fecha, h.hora, zona.tz || ZONA_HORARIA[zona.mercado]);
        const r = cifrasDe(f, zona, trabajo, a, h.fecha);
        if (!r) continue;
        const fr = frescuraDe(f, r.cifras, publicacion, { ensayo });
        if (!fr.ok) continue;
        const g = f.guion(r.cifras, zona, { publicacion });
        // El mismo suceso (temporal, pluma, afloramiento...) en la misma zona no se repite.
        const clave = f.clave ? f.clave(r.cifras) : r.cifras.pico?.hora?.slice(0, 10);
        const repetido = clave != null && registro.some((p) => p.formato === f.id && p.zona === zona.id && (p.clave ?? p.pico) === clave);
        const fuerza = f.fuerza ? f.fuerza(r.cifras) : r.cifras.pico.valor;
        if (g && !repetido) hallazgos.push({ f, zona, ...r, g, hueco: h, fuerza, clave, frescura: fr });
      }
      hallazgos.sort((p, q) => q.fuerza - p.fuerza);
      if (hallazgos.length) {
        const x = hallazgos[0];
        const unidad = f.unidadFuerza ?? "m";
        elegido = { ...x, c: { formato: f.id, zona: x.zona.id, valor: "—", usos: registro.filter((p) => p.zona === x.zona.id && p.formato === f.id).length } };
        eleccion.candidatos = hallazgos.map((h) => ({ zona: h.zona.id, valor: `${h.fuerza} ${unidad}` }));
        console.log(`Disparador ${f.id}: ${hallazgos.map((h) => `${h.zona.id} ${h.fuerza} ${unidad}`).join(", ")}`);
        break;
      }
    }
  }
  if (!elegido && a["solo-disparadores"]) {
    console.log("Ningún disparador (ni temporal, ni afloramiento, ni pluma, ni viento del finde): hoy no hay borrador.");
    salida("generada", "false");
    return;
  }

  // 2. Lo normal: el aprendizaje elige formato y zona.
  if (!elegido) {
    eleccion = elegir({ formatos: FORMATOS, zonas: zonasJson.zonas, mercado, resumen: metricas.resumen, historial: registro, aleatorio: azar(semilla), forzar, hoy, bloqueados });
    // Secuencia común: solo las zonas que eligió el plan, en su orden.
    if (candidatas) eleccion = { ...eleccion, modo: "secuencia", candidatos: candidatas.map((z) => eleccion.candidatos.find((c) => c.zona === z)).filter(Boolean) };
    console.log(`Elección (${eleccion.modo}, tirada ${eleccion.tirada ?? "-"}): ${eleccion.candidatos.slice(0, 5).map((c) => `${c.formato}/${c.zona}=${c.valor}`).join(", ")}`);
    if (!eleccion.candidatos.length) throw new Error("no hay ningún formato ni zona posible");
    for (const c of eleccion.candidatos.slice(0, 3)) {
      const f = formatoPorId(c.formato);
      const zona = zonasJson.zonas.find((z) => z.id === c.zona);
      const h = hueco(f, zona);
      const r = cifrasDe(f, zona, trabajo, a, h.fecha);
      if (!r) continue;
      const fr = frescuraDe(f, r.cifras, momentoUtc(h.fecha, h.hora, zona.tz || ZONA_HORARIA[zona.mercado]), { ensayo });
      if (!fr.ok) continue;
      const ultimo = [...registro].reverse().find((p) => p.zona === c.zona && p.formato === c.formato)?.gancho ?? null;
      const g = f.guion(r.cifras, zona, {
        preferencias: preferenciasGancho(metricas.resumen, f.id), ultimo,
        forzado: typeof a.gancho === "string" ? a.gancho : null,
        publicacion: momentoUtc(h.fecha, h.hora, zona.tz || ZONA_HORARIA[zona.mercado]),
        ignorarDisparador,
      });
      if (!g) {
        console.log(`${c.formato}/${c.zona}: los datos no dan para un gancho honesto; pruebo la siguiente.`);
        continue;
      }
      elegido = { c, f, zona, ...r, g, hueco: h, frescura: fr };
      break;
    }
  }
  if (!elegido && ensayo) {
    // En un ensayo (PR o a mano), que los datos de hoy no den para un reel es un resultado, no un fallo.
    console.log("::warning::Ensayo: ninguna de las zonas candidatas dio un reel honesto con los datos de hoy.");
    salida("generada", "false");
    return;
  }
  if (!elegido) throw new Error("ninguna de las zonas candidatas dio un reel honesto");
  const { c, f, zona, npz, cifras, g } = elegido;
  const { fecha, hora, motivo: motivoHora } = elegido.hueco;
  const nombre = nombreFichero({ fecha, formato: f.id, zona: zona.id });
  const camp = campana({ fecha, formato: f.id, zona: zona.id });
  const pieza = construirPieza({
    fecha, hora, mercado: zona.mercado, formato: f.id, zona: zona.id, gancho: g.gancho, clip: f.clip, portadaMs: g.portadaMs ?? cifras?.portadaMs ?? (f.renderizar ? null : PORTADA_VIDEO_MS),
    captionInstagram: f.pie(g, zona, cifras, { campana: camp, red: "instagram" }),
    captionFacebook: f.pie(g, zona, cifras, { campana: camp, red: "facebook" }),
  });
  // Fecha de los datos en la PIEZA (publicar-pieza.mjs vuelve a mirarla al
  // publicar) y en el texto, siempre.
  const regla = FRESCURA[f.id] || {};
  const { datosHasta } = elegido.frescura || {};
  if (datosHasta) {
    Object.assign(pieza, { datosHasta, datosTipo: regla.tipo, datosMaxHoras: regla.maxHoras });
    const linea = lineaFechaDatos({ tipo: regla.tipo, datosHasta, idioma: g.idioma || zona.idioma || "es" });
    pieza.captionInstagram = conFechaDatos(pieza.captionInstagram, linea);
    pieza.captionFacebook = conFechaDatos(pieza.captionFacebook, linea);
  }
  const destino = ensayo || join(RAIZ, CARPETA);
  mkdirSync(destino, { recursive: true });
  const guionRuta = join(trabajo, `${zona.id}-${f.id}-guion.json`);
  if (g.selloTramos) g.sellos ??= sellos(g.selloTramos, g.idioma);
  g.sello ??= sello(f.id, g.idioma);
  writeFileSync(guionRuta, JSON.stringify(g, null, 1));
  // Música (2026-12-23): pista propia de ACE-Step por reel; musica.py deja
  // aquí de dónde salió. Un ensayo apunta sus pistas aparte: no gasta semillas.
  const informeMusica = join(trabajo, "musica.json");
  rmSync(informeMusica, { force: true });
  process.env.MUSICA_INFORME = informeMusica;
  if (ensayo) process.env.MUSICA_REGISTRO = join(trabajo, "musica-usada-ensayo.json");
  if (f.renderizar) f.renderizar({ guion: g, salida: join(destino, `${nombre}.mp4`), hoja: join(destino, `${nombre}-hoja.jpg`), semilla: semilla % 16 });
  else py(f.scripts.render, ["--datos", npz, "--guion", guionRuta, "--salida", join(destino, `${nombre}.mp4`),
    "--hoja", join(destino, `${nombre}-hoja.jpg`), "--semilla", String(semilla % 16)]);
  const musica = leerInformeMusica(informeMusica);
  console.log(`Música: ${esDeAce(musica) ? `ACE-Step (semilla ${musica.semilla}, ánimo ${musica.animo})` : `sintetizada (${musica.motivo || "respaldo"})`}.`);
  if (esDeAce(musica)) {
    const idioma = g.idioma || zona.idioma || "es";
    pieza.captionInstagram = conAvisoMusica(pieza.captionInstagram, idioma);
    pieza.captionFacebook = conAvisoMusica(pieza.captionFacebook, idioma);
  }

  // Revisión con lo aprendido (revision.mjs): gancho en el fotograma 0,
  // primer fotograma con fondo, cierre ≤ 2 s, portada y, en «Vacía el mar»,
  // nada de más de 3 s metidos en el cañón viendo solo azul.
  const mp4 = join(destino, `${nombre}.mp4`);
  const medida = medirVideo(mp4);
  const problemas = revisar({ pieza, formato: f.id, m: medida });
  if (problemas.length) {
    for (const x of problemas) console.log(`${ensayo ? "::warning::" : "::error::"}Revisión: ${x}`);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Revisión del reel ${f.id}/${zona.id}: ${ensayo ? "avisos (ensayo)" : "NO sale"}\n\n${problemas.map((x) => `- ${x}`).join("\n")}\n`);
    if (!ensayo) {
      // El vídeo no se comitea ni se abre Issue; la combinación queda fuera 60 días.
      for (const x of [mp4, join(destino, `${nombre}-hoja.jpg`)]) rmSync(x, { force: true });
      const fallidas = leerJson(RUTA_REVISION, []);
      fallidas.push({ formato: f.id, zona: zona.id, mercado: zona.mercado, fecha: fechaLocal(new Date(), ZONA_HORARIA[zona.mercado]), problemas });
      mkdirSync(dirname(RUTA_REVISION), { recursive: true });
      writeFileSync(RUTA_REVISION, JSON.stringify(fallidas.slice(-50), null, 1) + "\n");
      salida("generada", "false");
      salida("revision", "fallida");
      return;
    }
  } else console.log(`Revisión: OK (gancho en el fotograma 0, cierre ${medida.colaS} s, portada ${pieza.portadaMs ?? pieza.portadaUrl}).`);

  const porque = [
    motivoHora,
    `Elección: **${eleccion.modo}** (${{ explotar: "lo que mejor puntúa", explorar: "probar lo menos probado", disparador: "sus datos lo piden (disparador)", "a mano": "pedida a mano" }[eleccion.modo] || ""}); formato \`${f.id}\`, zona \`${zona.id}\` (valor ${c.valor}, ${c.usos} borradores antes).`,
    `Gancho: \`${g.gancho}\` (umbral superado con datos reales). Otras candidatas: ${eleccion.candidatos.slice(1, 4).map((x) => `${x.zona} (${x.valor})`).join(", ") || "ninguna"}.`,
    ...(f.porque ? f.porque(g, cifras) : []),
    `Frescura: ${elegido.frescura?.motivo || "—"}.`,
    `Formatos vetados por el aprendizaje: ${(metricas.resumen?.vetados || []).join(", ") || "ninguno"}.`,
    `Empujón de «qué reels funcionan» (efectos.mjs): ${metricas.resumen?.efectos ? `${empujon(metricas.resumen.efectos, f.id, zona.id, forzar)} (formato y zona; como mucho ±0,5)` : "sin datos aún"}.`,
  ];
  const rutaPieza = join(TMP, "reel-datos-pieza.json");
  writeFileSync(rutaPieza, JSON.stringify({ pieza, porque, motivoHora }, null, 1));
  if (ensayo) {
    const fallos = [...problemas, ...(elegido.frescura?.fallo ? [`frescura: ${elegido.frescura.fallo}`] : [])];
    const avisos = fallos.length ? `\n\n## Revisión (en un borrador de verdad, NO saldría)\n\n${fallos.map((x) => `- ${x}`).join("\n")}\n` : "";
    writeFileSync(join(ensayo, "issue.md"), `# ${tituloIssue(pieza)}\n\n${cuerpoIssue(pieza, porque, { motivoHora })}\n${avisos}`);
  } else {
    registro.push({ campana: pieza.campana, formato: f.id, zona: zona.id, idioma: zona.idioma, mercado: zona.mercado, gancho: g.gancho, fecha, hora,
      duracionS: medida.duracionS,
      ...(cifras.pico?.hora ? { pico: cifras.pico.hora.slice(0, 10) } : {}), ...(elegido.clave != null ? { clave: elegido.clave } : {}), fichero: `${CARPETA}/${nombre}.mp4`, issue: null, creadoEn: pieza.creadoEn, modo: eleccion.modo });
    mkdirSync(dirname(RUTA_REGISTRO), { recursive: true });
    writeFileSync(RUTA_REGISTRO, JSON.stringify(registro, null, 1) + "\n");
    limpiar(issues, `${nombre}.mp4`);
  }
  console.log(`Pieza: ${tituloIssue(pieza)}\n${pieza.publicUrl}`);
  salida("generada", "true");
  salida("mp4", `${CARPETA}/${nombre}.mp4`);
  salida("pieza", rutaPieza);
}

function abrirIssue() {
  const a = args();
  const { pieza, porque, motivoHora } = JSON.parse(readFileSync(a.pieza, "utf8"));
  const cuerpo = JSON.stringify({ title: tituloIssue(pieza), body: cuerpoIssue(pieza, porque, { motivoHora }), labels: ["marketing"] });
  const r = JSON.parse(gh(["api", "-X", "POST", `repos/${REPO}/issues`, "--input", "-"], cuerpo));
  console.log(`Issue #${r.number}: ${r.html_url}`);
  const registro = leerJson(RUTA_REGISTRO, []);
  const p = registro.find((x) => x.campana === pieza.campana);
  if (p) p.issue = r.number;
  writeFileSync(RUTA_REGISTRO, JSON.stringify(registro, null, 1) + "\n");
  salida("issue", String(r.number));
}

// La misma secuencia en los tres países (2026-12-13, Mikel): decide el
// formato y, para cada mercado, sus zonas candidatas y el día común. Sale en
// GITHUB_OUTPUT como `matriz` (una entrada por mercado) para el workflow.
function plan() {
  const a = args();
  const mercados = typeof a.mercados === "string" ? a.mercados.split(",").filter((m) => MERCADOS_SECUENCIA.includes(m)) : MERCADOS_SECUENCIA;
  const zonasJson = JSON.parse(readFileSync(join(AQUI, "zonas.json"), "utf8"));
  const metricas = leerJson(RUTA_METRICAS, { resumen: {} });
  metricas.resumen = conEfectos(metricas.resumen);
  const registro = leerJson(RUTA_REGISTRO, []);
  const semilla = Number.isFinite(+a.semilla) && a.semilla !== true ? +a.semilla : Math.floor(Date.now() / 3600000);
  const hoyDe = (m) => fechaLocal(new Date(), ZONA_HORARIA[m]);
  const aprendido = leerJson(RUTA_APRENDIZAJE, {});
  const bloqueados = bloqueadosPorRevision(leerJson(RUTA_REVISION, []), hoyDe("es"));
  const p = planComun({ formatos: FORMATOS, zonas: zonasJson.zonas, resumen: metricas.resumen, historial: registro, aleatorio: azar(semilla), hoyDe, mercados, bloqueados });
  console.log(`Formato del día: ${p.formato ?? "ninguno"} (${p.modo})`);
  for (const s of p.saltados) console.log(`  ${s.mercado}: se salta (${s.motivo})`);
  if (!p.piezas.length) { salida("matriz", JSON.stringify({ include: [] })); salida("hay", "false"); return; }
  const f = formatoPorId(p.formato);
  const ocupadas = ocupadasDeIssues(issuesMarketingAbiertos(), extraerPieza);
  const desdeDe = (m) => {
    let desde = f.antelacionDias ?? 2;
    const previa = f.cadaDias ? registro.filter((x) => x.formato === f.id && (x.mercado || "es") === m && x.fecha).map((x) => x.fecha).sort().at(-1) : null;
    if (previa) desde = Math.max(desde, diasEntre(hoyDe(m), previa) + f.cadaDias);
    return proponerHueco({ mercado: m, ocupadas, desde }).fecha;
  };
  // El día común: la mejor franja aprendida para el formato en el mercado guía (franjas.mjs).
  const dia = diaComun({ formato: f.id, nombreFormato: f.nombre?.es || f.id, mercados: p.piezas.map((x) => x.mercado), desdeDe, ocupadas, aprendido, dias: diasVentana(f.id, f.antelacionDias ?? 2) });
  const fecha = dia.fecha;
  console.log(`  ${dia.motivo}`);
  const include = p.piezas.map((x) => ({ mercado: x.mercado, formato: p.formato, candidatas: x.candidatas.join(","), fecha }));
  for (const x of include) console.log(`  ${x.mercado}: ${x.formato} en ${x.candidatas} el ${x.fecha} (cada mercado, su mejor hora ese día)`);
  salida("matriz", JSON.stringify({ include }));
  salida("hay", "true");
}

const orden = process.argv[2];
if (orden === "plan") plan();
else if (orden === "preparar") await preparar();
else if (orden === "issue") abrirIssue();
else {
  console.error("uso: node robot.mjs preparar|issue …");
  process.exit(2);
}
