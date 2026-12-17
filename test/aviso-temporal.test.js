// test/aviso-temporal.test.js — aviso de temporal (2026-12-17, CLAUDE.md
// «Aviso de temporal»): lógica del robot, textos de la ventana y del email,
// y las guardas del envío. Sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ZONAS, UMBRAL, analizarZona, construirAviso, asignarSpots, nivelDe, textoPeor, esFinDeSemana,
  resumenAviso, avisoVigente, peorNucleo, enlaceWhatsApp, enlaceVer, textoCompartir, TEXTOS,
} from "../assets/js/aviso-temporal.js";
import { htmlVentana } from "../assets/js/aviso-temporal-popup.js";
import { emailTemporal, enlaceBajaTemporal, paginaBajaTemporal, avisoTemporalActivo } from "../functions/_lib/aviso-temporal-email.js";
import { ejecutarAvisoTemporal, LOTE, limiteDe, temporalFuerte } from "../functions/avisar-temporal.js";
import { darDeBajaTemporal } from "../functions/baja-temporal.js";
import { calcular } from "../scripts/temporal/calcular-aviso.mjs";
import { esRutaPermitida } from "../functions/_lib/rutas-publicas.js";

const H = 3600e3;
const AHORA = Date.parse("2026-12-17T20:10:00Z"); // jueves
const zona = (id) => ZONAS.find((z) => z.id === id);
const TOKEN = "3f2b8c1e-9a7d-4e21-b0c4-5d6e7f8a9b0c";

// Series horarias de /meteo (UTC) desde el jueves 17 a las 00:00, 120 h.
function respuesta(variable, valor, extra = {}) {
  const t0 = Date.parse("2026-12-17T00:00:00Z");
  const time = [];
  const vals = [];
  const otros = Object.fromEntries(Object.keys(extra).map((k) => [k, []]));
  for (let i = 0; i < 120; i++) {
    const t = t0 + i * H;
    time.push(new Date(t).toISOString().slice(0, 16));
    vals.push(valor(t));
    for (const [k, f] of Object.entries(extra)) otros[k].push(f(t));
  }
  return { hourly: { time, [variable]: vals, ...otros } };
}
// Temporal: sube desde el sábado 12 UTC, pico el domingo 01 UTC, baja el lunes.
const PICO = Date.parse("2026-12-20T01:00:00Z");
const olaTemporal = (max) => (t) => Math.max(1.5, max - Math.abs(t - PICO) / H * 0.12);
const marine = (max) => respuesta("wave_height", olaTemporal(max), { wave_period: () => 15 });
const calma = () => respuesta("wave_height", () => 1.2, { wave_period: () => 8 });
const viento = (max = 40) => respuesta("wind_gusts_10m", () => max, { wind_speed_10m: () => max * 0.6 });

test("umbrales: 4 m en el Atlántico, 3 m en el Mediterráneo, 80 km/h de racha; colores por ola y racha", () => {
  assert.equal(UMBRAL.olaAtlantico, 4);
  assert.equal(UMBRAL.olaMediterraneo, 3);
  const atl = zona("bizkaia");
  const med = zona("valencia_castellon");
  assert.equal(nivelDe(3.9, 50, atl), null);
  assert.equal(nivelDe(4, 50, atl), "naranja");
  assert.equal(nivelDe(3, 50, med), "naranja");
  assert.equal(nivelDe(6.1, 50, atl), "rojo");
  assert.equal(nivelDe(8, 50, atl), "morado");
  assert.equal(nivelDe(1, 80, med), "naranja");
  assert.equal(nivelDe(1, 102, med), "rojo");
  assert.equal(nivelDe(9, 102, atl), "morado");
});

test("zonas: España y Portugal (sin Nueva Zelanda), ids únicos, puntos en la península, Canarias y Baleares", () => {
  assert.equal(new Set(ZONAS.map((z) => z.id)).size, ZONAS.length);
  for (const z of ZONAS) {
    assert.ok(["ES", "PT"].includes(z.pais), z.id);
    assert.ok(z.puntoMar[0] > 27 && z.puntoMar[0] < 44.5 && z.puntoMar[1] > -19 && z.puntoMar[1] < 5, z.id);
    for (const l of ["es", "en", "pt"]) assert.ok(z.nombre[l], `${z.id} ${l}`);
  }
  assert.ok(ZONAS.some((z) => z.pais === "PT" && z.tz === "Europe/Lisbon"));
  assert.equal(zona("canarias").tz, "Atlantic/Canary");
});

