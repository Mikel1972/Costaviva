// test/mapa-robots.test.js — mapa de dependencias de los robots
// (scripts/robots/mapa-logica.mjs) y causa raíz del vigía de robots.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import {
  normalizar, esRutaRepo, casan, lecturaUtil, variablesDeYaml, expandir, gitAddDeYaml, scriptsDeYaml,
  analizarScript, analizarWorkflow, urlsLeidas, disparadoresDe, esCi, construirMapa, calcularNiveles,
  ciclos, ancestros, agruparCausaRaiz, familiaDe, markdownMapa, cronsDe,
} from "../scripts/robots/mapa-logica.mjs";
import { lineasRobotsRotos } from "../scripts/vigia/robots-logica.mjs";
import { generarMapa } from "../scripts/robots/mapa.mjs";

// Repo de mentira en memoria.
function repoFalso(ficheros) {
  return {
    leer: (r) => (r in ficheros ? ficheros[r] : null),
    existe: (r) => r in ficheros,
    buscar: (n) => Object.keys(ficheros).filter((k) => k.endsWith("/" + n)),
  };
}

test("rutas: normaliza, reconoce las del repo y casa carpeta con fichero", () => {
  assert.equal(normalizar("./datos-robots/x/"), "datos-robots/x");
  assert.equal(normalizar("https://x.org/a"), null);
  assert.equal(normalizar("$RUNNER_TEMP/a.json"), null);
  assert.ok(esRutaRepo("datos-robots/frescura.json"));
  assert.ok(!esRutaRepo("tmp/x.json"));
  assert.ok(esRutaRepo("SEO_ESTADO.md", repoFalso({ "SEO_ESTADO.md": "" })));
  assert.ok(!esRutaRepo("NO_EXISTE.md", repoFalso({})));
  assert.ok(casan("datos-robots/marketing", "datos-robots/marketing/a.json"));
  assert.ok(casan("datos-robots/a.json", "datos-robots/a.json"));
  assert.ok(!casan("datos-robots/a.json", "datos-robots/b.json"));
  assert.ok(!casan("datos", "datos/nz/a.json"), "una raíz sola no casa con todo");
  assert.ok(!lecturaUtil("functions/_lib"), "leer la carpeta de código entera no es depender de todo");
  assert.ok(!lecturaUtil("assets/datos"));
  assert.ok(lecturaUtil("datos/nz"));
  assert.ok(lecturaUtil("storage:fuentes-gratuitas/mar/spots.json"));
  assert.ok(!lecturaUtil("storage:fuentes-gratuitas"));
});

test("YAML: variables, bucles, git add y scripts (sin node --test)", () => {
  const y = [
    "on:",
    "  schedule:",
    '    - cron: "7 * * * *"',
    "  workflow_dispatch: {}",
    "jobs:",
    "  a:",
    "    env:",
    "      SALIDA: datos-robots/x/salida.json",
    "    steps:",
    "      - run: |",
    "          # git add comentado/no.json",
    "          F=datos-robots/camaras-estado.json",
    "          D=datos-robots/oleaje-camaras",
    '          node scripts/a/uno.mjs --json "$F"',
    "          node --test test/x.test.js",
    "          python -I scripts/b/dos.py",
    '          git add "$F" "$D/espuma.jsonl" $SALIDA',
    '          for f in datos-robots/seo/a.json functions/_lib/seo/b.js; do [ -f "$f" ] && git add "$f"; done',
  ].join("\n");
  const v = variablesDeYaml(y);
  assert.deepEqual(v.get("F"), ["datos-robots/camaras-estado.json"]);
  assert.deepEqual(expandir("$D/x", v), ["datos-robots/oleaje-camaras/x"]);
  assert.deepEqual([...gitAddDeYaml(y)].sort(), [
    "datos-robots/camaras-estado.json", "datos-robots/oleaje-camaras/espuma.jsonl", "datos-robots/seo/a.json",
    "datos-robots/x/salida.json", "functions/_lib/seo/b.js",
  ]);
  assert.deepEqual(scriptsDeYaml(y), ["scripts/a/uno.mjs", "scripts/b/dos.py"]);
  assert.deepEqual(cronsDe(y), ["7 * * * *"]);
  assert.deepEqual(disparadoresDe(y).eventos, ["schedule", "workflow_dispatch"]);
  assert.deepEqual(disparadoresDe('on:\n  workflow_run:\n    workflows: ["Tests"]\n').trasWorkflows, ["Tests"]);
  assert.ok(esCi(["push", "pull_request"]));
  assert.ok(!esCi(["push"], ["datos/x.json"]), "un workflow de push que sube algo es un robot");
  assert.ok(!esCi(["schedule", "push"]));
});

