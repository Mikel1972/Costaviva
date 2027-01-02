// Línea «💧 Agua hoy» de las fichas públicas de spot (es/en/pt), 2026-12-02:
// propuesta `costaviva-visibilidad-visible`. Lógica pura, sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { lecturaVigente, textoAguaHoy, lineaAguaHoy } from "../functions/_lib/seo/agua-hoy.js";
import { clasificarTurbidez, SPOTS } from "../functions/prevision.js";
import { paginaSpot } from "../functions/_lib/seo/paginas.js";
import { IB } from "../functions/_lib/seo/paginas-ib.js";
import { AGUA_CAMARAS_VISIBLE } from "../assets/js/agua-camaras.js";

const especies = JSON.parse(readFileSync(new URL("../assets/datos/especies.json", import.meta.url), "utf8"));
const HOY = "2026-12-02";

test("solo con lectura de hoy o de ayer (fecha local del spot)", () => {
  const t = (actualizado) => ({ etiqueta: "no turbia", actualizado, lecturas: 65, percentil: 0.95 });
  assert.equal(lecturaVigente(t("2026-12-02"), HOY), true);
  assert.equal(lecturaVigente(t("2026-12-01"), HOY), true);
  assert.equal(lecturaVigente(t("2026-11-30"), HOY), false, "cámara caída: su última etiqueta se queda en /prevision");
  assert.equal(lecturaVigente(t("2026-12-03"), HOY), false);
  assert.equal(lecturaVigente(t("2026-10-12"), HOY), false);
  assert.equal(lecturaVigente(t("2026-12-01"), "2026-01-01"), false);
  assert.equal(lecturaVigente(t("2026-12-31"), "2027-01-01"), true);
  assert.equal(lecturaVigente({ etiqueta: "rara", actualizado: HOY }, HOY), false);
  assert.equal(lecturaVigente(null, HOY), false);
  assert.equal(lineaAguaHoy(undefined, HOY), "");
  assert.equal(lineaAguaHoy(t("2026-11-20"), HOY, "en"), "");
});

test("recuentos a partir del percentil de clasificarTurbidez, sin inventar", () => {
  // 65 días: la última más clara que 61 de los 64 anteriores.
  const filas = [];
  for (let i = 0; i < 64; i++) filas.push({ spot_slug: "bakio", fecha: `2026-${String(9 + Math.floor(i / 30)).padStart(2, "0")}-${String((i % 30) + 1).padStart(2, "0")}`, saturacion_media: i < 3 ? 90 + i : 10 + (i % 40) });
  filas.push({ spot_slug: "bakio", fecha: HOY, saturacion_media: 80 });
  const t = clasificarTurbidez(filas).bakio;
  assert.equal(t.etiqueta, "no turbia");
  assert.equal(t.lecturas, 65);
  const x = textoAguaHoy(t, HOY, "es");
  assert.equal(x.principal, "💧 Agua hoy: más clara de lo normal (más clara que 61 de sus 64 días anteriores).");
  assert.equal(x.fecha, "Lectura de la cámara del 2 de diciembre.");
  assert.match(x.nota, /no son metros de visibilidad/);

  // La más turbia de todas.
  const turbia = clasificarTurbidez([...filas.slice(0, 64), { spot_slug: "bakio", fecha: HOY, saturacion_media: 1 }]).bakio;
  assert.equal(turbia.etiqueta, "muy turbia");
  assert.equal(textoAguaHoy(turbia, HOY, "es").principal, "💧 Agua hoy: más turbia de lo normal (más turbia que todos sus 64 días anteriores).");
  // La más clara de todas.
  const top = clasificarTurbidez([...filas.slice(0, 64), { spot_slug: "bakio", fecha: HOY, saturacion_media: 200 }]).bakio;
  assert.equal(textoAguaHoy(top, HOY, "es").principal, "💧 Agua hoy: más clara de lo normal (más clara que todos sus 64 días anteriores).");
  // Normal: un tercio central.
  assert.equal(textoAguaHoy({ etiqueta: "turbia", actualizado: HOY, lecturas: 31, percentil: 0.52 }, HOY, "es").principal, "💧 Agua hoy: normal para este spot (más clara que 15 de sus 30 días anteriores).");
  // Sin percentil (o datos raros): solo la etiqueta.
  assert.equal(textoAguaHoy({ etiqueta: "no turbia", actualizado: HOY }, HOY, "es").principal, "💧 Agua hoy: más clara de lo normal.");
  assert.equal(textoAguaHoy({ etiqueta: "no turbia", actualizado: HOY, lecturas: 20, percentil: 7 }, HOY, "es").principal, "💧 Agua hoy: más clara de lo normal.");
});

