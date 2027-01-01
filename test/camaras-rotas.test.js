// Auditoría de cámaras (2026-12-17): imagen parada del dueño, Cam-Era en su
// almacén nuevo y figura de terceros que no carga escondida sin hueco roto.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CAMARAS_EXTERNAS,
  HORAS_IMAGEN_PARADA,
  SELECTOR_FIGURA_CAMARA,
  htmlCamarasTerceros,
  instalarOcultarCamarasRotas,
  lecturaSaludExterna,
  resultadoComprobacionExterna,
} from "../assets/js/camaras-externas.js";

const AHORA = Date.parse("2026-12-17T15:30:00Z");
const imagen = { modo: "imagen_oficial", imagen: "https://x.test/a.jpg" };
const t = (k) => k;

test("imagen_oficial con Last-Modified de hace más de 48 h = imagen_parada", () => {
  assert.equal(HORAS_IMAGEN_PARADA, 48);
  // Tairua (Cam-Era): latest.jpg del 2026-12-02.
  assert.deepEqual(resultadoComprobacionExterna(imagen, 200, "image/jpeg", "Wed, 02 Dec 2026 23:53:47 GMT", AHORA), { ok: false, motivo: "imagen_parada", desde: "2026-12-02T23:53:47.000Z" });
  // Una noche sin grabar (Pauanui, 8 h) no es parada.
  assert.deepEqual(resultadoComprobacionExterna(imagen, 200, "image/jpeg", "Thu, 17 Dec 2026 07:30:21 GMT", AHORA), { ok: true });
  // Skyline manda la hora actual con un segundo de una cifra.
  assert.deepEqual(resultadoComprobacionExterna(imagen, 200, "image/jpeg", "Thu, 17 Dec 2026 15:33:0 GMT", AHORA), { ok: true });
  // Sin Last-Modified (Napier) o ilegible: como antes.
  assert.deepEqual(resultadoComprobacionExterna(imagen, 200, "image/jpeg", "", AHORA), { ok: true });
  assert.deepEqual(resultadoComprobacionExterna(imagen, 200, "image/jpeg", "ayer", AHORA), { ok: true });
  // Un enlace o un iframe no se miran por fecha (es su página, no la foto).
  assert.deepEqual(resultadoComprobacionExterna({ modo: "enlace" }, 200, "text/html", "Wed, 02 Dec 2026 23:53:47 GMT", AHORA), { ok: true });
  assert.deepEqual(resultadoComprobacionExterna({ modo: "iframe_oficial" }, 200, "text/html", "Wed, 02 Dec 2026 23:53:47 GMT", AHORA), { ok: true });
  // Sigue siendo un fallo normal: el robot la marca tras dos pasadas.
  const bruto = resultadoComprobacionExterna(imagen, 200, "image/jpeg", "Wed, 02 Dec 2026 23:53:47 GMT", AHORA);
  const l = lecturaSaludExterna("ext-x", bruto, { fallosSeguidos: 1, ultimaSenalEn: "2026-12-14T01:30:45Z" }, "2026-12-17T15:30:00Z");
  assert.equal(l.sinSenal, true);
  assert.equal(l.motivo, "imagen_parada");
  assert.equal(l.ultimaSenalEn, "2026-12-14T01:30:45Z");
});

test("el robot de salud pasa el Last-Modified a la comprobación", () => {
  const src = readFileSync(new URL("../scripts/camaras/comprobar-camaras.mjs", import.meta.url), "utf8");
  assert.match(src, /%header\{last-modified\}/);
  assert.match(src, /resultadoComprobacionExterna\(camara, status, tipo, modificada\)/);
});

test("Cam-Era: la imagen sale del almacén que usa hoy su propia web (niwa-cam-era en S3)", () => {
  const cam = CAMARAS_EXTERNAS.filter((c) => c.condiciones === "earth_sciences_camera");
  assert.ok(cam.length >= 2);
  for (const c of cam.filter((c) => c.modo === "imagen_oficial")) {
    assert.match(c.imagen, /^https:\/\/niwa-cam-era\.s3\.ap-southeast-2\.amazonaws\.com\/[A-Za-z]+\/latest\.jpg$/, c.id);
  }
  const fuentes = readFileSync(new URL("../assets/js/camaras-nz.js", import.meta.url), "utf8");
  assert.doesNotMatch(fuentes, /blob\.core\.windows\.net/);
});

test("las figuras de terceros con imagen llevan la clase que esconde las rotas", () => {
  const sky = CAMARAS_EXTERNAS.find((c) => c.modo === "imagen_oficial" && !c.atribucion);
  const nz = CAMARAS_EXTERNAS.find((c) => c.modo === "imagen_oficial" && c.atribucion);
  for (const c of [sky, nz].filter(Boolean)) {
    const html = htmlCamarasTerceros([c], "es", t);
    assert.match(html, /<figure class="camara-(tercero|incrustada)" data-camara=/, c.id);
  }
});

test("una <img> de cámara que no carga esconde su figura (y nada más)", () => {
  let oyente = null;
  let fase = null;
  const doc = { addEventListener: (tipo, fn, captura) => { if (tipo === "error") { oyente = fn; fase = captura; } } };
  assert.equal(instalarOcultarCamarasRotas(doc), true);
  assert.equal(instalarOcultarCamarasRotas(doc), false, "solo una vez");
  assert.equal(fase, true, "en captura: el error de <img> no sube");
  const figura = { hidden: false };
  const img = (sel) => ({ tagName: "IMG", closest: (s) => (s === SELECTOR_FIGURA_CAMARA ? sel : null) });
  oyente({ target: img(figura) });
  assert.equal(figura.hidden, true);
  // Otra imagen de la página (sin figura de cámara) o un <script>: nada.
  assert.doesNotThrow(() => oyente({ target: img(null) }));
  assert.doesNotThrow(() => oyente({ target: { tagName: "SCRIPT" } }));
  assert.doesNotThrow(() => oyente({}));
  assert.equal(instalarOcultarCamarasRotas(null), false);
});
