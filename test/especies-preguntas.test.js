// Preguntas frecuentes por especie (datos/especies-preguntas.json, 2026-12-02).
// Lo genera scripts/especies-preguntas/generar.mjs a partir de preguntas
// escritas a mano tras buscar en la web qué se pregunta de cada especie y de
// preguntas derivadas de especies.json. La ficha enseña 3 y las rota. Sin red.

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

import { jsonPreguntas, MIN, MAX } from "../scripts/especies-preguntas/generar.mjs";
import { TIPOS, DEMANDAS } from "../scripts/especies-preguntas/comun.mjs";

const especiesDatos = JSON.parse(readFileSync("assets/datos/especies.json", "utf8"));
const datos = JSON.parse(readFileSync("datos/especies-preguntas.json", "utf8"));
const IDIOMAS = ["es", "en", "pt"];
const porId = new Map(especiesDatos.especies.map((e) => [e.id, e]));

test("el JSON está al día con el generador", () => {
  assert.deepEqual(datos, JSON.parse(JSON.stringify(jsonPreguntas(especiesDatos))),
    "regenera con: node scripts/especies-preguntas/generar.mjs");
});

test("todas las especies tienen entre 5 y 6 preguntas, y los ids existen", () => {
  for (const id of Object.keys(datos.especies)) assert.ok(porId.has(id), `id desconocido: ${id}`);
  for (const e of especiesDatos.especies) {
    const n = (datos.especies[e.id] || []).length;
    assert.ok(n >= MIN && n <= MAX, `${e.id}: ${n} preguntas`);
  }
});

test("cada pregunta tiene tipo, demanda y textos completos en es/en/pt", () => {
  for (const [id, lista] of Object.entries(datos.especies)) {
    const vistas = new Set();
    for (const p of lista) {
      assert.ok(TIPOS.includes(p.tipo), `${id}: tipo ${p.tipo}`);
      assert.ok(DEMANDAS.includes(p.demanda), `${id}: demanda ${p.demanda}`);
      for (const i of IDIOMAS) {
        assert.equal(typeof p.q?.[i], "string", `${id}: falta q.${i}`);
        assert.equal(typeof p.a?.[i], "string", `${id}: falta a.${i}`);
        assert.ok(p.q[i].trim().endsWith("?"), `${id}: la pregunta no acaba en «?»: ${p.q[i]}`);
        assert.ok(p.a[i].trim().length >= 40, `${id}: respuesta demasiado corta (${i}): ${p.a[i]}`);
        assert.ok(!/undefined|null|NaN/.test(p.q[i] + p.a[i]), `${id}: texto roto (${i})`);
      }
      assert.ok(!vistas.has(p.q.es), `${id}: pregunta repetida: ${p.q.es}`);
      vistas.add(p.q.es);
    }
  }
});

test("no repiten las preguntas que ya están en especies.json", () => {
  for (const e of especiesDatos.especies) {
    const ya = new Set((e.preguntas || []).map((q) => q.pregunta));
    for (const p of datos.especies[e.id] || []) assert.ok(!ya.has(p.q.es), `${e.id}: ya está en especies.json: ${p.q.es}`);
  }
});

// Ninguna cifra de talla, peso o cupo inventada: solo se admite «N cm» si N
// es una talla de esa especie en especies.json. En las respuestas de tipo
// talla_legal, ningún número.
const UNIDADES = /(\d+(?:[.,]\d+)?)\s*(cm|mm|kg|kilos?|g\b|gramos|ejemplares?|exemplares?|unidades|piezas|peças|fish|pieces|per (?:day|person)|por (?:día|dia|persona|licencia)|peixes?)/gi;

test("sin cifras de tallas, pesos o cupos que no estén en especies.json", () => {
  for (const [id, lista] of Object.entries(datos.especies)) {
    const tallas = new Set((porId.get(id).talla_minima || []).map((t) => t.valor_cm).filter((v) => typeof v === "number"));
    for (const p of lista) {
      for (const i of IDIOMAS) {
        const texto = p.a[i];
        if (p.tipo === "talla_legal") assert.ok(!/\d/.test(texto), `${id}: cifra en respuesta legal (${i}): ${texto}`);
        for (const m of texto.matchAll(UNIDADES)) {
          const ok = m[2].toLowerCase() === "cm" && tallas.has(Number(m[1].replace(",", ".")));
          assert.ok(ok, `${id}: «${m[0]}» no sale de especies.json (${i})`);
        }
      }
    }
  }
});

test("las fuentes son URLs o consultas reales de datos-robots/seo", () => {
  for (const [id, lista] of Object.entries(datos.especies)) {
    for (const p of lista) {
      assert.ok(Array.isArray(p.fuentes) && p.fuentes.length >= 1 && p.fuentes.length <= 3, `${id}: fuentes`);
      for (const f of p.fuentes) {
        if (typeof f === "string" && f.startsWith("https://")) continue;
        const m = /^(datos-robots\/seo\/[\w.-]+\.json)#(.+)$/.exec(f || "");
        assert.ok(m, `${id}: fuente no válida: ${f}`);
        const [ruta, ref] = [m[1], m[2]];
        // gsc-consultas.json y palabras-*.json se rehacen cada semana (28 días
        // de Search Console): una consulta real de ayer puede no estar hoy.
        // Solo se comprueba que el fichero existe y que la referencia tiene forma.
        assert.ok(existsSync(ruta), `${id}: no existe ${ruta}`);
        if (ruta.endsWith("gsc-consultas.json")) {
          const [pagina, consulta] = ref.split("|");
          assert.ok(pagina?.startsWith("/") && consulta?.trim(), `${id}: referencia GSC mal formada: ${ref}`);
        } else {
          assert.ok(ref.trim(), `${id}: término vacío en ${ruta}`);
        }
      }
    }
  }
});

test("comer: avisos de seguridad donde hacen falta", () => {
  const texto = (id) => datos.especies[id].map((p) => p.a.es).join(" ");
  assert.match(texto("cabracho"), /urgencias/);
  assert.match(texto("rascacio"), /urgencias/);
  assert.match(texto("medregal"), /ciguatera/);
  assert.match(texto("pez_limon"), /ciguatera/);
  assert.match(texto("salema"), /alucinaciones/);
  assert.match(texto("nz-paua"), /scuba/);
});