test("analizarZona: máximos de las próximas 96 h, pico, lo peor y nivel", () => {
  const r = analizarZona(zona("costa_da_morte"), marine(9.9), viento(88), { ahora: AHORA });
  assert.equal(r.activo, true);
  assert.equal(r.nivel, "morado");
  assert.equal(r.ola, 9.9);
  assert.equal(r.periodo, 15);
  assert.equal(r.racha, 88);
  assert.equal(r.pico, "2026-12-20T01:00Z");
  assert.equal(r.por, "ola");
  // ≥ 85 % de 9,9 = 8,415 → |t-pico| ≤ 12 h (0,12 m/h)
  assert.equal(r.peor.desde, "2026-12-19T13:00Z");
  assert.equal(r.peor.hasta, "2026-12-20T14:00Z");
  assert.ok(r.desde < r.peor.desde && r.hasta > r.peor.hasta);
});

test("analizarZona: sin temporal, inactiva; solo racha en el Mediterráneo, por racha; sin datos, error", () => {
  const nada = analizarZona(zona("cataluna"), calma(), viento(50), { ahora: AHORA });
  assert.equal(nada.activo, false);
  assert.equal(nada.ola, 1.2);
  const racha = analizarZona(zona("baleares"), calma(), viento(85), { ahora: AHORA });
  assert.equal(racha.activo, true);
  assert.equal(racha.por, "racha");
  assert.equal(racha.nivel, "naranja");
  // Ola de 3,2 m: temporal en el Mediterráneo, no en el Cantábrico.
  const tres = respuesta("wave_height", () => 3.2, { wave_period: () => 7 });
  assert.equal(analizarZona(zona("murcia_alicante"), tres, viento(40), { ahora: AHORA }).activo, true);
  assert.equal(analizarZona(zona("gipuzkoa"), tres, viento(40), { ahora: AHORA }).activo, false);
  assert.throws(() => analizarZona(zona("gipuzkoa"), {}, {}, { ahora: AHORA }), /sin datos/);
});

test("analizarZona: lo que ya pasó o queda más allá de 96 h no cuenta", () => {
  const pasado = respuesta("wave_height", (t) => (t < AHORA - 2 * H ? 9 : 1), { wave_period: () => 10 });
  assert.equal(analizarZona(zona("bizkaia"), pasado, viento(40), { ahora: AHORA }).activo, false);
  const lejos = respuesta("wave_height", (t) => (t > AHORA + 97 * H ? 9 : 1), { wave_period: () => 10 });
  assert.equal(analizarZona(zona("bizkaia"), lejos, viento(40), { ahora: AHORA }).activo, false);
});

const SPOTS = [
  { slug: "mundaka", lat: 43.4047, lon: -2.6989 },
  { slug: "camarinas", lat: 43.13, lon: -9.18 },
  { slug: "nazare", lat: 39.6, lon: -9.07 },
  { slug: "valencia", lat: 39.46, lon: -0.32 },
  { slug: "laspalmas", lat: 28.13, lon: -15.43 },
  { slug: "piha", lat: -36.95, lon: 174.47 }, // NZ: fuera
];

test("asignarSpots: cada spot a su zona más cercana; los de NZ, a ninguna", () => {
  const a = asignarSpots(SPOTS);
  assert.deepEqual(a.get("bizkaia").spots, ["mundaka"]);
  assert.deepEqual(a.get("nazare_peniche").spots, ["nazare"]);
  assert.deepEqual(a.get("valencia_castellon").spots, ["valencia"]);
  assert.deepEqual(a.get("canarias").spots, ["laspalmas"]);
  assert.ok(![...a.values()].some((e) => e.spots.includes("piha")));
  assert.equal(a.get("bizkaia").spot, "mundaka");
});

