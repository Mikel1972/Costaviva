// test/agua-camaras.test.js — interruptor único del color del agua de las
// cámaras (assets/js/agua-camaras.js). Apagado el 2027-01-02 (Mikel, tras la
// auditoría de #1226: la lectura no es fiable). Mientras siga apagado, nada de
// lo que ve un usuario puede volver a enseñar esa lectura; la recogida
// (turbidez.yml → turbidez_historico) y /prevision siguen como siempre.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { AGUA_CAMARAS_VISIBLE, turbidezDeUsuario } from "../assets/js/agua-camaras.js";
import * as T from "../assets/js/tabla.js";
import { lineaAguaHoy, aguaCercana } from "../functions/_lib/seo/agua-hoy.js";
import { paginaSpot } from "../functions/_lib/seo/paginas.js";
import { IB } from "../functions/_lib/seo/paginas-ib.js";
import { SPOTS } from "../functions/prevision.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const leer = (p) => readFileSync(join(RAIZ, p), "utf8");
const apagado = !AGUA_CAMARAS_VISIBLE;
const HOY = "2027-01-02";
const especies = JSON.parse(readFileSync(join(RAIZ, "assets/datos/especies.json"), "utf8"));
const LECTURA = { etiqueta: "no turbia", actualizado: HOY, lecturas: 65, percentil: 0.95 };

function ficheros(dir, ext) {
  const out = [];
  for (const n of readdirSync(join(RAIZ, dir))) {
    if (n === "node_modules") continue;
    const p = join(RAIZ, dir, n);
    if (statSync(p).isDirectory()) out.push(...ficheros(relative(RAIZ, p), ext));
    else if (ext.some((e) => n.endsWith(e))) out.push(relative(RAIZ, p));
  }
  return out;
}

test("el interruptor es un booleano y, apagado, no deja pasar ninguna lectura", () => {
  assert.equal(typeof AGUA_CAMARAS_VISIBLE, "boolean");
  const mapa = { bakio: LECTURA };
  assert.deepEqual(turbidezDeUsuario(mapa), apagado ? {} : mapa);
  assert.deepEqual(turbidezDeUsuario(null), {});
  assert.deepEqual(turbidezDeUsuario(undefined), {});
});

test("apagado: ni «💧 Agua hoy» en las fichas (es/en/pt), ni siquiera «no disponible»", { skip: !apagado }, () => {
  assert.equal(lineaAguaHoy(LECTURA, HOY, "es"), "");
  assert.equal(lineaAguaHoy(LECTURA, HOY, "es", { tieneLecturas: true, cercana: null }), "");
  const lekeitio = SPOTS.find((s) => s.slug === "lekeitio");
  assert.equal(lineaAguaHoy(undefined, HOY, "es", aguaCercana(lekeitio, SPOTS, { mundaka: LECTURA }, HOY)), "");
  const spot = SPOTS.find((s) => s.slug === "bakio");
  const base = { especiesDatos: especies, tipoFondo: null, profundidad: null, caudales: null, camarasApp: {}, cond: null, indice: null, mes: 1, hoy: HOY };
  const paginas = [paginaSpot(spot, SPOTS, { ...base, turbidez: LECTURA }).html, ...["en", "pt"].map((l) => IB[l].paginaSpot(spot, SPOTS, { ...base, turbidez: LECTURA, spotPrev: null }).html)];
  for (const h of paginas) assert.doesNotMatch(h, /agua-hoy|💧 Agua hoy|💧 Water today|💧 Água hoje/);
});

test("apagado: /tabla sin la fila «Agua (cámara)», ni en la lista ni como predicción", { skip: !apagado }, () => {
  assert.ok(!T.VARIABLES.some((v) => v.id === "turbidez"));
  assert.ok(!T.CAMPOS_LISTA.some((v) => v.id === "turbidez"));
  assert.ok(!("turbidez" in T.FILAS_SIMULADAS));
  assert.equal(T.variablesActivas('{"turbidez":true}').turbidez, undefined, "aunque alguien la tuviera guardada");
});

