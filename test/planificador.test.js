// test/planificador.test.js — planificador de pesca (2026-12-04): lógica pura
// (assets/js/planificador.js y planificador-candidatos.js), el CLI y que la
// vista solo esté en admin.html. Datos INVENTADOS, sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as P from "../assets/js/planificador.js";
import * as C from "../assets/js/planificador-candidatos.js";
import * as VA from "../assets/js/ventana-actividad.js";
import { factorOleaje } from "../functions/prevision.js";
import { coeficienteDesdeParametros } from "../functions/_lib/oleaje-costero.js";
import { coefOrillaDesdeTabla } from "../functions/_lib/coef-costa.js";
import { PROXY_PERMITIDO } from "../functions/_lib/open-meteo.js";
import { leerArgs, main } from "../scripts/planificador/planificar.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const leer = (f) => readFileSync(join(RAIZ, f), "utf8");
const datos = JSON.parse(leer("assets/datos/especies.json"));

// Serie inventada: 3 días desde el 2026-12-06 (con días previos para las
// reglas), marea de 3 m, mar de 0,6 m, agua a 15 °C.
function serie({ dias = 4, ola = 0.6, viento = 8, dirOla = 315, vientoDir = 200, rachas = null, periodo = 11 } = {}) {
  const out = [];
  const t0 = Date.UTC(2026, 11, 5, 0);
  for (let h = 0; h < dias * 24; h++) {
    const d = new Date(t0 + h * 3600e3).toISOString().slice(0, 13);
    out.push({ hora: `${d}:00`, nivelMar: 1.5 * Math.sin((2 * Math.PI * h) / 12.42), ola, olaMarAbierto: ola, periodo, dirOla, tempAgua: 15, viento, vientoDir, rachas, presion: 1015, lluvia: 0, fondoAltura: null, fondoPeriodo: null });
  }
  return out;
}
const punto = (extra = {}) => ({ id: "x", slug: "getaria", nombre: "Getaria", tipo: "spot", lat: 43.305, lon: -2.2017, horas: serie(), ...extra });

test("copias literales: factor de Gipuzkoa, abrigo y orilla iguales que en functions/", () => {
  for (const [lat, lon] of [[43.3, -2.2], [43.43, -2.9], [43.25, -1.8], [36.5, -6.3]]) assert.equal(P.factorOleaje(lat, lon), factorOleaje(lat, lon));
  const abr = { centro: 330, semiancho: 40, coefAbierto: 0.8, coefAbrigado: 0.3 };
  for (const d of [null, 0, 300, 350, 20, 90, 180, 250]) assert.equal(P.coeficienteAbrigo(abr, d), coeficienteDesdeParametros(abr, d));
  const t = { tabla: { pequeno: { corto: 0.3, largo: 0.4, sin: 0.35 }, medio: { corto: 0.2, largo: 0.25, sin: 0.2 }, grande: { corto: 0.1, largo: 0.1, sin: 0.1 } } };
  for (const [h, p] of [[1, 8], [2, 12], [4, null], [NaN, 8]]) assert.equal(P.coefOrilla(t, h, p), coefOrillaDesdeTabla(t, h, p));
});

test("rumbo, desplazar y de dónde viene el viento respecto al barco", () => {
  const a = { lat: 43.43, lon: -2.9 }, b = P.desplazar(a, 90, 10);
  assert.ok(Math.abs(P.rumbo(a, b) - 90) < 1);
  assert.ok(Math.abs(P.distanciaKm(a, b) - 10) < 0.05);
  assert.equal(P.respectoAlRumbo(90, 90), "de proa");
  assert.equal(P.respectoAlRumbo(270, 90), "de popa");
  assert.equal(P.respectoAlRumbo(0, 90), "de través");
  assert.equal(P.cardinal(315), "NO");
});