function avisoDeEjemplo(anterior = null, ahora = AHORA) {
  const resultados = [
    analizarZona(zona("costa_da_morte"), marine(9.9), viento(88), { ahora }),
    analizarZona(zona("bizkaia"), marine(6.8), viento(101), { ahora }),
    analizarZona(zona("nazare_peniche"), marine(8.8), viento(70), { ahora }),
    analizarZona(zona("valencia_castellon"), calma(), viento(40), { ahora }),
  ];
  return construirAviso(resultados, { ahora, anterior, spots: SPOTS });
}

test("construirAviso: activo, zonas ordenadas por gravedad, lo peor y máximos; primera clave generado_en", () => {
  const a = avisoDeEjemplo();
  assert.equal(Object.keys(a)[0], "generado_en");
  assert.equal(a.activo, true);
  assert.match(a.id, /^temporal-2026-12-\d\d$/);
  assert.deepEqual(a.zonas.map((z) => z.id), ["costa_da_morte", "nazare_peniche", "bizkaia"]);
  assert.deepEqual(a.zonas.map((z) => z.nivel), ["morado", "morado", "rojo"]);
  assert.deepEqual(a.max, { ola: 9.9, racha: 101 });
  assert.equal(a.zonas[0].spot, "camarinas");
  assert.ok(a.peor.desde >= "2026-12-19" && a.peor.hasta <= "2026-12-21");
  assert.ok(JSON.stringify(a).length < 8000, "JSON pequeño");
});

test("construirAviso: sin temporal, activo:false y sin zonas; recuerda el último para no repetir id", () => {
  const prev = avisoDeEjemplo();
  const nada = construirAviso([analizarZona(zona("cataluna"), calma(), viento(40), { ahora: AHORA })], { ahora: AHORA, anterior: prev });
  assert.equal(nada.activo, false);
  assert.deepEqual(nada.zonas, []);
  assert.equal(nada.id, null);
  assert.deepEqual(nada.ultimo, { id: prev.id, hasta: prev.hasta });
  assert.equal(avisoVigente(nada, AHORA), false);
});

test("id: el mismo temporal sigue con su id (aunque desaparezca una pasada); otro temporal días después, id nuevo", () => {
  const a = avisoDeEjemplo();
  const b = avisoDeEjemplo(a, AHORA + 3 * H);
  assert.equal(b.id, a.id);
  const hueco = construirAviso([], { ahora: AHORA + 6 * H, anterior: b });
  const c = avisoDeEjemplo(hueco, AHORA + 9 * H);
  assert.equal(c.id, a.id, "reaparece: mismo temporal");
  const viejo = { activo: false, ultimo: { id: "temporal-2026-12-01", hasta: "2026-12-03T00:00Z" } };
  assert.notEqual(avisoDeEjemplo(viejo).id, "temporal-2026-12-01");
});

test("peorNucleo: las horas en que al menos la mitad de las zonas están en lo peor", () => {
  const p = peorNucleo([
    { peor: { desde: "2026-12-19T18:00Z", hasta: "2026-12-20T12:00Z" } },
    { peor: { desde: "2026-12-19T22:00Z", hasta: "2026-12-20T16:00Z" } },
    { peor: { desde: "2026-12-20T20:00Z", hasta: "2026-12-21T06:00Z" } },
  ]);
  assert.deepEqual(p, { desde: "2026-12-19T22:00Z", hasta: "2026-12-20T12:00Z" });
  assert.equal(peorNucleo([]), null);
});

test("textoPeor: «sábado por la noche y domingo» en es/en/pt (hora de Madrid y de Lisboa)", () => {
  const peor = { desde: "2026-12-19T19:00Z", hasta: "2026-12-20T15:00Z" }; // sáb 20:00 → dom 16:00 en Madrid
  assert.equal(textoPeor(peor, { idioma: "es", ahora: AHORA }), "sábado por la noche y domingo");
  assert.equal(textoPeor(peor, { idioma: "en", ahora: AHORA }), "Saturday night and Sunday");
  assert.equal(textoPeor({ desde: "2026-12-19T20:00Z", hasta: "2026-12-20T16:00Z" }, { idioma: "pt", tz: "Europe/Lisbon", ahora: AHORA }), "sábado à noite e domingo");
  assert.equal(textoPeor({ desde: "2026-12-17T20:00Z", hasta: "2026-12-17T23:00Z" }, { idioma: "es", ahora: AHORA }), "esta noche");
  assert.equal(textoPeor({ desde: "2026-12-21T00:00Z", hasta: "2026-12-21T04:00Z" }, { idioma: "es", ahora: AHORA }), "madrugada del lunes");
  assert.equal(textoPeor({ desde: "2026-12-19T12:00Z", hasta: "2026-12-19T22:00Z" }, { idioma: "es", ahora: AHORA }), "sábado (tarde y noche)");
});