test("script: escrituras y lecturas con join, new URL, plantillas y constantes", () => {
  const repo = repoFalso({ "scripts/a/util.mjs": "", "functions/_lib/x-datos.js": "" });
  const t = [
    'import { a } from "./util.mjs";',
    'import { b } from "../../functions/_lib/x-datos.js";',
    'const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");',
    'const SALIDA = join(RAIZ, "datos-robots", "a", "salida.json");',
    'const DIR = new URL("../../datos-robots/b/", import.meta.url);',
    'const entrada = JSON.parse(readFileSync(join(RAIZ, "datos", "nz", "mareas.json"), "utf8"));',
    "writeFileSync(SALIDA, JSON.stringify(x));",
    'appendFileSync(`${DIR}log.jsonl`, "x");',
    'const previo = readFileSync("CALIBRACION.jsonl", "utf8");',
    '// writeFileSync("datos-robots/comentado.json")',
  ].join("\n");
  const a = analizarScript("scripts/a/robot.mjs", t, { ...repo, existe: (r) => r === "CALIBRACION.jsonl" || repo.existe(r) });
  assert.ok(a.escribe.has("datos-robots/a/salida.json"));
  assert.ok(a.lee.has("datos/nz/mareas.json"));
  assert.ok(a.lee.has("CALIBRACION.jsonl"));
  assert.ok(a.lee.has("functions/_lib/x-datos.js"));
  assert.ok(a.imports.includes("scripts/a/util.mjs"));
  assert.ok(!a.escribe.has("datos-robots/comentado.json"));
  assert.ok([...a.escribe].some((r) => r.startsWith("datos-robots/b")), "plantilla con la carpeta de new URL");
});

test("URLs propias → Function; Storage público → recurso", () => {
  const repo = repoFalso({ "functions/registrar-presion.js": "" });
  const u = urlsLeidas('curl "https://costaviva.org/registrar-presion?lote=1"\nx https://imncbmizxkorotpeisic.supabase.co/storage/v1/object/public/fuentes-gratuitas/mar/spots.json', repo);
  assert.ok(u.has("functions/registrar-presion.js"));
  assert.ok(u.has("storage:fuentes-gratuitas/mar/spots.json"));
});

