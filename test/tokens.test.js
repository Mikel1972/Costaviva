// Aspecto «Azulejo atlántico» (2026-12-09, elegido por Mikel): todos los
// colores en assets/css/tokens.css, en claro y en oscuro, con los nombres de
// «Amanecer» como alias para no romper nada. Contraste del texto sobre las
// casillas de datos >= 7:1 (se lee al sol) y sin tramas detrás de los datos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { colorRampa } from "../assets/js/tabla-escalas.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const leer = (r) => readFileSync(join(RAIZ, r), "utf8");
const css = leer("assets/css/tokens.css").replace(/\/\*[\s\S]*?\*\//g, "");

// Bloques: el :root claro (el primero), el oscuro del sistema y el forzado.
const bloque = (desde) => { const i = css.indexOf(desde); assert.ok(i >= 0, `falta ${desde}`); const a = css.indexOf("{", i + desde.length - 1); let n = 0, j = a; for (; j < css.length; j++) { if (css[j] === "{") n++; else if (css[j] === "}" && --n === 0) break; } return css.slice(a + 1, j); };
const vars = (txt) => Object.fromEntries([...txt.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const claro = vars(bloque(":root {"));
const oscuroSistema = vars(bloque(':root:not([data-theme="light"]) {'));
const oscuro = vars(bloque(':root[data-theme="dark"] {'));
const todo = vars(css);

const BASE = ["fondo", "superficie", "superficie-2", "linea", "linea-fuerte", "tinta", "tinta-2", "tinta-3", "cromo", "cromo-2", "cromo-3",
  "sobre-cromo", "sobre-cromo-2", "acento", "sobre-acento", "ocre", "sobre-ocre", "bueno-fondo", "bueno-texto", "medio-fondo", "medio-texto",
  "malo-fondo", "malo-texto", "escala-1", "escala-2", "escala-3", "escala-texto", "nota-bueno", "nota-medio", "nota-malo", "nota-sd",
  "nota-nosalgas", "nosalgas-fondo", "nosalgas-texto", "sobre-nota", "pasada", "ok", "peligro", "ok-solido", "peligro-solido", "cta-destacada", "sobre-cta-destacada"];
const ALIAS = ["mar", "mar-2", "mar-3", "gris-mar", "blanco", "naranja", "magenta", "violeta", "sol", "degradado", "degradado-fuerte",
  "degradado-texto", "acento", "sobre-acento", "nivel-bueno", "nivel-medio", "nivel-malo", "nivel-nosalgas", "nivel-sd", "ok", "ok-texto", "ok-fondo",
  "ok-borde", "peligro", "peligro-texto", "peligro-fondo", "peligro-borde", "aviso-texto", "aviso-fondo", "aviso-borde",
  "escala-1", "escala-2", "escala-3", "sombra-tarjeta", "f-titulo", "f-texto", "fondo", "superficie", "superficie-2", "linea", "tinta", "tinta-2", "tinta-3"];

const lum = (h) => { const c = h.slice(1).match(/../g).map((x) => parseInt(x, 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test("tokens: cada color existe en claro y en oscuro (sistema y forzado), en hexadecimal", () => {
  for (const k of BASE) {
    for (const [modo, t] of [["claro", claro], ["oscuro (sistema)", oscuroSistema], ["oscuro (data-theme)", oscuro]]) {
      assert.match(t[k] || "", /^#[0-9A-F]{6}$/i, `--${k} en ${modo}`);
    }
    assert.equal(oscuroSistema[k], oscuro[k], `--${k}: los dos bloques oscuros deben coincidir`);
  }
  assert.match(css, /@media \(prefers-color-scheme: dark\)/);
});

test("tokens: los nombres de «Amanecer» siguen definidos (alias)", () => {
  for (const k of ALIAS) assert.ok(todo[k], `falta el alias --${k}`);
  assert.equal(todo.mar, "var(--cromo)");
});

test("contraste: texto sobre casillas y notas >= 7:1, y el resto legible, en los dos modos", () => {
  const PARES = [["bueno-texto", "bueno-fondo"], ["medio-texto", "medio-fondo"], ["malo-texto", "malo-fondo"],
    ["tinta", "bueno-fondo"], ["tinta", "medio-fondo"], ["tinta", "malo-fondo"],
    ["escala-texto", "escala-1"], ["escala-texto", "escala-2"], ["escala-texto", "escala-3"], ["tinta", "escala-3"],
    ["sobre-nota", "nota-bueno"], ["sobre-nota", "nota-medio"], ["sobre-nota", "nota-malo"], ["sobre-nota", "nota-sd"],
    ["sobre-nota", "nota-nosalgas"], ["nosalgas-texto", "nosalgas-fondo"], ["tinta", "nosalgas-fondo"],
    ["tinta", "fondo"], ["tinta", "superficie"], ["tinta", "superficie-2"], ["tinta", "pasada"], ["tinta-2", "pasada"],
    ["tinta-2", "fondo"], ["tinta-2", "superficie"], ["tinta-2", "superficie-2"],
    ["sobre-cromo", "cromo"], ["sobre-cromo-2", "cromo"], ["sobre-cta-destacada", "cta-destacada"], ["sobre-acento", "acento"], ["sobre-ocre", "ocre"]];
  for (const [modo, t] of [["claro", claro], ["oscuro", oscuro]]) {
    for (const [a, b] of PARES) assert.ok(ratio(t[a], t[b]) >= 7, `${modo}: --${a} sobre --${b} = ${ratio(t[a], t[b]).toFixed(2)}`);
    for (const [a, b] of [["acento", "superficie"], ["ok", "superficie"], ["peligro", "superficie"], ["peligro", "fondo"]]) {
      assert.ok(ratio(t[a], t[b]) >= 4.5, `${modo}: --${a} sobre --${b} = ${ratio(t[a], t[b]).toFixed(2)}`);
    }
    for (const b of ["ok-solido", "peligro-solido"]) assert.ok(ratio("#FFFFFF", t[b]) >= 4.5, `${modo}: blanco sobre --${b}`);
  }
});

test("sin tramas ni rayados en las hojas comunes (Mikel: «parecen datos inválidos»)", () => {
  for (const h of ["assets/css/tokens.css", "assets/css/costaviva.css", "assets/css/publico.css"]) {
    assert.doesNotMatch(leer(h), /repeating-(linear|radial|conic)-gradient/, `${h}: trama`);
  }
});

test("toda página que carga costaviva.css carga antes tokens.css", () => {
  const paginas = [...readdirSync(RAIZ).filter((f) => f.endsWith(".html")), "en/privacy.html", "pt/privacidade.html", "en/terms.html", "pt/termos.html", "en/cookies.html", "pt/cookies.html"];
  for (const p of paginas) {
    const html = leer(p);
    const i = html.indexOf('href="/assets/css/costaviva.css"');
    if (i < 0) continue;
    const j = html.indexOf('href="/assets/css/tokens.css"');
    assert.ok(j >= 0 && j < i, `${p}: falta tokens.css antes de costaviva.css`);
  }
});

test("contraste: el texto se lee >= 7:1 sobre TODO color de las rampas continuas de /tabla, en los dos modos", () => {
  // tabla.html mezcla en OKLCH (color-mix) entre los tres tokens de cada
  // rampa; el fundido entre casillas es otra posición de la misma rampa.
  for (const [modo, t] of [["claro", claro], ["oscuro", oscuro]]) {
    for (const [nombre, rampa] of [["semáforo", ["bueno-fondo", "medio-fondo", "malo-fondo"]], ["secuencial", ["escala-1", "escala-2", "escala-3"]],
      ["semáforo de 4 (índice de mar)", ["bueno-fondo", "medio-fondo", "malo-fondo", "nosalgas-fondo"]]]) {
      let peor = Infinity;
      for (let i = 0; i <= 200; i++) {
        const fondo = colorRampa(rampa.map((k) => t[k]), i / 200);
        peor = Math.min(peor, ratio(t.tinta, fondo));
      }
      assert.ok(peor >= 7, `${modo}, ${nombre}: --tinta sobre la rampa, peor ${peor.toFixed(2)}`);
    }
  }
});