test("esFinDeSemana: sábado/domingo o viernes desde las 18:00; entre semana, no", () => {
  assert.equal(esFinDeSemana({ desde: "2026-12-19T19:00Z", hasta: "2026-12-20T15:00Z" }), true);
  assert.equal(esFinDeSemana({ desde: "2026-12-18T18:00Z", hasta: "2026-12-18T20:00Z" }), true);
  assert.equal(esFinDeSemana({ desde: "2026-12-22T06:00Z", hasta: "2026-12-23T06:00Z" }), false);
});

test("resumen: la copia de Mikel con las cifras y zonas del temporal; sus zonas primero", () => {
  const a = avisoDeEjemplo();
  const r = resumenAviso(a, { idioma: "es", ahora: AHORA });
  assert.equal(r.titulo, "🌊 Temporal este fin de semana");
  assert.equal(r.grande, "Hasta 9 m de ola · rachas de 100 km/h");
  assert.match(r.peor, /^Lo peor: .*domingo/);
  assert.equal(r.casa, "No es un buen fin de semana para el mar. Buen momento para quedarte en casa con la familia, comer sin prisas o hacer ese deporte que tenías pendiente.");
  assert.equal(r.rocas, "🪨 Ni rocas ni espigones: el mar de fondo barre todo lo que está cerca del agua.");
  assert.equal(r.barco, "⚓ ¿Tienes barco? Revisa hoy las amarras y las defensas, dobla los cabos y recoge lo que pueda volar de cubierta.");
  assert.deepEqual(r.oficiales.map((o) => o.nombre), ["AEMET", "IPMA"]);
  assert.equal(r.zonas[0].ola, "9,9 m");
  assert.equal(r.zonas[0].color, "#7B2CBF");
  assert.match(r.zonas[0].pico, /^pico dom 02:00$/);
  const suyo = resumenAviso(a, { idioma: "es", favoritos: ["mundaka"], ahora: AHORA });
  assert.equal(suyo.zonas[0].id, "bizkaia");
  assert.equal(suyo.zonas[0].tuya, true);
  // Sus cifras dicen de qué zona son y debajo va la de toda la costa
  // (no choca con las zonas más fuertes del cuadro).
  assert.equal(suyo.grande, "En Bizkaia, hasta 6,8 m de ola · rachas de 100 km/h");
  assert.equal(suyo.general, "En toda la costa: hasta 9 m de ola · rachas de 100 km/h");
  assert.equal(r.general, "", "sin zonas suyas, una sola línea");
  assert.match(textoCompartir(suyo), /: hasta 9 m de ola y rachas de 100 km\/h\./, "WhatsApp: cifras de toda la costa");
  assert.equal(suyo.spot, "mundaka");
  const pt = resumenAviso(a, { idioma: "pt", ahora: AHORA });
  assert.equal(pt.titulo, "🌊 Temporal este fim de semana");
  assert.deepEqual(pt.oficiales.map((o) => o.nombre), ["IPMA", "AEMET"]);
  assert.equal(resumenAviso(a, { idioma: "en", ahora: AHORA }).grande, "Waves up to 9 m · gusts of 100 km/h");
});

test("estos días (no fin de semana) y temporal solo de viento", () => {
  const martes = Date.parse("2026-12-22T00:00:00Z");
  const a = { activo: true, id: "x", generado_en: new Date(martes).toISOString(), peor: { desde: "2026-12-22T10:00Z", hasta: "2026-12-22T18:00Z" },
    zonas: [{ id: "baleares", nombre: { es: "Baleares" }, pais: "ES", tz: "Europe/Madrid", nivel: "naranja", ola: 2.1, racha: 86, pico: "2026-12-22T14:00Z", spots: [] }] };
  const r = resumenAviso(a, { idioma: "es", ahora: martes });
  assert.equal(r.titulo, "🌊 Temporal estos días");
  assert.equal(r.grande, "Rachas de 85 km/h");
  assert.match(r.casa, /^No son buenos días para el mar\./);
});

