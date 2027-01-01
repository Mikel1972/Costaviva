// scripts/robots/mapa-logica.mjs — lógica pura del mapa de robots
// (2027-01-01, Mikel: «¿organizar jerárquicamente esos robots? ¿Y las
// interdependencias?»). Sin red ni IA: recibe el texto de los ficheros por
// un adaptador `repo = { leer(ruta) → texto|null, existe(ruta) → bool,
// buscar(nombre) → [rutas] }` y devuelve nodos y aristas. La usan
// scripts/robots/mapa.mjs y scripts/vigia/robots.mjs (causa raíz); la
// prueba test/mapa-robots.test.js.
//
// Qué se mira de cada workflow de .github/workflows/:
//  - nombre y `cron`;
//  - ESCRIBE: lo que sube con `git add` (con las variables `F=…`, `env:` y
//    `for f in …` resueltas) y lo que escriben los scripts que llama
//    (`node scripts/…`, `python scripts/…`, `bash …`, siguiendo sus
//    imports): rutas del repo en la misma línea que writeFileSync,
//    appendFileSync, mkdirSync, open(…, "w"), json.dump…;
//  - LEE: el resto de rutas del repo de esos scripts y del YAML (también
//    los `paths:` de los disparadores), los módulos propios que importan,
//    las Functions propias que llama por URL (costaviva.org/<x> →
//    functions/<x>.js) y los ficheros públicos del Storage de Supabase.
// Productor → consumidor cuando lo que uno lee lo escribe otro (misma ruta
// o una dentro de la otra). Lo que no se ve así (tablas de Supabase) va a
// mano en scripts/robots/dependencias-extra.json, cada uno con su motivo.

import { posix } from "node:path";

// Carpetas del repo cuyas rutas cuentan. Un fichero suelto de la raíz
// cuenta si existe (SEO_ESTADO.md, CALIBRACION.jsonl, PRECIOS.md…).
export const RAICES = ["datos-robots", "datos", "aprendizaje", "assets", "functions", "kpis", "scripts", "supabase", "i18n", "rutinas", "en", "pt", "us", "vacia-el-mar", "test", ".github"];
const CODIGO = /\.(mjs|cjs|js|py|sh)$/;