test("planificar: la nota es la del motor (VA.calcularVentana) y las ventanas no pasan de un día", () => {
  const p = punto();
  const plan = P.planificar({ datos, puntos: [p], desde: "2026-12-07T08:00", hasta: "2026-12-08T20:00", modalidades: ["embarcacion"], max: 50 });
  assert.ok(plan.resultados.length > 0, "con mar en calma hay ventanas buenas");
  for (const r of plan.resultados) {
    assert.ok(r.nota >= 60 && r.desde < r.hasta || r.hasta === "24:00");
    assert.ok(r.fecha === "2026-12-07" || r.fecha === "2026-12-08");
    assert.ok(["madrugada", "amanecer", "mañana", "mediodía", "tarde", "atardecer", "noche"].includes(r.franja));
    // Misma cuenta que el motor en la mejor hora.
    const e = datos.especies.find((x) => x.id === r.especie.id);
    const i = p.horas.findIndex((h) => h.hora === `${r.fecha}T${r.mejor_hora}`);
    const ctx = { lat: p.lat, lon: p.lon, modalidad: "embarcacion", region: "cantabrico", reglasModalidad: datos.reglas_por_modalidad, reglasExpertas: datos.reglas_expertas, b0: datos.indice?.b0_logodds ?? 0, soloIndice: i };
    assert.equal(r.nota, Math.round(VA.calcularVentana(e, datos.reglas_por_defecto, p.horas, ctx)[i].puntuacion));
    assert.ok(r.confianza.texto.includes("solo modelo"));
  }
  assert.ok(plan.grupos.every((g) => /^(Lunes 7|Martes 8) /.test(g.titulo)));
  // Solo especies que se pescan en barco y de temporada.
  const deTemporada = new Set(VA.especiesDeTemporada(datos, "cantabrico", 12, "embarcacion").map((e) => e.id));
  assert.ok(plan.resultados.every((r) => deTemporada.has(r.especie.id)));
});

test("planificar: especie pedida, zona sin pesca y perfil del usuario", () => {
  const plan = P.planificar({ datos, puntos: [punto()], desde: "2026-12-07T00:00", hasta: "2026-12-08T00:00", modalidades: ["embarcacion"], especies: ["calamar"] });
  assert.ok(plan.resultados.every((r) => r.especie.id === "calamar"));
  const caja = { type: "Feature", properties: { nombre: "Reserva inventada", tipo: "reserva", regla: "prohibida la pesca" }, geometry: { type: "Polygon", coordinates: [[[-2.3, 43.2], [-2.1, 43.2], [-2.1, 43.4], [-2.3, 43.4], [-2.3, 43.2]]] } };
  const dentro = P.planificar({ datos, puntos: [punto()], desde: "2026-12-07T00:00", hasta: "2026-12-08T00:00", modalidades: ["embarcacion"], zonas: [caja] });
  assert.equal(dentro.resultados.length, 0, "dentro de una reserva no se recomienda nada");
  const perfil = P.perfilUsuario({ datos, salidas: [{ tipo_salida: "embarcacion", especies_objetivo: ["calamar"] }], capturas: [{ especie: "Calamar / chipirón" }, { especie: "calamar" }] });
  assert.equal(perfil.especies.calamar, 1);
  assert.equal(perfil.modalidades.embarcacion, 1);
  const con = P.planificar({ datos, puntos: [punto()], desde: "2026-12-07T00:00", hasta: "2026-12-08T00:00", modalidades: ["embarcacion"], perfil, max: 50 });
  const sin = P.planificar({ datos, puntos: [punto()], desde: "2026-12-07T00:00", hasta: "2026-12-08T00:00", modalidades: ["embarcacion"], max: 50 });
  const nota = (pl) => pl.resultados.find((r) => r.especie.id === "calamar")?.nota;
  assert.equal(nota(con), nota(sin), "el perfil cambia el orden, nunca la nota");
});

test("seguridad: ola, mar corta, viento, rachas y mar de proa a 11 nudos", () => {
  const h = { ola: 3, olaMarAbierto: 3, periodo: 6, dirOla: 90, viento: 35, vientoDir: 90, rachas: 50 };
  const av = P.seguridadHora(h, { modalidad: "embarcacion", datos, rumboBarco: 90 });
  const t = av.map((a) => a.texto).join(" | ");
  assert.match(t, /ola de 3 m de proa: peligrosa/);
  assert.match(t, /mar corta y picada/);
  assert.match(t, /viento fuerte, 35 km\/h del E \(de proa\)/);
  assert.match(t, /rachas de 50 km\/h/);
  assert.ok(av.every((a) => a.nivel === "no"));
  assert.deepEqual(P.seguridadHora({ ola: 0.5, olaMarAbierto: 0.5, periodo: 10, viento: 5 }, { modalidad: "embarcacion", datos }), []);
});