test("compartir por WhatsApp: texto corto con el enlace de costaviva.org y utm", () => {
  const r = resumenAviso(avisoDeEjemplo(), { idioma: "es", ahora: AHORA });
  const t = textoCompartir(r);
  assert.match(t, /^🌊 Temporal este fin de semana: hasta 9 m de ola y rachas de 100 km\/h\. Lo peor: /);
  assert.match(t, /https:\/\/costaviva\.org\/empieza\?utm_source=whatsapp&utm_medium=social&utm_campaign=temporal$/);
  assert.ok(t.length < 400);
  assert.match(enlaceWhatsApp(r), /^https:\/\/wa\.me\/\?text=/);
  assert.equal(enlaceVer(r), "/?spot=camarinas");
  assert.equal(enlaceVer(r, { conSesion: false }), "/spots/camarinas");
});

test("avisoVigente: caducado (> 12 h), inactivo o ya pasado → no se enseña", () => {
  const a = avisoDeEjemplo();
  assert.equal(avisoVigente(a, AHORA), true);
  assert.equal(avisoVigente(a, AHORA + 13 * H), false);
  assert.equal(avisoVigente({ ...a, activo: false }, AHORA), false);
  assert.equal(avisoVigente({ ...a, hasta: "2026-12-17T19:00Z" }, AHORA), false);
  assert.equal(avisoVigente(null, AHORA), false);
});

test("ventana: diálogo con título, cifras, consejos, zonas, tres botones y pie; escapa y sin on*=", () => {
  const a = avisoDeEjemplo();
  a.zonas[0].nombre = { es: "<img src=x onerror=alert(1)>" };
  const html = htmlVentana(resumenAviso(a, { idioma: "es", ahora: AHORA }));
  assert.ok(!/<img/.test(html));
  assert.ok(!/<[^>]*\son[a-z]+=/i.test(html), "sin atributos on*=");
  for (const t of ["🌊 Temporal este fin de semana", "Hasta 9 m de ola · rachas de 100 km/h", "Ver cómo llega, hora a hora", "📲 Avísale a tu cuadrilla", "Entendido", "Previsión Costaviva (Copernicus Marine y MET Norway). Consulta también los avisos oficiales de"]) {
    assert.ok(html.includes(t), `falta: ${t}`);
  }
  assert.match(html, /id="tpTitulo"/);
  assert.match(html, /data-nivel="morado"/);
  assert.match(html, /https:\/\/www\.aemet\.es/);
  assert.match(html, /https:\/\/www\.ipma\.pt/);
  assert.match(html, /aria-label="Cerrar"/);
});