test("workflow entero y grafo: productor → consumidor, niveles, ciclos y a mano", () => {
  const ficheros = {
    "scripts/p/productor.mjs": 'writeFileSync("datos-robots/p/salida.json", x);',
    "scripts/c/consumidor.mjs": 'const d = readFileSync("datos-robots/p/salida.json", "utf8");\nwriteFileSync("datos-robots/c/c.json", d);',
    "scripts/f/final.mjs": 'readFileSync("datos-robots/c/c.json");',
  };
  const repo = repoFalso(ficheros);
  const wf = (cron, script, add) => `name: ${script}\non:\n  schedule:\n    - cron: "${cron}"\njobs:\n  a:\n    steps:\n      - run: |\n          node scripts/${script}\n${add ? `          git add ${add}\n` : ""}`;
  const robots = [
    analizarWorkflow("p.yml", wf("0 1 * * *", "p/productor.mjs", "datos-robots/p"), repo),
    analizarWorkflow("c.yml", wf("0 2 * * *", "c/consumidor.mjs", "datos-robots/c/c.json"), repo),
    analizarWorkflow("f.yml", wf("0 3 * * *", "f/final.mjs"), repo),
    analizarWorkflow("t.yml", "name: T\non:\n  schedule:\n    - cron: \"0 4 * * *\"\n", repo),
  ];
  assert.deepEqual(robots[0].escribe, ["datos-robots/p", "datos-robots/p/salida.json"]);
  const duenos = { duenos: { CAD: { familias: { Mar: { robots: ["p.yml", "c.yml"] } } }, CTO: { familias: { Vigías: { robots: ["f.yml"] } } } } };
  const extra = [{ de: "t.yml", a: "p.yml", via: "tabla:x", motivo: "t escribe la tabla x que lee p" }, { de: "t.yml", a: "no.yml", motivo: "" }];
  const m = construirMapa(robots, duenos, extra);
  const par = (e) => `${e.de}→${e.a}`;
  assert.deepEqual(m.aristas.map(par).sort(), ["c.yml→f.yml", "p.yml→c.yml", "t.yml→p.yml"]);
  assert.equal(m.aristas.find((e) => e.de === "t.yml").origen, "a mano");
  assert.equal(m.problemasExtra.length, 1, "una entrada a mano con un workflow que no existe se avisa");
  const nivel = Object.fromEntries(m.nodos.map((n) => [n.fichero, n.nivel]));
  assert.deepEqual(nivel, { "c.yml": 2, "f.yml": 3, "p.yml": 1, "t.yml": 0 });
  assert.equal(m.nodos.find((n) => n.fichero === "t.yml").dependientes, 1);
  assert.deepEqual(familiaDe("f.yml", duenos), { dueno: "CTO", familia: "Vigías" });
  assert.equal(familiaDe("t.yml", duenos), null);
  const md = markdownMapa(m, duenos);
  assert.match(md, /```mermaid\ngraph LR/);
  assert.match(md, /t -.-> p/);
  assert.match(md, /## Sin dueño/);
});

test("niveles con ciclos: los del ciclo comparten nivel", () => {
  const a = [{ de: "a", a: "b" }, { de: "b", a: "a" }, { de: "z", a: "a" }, { de: "b", a: "c" }];
  assert.deepEqual(ciclos(["a", "b", "c", "z"], a), [["a", "b"]]);
  const n = calcularNiveles(["a", "b", "c", "z"], a);
  assert.deepEqual(Object.fromEntries(n), { a: 1, b: 1, c: 2, z: 0 });
  assert.deepEqual([...ancestros("c", a)].sort(), ["a", "b", "z"]);
});

test("causa raíz: agrupa los rotos bajo el productor roto más de abajo", () => {
  const ar = [{ de: "boyas", a: "prevision" }, { de: "prevision", a: "avisos" }, { de: "boyas", a: "informe" }, { de: "otro", a: "informe" }];
  assert.deepEqual(agruparCausaRaiz(["avisos", "prevision", "boyas", "suelto"], ar), { grupos: [{ raiz: "boyas", afectados: ["avisos", "prevision"] }], sueltos: ["suelto"] });
  // Si el productor de en medio está bien, el de arriba sigue siendo la causa (transitivo).
  assert.deepEqual(agruparCausaRaiz(["avisos", "boyas"], ar).grupos, [{ raiz: "boyas", afectados: ["avisos"] }]);
  // Dos raíces rotas con un afectado común: sale en los dos grupos.
  assert.deepEqual(agruparCausaRaiz(["informe", "boyas", "otro"], ar).grupos, [{ raiz: "boyas", afectados: ["informe"] }, { raiz: "otro", afectados: ["informe"] }]);
  // En un ciclo de rotos, uno (el primero por nombre) es la raíz.
  assert.deepEqual(agruparCausaRaiz(["x", "y"], [{ de: "x", a: "y" }, { de: "y", a: "x" }]), { grupos: [{ raiz: "x", afectados: ["y"] }], sueltos: [] });
  assert.deepEqual(agruparCausaRaiz(["solo"], ar), { grupos: [], sueltos: ["solo"] });
});

test("vigía: «causa raíz: X; afecta a: Y, Z» con el formato del Issue", () => {
  const rotos = [
    { fichero: "prevision.yml", nombre: "Previsión", problemas: ["3 ejecuciones seguidas en rojo"] },
    { fichero: "boyas.yml", nombre: "Boyas", problemas: ["no corre desde hace 30 h"] },
    { fichero: "avisos.yml", nombre: "Avisos", problemas: ["3 ejecuciones seguidas en rojo"] },
    { fichero: "suelto.yml", nombre: "Suelto", problemas: ["no corre"] },
  ];
  const ar = [{ de: "boyas.yml", a: "prevision.yml" }, { de: "prevision.yml", a: "avisos.yml" }];
  const l = lineasRobotsRotos(rotos, ar);
  assert.equal(l.length, 2);
  assert.match(l[0], /^- ❌ causa raíz: boyas\.yml \(«Boyas»\): no corre desde hace 30 h; afecta a: avisos\.yml, prevision\.yml/);
  assert.match(l[1], /^- ❌ suelto\.yml/);
  // Sin mapa, un aviso por robot, como antes.
  assert.equal(lineasRobotsRotos(rotos, null).length, 4);
  assert.ok(lineasRobotsRotos(rotos, null).every((x) => /^- ❌ /.test(x)), "el Issue copia las líneas «- ❌»");
});

test("el repo: todo robot programado tiene familia y dueño; lo de a mano tiene motivo", () => {
  const duenos = JSON.parse(readFileSync(new URL("../scripts/robots/duenos.json", import.meta.url), "utf8"));
  const dir = new URL("../.github/workflows/", import.meta.url);
  const todos = Object.values(duenos.duenos).flatMap((d) => Object.values(d.familias).flatMap((f) => f.robots));
  assert.equal(new Set(todos).size, todos.length, "un workflow en dos familias");
  assert.deepEqual(Object.keys(duenos.duenos), ["CAD", "CTO", "CBD", "Vicepresidente"]);
  const ficheros = readdirSync(dir).filter((f) => /\.ya?ml$/.test(f));
  for (const f of ficheros) {
    if (!cronsDe(readFileSync(new URL(f, dir), "utf8")).length) continue;
    assert.ok(familiaDe(f, duenos), `${f} es un robot programado sin familia: añádelo a scripts/robots/duenos.json`);
  }
  for (const f of todos) assert.ok(ficheros.includes(f), `${f} está en duenos.json pero no existe en .github/workflows/`);
  const extra = JSON.parse(readFileSync(new URL("../scripts/robots/dependencias-extra.json", import.meta.url), "utf8")).dependencias;
  for (const e of extra) {
    assert.ok(String(e.motivo || "").trim().length > 10, `${e.de} → ${e.a}: sin motivo`);
    assert.ok(ficheros.includes(e.de) && ficheros.includes(e.a), `${e.de} → ${e.a}: algún workflow no existe`);
  }
  // El mapa del repo se genera sin errores y tiene los enlaces conocidos.
  const { mapa } = generarMapa();
  assert.deepEqual(mapa.problemasExtra, []);
  const hay = (de, a) => mapa.aristas.some((e) => e.de === de && e.a === a);
  assert.ok(hay("camaras-salud.yml", "buscar-camaras.yml"), "camaras-estado.json");
  assert.ok(hay("vigia-esquema.yml", "vigia-robots.yml"), "baseline-seguridad.json");
  assert.ok(hay("tests.yml", "fusion-robot-seo.yml"), "workflow_run «Tests»");
  assert.ok(!mapa.aristas.some((e) => e.a === "tests.yml"), "la CI no es consumidora");
});

// ---------- salud medida de cada robot (momento 0, 2027-01-01) ----------
import { metricasDeEjecuciones, limiteMin, percentil, alertasDe } from "../scripts/robots/metricas-logica.mjs";
import { saludCorta } from "../scripts/robots/mapa-logica.mjs";

test("métricas: éxito, mediana/p90, fallos seguidos y límite", () => {
  const ahora = Date.parse("2027-01-01T12:00:00Z");
  const run = (h, c, min) => ({ status: "completed", conclusion: c, run_started_at: new Date(ahora - h * 3600000).toISOString(), updated_at: new Date(ahora - h * 3600000 + min * 60000).toISOString() });
  const runs = [run(1, "failure", 1), run(3, "cancelled", 0.5), run(5, "failure", 1), run(7, "timed_out", 60), run(9, "success", 40), run(11, "success", 41), run(13, "skipped", 0), run(24 * 40, "failure", 1)];
  const m = metricasDeEjecuciones(runs, { ahora, limite: 60 });
  assert.equal(m.ejecuciones_30d, 7, "la de hace 40 días no cuenta");
  assert.equal(m.fallos_seguidos, 3, "la cancelada no corta la racha");
  assert.equal(m.exito_30d_pct, 40, "2 de 5 (sin canceladas ni saltadas)");
  assert.equal(m.canceladas_30d, 1);
  assert.equal(m.exito_7d_pct, 40);
  const viejo = metricasDeEjecuciones([run(1, "success", 1), run(24 * 10, "failure", 1), run(24 * 11, "failure", 1)], { ahora });
  assert.equal(viejo.exito_7d_pct, 100);
  assert.deepEqual(alertasDe(viejo), ["éxito 30 d 33.3 % (7 d bien)"], "una racha vieja ya resuelta se distingue");
  assert.equal(m.duracion_mediana_min, 40);
  assert.equal(m.cerca_del_limite, true);
  assert.equal(m.ultimo_exito, runs[4].run_started_at);
  assert.deepEqual(alertasDe(m), ["3 fallos seguidos", "éxito 7 d 40 %", "p90 52.4 min, cerca del límite de 60"]);
  assert.equal(metricasDeEjecuciones([], { ahora }), null);
  assert.equal(metricasDeEjecuciones([run(2, "success", 1)], { ahora }).cerca_del_limite, undefined, "sin límite no opina");
  assert.equal(percentil([1, 2, 3, 4], 0.5), 2.5);
  assert.equal(limiteMin("jobs:\n  a:\n    timeout-minutes: 15\n  b:\n    timeout-minutes: 40\n"), 40);
  assert.equal(limiteMin("jobs: {}"), 360, "sin timeout, el de GitHub");
  assert.equal(saludCorta({ ejecuciones_30d: 10, exito_30d_pct: 100, fallos_seguidos: 0, duracion_mediana_min: 1.4, duracion_p90_min: 1.9 }), "✅ 100 % · 1,4/1,9 min");
  assert.match(saludCorta(m), /^⚠️ 3 fallos seguidos · 40 % · 40\/52,4 min$/);
  assert.equal(saludCorta({}), "sin ejecuciones");
  assert.match(saludCorta(viejo), /^✅ 33,3 % \(7 d: 100 %\)/, "racha vieja: no sale ⚠️");
});