test("ruta: tramos, horas de paso con su rango, paradas que suman tiempo y aviso de proa", () => {
  const origen = { id: "a", nombre: "A", lat: 43.43, lon: -2.9 }, destino = { id: "b", nombre: "B", lat: 43.30, lon: -2.2 };
  const puertos = [{ id: "m", nombre: "M", lat: 43.36, lon: -2.5 }];
  const pasos = P.puntosDePaso({ origen, destino, puertos });
  assert.equal(pasos[0].extremo, "origen");
  assert.equal(pasos[pasos.length - 1].extremo, "destino");
  assert.ok(pasos.some((p) => p.id === "m" && p.puerto));
  for (let i = 1; i < pasos.length; i++) assert.ok(P.distanciaKm(pasos[i - 1].mar, pasos[i].mar) / 1.852 <= 5.01, "tramos de 5 mn como mucho");
  const horas = serie({ ola: 1.2, dirOla: 270, viento: 10, vientoDir: 270 });
  const horasDe = () => horas;
  const sin = P.pasada(pasos, "2026-12-07T09:00", { horasDe, datos, zona: "Europe/Madrid", velocidad: 11 });
  const mn = sin.mn;
  assert.ok(Math.abs(sin.horas - mn / 11) < 0.15);
  assert.ok(sin.llegada_rango[0] < sin.llegada.slice(11, 16) && sin.llegada.slice(11, 16) < sin.llegada_rango[1]);
  const con = P.pasada(pasos, "2026-12-07T09:00", { horasDe, datos, zona: "Europe/Madrid", velocidad: 11, paradas: { m: 1.5 } });
  assert.ok(Math.abs(con.horas - sin.horas - 1.5) < 0.05, "la parada suma su tiempo");
  assert.ok(con.tramos.some((t) => t.parada_antes_h === 1.5));
  assert.ok(con.tramos.some((t) => t.refugio === "M"));
  // Rumbo E con mar del O = de popa: sin aviso de proa; a la vuelta, de proa.
  const vuelta = P.pasada(P.puntosDePaso({ origen: destino, destino: origen, puertos }), "2026-12-08T09:00", { horasDe, datos, zona: "Europe/Madrid", velocidad: 11 });
  assert.ok(vuelta.tramos.some((t) => t.avisos.some((a) => /mar de proa de 1,2 m: a 11 nudos/.test(a.texto))));
  assert.ok(!sin.tramos.some((t) => t.avisos.some((a) => /mar de proa/.test(a.texto))));
  assert.equal(P.horasDeParada({ tecnica: "curricán: pluma" }), 1);
  assert.equal(P.horasDeParada({ tecnica: "x" }, P.CONFIG_PLAN, 2), 2);
  // Sin hora: la salida más segura (con mal tiempo por la mañana, más tarde).
  const malas = serie({ ola: 1 }).map((h) => (h.hora >= "2026-12-07T06:00" && h.hora < "2026-12-07T11:00" ? { ...h, viento: 45 } : h));
  const m = P.mejorSalida(pasos, "2026-12-07", { horasDe: () => malas, datos, zona: "Europe/Madrid", velocidad: 11, ultima: 13 });
  assert.ok(m.mejor.salida >= "2026-12-07T11:00", m.mejor.salida);
  assert.equal(m.mejor.seguridad === "no", false);
});

test("candidatos: cala, punta y boca de ría con la costa inventada; reserva excluida y sin nombres inventados", () => {
  // Tierra: una bahía en U abierta al norte (cala) y un cabo estrecho.
  const tierra = { type: "FeatureCollection", features: [{ type: "Feature", geometry: { type: "MultiPolygon", coordinates: [
    [[[-2.6, 43.30], [-2.4, 43.30], [-2.4, 43.36], [-2.485, 43.36], [-2.485, 43.325], [-2.515, 43.325], [-2.515, 43.36], [-2.6, 43.36], [-2.6, 43.30]]],
  ] } }] };
  assert.equal(C.enTierra(tierra, 43.31, -2.5), true);
  assert.equal(C.enTierra(tierra, 43.34, -2.5), false);
  const r = C.rayos(tierra, { lat: 43.335, lon: -2.5 }, 2);
  assert.equal(C.formaCosta(r), "cala");
  assert.ok(C.abrigadoDe(r).includes("S") && !C.abrigadoDe(r).includes("N"));
  const ruta = [{ lat: 43.40, lon: -2.7, mar: { lat: 43.40, lon: -2.7 } }, { lat: 43.40, lon: -2.3, mar: { lat: 43.40, lon: -2.3 } }];
  const rios = { rios: [{ rio: "Inventado", puntos: [{ tramo: "Desembocadura (X)", lat: 43.37, lon: -2.42 }] }] };
  const reserva = { type: "Feature", properties: { nombre: "Reserva inventada", tipo: "reserva" }, geometry: { type: "Polygon", coordinates: [[[-2.45, 43.36], [-2.39, 43.36], [-2.39, 43.39], [-2.45, 43.39], [-2.45, 43.36]]] } };
  const res = C.candidatosRuta({ ruta, tierra, rios, zonas: [reserva], nombres: [{ nombre: "Pueblo", lat: 43.33, lon: -2.5 }] });
  assert.ok(res.candidatos.some((c) => c.tipo === "cala" && /^Cala sin nombre a [\d,]+ mn al [NSEO]+ de Pueblo$|^Cala en Pueblo$/.test(c.nombre)), JSON.stringify(res.candidatos.map((c) => c.nombre)));
  assert.ok(res.excluidos.some((c) => c.tipo === "boca" && /Reserva inventada/.test(c.motivo)), "la boca cae en la reserva: excluida");
  for (const c of res.candidatos) {
    assert.equal(c.lat, Math.round(c.lat * 100) / 100, "0,01° como mucho");
    assert.doesNotMatch(c.nombre, /Cala de |Punta de /, "nunca un nombre inventado");
  }
  assert.ok(res.limites.some((x) => /isóbatas/.test(x)));
  assert.equal(P.abrigoEnHora(["N", "NNO", "NO"], { dirOla: 315, vientoDir: 180 }).texto, "abrigado del mar del NO, expuesto al viento del S");
  const b = C.planB([{ id: 1, abrigado_de: ["NO"] }, { id: 2, abrigado_de: ["S"] }], 315);
  assert.deepEqual(b.map((x) => x.id), [1]);
});