test("en inglés y en portugués", () => {
  const t = { etiqueta: "no turbia", actualizado: "2026-12-01", lecturas: 65, percentil: 0.95 };
  const en = textoAguaHoy(t, HOY, "en");
  assert.equal(en.principal, "💧 Water today: clearer than usual (clearer than 61 of its previous 64 days).");
  assert.equal(en.fecha, "Camera reading from 1 December.");
  assert.match(en.nota, /not metres of visibility/);
  const pt = textoAguaHoy({ ...t, etiqueta: "muy turbia", percentil: 0.1 }, HOY, "pt");
  assert.equal(pt.principal, "💧 Água hoje: mais turva do que o normal (mais turva do que 58 dos seus 64 dias anteriores).");
  assert.equal(pt.fecha, "Leitura da câmara de 1 de dezembro.");
  assert.match(pt.nota, /não são metros de visibilidade/);
});

test("ficha de spot: la línea va en «Condiciones de hoy», no en título, descripción ni h1", () => {
  const spot = SPOTS.find((s) => s.slug === "bakio");
  const base = { especiesDatos: especies, tipoFondo: null, profundidad: null, caudales: null, camarasApp: {}, cond: null, indice: null, mes: 12, hoy: HOY };
  const turbidez = { etiqueta: "no turbia", actualizado: HOY, lecturas: 65, percentil: 0.95 };
  const con = paginaSpot(spot, SPOTS, { ...base, turbidez });
  const sin = paginaSpot(spot, SPOTS, { ...base, turbidez: { ...turbidez, actualizado: "2026-11-29" } });
  if (!AGUA_CAMARAS_VISIBLE) {
    // Interruptor apagado (assets/js/agua-camaras.js, 2027-01-02): la línea
    // no sale en ningún idioma, ni con lectura de hoy.
    for (const h of [con.html, ...["en", "pt"].map((l) => IB[l].paginaSpot(spot, SPOTS, { ...base, turbidez, spotPrev: null }).html)]) {
      assert.doesNotMatch(h, /agua-hoy|💧 Agua hoy|💧 Water today|💧 Água hoje/);
    }
    return;
  }
  assert.match(con.html, /<section class="tarjeta hoy"[^>]*>[\s\S]*?<p class="agua-hoy"><strong>💧 Agua hoy: más clara de lo normal[\s\S]*?<\/section>/);
  assert.doesNotMatch(sin.html, /agua-hoy/);
  // Mismo título, descripción y h1 con y sin la línea (medidas de SEO en curso).
  const cabeza = (h) => [h.match(/<title>[\s\S]*?<\/title>/)[0], h.match(/<meta name="description"[^>]*>/)[0], h.match(/<h1>[\s\S]*?<\/h1>/)[0]];
  assert.deepEqual(cabeza(con.html), cabeza(sin.html));
  assert.equal(con.titulo, sin.titulo);
  for (const l of ["en", "pt"]) {
    const h = IB[l].paginaSpot(spot, SPOTS, { ...base, turbidez, spotPrev: null }).html;
    assert.match(h, l === "en" ? /<p class="agua-hoy"><strong>💧 Water today: clearer than usual/ : /<p class="agua-hoy"><strong>💧 Água hoje: mais limpa do que o normal/);
    assert.doesNotMatch(IB[l].paginaSpot(spot, SPOTS, { ...base, spotPrev: null }).html, /agua-hoy/);
  }
});