test("email: asunto, cuadro de zonas en tablas con estilos en línea, texto plano y baja en un clic", () => {
  const a = avisoDeEjemplo();
  const e = emailTemporal(a, { idioma: "es", favoritos: ["nazare"], token: TOKEN, ahora: AHORA });
  assert.equal(e.asunto, "🌊 Temporal este fin de semana: mejor en tierra");
  assert.match(e.html, /<table role="presentation"/);
  assert.ok(!/<style|<link|<script|class="/.test(e.html), "sin CSS externo ni clases ni scripts");
  assert.match(e.html, /background:#7B2CBF/);
  assert.match(e.html, /Nazaré y Peniche <span[^>]*>★ tu spot/);
  assert.ok(e.html.indexOf("Nazaré y Peniche <span") < e.html.indexOf("Costa da Morte"), "su zona primero");
  assert.match(e.html, /En Nazaré y Peniche, hasta 8,8 m de ola[\s\S]*En toda la costa: hasta 9 m de ola[\s\S]*Zonas afectadas/);
  assert.match(e.html, /utm_campaign=temporal/);
  assert.match(e.html, /\/\?spot=nazare&amp;utm_source=email/);
  const baja = `https://costaviva.org/baja-temporal?t=${TOKEN}&l=es`;
  assert.ok(e.html.includes(baja.replace(/&/g, "&amp;")));
  assert.ok(e.texto.includes(baja));
  assert.equal(e.cabeceras["List-Unsubscribe"], `<${baja}>`);
  assert.equal(e.cabeceras["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  for (const t of ["En Nazaré y Peniche, hasta 8,8 m de ola", "En toda la costa: hasta 9 m de ola", "Ni rocas ni espigones", "¿Tienes barco?", "AEMET", "IPMA", "Te llega este aviso porque"]) assert.ok(e.texto.includes(t), t);
  assert.equal(emailTemporal(a, { idioma: "en", ahora: AHORA }).asunto, "🌊 Storm this weekend: better stay ashore");
  assert.equal(emailTemporal(a, { idioma: "pt", ahora: AHORA }).asunto, "🌊 Temporal este fim de semana: melhor em terra");
  const prueba = emailTemporal(a, { idioma: "es", ahora: AHORA });
  assert.deepEqual(prueba.cabeceras, {}, "la muestra no lleva baja personal");
  assert.equal(enlaceBajaTemporal(TOKEN, "de"), `https://costaviva.org/baja-temporal?t=${TOKEN}&l=es`);
  assert.match(paginaBajaTemporal(true, "pt"), /já não lhe enviaremos/);
});

test("email: escapa los nombres", () => {
  const a = avisoDeEjemplo();
  a.zonas[0].nombre = { es: "<b>x</b>" };
  assert.ok(!emailTemporal(a, { token: TOKEN, ahora: AHORA }).html.includes("<b>x</b>"));
});

// ---------------- guardas del envío ----------------
const ENV = { AVISO_TEMPORAL_ACTIVO: "true", SUPABASE_SERVICE_ROLE_KEY: "k", RESEND_API_KEY: "r" };
const resp = (cuerpo, status = 200) => ({ ok: status < 300, status, json: async () => cuerpo, text: async () => JSON.stringify(cuerpo) });

function simulador({ candidatos = [], reservar = () => "2026-12-17T20:00:00Z", fallaEnvio = () => false, faltaMigracion = false } = {}) {
  const s = { rpc: [], enviados: [] };
  s.fetchImpl = async (url, op) => {
    const nombre = url.split("/rpc/")[1];
    const args = JSON.parse(op.body);
    s.rpc.push({ nombre, args });
    if (nombre === "usuarios_aviso_temporal_pendientes") {
      if (faltaMigracion) return resp({ code: "PGRST202", message: "Could not find the function" }, 404);
      return resp(candidatos);
    }
    if (nombre === "reservar_aviso_temporal") return resp(reservar(args));
    if (nombre === "anular_reserva_aviso_temporal") return resp(null);
    throw new Error(`rpc inesperada ${nombre}`);
  };
  s.enviar = async (env, m) => {
    if (fallaEnvio(m)) return { ok: false, error: "Resend respondió 500" };
    s.enviados.push(m);
    return { ok: true, id: "x" };
  };
  return s;
}
const candidato = (i, extra = {}) => ({ id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, email: `u${i}@ejemplo.com`, idioma: "es", token: TOKEN, spots: [], ...extra });
const correr = (s, opciones = {}) => ejecutarAvisoTemporal({
  env: ENV, ahora: AHORA, fetchImpl: s.fetchImpl, enviar: s.enviar, esperar: async () => {}, leerAviso: async () => avisoDeEjemplo(), ...opciones,
});

test("interruptor apagado: no lee nada ni envía nada", async () => {
  const s = simulador({ candidatos: [candidato(1)] });
  const r = await correr(s, { env: { ...ENV, AVISO_TEMPORAL_ACTIVO: "false" }, leerAviso: async () => { throw new Error("no debería leer"); } });
  assert.deepEqual(r, { status: 200, cuerpo: { omitido: "apagado" } });
  assert.equal(s.rpc.length + s.enviados.length, 0);
  assert.equal(avisoTemporalActivo({}), false);
  assert.equal(avisoTemporalActivo({ AVISO_TEMPORAL_ACTIVO: "1" }), false);
});

test("modo prueba: un solo email a esa dirección, sin usuarios ni base de datos, también con el interruptor apagado", async () => {
  const s = simulador({ candidatos: [candidato(1), candidato(2)] });
  const r = await correr(s, { env: { RESEND_API_KEY: "r" }, cuerpo: { prueba: "mikel@ejemplo.com", idioma: "pt" } });
  assert.equal(r.status, 200);
  assert.equal(r.cuerpo.enviado, true);
  assert.equal(s.rpc.length, 0);
  assert.equal(s.enviados.length, 1);
  assert.equal(s.enviados[0].to, "mikel@ejemplo.com");
  assert.match(s.enviados[0].subject, /^\[PRUEBA\] 🌊 Temporal este fim de semana/);
  assert.ok(s.enviados[0].html && s.enviados[0].text);
  const mala = await correr(s, { cuerpo: { prueba: "a@b.com, c@d.com" } });
  assert.equal(mala.status, 400);
  assert.equal(s.enviados.length, 1);
});

test("sin temporal, temporal flojo o ya pasado: no se envía", async () => {
  const s = simulador({ candidatos: [candidato(1)] });
  assert.equal((await correr(s, { leerAviso: async () => ({ activo: false }) })).cuerpo.omitido, "sin_temporal");
  const viejo = { ...avisoDeEjemplo(), generado_en: new Date(AHORA - 9 * H).toISOString() };
  assert.equal((await correr(s, { leerAviso: async () => viejo })).cuerpo.omitido, "sin_temporal");
  const flojo = { ...avisoDeEjemplo(), zonas: avisoDeEjemplo().zonas.map((z) => ({ ...z, nivel: "naranja" })) };
  assert.equal((await correr(s, { leerAviso: async () => flojo })).cuerpo.omitido, "temporal_flojo");
  assert.equal(temporalFuerte(flojo, "naranja"), true);
  const pasado = { ...avisoDeEjemplo(), peor: { desde: "2026-12-17T10:00Z", hasta: "2026-12-17T18:00Z" } };
  assert.equal((await correr(s, { leerAviso: async () => pasado })).cuerpo.omitido, "ya_pasado");
  assert.equal(s.enviados.length, 0);
});

test("sin la migración: 200 migracion_pendiente", async () => {
  const s = simulador({ faltaMigracion: true });
  assert.deepEqual((await correr(s)).cuerpo, { omitido: "migracion_pendiente" });
});

test("guarda de volumen: por encima del límite no se envía ninguno", async () => {
  const s = simulador({ candidatos: Array.from({ length: 301 }, (_, i) => candidato(i)) });
  const r = await correr(s);
  assert.equal(r.status, 502);
  assert.equal(r.cuerpo.error, "por encima del límite");
  assert.equal(s.enviados.length, 0);
  assert.ok(!s.rpc.some((x) => x.nombre === "reservar_aviso_temporal"));
  assert.equal(limiteDe({ AVISO_TEMPORAL_LIMITE: "50" }), 50);
  assert.equal(limiteDe({ AVISO_TEMPORAL_LIMITE: "999999" }), 2000);
});

test("reserva antes de enviar, por lotes, y si Resend falla se anula la reserva", async () => {
  const s = simulador({
    candidatos: Array.from({ length: 20 }, (_, i) => candidato(i, i === 0 ? { spots: ["mundaka"], idioma: "en" } : {})),
    reservar: (a) => (a.p_user_id.endsWith("000000000003") ? null : "2026-12-17T20:00:00Z"),
    fallaEnvio: (m) => m.to === "u5@ejemplo.com",
  });
  const r = await correr(s);
  assert.equal(r.status, 502);
  assert.equal(r.cuerpo.lote, LOTE);
  assert.equal(r.cuerpo.enviados, LOTE - 2);
  assert.equal(r.cuerpo.ya_avisados, 1);
  assert.equal(r.cuerpo.fallos, 1);
  assert.equal(r.cuerpo.restantes, 20 - LOTE + 1);
  const orden = s.rpc.map((x) => x.nombre);
  assert.equal(orden.filter((n) => n === "reservar_aviso_temporal").length, LOTE);
  const anulada = s.rpc.find((x) => x.nombre === "anular_reserva_aviso_temporal");
  assert.equal(anulada.args.p_user_id, candidato(5).id);
  assert.equal(anulada.args.p_temporal, avisoDeEjemplo().id);
  assert.equal(s.rpc.find((x) => x.nombre === "usuarios_aviso_temporal_pendientes").args.p_temporal, avisoDeEjemplo().id);
  assert.equal(s.enviados[0].subject, "🌊 Storm this weekend: better stay ashore");
  assert.match(s.enviados[0].html, /Bizkaia <span[^>]*>★ your spot/);
  assert.ok(s.enviados[0].headers["List-Unsubscribe"]);
  assert.ok(s.enviados.every((m) => !m.subject.startsWith("[PRUEBA]")));
});

test("baja: solo con token válido llama a baja_aviso_temporal", async () => {
  const llamadas = [];
  const f = async (url, op) => { llamadas.push([url, JSON.parse(op.body)]); return resp(true); };
  assert.equal(await darDeBajaTemporal({ SUPABASE_SERVICE_ROLE_KEY: "k" }, "nada", f), false);
  assert.equal(llamadas.length, 0);
  assert.equal(await darDeBajaTemporal({ SUPABASE_SERVICE_ROLE_KEY: "k" }, TOKEN, f), true);
  assert.match(llamadas[0][0], /rpc\/baja_aviso_temporal$/);
  assert.deepEqual(llamadas[0][1], { p_token: TOKEN });
});

test("rutas públicas: el endpoint (con X-Cron-Secret) y la baja", () => {
  assert.equal(esRutaPermitida("/avisar-temporal"), true);
  assert.equal(esRutaPermitida("/baja-temporal"), true);
  assert.equal(esRutaPermitida("/fg/avisos/temporal.json"), true);
});

test("robot: pide nuestra API (nunca Open-Meteo), cuenta errores y publica el aviso", async () => {
  const urls = [];
  const pedir = async (url) => {
    urls.push(url);
    if (url.includes("cataluna") || url.includes("latitude=41.6&")) throw new Error("HTTP 502");
    return url.includes("/meteo/marine") ? marine(url.includes("latitude=42.9&") ? 9.9 : 2) : viento(40);
  };
  const { aviso, errores } = await calcular({ base: "https://costaviva.test", ahora: AHORA, pedir, anterior: null });
  assert.ok(urls.every((u) => u.startsWith("https://costaviva.test/meteo/")));
  assert.ok(!urls.some((u) => /open-meteo/i.test(u)));
  assert.equal(errores.length, 1);
  assert.equal(aviso.activo, true);
  assert.equal(aviso.zonas[0].id, "costa_da_morte");
  assert.ok(aviso.zonas[0].spots.length > 0);
});

test("workflows: el robot cada 3 h sin IA; el email solo a mano, con modo prueba y confirmación", () => {
  const robot = readFileSync(new URL("../.github/workflows/aviso-temporal.yml", import.meta.url), "utf8");
  assert.match(robot, /cron: "41 \*\/3 \* \* \*"/);
  assert.match(robot, /subir-storage\.mjs \/tmp\/aviso-temporal avisos/);
  assert.ok(!/ANTHROPIC|claude/i.test(robot.replace(/^#.*$/gm, "")));
  const email = readFileSync(new URL("../.github/workflows/email-temporal.yml", import.meta.url), "utf8");
  assert.ok(!/^\s*schedule:/m.test(email), "sin cron: Mikel aprueba cada envío");
  assert.match(email, /\[ "\$CONFIRMACION" = "enviar" \]/);
  assert.match(email, /prueba:\$e/);
});

test("textos: los tres idiomas tienen las mismas claves; portugués europeo", () => {
  const claves = (o) => Object.keys(o).sort();
  assert.deepEqual(claves(TEXTOS.en), claves(TEXTOS.es));
  assert.deepEqual(claves(TEXTOS.pt), claves(TEXTOS.es));
  const pt = JSON.stringify(Object.fromEntries(Object.entries(TEXTOS.pt).map(([k, v]) => [k, typeof v === "function" ? v.toString() : v])));
  for (const br of ["celular", "time de", "esporte", "ônibus", "você"]) assert.ok(!pt.includes(br), br);
});