test("normativa: la de especies.json, sin inventar; besugo con autorización y sin verificar del todo", () => {
  const jurel = P.normativaEspecie(datos.especies.find((e) => e.id === "jurel"), "cantabrico", { euskadi: true, mes: 12 });
  assert.match(jurel.join(" | "), /talla mínima 15 cm/);
  assert.match(jurel.join(" | "), /cupo: la app no tiene el dato/);
  const besugo = P.normativaEspecie(datos.especies.find((e) => e.id === "besugo"), "cantabrico", { euskadi: true, mes: 12 }).join(" | ");
  assert.match(besugo, /autorización específica/);
  assert.match(besugo, /sin verificar/);
  const c = P.loQueSeComenta({ datos, ids: ["jurel", "pez_inventado"], puntos: [punto({ tipoCandidato: "cala" })], dias: ["2026-12-07"], region: "cantabrico" });
  assert.equal(c[1].falta, true);
  assert.ok(c[0].dias[0].mejor && Number.isFinite(c[0].dias[0].mejor.nota));
  assert.match(P.flotaEnRuta([], [{ lat: 43.4, lon: -2.5 }]).texto, /ninguna celda/);
  assert.match(P.SIN_LONJA_VASCA, /no hay datos diarios públicos/);
});

test("confianza: capturas reales parecidas (anónimas por región o privadas por spot) frente a «solo modelo»", () => {
  const anon = (n) => Array.from({ length: n }, () => ({ tipo: "captura", especie: "calamar", modalidad: "embarcacion", region: "cantabrico", mes: 12, v: { ola: 0.5, agua: 15 } }));
  const q = { punto: { slug: "getaria", region: "cantabrico" }, especie: "calamar", modalidad: "embarcacion", mes: 12, cond: { ola: 0.6, agua: 15 } };
  assert.equal(P.confianza([], q).nivel, "modelo");
  assert.equal(P.confianza(anon(1), q).nivel, "baja");
  assert.equal(P.confianza(anon(3), q).nivel, "media");
  const priv = Array.from({ length: 3 }, () => ({ tipo: "captura", especie: "calamar", modalidad: "embarcacion", region: "cantabrico", spot_serie: "getaria", fecha: "2025-12-01", datos: { momento: { ola_m: 0.7, agua_c: 14.5 } } }));
  assert.equal(P.confianza(priv, q).nivel, "alta");
  assert.equal(P.confianza(anon(3).map((f) => ({ ...f, v: { ola: 3, agua: 15 } })), q).nivel, "modelo", "con mar muy distinta no cuenta");
});

