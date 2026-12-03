// Bloques propios de las fichas de especie (2026-12-02, «que cada página
// pública tenga contenido que ninguna otra tiene»). Lógica pura.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  mesesTexto, zonasDeEspecie, tallaDeZona, spotsDeEspecie, bloqueTiraMeses, bloqueDondeSePesca, bloqueReconocer,
  introExtraEspecie, insertarTrasIntro, conBloquesEspecie,
} from "../functions/_lib/seo/fichas-especie.js";
import { SPOTS } from "../functions/prevision.js";
import { spotsIberia } from "../functions/_lib/seo/paginas-ib.js";
import { spotsNZ } from "../functions/_lib/seo/paginas-en.js";

const datos = JSON.parse(readFileSync(new URL("../assets/datos/especies.json", import.meta.url), "utf8"));
const tipoFondo = JSON.parse(readFileSync(new URL("../assets/datos/tipo-fondo.json", import.meta.url), "utf8"));
const especie = (id) => datos.especies.find((e) => e.id === id);
const IB = spotsIberia(SPOTS);
const NZ = spotsNZ(SPOTS);

test("mesesTexto: tramos que cruzan el año y todo el año", () => {
  assert.equal(mesesTexto([9, 10, 11, 12, 1, 2, 3], "es"), "sep–mar");
  assert.equal(mesesTexto([1, 2, 6], "en"), "Jan–Feb, Jun");
  assert.equal(mesesTexto([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], "pt"), "todo o ano");
  assert.equal(mesesTexto([], "es"), "");
});

test("especie: tira de 12 meses por zona con talla y fuente", () => {
  const e = especie("lubina");
  const zonas = zonasDeEspecie(e);
  assert.ok(zonas.length >= 5);
  const html = bloqueTiraMeses(e, datos, 12, "es");
  assert.match(html, /<h2 id="t-mes-a-mes">Mes a mes<\/h2>/);
  assert.equal((html.match(/<tr><th scope="row">/g) || []).length, zonas.length);
  assert.match(html, /42 cm/);
  assert.match(html, /href="https:\/\/www\.boe\.es/);
  assert.match(html, /<th scope="col" class="ahora">dic<\/th>/);
});

test("talla sin cifra con fuente: enlace a la norma oficial (nunca un número inventado)", () => {
  const sargo = especie("sargo");
  const t = tallaDeZona(sargo, "cantabrico", datos, "es");
  if (t.cm == null) {
    assert.match(t.texto, /Consulta la talla mínima en la normativa estatal/);
    assert.match(t.url, /^https:\/\/www\.boe\.es/);
  }
  const nz = tallaDeZona(especie("nz-snapper"), "nz_central", datos, "en");
  assert.equal(nz.cm, null, "NZ: ninguna cifra, solo MPI");
  assert.match(nz.url, /mpi\.govt\.nz/);
  assert.match(nz.texto, /MPI rules \(Central\)/);
});

test("dónde se pesca: 3-6 spots con página, enlazados y con su porqué", () => {
  for (const [id, lista, idioma] of [["lubina", IB, "es"], ["sargo", IB, "pt"], ["nz-snapper", NZ, "en"]]) {
    const e = especie(id);
    const { elegidos } = spotsDeEspecie(e, lista, 12, tipoFondo);
    assert.ok(elegidos.length >= 3 && elegidos.length <= 6, id);
    for (const c of elegidos) assert.ok(lista.includes(c.spot));
    const html = bloqueDondeSePesca(e, lista, 12, tipoFondo, idioma);
    const pref = idioma === "es" ? "/spots/" : `/${idioma}/spots/`;
    assert.equal((html.match(new RegExp(`href="${pref}`, "g")) || []).length, elegidos.length);
  }
  // Dos especies distintas no sacan la misma lista (desempate por especie).
  const a = spotsDeEspecie(especie("lubina"), IB, 12, tipoFondo).elegidos.map((c) => c.spot.slug).join();
  const b = spotsDeEspecie(especie("dorada"), IB, 12, tipoFondo).elegidos.map((c) => c.spot.slug).join();
  assert.notEqual(a, b);
});

test("cómo reconocerla: solo campos que existen, sin foto (no hay licencia)", () => {
  const html = bloqueReconocer(especie("lubina"), datos, "es");
  assert.match(html, /Dicentrarchus labrax/);
  assert.match(html, /No tenemos una foto con licencia libre/);
  assert.doesNotMatch(html, /<img/);
  const nz = bloqueReconocer(especie("nz-snapper"), datos, "en");
  assert.doesNotMatch(nz, /Pargo/, "NZ: sin nuestras traducciones como «otros nombres»");
  assert.match(nz, /Tāmure/);
});

test("primer párrafo propio y bloques justo después de la intro", () => {
  const extra = introExtraEspecie(especie("lubina"), 40, "es");
  assert.match(extra, /zonas/);
  assert.match(extra, /40 spots/);
  const html = insertarTrasIntro('<h1>X</h1>\n<p class="intro">Hola.</p>\n<p>Resto</p>', "Más & más.", "<section>B</section>");
  assert.equal(html, '<h1>X</h1>\n<p class="intro">Hola. Más &amp; más.</p>\n<section>B</section>\n<p>Resto</p>');
  const sinIntro = insertarTrasIntro("<h1>X</h1><p>R</p>", "x", "<section>B</section>");
  assert.match(sinIntro, /<\/h1>\n<section>B<\/section><p>R<\/p>/);
  const todo = conBloquesEspecie('<h1>X</h1>\n<p class="intro">Hola.</p>', { e: especie("dorada"), especiesDatos: datos, spots: IB, mes: 6, tipoFondo, idioma: "en" });
  for (const id of ["t-mes-a-mes", "t-donde-unico", "t-reconocer"]) assert.match(todo, new RegExp(`id="${id}"`));
});
