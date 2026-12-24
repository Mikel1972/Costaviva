// Música con ACE-Step (2026-12-23): aviso «Música generada con IA (ACE-Step)»
// en el texto de los reels con pista de ACE-Step, sin pasarse de 2.200
// caracteres UTF-16, y los robots de reels con música lo ponen.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { AVISO_MUSICA, conAvisoMusica, esDeAce, leerInformeMusica, LIMITE_CAPTION, MARGEN_PUBLICAR } from "../scripts/marketing/musica-ace/aviso.mjs";
import { conMasDatos } from "../scripts/marketing/pieza-issue.mjs";
import { captionParaRed } from "../scripts/marketing/calendario.mjs";

const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");

test("las tres líneas del aviso, tal cual", () => {
  assert.equal(AVISO_MUSICA.es, "Música generada con IA (ACE-Step)");
  assert.equal(AVISO_MUSICA.en, "Music generated with AI (ACE-Step)");
  assert.equal(AVISO_MUSICA.pt, "Música gerada com IA (ACE-Step)");
});

test("el aviso va al final, una sola vez", () => {
  for (const idioma of ["es", "en", "pt"]) {
    const t = conAvisoMusica("Gancho.\n\nCuerpo.\n\n#pesca #mar", idioma);
    assert.ok(t.endsWith(`\n\n${AVISO_MUSICA[idioma]}`), t);
    assert.equal(conAvisoMusica(t, idioma), t);
  }
});

test("nunca pasa de 2.200 caracteres UTF-16, ni después de publicar", () => {
  const hashtags = Array.from({ length: 30 }, (_, i) => `#etiqueta${i}`).join(" ");
  for (const largo of [100, 1800, 1950, 2100, 2199, 3000]) {
    const base = `🎣 ${"Texto del reel con emojis 🌊 y tildes ñ. ".repeat(80)}`.slice(0, largo) + `\n\n${hashtags}`;
    const t = conAvisoMusica(base, "es");
    assert.ok(t.endsWith(AVISO_MUSICA.es));
    assert.ok(t.length <= LIMITE_CAPTION - MARGEN_PUBLICAR, `${largo}: ${t.length}`);
    // Lo que se añade al publicar (más datos + enlace) también cabe.
    const publicado = captionParaRed(conMasDatos(t, "es"), "instagram", "c", "es");
    assert.ok(publicado.length <= LIMITE_CAPTION, `${largo} publicado: ${publicado.length}`);
    assert.ok(publicado.includes(AVISO_MUSICA.es));
  }
});

test("informe de musica.py: solo ACE-Step lleva aviso; sin informe, respaldo", () => {
  const dir = mkdtempSync(join(tmpdir(), "musica-"));
  const r = join(dir, "musica.json");
  writeFileSync(r, JSON.stringify({ fuente: "ace", semilla: 1 }));
  assert.equal(esDeAce(leerInformeMusica(r)), true);
  assert.equal(existsSync(r), false, "el informe se borra al leerlo");
  assert.equal(esDeAce(leerInformeMusica(r)), false);
  assert.equal(esDeAce({ fuente: "sintetizada" }), false);
});

test("los robots de reels con música ponen el aviso y pasan el id del reel", () => {
  const robot = leer("scripts/marketing/reels-datos/robot.mjs");
  assert.match(robot, /pieza\.captionInstagram = conAvisoMusica\(/);
  assert.match(robot, /pieza\.captionFacebook = conAvisoMusica\(/);
  assert.match(robot, /MUSICA_INFORME/);
  const acierto = leer("scripts/marketing/reel-acierto.mjs");
  assert.match(acierto, /esDeAce\(montado\?\.musica\) \? conAvisoMusica\(captionBase, idioma\)/);
  assert.match(leer("scripts/marketing/reel-comun.mjs"), /"--reel", rutaRelativa/);
  assert.match(leer("scripts/vacia-el-mar/montar-reel.mjs"), /"--reel", basename\(salida\)[^\n]*"--animo", "vacia"/);
  assert.match(leer("scripts/marketing/reels-datos/video.py"), /reel=os\.path\.splitext\(os\.path\.basename\(salida\)\)\[0\]/);
  for (const f of ["scripts/marketing/reel-especie-es/sargo.py", "scripts/marketing/reel-especie-nz/kahawai.py", "scripts/marketing/reel-especie-nz/kingfish.py", "scripts/marketing/reel-temporal-es/despues-temporal.py"]) assert.match(leer(f), /musica\.guardar\([^\n]*reel=/, f);
  for (const f of ["scripts/marketing/reels-datos/temporal/costa.py", "scripts/marketing/reels-datos/temporal/render.py"]) assert.match(leer(f), /musica_animo = "temporal"/, f);
});

test("el modelo de lenguaje de ACE-Step nunca se carga", () => {
  const r = leer("scripts/marketing/musica-ace/ejecutar_ace.py");
  assert.match(r, /thinking=False/);
  assert.match(r, /use_cot_metas=False, use_cot_caption=False/);
  assert.doesNotMatch(r, /llm\.initialize\(|llm_handler\.initialize\(/);
});
