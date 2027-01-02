// test/embudo-canal.test.js — embudo por canal y página de entrada
// (scripts/kpis/embudo.mjs, lo lanza kpis.yml los lunes). Sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  familiaCampana, grupoFuente, canal, entradaDeAlta, semanaIso, lunesDeSemanaIso, semanaCerrada,
  celda, tasa, calcularEmbudo, markdown, SEMANAS_COHORTE,
} from "../scripts/kpis/embudo.mjs";
import { CLAVES_RECUENTO } from "./sin-recuentos-publicos.test.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const leer = (f) => readFileSync(join(RAIZ, f), "utf8");

test("familias de campaña y canal", () => {
  assert.equal(familiaCampana("seo-nz-fish-kaka-point"), "seo-nz-fish");
  assert.equal(familiaCampana("seo-nz-alert-karitane"), "seo-nz-alert");
  assert.equal(familiaCampana("seo-nz-tides"), "seo-nz-tides");
  assert.equal(familiaCampana("seo-nz"), "seo-nz");
  assert.equal(familiaCampana("bio"), "bio");
  assert.equal(familiaCampana("bio-nz"), "bio");
  assert.equal(familiaCampana("reel-costa-vasca"), "reels");
  assert.equal(familiaCampana("vacia-nz-kaikoura"), "vacia-el-mar");
  assert.equal(familiaCampana("web-mareas"), null, "web-* es de hrefConOrigen: cuenta la fuente");
  assert.equal(familiaCampana(""), null);
  assert.equal(familiaCampana("finde"), "otras-campanas");
  assert.equal(grupoFuente("google"), "google-organico");
  assert.equal(grupoFuente("bing"), "otros-buscadores");
  assert.equal(grupoFuente("desconocido"), "directo");
  assert.equal(grupoFuente(undefined), "directo");
  assert.equal(grupoFuente("whatsapp"), "mensajeria-y-x");
  assert.equal(canal({ fuente: "google", campana: "web-mareas" }), "google-organico");
  assert.equal(canal({ fuente: "google", campana: "seo-nz-fish-kaka-point" }), "seo-nz-fish");
  assert.equal(canal({ fuente: "instagram", campana: "" }), "instagram");
  assert.equal(canal({}), "directo");
});

test("página de entrada de un alta: origen_altas.pagina afinada con la campaña", () => {
  assert.equal(entradaDeAlta({ pagina: "empieza", campana: "web-en_tides" }), "en_tides");
  assert.equal(entradaDeAlta({ pagina: "empieza", campana: "seo-nz-fish-kaka-point" }), "en_tides");
  assert.equal(entradaDeAlta({ pagina: "otra", campana: "seo-nz-spots" }), "en_spots");
  assert.equal(entradaDeAlta({ pagina: "otra", campana: "vacia-cantabria" }), "vacia");
  assert.equal(entradaDeAlta({ pagina: "especies", campana: null }), "especies");
  assert.equal(entradaDeAlta(undefined), "desconocida");
});

test("semanas ISO en hora de Madrid", () => {
  assert.equal(semanaIso("2026-12-28"), "2026-W53");
  assert.equal(semanaIso("2027-01-04"), "2027-W01");
  assert.equal(semanaIso("2026-01-05"), "2026-W02");
  assert.equal(lunesDeSemanaIso("2026-W53"), "2026-12-28");
  assert.equal(lunesDeSemanaIso("2027-W01"), "2027-01-04");
  assert.equal(semanaCerrada("2027-01-04"), "2026-12-28"); // lunes: la semana anterior
  assert.equal(semanaCerrada("2027-01-10"), "2026-12-28"); // domingo: aún no cerrada la suya
  assert.throws(() => lunesDeSemanaIso("2027-1"));
});

test("celdas pequeñas «<5» y tasas solo con celdas grandes", () => {
  assert.equal(celda(0), 0);
  assert.equal(celda(1), "<5");
  assert.equal(celda(4), "<5");
  assert.equal(celda(5), 5);
  assert.equal(celda(null), null);
  assert.equal(tasa(3, 20), null);
  assert.equal(tasa(5, 4), null);
  assert.equal(tasa(0, 10), 0);
  assert.equal(tasa(5, 20), 25);
});