test("app (index.html): «💧 Agua» y el índice solo con el interruptor", () => {
  const html = leer("index.html");
  assert.match(html, /import \* as AguaCamaras from "\/assets\/js\/agua-camaras\.js";\s*window\.AguaCamaras = AguaCamaras;/);
  const asignaciones = html.match(/\bTURBIDEZ = [^;]+;/g) || [];
  assert.deepEqual(asignaciones, ["TURBIDEZ = {};", "TURBIDEZ = datos.turbidez;"]);
  assert.match(html, /if \(datos\.turbidez && window\.AguaCamaras\?\.AGUA_CAMARAS_VISIBLE === true\) TURBIDEZ = datos\.turbidez;/);
  assert.match(html, /function lineaTurbidezHtml\(slug\) \{\s*if \(window\.AguaCamaras\?\.AGUA_CAMARAS_VISIBLE !== true\) return "";/);
});

test("ninguna vista, ficha ni email lee la turbidez de /prevision sin pasar por el interruptor", () => {
  // Internos (no los ve un usuario): /prevision la sirve, registrar-turbidez la
  // guarda y el mapa de relaciones es del admin.
  const internos = new Set(["functions/prevision.js", "functions/registrar-turbidez.js", "assets/js/matriz-mapa.js", "assets/js/linea-tiempo.js"]);
  const malos = [];
  for (const f of [...ficheros("functions", [".js"]), ...ficheros("assets/js", [".js"])]) {
    if (internos.has(f)) continue;
    const s = readFileSync(join(RAIZ, f), "utf8");
    s.split("\n").forEach((l, i) => {
      if (/\b(prevision|prev|d|datos|previsionEs|resp|json)\??\.turbidez\b/.test(l) && !/turbidezDeUsuario\(/.test(l) && !/^\s*\/\//.test(l)) malos.push(`${f}:${i + 1}`);
    });
  }
  assert.deepEqual(malos, []);
  for (const f of ["functions/_lib/seo/carga.js", "functions/avisar-finde.js", "functions/dato-spot-envio-unico.js", "assets/js/tabla-vista.js", "assets/js/planificador-datos.js"]) {
    assert.match(leer(f), /turbidezDeUsuario\(/, f);
  }
});

test("apagado: la publicidad no promete el color del agua de las cámaras", { skip: !apagado }, () => {
  const prohibido = /turbi|turva|turvação|murky|water clarity/i;
  for (const f of ["login.html", "empieza.html", "clubes.html", "suscripcion.html"]) assert.doesNotMatch(leer(f), prohibido, f);
  for (const idioma of ["es", "en", "pt"]) {
    const s = leer(`assets/i18n/${idioma}.js`);
    for (const k of ["login.f_condiciones", "empieza.f2", "prec.premium_incluye", "guia.mod_submarina_1.texto"]) {
      const linea = s.split("\n").find((l) => l.includes(`"${k}":`));
      assert.ok(linea, `${idioma} ${k}`);
      assert.doesNotMatch(linea, prohibido, `${idioma} ${k}`);
    }
  }
  // Emails: «agua turbia» solo detrás del interruptor.
  for (const f of ["functions/_lib/ciclo-vida.js", "functions/_lib/novedades-2027.js"]) {
    for (const l of leer(f).split("\n")) {
      if (/agua turbia|murky water|água turva/.test(l) && !/^\s*\/\//.test(l)) assert.match(l, /AGUA_CAMARAS_VISIBLE \?/, `${f}: ${l.trim()}`);
    }
  }
});

test("la recogida sigue: turbidez.yml programado y /prevision sigue sirviendo la turbidez a los robots", () => {
  const wf = leer(".github/workflows/turbidez.yml");
  assert.match(wf, /- cron: "/);
  assert.match(wf, /node medir-turbidez\.mjs/);
  assert.match(leer("functions/prevision.js"), /JSON\.stringify\(\{ spots: resultados, [^}]*\bturbidez\b/);
});