test("GeoJSON y texto de una ruta: tramos coloreados, paradas numeradas, refugios y el aviso de que no sustituye a la oficial", () => {
  const origen = { id: "a", nombre: "A", lat: 43.43, lon: -2.9 }, destino = { id: "b", nombre: "B", lat: 43.30, lon: -2.2 };
  const pasos = P.puntosDePaso({ origen, destino, puertos: [{ id: "m", nombre: "M", lat: 43.36, lon: -2.5 }] });
  const ida = P.pasada(pasos, "2026-12-07T09:00", { horasDe: () => serie(), datos, zona: "Europe/Madrid", velocidad: 11 });
  const r0 = P.planificar({ datos, puntos: [punto()], desde: "2026-12-07T09:00", hasta: "2026-12-07T12:00", modalidades: ["embarcacion"], max: 1 }).resultados[0];
  const ruta = { origen, destino, velocidad: 11, ida, vuelta: null, paradas_ida: [{ ...r0, paso: "M", hora_paso: "09:40", parada_h: 1.5 }], paradas_vuelta: [], candidatos: [{ id: "c", nombre: "Cala sin nombre a 1 mn al E de M", lat: 43.36, lon: -2.48, que: "cala" }], excluidos: [], limites: [], plan_b: { ida: [], vuelta: [] }, sin_rachas: true, llamadas_meteo: 4 };
  ruta.resumen = P.resumenRuta({ ida, paradasIda: ruta.paradas_ida });
  const g = P.geojsonRuta(ruta);
  assert.equal(g.type, "FeatureCollection");
  assert.ok(g.features.filter((f) => f.properties.tipo === "tramo").every((f) => f.properties.color && f.geometry.type === "LineString"));
  assert.equal(g.features.find((f) => f.properties.tipo === "parada").properties.numero, 1);
  assert.ok(g.features.some((f) => f.properties.tipo === "refugio" && f.properties.nombre === "M"));
  assert.ok(g.features.some((f) => f.properties.tipo === "candidato"));
  const t = P.textoRuta(ruta);
  assert.match(t, /RESUMEN[\s\S]*AVISOS DE SEGURIDAD[\s\S]*IDA/);
  assert.match(t, /NO sustituye a la previsión oficial de navegación/);
  assert.match(t, /Rachas/);
  assert.equal(ruta.resumen.length, 2);
});

test("CLI: argumentos, ayuda y --usuario sin clave explica cuál falta", async () => {
  assert.deepEqual(leerArgs(["--spot", "getaria", "--json", "--radio", "10"]), { spot: "getaria", json: true, radio: "10" });
  const log = console.log; let salida = "";
  console.log = (x) => { salida += x; };
  try { assert.equal(await main(["--ayuda"]), 0); } finally { console.log = log; }
  assert.match(salida, /--ruta armintza,getaria/);
  const clave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  const { perfilUsuario } = P; assert.ok(perfilUsuario);
  const src = leer("scripts/planificador/planificar.mjs");
  assert.match(src, /--usuario necesita SUPABASE_SERVICE_ROLE_KEY/);
  assert.doesNotMatch(src, /anthropic|claude-|api\.anthropic/i, "sin IA");
  if (clave) process.env.SUPABASE_SERVICE_ROLE_KEY = clave;
});

test("proxy /meteo: admite rachas y la dirección del mar de fondo", () => {
  assert.ok(PROXY_PERMITIDO.forecast.hourly.has("wind_gusts_10m"));
  assert.ok(PROXY_PERMITIDO.marine.hourly.has("swell_wave_direction"));
});

test("solo admin: la vista del planificador solo la carga admin.html, sin on*= y detrás de es_admin()", () => {
  const admin = leer("admin.html");
  assert.match(admin, /import \{ montarPlanificador[^}]*\} from "\/assets\/js\/planificador-vista\.js"/);
  assert.match(admin, /id="planificador">🧭 Planificador/);
  assert.doesNotMatch(admin.slice(admin.indexOf('id="planificador"'), admin.indexOf('id="plResultado"')), /\son[a-z]+=/i);
  for (const f of readdirSync(RAIZ).filter((x) => x.endsWith(".html") && x !== "admin.html")) assert.doesNotMatch(leer(f), /planificador-vista|Planificador/, f);
  for (const f of ["planificador.js", "planificador-candidatos.js", "planificador-datos.js", "planificador-vista.js"]) {
    const src = leer(`assets/js/${f}`);
    assert.doesNotMatch(src, /\son[a-z]+=["']/i, f);
    assert.doesNotMatch(src, /innerHTML\s*=/, `${f}: sin innerHTML`);
    assert.doesNotMatch(src, /anthropic|claude-[0-9]/i, `${f}: sin IA`);
  }
  // admin.html solo enseña el contenido si admin_listar_usuarios() responde (es_admin()).
  assert.match(admin, /supabase\.rpc\("admin_listar_usuarios"\)/);
});