// Datos inventados: semana medida 2026-12-28 → 2027-01-03.
const LUNES = "2026-12-28";
function datos() {
  const perfiles = [], origen = {}, eventos = [], subs = [];
  let n = 0;
  const alta = (dia, o, { usos = [], pago = null } = {}) => {
    const id = `u${n++}`;
    perfiles.push({ id, email: `${id}@x.test`, creado_en: `${dia}T10:00:00Z` });
    if (o) origen[id] = o;
    for (const [d, tipo] of usos) eventos.push({ user_id: id, tipo, creado_en: `${d}T12:00:00Z` });
    if (pago) subs.push({ user_id: id, primer_pago_en: `${pago}T12:00:00Z` });
    return id;
  };
  // Cohorte de hace 6 semanas (2026-11-16): 30 días cerrados.
  for (let i = 0; i < 6; i++) alta("2026-11-16", { fuente: "google", campana: "web-mareas", pagina: "empieza" }, {
    usos: [["2026-11-16", "guardar_favorito"], ["2026-11-17", "ver_mapa"], ["2026-11-24", "ver_mapa"], ["2026-12-17", "ver_mapa"]],
    pago: i < 5 ? "2026-11-30" : null,
  });
  for (let i = 0; i < 2; i++) alta("2026-11-17", { fuente: "instagram", campana: "bio", pagina: "empieza" });
  // Cohorte de la semana medida.
  for (let i = 0; i < 7; i++) alta("2026-12-29", { fuente: "google", campana: "seo-nz-fish-kaka-point", pagina: "empieza" });
  const excluido = alta("2026-12-29", { fuente: "directo" });
  const visitas = [
    { dia: "2026-12-29", pagina: "en_tides", fuente: "google", campana: "", visitas: 120 },
    { dia: "2026-12-29", pagina: "empieza", fuente: "google", campana: "seo-nz-fish-kaka-point", visitas: 30 },
    { dia: "2026-12-30", pagina: "paso_cta", fuente: "google", campana: "", visitas: 40 },
    { dia: "2026-12-30", pagina: "login", fuente: "directo", campana: "", visitas: 9 },
    { dia: "2026-12-20", pagina: "mareas", fuente: "google", campana: "", visitas: 999 },
  ];
  return { perfiles, excluidos: new Set([excluido]), origen, visitas, eventos, subs };
}

test("calcularEmbudo: visitas, cohortes, ventanas pendientes y celdas pequeñas", () => {
  const r = calcularEmbudo(LUNES, datos(), "2027-01-04T05:37:00Z");
  assert.equal(r.semana, "2026-W53");
  assert.equal(r.cohortes.length, SEMANAS_COHORTE);
  // Visitas: sin pasos, sin login, sin días fuera de la semana.
  assert.equal(r.visitas.visitas_paginas, 120);
  assert.equal(r.visitas.visitas_empieza, 30);
  assert.deepEqual(r.visitas.por_entrada, { en_tides: 120 });
  assert.deepEqual(r.semana_por_canal["google-organico"], { visitas_paginas: 120, visitas_empieza: 0, altas: 0, altas_por_100_visitas: null });
  assert.equal(r.semana_por_canal["seo-nz-fish"].altas, 7);
  assert.equal(r.semana_por_canal["seo-nz-fish"].altas_por_100_visitas, 23.3);
  // Semana medida: altas sí; ventanas, pendientes; el excluido no cuenta.
  const c0 = r.cohortes[0];
  assert.equal(c0.total.altas, 7);
  assert.equal(c0.total.activados_7d, null);
  assert.equal(c0.total.retenidos_30d, null);
  assert.equal(c0.por_entrada.en_tides.altas, 7);
  // Hace 6 semanas: todo cerrado.
  const c6 = r.cohortes.find((c) => c.desde === "2026-11-16");
  assert.equal(c6.total.altas, 8);
  assert.equal(c6.total.activados_7d, 6);
  assert.equal(c6.total.retenidos_7d, 6);
  assert.equal(c6.total.retenidos_30d, 6);
  assert.equal(c6.total.premium_30d, 5);
  assert.equal(c6.total.tasas.retencion_30d, 75);
  assert.equal(c6.por_canal.bio.altas, "<5", "2 personas no se publican");
  assert.equal(c6.por_canal.bio.activados_7d, 0);
  assert.equal(c6.por_canal["google-organico"].premium_30d, 5);
  assert.equal(c6.por_canal.bio.tasas.activados_7d, null);
  // Ni ids ni emails en la salida.
  const json = JSON.stringify(r);
  assert.doesNotMatch(json, /u\d+|@x\.test/);
  const md = markdown(r);
  assert.match(md, /2026-W53/);
  assert.match(md, /cohorte 2026-W47/);
  assert.doesNotMatch(md, /@x\.test/);
});

test("kpis.yml: el embudo se escribe solo en comun y el log no lleva cifras", () => {
  const wf = leer(".github/workflows/kpis.yml");
  assert.match(wf, /node scripts\/kpis\/embudo\.mjs/);
  assert.match(wf, /KPIS_DIR: comun\/kpis\/costaviva/);
  assert.match(wf, /inputs\.embudo/);
  const src = leer("scripts/kpis/embudo.mjs");
  assert.match(src, /join\(DIR_KPIS, "embudo"\)/);
  for (const l of src.split("\n").filter((x) => /console\.log/.test(x))) {
    const interp = [...l.matchAll(/\$\{([^}]+)\}/g)].map((m) => m[1]);
    for (const v of interp) assert.ok(["r.semana", "e.message"].includes(v), `el log interpola «${v}»: los logs son públicos`);
  }
  for (const k of ["activados_7d", "retenidos_7d", "retenidos_30d", "premium_30d"]) assert.ok(CLAVES_RECUENTO.includes(k), `${k} en CLAVES_RECUENTO`);
});