const ESCRIBE_RE = /\b(writeFileSync|writeFile|appendFileSync|appendFile|createWriteStream|mkdirSync|mkdir|renameSync|rmSync|unlinkSync|write_text|write_bytes|to_csv|to_json|to_netcdf|savez|savez_compressed|makedirs|escribir\w*|guardar\w*|volcar\w*|grabar\w*)\s*\(|json\.dump\s*\(|\bopen\s*\([^)]*,\s*(?:mode\s*=\s*)?["'][wax]b?\+?["']|\.save\s*\(/;
const NO_ES_ESCRITURA = /\b(readFileSync|readFile|existsSync|readdirSync|statSync|json\.load|read_text|read_csv)\s*\(/;

// ---------- utilidades de rutas ----------
export function normalizar(ruta) {
  let r = String(ruta || "").trim().replace(/\\/g, "/");
  if (!r || /^[a-z]+:\/\//i.test(r) || r.includes("$") || r.includes("*") || r.includes("{")) return null;
  r = posix.normalize(r).replace(/^\.\/+/, "").replace(/\/+$/, "");
  if (!r || r === "." || r.startsWith("..") || r.startsWith("/")) return null;
  return r;
}

// ¿Es una ruta del repo que merece entrar en el mapa?
export function esRutaRepo(ruta, repo) {
  const r = normalizar(ruta);
  if (!r) return false;
  const primero = r.split("/")[0];
  if (r.includes("/")) return RAICES.includes(primero) && r.split("/")[1] !== "";
  return /\.(md|json|jsonl|xml|txt|csv)$/.test(r) && !!repo?.existe?.(r);
}

// Dos rutas casan si son la misma o una está dentro de la otra. Una raíz
// sola («datos», «assets») no casa con nada: sería casarlo todo.
export function casan(a, b) {
  if (!a || !b) return false;
  if (a.startsWith("tabla:") || b.startsWith("tabla:") || a.startsWith("storage:") || b.startsWith("storage:")) {
    return a === b || a.startsWith(b + "/") || b.startsWith(a + "/");
  }
  const profundo = (r) => r.includes("/") || /\.[a-z0-9]+$/i.test(r);
  if (!profundo(a) || !profundo(b)) return false;
  return a === b || a.startsWith(b + "/") || b.startsWith(a + "/");
}

// Una lectura de carpeta entera casa con lo que se escriba dentro solo si
// es una carpeta de datos concreta (datos-robots/marketing, datos/nz…), no
// una de código ni una genérica (functions/_lib, assets/datos).
export function lecturaUtil(r) {
  if (r.startsWith("storage:")) return r.includes("/"); // el bucket entero no
  if (/\.[a-z0-9]+$/i.test(r) || r.startsWith("tabla:")) return true;
  const p = r.split("/");
  if (["datos-robots", "datos", "aprendizaje", "kpis"].includes(p[0])) return p.length >= 2;
  return p.length >= 3 && !["functions", "scripts", "test", ".github"].includes(p[0]);
}

// ---------- YAML del workflow ----------
export function nombreDeYaml(texto) {
  const m = String(texto).match(/^name:\s*["']?(.+?)["']?\s*$/m);
  return m ? m[1] : null;
}

export function cronsDe(texto) {
  return [...String(texto).matchAll(/^\s*-\s*cron:\s*["']([^"']+)["']/gm)].map((m) => m[1].trim());
}

// Disparadores del bloque `on:` (nombres de primer nivel) y los workflows
// de los que depende por `workflow_run`.
export function disparadoresDe(texto) {
  const t = String(texto);
  const m = t.match(/^on:[ \t]*(.*)$/m);
  if (!m) return { eventos: [], trasWorkflows: [] };
  let eventos = [];
  if (m[1].trim()) eventos = m[1].replace(/[[\]{}]/g, " ").split(/[\s,]+/).filter(Boolean);
  else {
    const bloque = t.slice(m.index + m[0].length).split("\n");
    for (const l of bloque) {
      if (/^\S/.test(l)) break;
      const e = l.match(/^ {2}([a-z_]+):/);
      if (e) eventos.push(e[1]);
    }
  }
  const trasWorkflows = [];
  const wr = t.match(/workflow_run:\s*\n\s+workflows:\s*\[([^\]]*)\]/);
  if (wr) for (const x of wr[1].split(",")) trasWorkflows.push(x.trim().replace(/^["']|["']$/g, ""));
  return { eventos, trasWorkflows };
}

// CI: sin cron, corre con push o PR y no sube nada (tests.yml,
// navegador.yml…). No es un robot y lee medio repo: no recibe dependencias.
export function esCi(eventos, escribe = []) {
  return !eventos.includes("schedule") && !escribe.length && eventos.some((e) => e === "push" || e === "pull_request" || e === "pull_request_target");
}

function sinComentarios(texto) {
  return String(texto).split("\n").filter((l) => !/^\s*#/.test(l)).join("\n");
}

// Variables de shell (`F=ruta`), de `env:` (`F: ruta`) y de bucles
// (`for f in a b; do`). Cada nombre puede tener varios valores.
export function variablesDeYaml(texto) {
  const vars = new Map();
  const poner = (n, v) => { if (!vars.has(n)) vars.set(n, []); for (const x of v) if (x && !vars.get(n).includes(x)) vars.get(n).push(x); };
  const limpiar = (v) => v.trim().replace(/^["']|["']$/g, "");
  for (const m of texto.matchAll(/(?:^|[\s;(])([A-Za-z_][A-Za-z0-9_]*)=("[^"\n]*"|'[^'\n]*'|[^\s;)]+)/gm)) {
    if (m[2].startsWith("$(") || m[2].startsWith("`")) continue;
    poner(m[1], limpiar(m[2]).split(/\s+/));
  }
  for (const m of texto.matchAll(/^\s+([A-Z_][A-Z0-9_]*):\s*(["']?)([^"'\n#]+)\2\s*$/gm)) {
    if (!m[3].includes("${{")) poner(m[1], [m[3].trim()]);
  }
  for (const m of texto.matchAll(/\bfor\s+([A-Za-z_]\w*)\s+in\s+([^;\n]+?)\s*;\s*do/g)) poner(m[1], m[2].trim().split(/\s+/).map(limpiar));
  return vars;
}

// Sustituye $X y ${X}; si X tiene varios valores, devuelve varias líneas.
export function expandir(texto, vars, profundidad = 0) {
  const m = String(texto).match(/\$\{?([A-Za-z_][A-Za-z0-9_]*)\}?/);
  if (!m || profundidad > 6) return [texto];
  const valores = vars.get(m[1]);
  if (!valores || !valores.length) return [texto];
  const out = [];
  for (const v of valores) out.push(...expandir(texto.replace(m[0], v), vars, profundidad + 1));
  return out;
}

export function gitAddDeYaml(texto, vars = variablesDeYaml(texto)) {
  const rutas = new Set();
  for (const m of sinComentarios(texto).matchAll(/\bgit\s+add\s+([^;&|)\n]+)/g)) {
    for (const linea of expandir(m[1], vars)) {
      for (let tok of linea.split(/\s+/)) {
        tok = tok.replace(/^["']|["']$/g, "");
        if (!tok || tok.startsWith("-") || ["then", "fi", "done", "else", "do"].includes(tok)) continue;
        const r = normalizar(tok);
        if (r) rutas.add(r);
      }
    }
  }
  return rutas;
}

// Scripts que lanza el workflow (sin los `node --test`).
export function scriptsDeYaml(texto, vars = variablesDeYaml(texto)) {
  const s = new Set();
  for (const m of sinComentarios(texto).matchAll(/\b(node|python3?|bash|sh)\s+((?:-[A-Za-z-]+(?:=\S+)?\s+)*)(["']?)([\w./$-]+\.(?:mjs|cjs|js|py|sh))\3/g)) {
    if (/--test\b/.test(m[2])) continue;
    for (const r of expandir(m[4], vars)) { const n = normalizar(r); if (n) s.add(n); }
  }
  return [...s];
}

// ---------- rutas dentro de un script ----------
const LITERAL = /(["'`])((?:\\.|(?!\1)[^\\\n])*)\1/g;

function literales(txt) { return [...String(txt).matchAll(LITERAL)].map((m) => m[2]); }

// Evalúa, de forma aproximada, la expresión que da una ruta: literales,
// join/resolve(RAIZ, "a", "b"), new URL("../x", import.meta.url), plantillas
// `${DIR}/x.json` y variables ya conocidas.
function evaluar(expr, vars, dirScript) {
  const e = String(expr).trim();
  let m = e.match(/^new\s+URL\(\s*(["'`])([^"'`]+)\1\s*,\s*import\.meta\.url\s*\)/);
  if (m) return posix.join(dirScript, m[2]);
  m = e.match(/^(?:path\.|posix\.|os\.path\.)?(?:join|resolve)\s*\(([\s\S]*)\)\s*;?$/);
  if (m) {
    const partes = [];
    let base = null;
    for (const arg of m[1].split(",").map((x) => x.trim()).filter(Boolean)) {
      const lit = arg.match(/^(["'`])([^"'`$]*)\1$/);
      if (lit) { partes.push(lit[2]); continue; }
      if (vars.has(arg)) { if (!partes.length) base = vars.get(arg); else partes.push(vars.get(arg)); continue; }
      if (/^(__dirname|import\.meta\.dirname|AQUI|DIR|HERE|dirname\(fileURLToPath\(import\.meta\.url\)\))$/.test(arg) && !partes.length) { base = dirScript; continue; }
      if (/^(RAIZ|ROOT|REPO|BASE|process\.cwd\(\))$/i.test(arg) && !partes.length) { base = ""; continue; }
      if (!partes.length && base === null) { base = ""; continue; }
      return null;
    }
    const unida = partes.join("/");
    if (base === null) base = unida.startsWith("..") ? dirScript : "";
    return posix.join(base || ".", unida);
  }
  m = e.match(/^(?:f|r)?(["'`])([^"'`]*)\1$/);
  if (m) {
    let t = m[2];
    t = t.replace(/\$\{([A-Za-z_]\w*)\}|\{([A-Za-z_]\w*)\}/g, (x, a, b) => (vars.has(a || b) ? vars.get(a || b) : x));
    if (/[$]?\{[^}]*\}/.test(t)) {
      t = t.replace(/[$]?\{[^}]*\}.*$/, "");
      if (!t.endsWith("/")) t = posix.dirname(t) + "/";
      if (t === "./") return null;
    }
    if (!t) return null;
    return t.startsWith("./") || t.startsWith("../") ? posix.join(dirScript, t) : t;
  }
  m = e.match(/^([A-Za-z_]\w*)\s*\/\s*(["'])([^"']+)\2$/); // Path de Python: BASE / "x"
  if (m && vars.has(m[1])) return posix.join(vars.get(m[1]), m[3]);
  if (vars.has(e)) return vars.get(e);
  return null;
}

// Devuelve { escribe:Set, lee:Set, imports:[rutas de código] } de un script.
export function analizarScript(ruta, texto, repo) {
  const dirScript = posix.dirname(ruta);
  const escribe = new Set(), lee = new Set(), imports = new Set();
  const vars = new Map(); // nombre → ruta del repo
  const lineas = String(texto).split("\n");
  // 1. Constantes que son rutas (const X = …, X = … en Python).
  for (const l of lineas) {
    const m = l.match(/^\s*(?:export\s+)?(?:const|let|var)?\s*([A-Za-z_]\w*)\s*=\s*(.+?)\s*;?\s*(?:\/\/.*)?$/);
    if (!m || /^(if|for|while|return)$/.test(m[1])) continue;
    const v = evaluar(m[2], vars, dirScript);
    const n = v && normalizar(v);
    if (n !== null && n !== undefined && (n === "" || esRutaRepo(n, repo) || /^(RAIZ|ROOT|REPO|BASE)$/i.test(m[1]))) vars.set(m[1], n);
    else if (v === "." || (v && posix.normalize(v) === ".")) vars.set(m[1], "");
  }
  // 2. Recorrer cada línea: rutas literales, expresiones join/URL y usos
  // de las constantes. Escritura si la línea escribe.
  const apuntar = (r, esEscritura) => {
    const n = normalizar(r);
    if (!n || !esRutaRepo(n, repo)) return;
    (esEscritura ? escribe : lee).add(n);
  };
  for (const l of lineas) {
    if (/^\s*(\/\/|#|\*)/.test(l)) continue;
    const esEscritura = ESCRIBE_RE.test(l) && !(NO_ES_ESCRITURA.test(l) && !/writeFileSync|appendFileSync|json\.dump/.test(l));
    // imports
    for (const m of l.matchAll(/(?:\bfrom\s+|\bimport\s*\(\s*|\brequire\s*\(\s*|^\s*import\s+)(["'])(\.{1,2}\/[^"']+)\1/g)) {
      const r = normalizar(posix.join(dirScript, m[2]));
      if (r) { imports.add(r); lee.add(r); }
    }
    for (const m of l.matchAll(/new\s+URL\(\s*(["'`])([^"'`]+)\1\s*,\s*import\.meta\.url\s*\)/g)) apuntar(posix.join(dirScript, m[2]), esEscritura);
    for (const m of l.matchAll(/(?:path\.|posix\.|os\.path\.)?\b(?:join|resolve)\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g)) {
      const v = evaluar(`join(${m[1]})`, vars, dirScript);
      if (v) apuntar(v, esEscritura);
    }
    for (const lit of literales(l)) {
      if (lit.includes("${")) { const v = evaluar("`" + lit + "`", vars, dirScript); if (v) apuntar(v, esEscritura); continue; }
      if (/^\.{1,2}\//.test(lit)) { if (!/\bfrom\b|import|require/.test(l)) apuntar(posix.join(dirScript, lit), esEscritura); continue; }
      apuntar(lit, esEscritura);
    }
    for (const [nombre, r] of vars) {
      if (!r) continue;
      if (new RegExp(`(^|[^\\w.$])${nombre}([^\\w]|$)`).test(l) && !new RegExp(`^\\s*(?:export\\s+)?(?:const|let|var)?\\s*${nombre}\\s*=`).test(l)) apuntar(r, esEscritura);
    }
  }
  // Scripts que lanza (spawn/execFileSync("node", ["scripts/x.mjs"])).
  for (const r of lee) if (CODIGO.test(r) && repo?.existe?.(r)) imports.add(r);
  // Lo que escribe no es también «leído» por la misma línea de declaración.
  return { escribe, lee, imports: [...imports] };
}

// URLs de la propia web → Function; Storage público → recurso «storage:».
export function urlsLeidas(texto, repo) {
  const out = new Set();
  for (const m of String(texto).matchAll(/(?:https:\/\/(?:www\.)?costaviva\.org|\$\{?(?:APP_URL|BASE_URL|SITE|SITIO|URL_BASE)\}?)\/([a-z0-9][a-z0-9_-]*(?:\/[a-z0-9_-]+)*)/gi)) {
    const partes = m[1].split("/");
    for (let i = partes.length; i >= 1; i--) {
      const f = `functions/${partes.slice(0, i).join("/")}.js`;
      if (repo?.existe?.(f)) { out.add(f); break; }
    }
  }
  for (const m of String(texto).matchAll(/storage\/v1\/object\/public\/([a-z0-9_-]+)\/([A-Za-z0-9_./-]*)/g)) {
    const r = m[2].replace(/\/+$/, "").split("/").filter((x) => x && !x.includes("$")).join("/");
    out.add(`storage:${m[1]}${r ? "/" + r : ""}`);
  }
  return out;
}

// ---------- un workflow entero ----------
export function analizarWorkflow(fichero, texto, repo, { maxScripts = 60 } = {}) {
  const yaml = sinComentarios(texto);
  const vars = variablesDeYaml(yaml);
  const escribe = new Set(gitAddDeYaml(yaml, vars));
  const lee = new Set();
  // Rutas del YAML que no sube: las lee (incluidos los `paths:` de push).
  for (const lit of [...yaml.matchAll(/(?:^|[\s"'=:(\[,])((?:[\w.-]+\/)+[\w.*-]+|[A-Z][A-Z_]+\.(?:md|jsonl|json))(?=$|[\s"'),;\]])/gm)].map((m) => m[1])) {
    for (const e of expandir(lit, vars)) {
      const n = normalizar(e);
      if (n && esRutaRepo(n, repo) && ![...escribe].some((w) => casan(w, n))) lee.add(n);
    }
  }
  // Subidas al Storage con prefijo (`subir-storage.mjs /tmp/x prevision`).
  // Sin prefijo no se sabe qué carpeta es: va a mano si hace falta.
  for (const m of yaml.matchAll(/subir-storage\.mjs\s+\S+\s+([a-z0-9][\w./-]*)/g)) escribe.add(`storage:fuentes-gratuitas/${m[1].replace(/\/+$/, "")}`);
  const urlsYaml = urlsLeidas(yaml, repo);
  const urlsScripts = new Set();
  for (const u of urlsYaml) lee.add(u);
  // Scripts, siguiendo imports.
  const pendientes = scriptsDeYaml(yaml, vars).map((s) => {
    if (repo.existe(s)) return s;
    const cand = (repo.buscar?.(posix.basename(s)) || []).filter((x) => x.startsWith("scripts/") || x.startsWith(".github/"));
    return cand.length === 1 ? cand[0] : null;
  }).filter(Boolean);
  const scripts = [...new Set(pendientes)];
  const vistos = new Set();
  while (pendientes.length && vistos.size < maxScripts) {
    const s = pendientes.shift();
    if (vistos.has(s)) continue;
    vistos.add(s);
    lee.add(s);
    const t = repo.leer(s);
    if (t == null) continue;
    const a = analizarScript(s, t, repo);
    for (const w of a.escribe) escribe.add(w);
    for (const r of a.lee) lee.add(r);
    for (const u of urlsLeidas(t, repo)) { lee.add(u); urlsScripts.add(u); }
    // Se siguen los scripts propios; de functions/ solo se mira un nivel
    // (abajo): sus imports arrastrarían medio repo a cada robot.
    for (const i of a.imports) if (!vistos.has(i) && CODIGO.test(i) && !i.startsWith("functions/")) pendientes.push(i);
  }
  // Functions: de una llamada por URL (el robot la ejecuta de verdad) se
  // mira un nivel: lo que importa o lee directamente. De un módulo de
  // functions/_lib/ importado por un script, solo sus ficheros de datos
  // (*-datos.js, *.json). Un endpoint importado (p. ej. functions/prevision.js
  // para sacar la lista de spots) no arrastra nada: sus imports traerían
  // medio repo a cada robot.
  const porUrl = new Set([...urlsYaml, ...urlsScripts]);
  for (const f of [...lee].filter((r) => r.startsWith("functions/") && r.endsWith(".js") && !/-datos\.js$/.test(r))) {
    if (vistos.has(f)) continue;
    const esUrl = porUrl.has(f);
    if (!esUrl && !f.startsWith("functions/_lib/")) continue;
    const t = repo.leer(f);
    if (t == null) continue;
    vistos.add(f);
    const a = analizarScript(f, t, repo);
    for (const r of a.lee) if (esUrl || /-datos\.js$|\.json$/.test(r)) lee.add(r);
  }
  // Lo que escribe no lo cuenta como lectura (estado propio).
  for (const r of [...lee]) if (escribe.has(r)) lee.delete(r);
  const { eventos, trasWorkflows } = disparadoresDe(texto);
  return { fichero, nombre: nombreDeYaml(texto) || fichero, crons: cronsDe(texto), eventos, ci: esCi(eventos, [...escribe]), trasWorkflows, escribe: [...escribe].sort(), lee: [...lee].sort(), scripts };
}

// ---------- familias y dueños ----------
// duenos = { duenos: { CAD: { familias: { "Datos del mar": { robots: [...] } } } } }
export function familiaDe(fichero, duenos) {
  for (const [dueno, d] of Object.entries(duenos?.duenos || {})) {
    for (const [familia, f] of Object.entries(d.familias || {})) {
      if ((f.robots || []).includes(fichero)) return { dueno, familia };
    }
  }
  return null;
}

// ---------- grafo ----------
// robots: salida de analizarWorkflow; extra: [{ de, a, via, motivo }].
export function construirMapa(robots, duenos, extra = []) {
  const porFichero = new Map(robots.map((r) => [r.fichero, r]));
  const aristas = new Map();
  const poner = (de, a, via, origen, motivo) => {
    if (de === a || !porFichero.has(de) || !porFichero.has(a)) return;
    const k = `${de}→${a}`;
    if (!aristas.has(k)) aristas.set(k, { de, a, via: [], origen });
    const e = aristas.get(k);
    if (!e.via.includes(via)) e.via.push(via);
    if (origen === "a mano") { e.origen = e.origen === "ficheros" ? "ficheros y a mano" : "a mano"; if (motivo) e.motivo = motivo; }
  };
  const porNombre = new Map(robots.map((r) => [r.nombre, r.fichero]));
  for (const c of robots) for (const n of c.trasWorkflows || []) if (porNombre.has(n)) poner(porNombre.get(n), c.fichero, `workflow_run «${n}»`, "ficheros");
  for (const p of robots) {
    if (p.ci) continue;
    for (const w of p.escribe) {
      for (const c of robots) {
        if (c === p || c.ci) continue;
        for (const r of c.lee) if (lecturaUtil(r) && casan(w, r)) poner(p.fichero, c.fichero, r.length >= w.length ? r : w, "ficheros");
      }
    }
  }
  const problemasExtra = [];
  for (const x of extra) {
    if (!porFichero.has(x.de) || !porFichero.has(x.a)) { problemasExtra.push(`${x.de} → ${x.a}: algún workflow no existe`); continue; }
    if (!String(x.motivo || "").trim()) problemasExtra.push(`${x.de} → ${x.a}: sin motivo`);
    poner(x.de, x.a, x.via || "(a mano)", "a mano", x.motivo);
  }
  const lista = [...aristas.values()].map((e) => ({ ...e, via: e.via.sort().slice(0, 5) })).sort((a, b) => (a.de + a.a).localeCompare(b.de + b.a));
  const niveles = calcularNiveles(robots.map((r) => r.fichero), lista);
  const dependientes = new Map(robots.map((r) => [r.fichero, 0]));
  for (const e of lista) dependientes.set(e.de, dependientes.get(e.de) + 1);
  const nodos = robots.map((r) => {
    const f = familiaDe(r.fichero, duenos);
    return {
      fichero: r.fichero, nombre: r.nombre, cron: r.crons, programado: r.crons.length > 0, ci: !!r.ci,
      familia: f?.familia || null, dueno: f?.dueno || null,
      nivel: niveles.get(r.fichero), dependientes: dependientes.get(r.fichero),
      escribe: r.escribe, lee: r.lee.filter((x) => !CODIGO.test(x) || x.includes("-datos.")),
    };
  }).sort((a, b) => a.fichero.localeCompare(b.fichero));
  return { nodos, aristas: lista, ciclos: ciclos(robots.map((r) => r.fichero), lista), problemasExtra };
}

// Grupos de robots que se alimentan en círculo (componentes fuertemente
// conexas de más de uno, Tarjan). Cada ciclo, ordenado por nombre.
export function ciclos(ficheros, aristas) {
  const salida = new Map(ficheros.map((f) => [f, []]));
  for (const e of aristas) salida.get(e.de)?.push(e.a);
  let i = 0;
  const idx = new Map(), low = new Map(), pila = [], enPila = new Set(), out = [];
  const fuerte = (v) => {
    idx.set(v, i); low.set(v, i); i++; pila.push(v); enPila.add(v);
    for (const w of salida.get(v) || []) {
      if (!idx.has(w)) { fuerte(w); low.set(v, Math.min(low.get(v), low.get(w))); }
      else if (enPila.has(w)) low.set(v, Math.min(low.get(v), idx.get(w)));
    }
    if (low.get(v) === idx.get(v)) {
      const c = [];
      let w;
      do { w = pila.pop(); enPila.delete(w); c.push(w); } while (w !== v);
      if (c.length > 1) out.push(c.sort());
    }
  };
  for (const f of [...ficheros].sort()) if (!idx.has(f)) fuerte(f);
  return out.sort((x, y) => x[0].localeCompare(y[0]));
}

// Nivel 0 = sin productores; si no, 1 + el camino más largo desde uno de
// nivel 0. Los robots de un mismo ciclo comparten nivel: 1 + el mayor de
// sus productores de fuera del ciclo (0 si no tienen).
export function calcularNiveles(ficheros, aristas) {
  const grupo = new Map(ficheros.map((f) => [f, f]));
  for (const c of ciclos(ficheros, aristas)) for (const f of c) grupo.set(f, c[0]);
  const entrada = new Map();
  for (const e of aristas) {
    const a = grupo.get(e.a), d = grupo.get(e.de);
    if (a === undefined || d === undefined || a === d) continue;
    if (!entrada.has(a)) entrada.set(a, new Set());
    entrada.get(a).add(d);
  }
  const nivelG = new Map();
  const visitar = (g) => {
    if (nivelG.has(g)) return nivelG.get(g);
    nivelG.set(g, 0); // sin ciclos entre grupos: solo evita recursión infinita
    let max = -1;
    for (const p of entrada.get(g) || []) max = Math.max(max, visitar(p));
    nivelG.set(g, max + 1);
    return max + 1;
  };
  return new Map(ficheros.map((f) => [f, visitar(grupo.get(f))]));
}

// Productores (directos o no) de cada robot.
export function ancestros(fichero, aristas) {
  const entrada = new Map();
  for (const e of aristas) { if (!entrada.has(e.a)) entrada.set(e.a, []); entrada.get(e.a).push(e.de); }
  const out = new Set();
  const pila = [...(entrada.get(fichero) || [])];
  while (pila.length) { const p = pila.pop(); if (p === fichero || out.has(p)) continue; out.add(p); pila.push(...(entrada.get(p) || [])); }
  return out;
}

// ---------- causa raíz para el vigía ----------
// rotos: [ficheros en rojo o parados]. Devuelve { grupos: [{ raiz, afectados }],
// sueltos: [ficheros] }. Un robot roto con un productor (directo o no) roto
// es «afectado»; las raíces son los rotos sin productores rotos. En un ciclo
// de rotos, cada uno es raíz de los demás: se elige el primero por nombre.
export function agruparCausaRaiz(rotos, aristas) {
  const set = new Set(rotos);
  const anc = new Map(rotos.map((r) => [r, [...ancestros(r, aristas)].filter((x) => set.has(x) && x !== r)]));
  const esRaiz = (r) => anc.get(r).every((a) => anc.get(a).includes(r) && a > r);
  const raices = rotos.filter(esRaiz);
  const grupos = new Map(raices.map((r) => [r, []]));
  const sueltos = [];
  for (const r of rotos) {
    if (grupos.has(r)) continue;
    const suyas = raices.filter((x) => anc.get(r).includes(x));
    if (!suyas.length) { sueltos.push(r); continue; }
    for (const x of suyas) grupos.get(x).push(r);
  }
  const lista = [...grupos.entries()].map(([raiz, afectados]) => ({ raiz, afectados: afectados.sort() }));
  return {
    grupos: lista.filter((g) => g.afectados.length).sort((a, b) => a.raiz.localeCompare(b.raiz)),
    sueltos: [...sueltos, ...lista.filter((g) => !g.afectados.length).map((g) => g.raiz)].sort(),
  };
}

// ---------- Markdown ----------
const idMermaid = (f) => f.replace(/\.ya?ml$/, "").replace(/[^A-Za-z0-9_]/g, "_");

// «✅ 100 % · 1,4/1,9 min» o «⚠️ 3 fallos seguidos · 79 % (7 d: 60 %) · 2,3/27,6 min».
// ⚠️ por lo de ahora (7 días), no por una racha vieja ya resuelta.
export function saludCorta(n) {
  if (n.ejecuciones_30d == null) return "sin ejecuciones";
  const num = (x) => String(x).replace(".", ",");
  const mal = n.fallos_seguidos >= 3 || ((n.exito_7d_pct ?? n.exito_30d_pct) != null && (n.exito_7d_pct ?? n.exito_30d_pct) < 90) || n.cerca_del_limite;
  const partes = [];
  if (n.fallos_seguidos >= 3) partes.push(`${n.fallos_seguidos} fallos seguidos`);
  if (n.exito_30d_pct != null) partes.push(`${num(n.exito_30d_pct)} %${n.exito_7d_pct != null && n.exito_7d_pct !== n.exito_30d_pct ? ` (7 d: ${num(n.exito_7d_pct)} %)` : ""}`);
  if (n.duracion_mediana_min != null) partes.push(`${num(n.duracion_mediana_min)}/${num(n.duracion_p90_min)} min`);
  return `${mal ? "⚠️" : "✅"} ${partes.join(" · ")}`;
}

export function markdownMapa(mapa, duenos) {
  const l = [];
  const prog = mapa.nodos.filter((n) => n.programado);
  l.push("# Mapa de los robots de Costaviva");
  l.push("");
  l.push("Lo genera cada lunes `vigia-robots.yml` con `node scripts/robots/mapa.mjs` (sin IA). No se edita a mano: los dueños y familias están en `scripts/robots/duenos.json` y los enlaces que no se ven en los ficheros, en `scripts/robots/dependencias-extra.json`.");
  l.push("");
  l.push(`Robots programados: **${prog.length}** (y ${mapa.nodos.length - prog.length} workflows que solo se lanzan a mano o con un push). Dependencias: **${mapa.aristas.length}**.`);
  l.push("");
  l.push("**Nivel**: 0 = no depende de ningún otro robot; 1 = usa lo que deja uno de nivel 0; y así. Si un robot de nivel bajo se para, los de encima se quedan con datos viejos.");
  l.push("");
  const porDueno = new Map();
  for (const n of mapa.nodos) {
    const d = n.dueno || "Sin dueño";
    if (!porDueno.has(d)) porDueno.set(d, new Map());
    const fam = n.familia || "Sin familia";
    if (!porDueno.get(d).has(fam)) porDueno.get(d).set(fam, []);
    porDueno.get(d).get(fam).push(n);
  }
  const orden = [...Object.keys(duenos?.duenos || {}), "Sin dueño"].filter((d) => porDueno.has(d));
  const conSalud = mapa.nodos.some((n) => n.ejecuciones_30d != null);
  if (conSalud) {
    l.push("**Salud 30 d** (API de Actions, rama main): % de éxito (y el de 7 días si difiere), duración mediana / p90 en minutos y fallos seguidos. ⚠️ si lleva 3 fallos seguidos, menos del 90 % de éxito en 7 días o su p90 roza el `timeout-minutes`.");
    l.push("");
  }
  const deps = (f) => mapa.aristas.filter((e) => e.a === f).map((e) => e.de.replace(/\.ya?ml$/, ""));
  for (const d of orden) {
    const info = duenos?.duenos?.[d];
    const todos = [...porDueno.get(d).values()].flat();
    l.push(`## ${d}${info?.ambito ? `: ${info.ambito}` : ""} (${todos.filter((n) => n.programado).length} programados)`);
    l.push("");
    for (const [fam, nodos] of porDueno.get(d)) {
      l.push(`### ${fam}`);
      l.push("");
      l.push(`| Robot | Cuándo (UTC) | Nivel | Usa lo de | Lo usan |${conSalud ? " Salud 30 d |" : ""}`);
      l.push(`|---|---|---|---|---|${conSalud ? "---|" : ""}`);
      for (const n of nodos.sort((a, b) => a.nivel - b.nivel || a.fichero.localeCompare(b.fichero))) {
        const cuando = n.cron.length ? n.cron.map((c) => `\`${c}\``).join(" ") : "a mano";
        const p = deps(n.fichero);
        l.push(`| ${n.nombre} (\`${n.fichero}\`) | ${cuando} | ${n.nivel} | ${p.length ? p.join(", ") : "—"} | ${n.dependientes || "—"} |${conSalud ? ` ${saludCorta(n)} |` : ""}`);
      }
      l.push("");
    }
  }
  if (mapa.ciclos?.length) {
    l.push("## Robots que se alimentan en círculo");
    l.push("");
    l.push("Cada uno usa algo que deja el otro (p. ej. uno reaprende un modelo que usa el otro, y este le da los datos). No es un fallo, pero si uno se para, el otro se queda con lo viejo. Comparten nivel.");
    l.push("");
    for (const c of mapa.ciclos) l.push(`- ${c.map((f) => `\`${f}\``).join(" ⇄ ")}`);
    l.push("");
  }
  l.push("## Dependencias");
  l.push("");
  l.push("Flecha: el de la izquierda deja algo que usa el de la derecha. Solo los workflows que tienen alguna dependencia.");
  l.push("");
  l.push("```mermaid");
  l.push("graph LR");
  const conArista = new Set(mapa.aristas.flatMap((e) => [e.de, e.a]));
  const porDuenoG = new Map();
  for (const n of mapa.nodos.filter((x) => conArista.has(x.fichero))) {
    const d = n.dueno || "Sin dueño";
    if (!porDuenoG.has(d)) porDuenoG.set(d, []);
    porDuenoG.get(d).push(n);
  }
  for (const [d, nodos] of porDuenoG) {
    l.push(`  subgraph ${idMermaid("g_" + d)}["${d}"]`);
    for (const n of nodos) l.push(`    ${idMermaid(n.fichero)}["${n.fichero.replace(/\.ya?ml$/, "")}${n.programado ? "" : " (a mano)"}"]`);
    l.push("  end");
  }
  for (const e of mapa.aristas) l.push(`  ${idMermaid(e.de)} ${e.origen === "a mano" ? "-.->" : "-->"} ${idMermaid(e.a)}`);
  l.push("```");
  l.push("");
  l.push("Línea de puntos: enlace puesto a mano (por ejemplo, una tabla de Supabase que escribe uno y lee otro).");
  l.push("");
  l.push("## Qué pasa por cada enlace");
  l.push("");
  for (const e of mapa.aristas) l.push(`- \`${e.de}\` → \`${e.a}\`: ${e.via.map((v) => `\`${v}\``).join(", ")}${e.motivo ? ` — ${e.motivo}` : ""}`);
  l.push("");
  return l.join("\n");
}
