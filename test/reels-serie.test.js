// Serie horaria de los reels (2026-12-19): scripts/marketing/reels-datos/serie.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { reelsEnVentana, lineaSerie, valorInsight, lineaEmbudo, lineaAltas, diaMadrid, ficheroMes, METRICAS_SERIE } from "../scripts/marketing/reels-datos/serie.mjs";

const AHORA = Date.parse("2026-12-19T12:17:00Z");

test("reelsEnVentana: solo reels de Instagram de menos de 7 días, con su cuenta", () => {
  const posts = [
    { postId: "1", red: "instagram", fecha: "2026-12-18T12:02:07Z", issueNumber: "962", campana: "20261218-reel-datos-temporal-galicia-rias-baixas" },
    { postId: "2", red: "instagram", fecha: "2026-12-18T19:01:54Z", issueNumber: "974", campana: "20261219-reel-drain-kaikoura" }, // sin «-nz»: la cuenta, de la lista de NZ
    { postId: "3", red: "instagram", fecha: "2026-12-12T12:16:00Z", campana: "20261212-reel-viejo" }, // 7 días y 1 min
    { postId: "4", red: "instagram", fecha: "2026-12-18T10:00:00Z", campana: "20261218-post-especie" }, // no es reel
    { postId: "5", red: "facebook", fecha: "2026-12-18T10:00:00Z", campana: "20261218-reel-x" },
    { postId: "6", red: "instagram", fecha: "2026-12-20T10:00:00Z", campana: "20261220-reel-futuro" },
  ];
  const medios = [
    { id: "1", cuenta: "es", media_product_type: "REELS", timestamp: "2026-12-18T12:02:07+0000" },
    { id: "2", cuenta: "nz", media_product_type: "REELS", timestamp: "2026-12-18T19:01:54+0000" },
    { id: "9", cuenta: "nz", media_product_type: "REELS", timestamp: "2026-12-17T08:00:00+0000" },
    { id: "10", cuenta: "nz", media_product_type: "FEED", timestamp: "2026-12-17T08:00:00+0000" },
    { id: "11", cuenta: "es", media_product_type: "REELS", timestamp: "2026-12-01T08:00:00+0000" },
  ];
  const r = reelsEnVentana(posts, medios, AHORA);
  assert.deepEqual(r.map((x) => x.media_id), ["9", "1", "2"]);
  assert.equal(r.find((x) => x.media_id === "1").issue, 962);
  assert.equal(r.find((x) => x.media_id === "1").cuenta, "es");
  assert.equal(r.find((x) => x.media_id === "2").cuenta, "nz");
  assert.equal(r.find((x) => x.media_id === "9").campana, null);
});

test("lineaSerie: horas desde la publicación y todas las métricas (null si faltan)", () => {
  const reel = { media_id: "1", cuenta: "es", campana: "c", issue: 962, publicado: "2026-12-18T12:02:00Z" };
  const l = lineaSerie(reel, { views: 120, reach: 90 }, AHORA);
  assert.equal(l.t, "2026-12-19T12:17:00.000Z");
  assert.equal(l.horas_desde_publicacion, 24.3);
  assert.equal(l.views, 120);
  assert.equal(l.saved, null);
  for (const m of METRICAS_SERIE) assert.ok(m in l, m);
  assert.ok(!("follows" in lineaSerie(reel, {}, AHORA, ["views"])));
});

test("valorInsight: values[0] o total_value", () => {
  assert.equal(valorInsight({ data: [{ name: "views", values: [{ value: 5 }] }] }, "views"), 5);
  assert.equal(valorInsight({ data: [{ name: "reach", total_value: { value: 7 } }] }, "reach"), 7);
  assert.equal(valorInsight({ data: [] }, "reach"), null);
});

test("lineaEmbudo: acumulados del día de Madrid por página y fuente, altas del día", () => {
  const ahora = Date.parse("2026-12-19T23:30:00Z"); // ya 20/12 en Madrid
  assert.equal(diaMadrid(ahora), "2026-12-20");
  const e = lineaEmbudo([
    { pagina: "empieza", fuente: "instagram", visitas: 3 },
    { pagina: "empieza", fuente: "otro", visitas: 2 },
    { pagina: "paso_cta", fuente: "instagram", visitas: 1 },
    { pagina: "mareas", fuente: "google", visitas: 50 },
  ], ahora);
  assert.equal(e.dia, "2026-12-20");
  assert.deepEqual(e.empieza, { total: 5, fuentes: { instagram: 3, otro: 2 } });
  assert.equal(e.paso_cta.total, 1);
  assert.equal(e.paso_alta_enlace.total, 0);
  assert.ok(!("mareas" in e));
  // Repo público: ningún recuento de personas en la línea del embudo.
  assert.ok(!("altas_dia" in e) && !("usuarios_total" in e));
  const a = lineaAltas(["2026-12-19T23:10:00Z", "2026-12-19T22:00:00Z", "2026-10-01T10:00:00Z"], ahora);
  assert.equal(a.dia, "2026-12-20");
  assert.equal(a.altas_dia, 1);
  assert.equal(a.usuarios_total, 3);
});

test("reels-serie.yml: las altas van a comun (privado), nunca al repo", () => {
  const wf = readFileSync(new URL("../.github/workflows/reels-serie.yml", import.meta.url), "utf8");
  assert.match(wf, /EMBUDO_PRIVADO: \$\{\{ runner\.temp \}\}\//);
  assert.match(wf, /repository: Mikel1972\/comun/);
  assert.match(wf, /kpis\/costaviva\/embudo-horario/);
});

test("ficheroMes: un fichero por mes", () => {
  assert.match(ficheroMes("/d", AHORA), /\/d\/2026-12\.jsonl$/);
});
