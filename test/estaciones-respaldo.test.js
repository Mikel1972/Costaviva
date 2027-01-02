// Estaciones AEMET con reintento y respaldo (functions/prevision.js,
// 2026-10-03): AEMET OpenData daba 503 y la capa salía vacía 30 min.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { estacionesAemetConRespaldo, estacionesAemetSinBloquear } from "../functions/prevision.js";

const guardado = new Map();
globalThis.caches = {
  default: {
    put: async (k, r) => guardado.set(String(k), await r.text()),
    match: async (k) => (guardado.has(String(k)) ? new Response(guardado.get(String(k))) : undefined),
    delete: async (k) => guardado.delete(String(k)),
  },
};
const LECTURAS = [{ idema: "1082", fint: "2026-10-03T15:00:00", pres: 1010, prec: 0, ta: 18 }];
let modo;
let soltar = [];
globalThis.fetch = async (url) => {
  if (modo === "colgado") return new Promise((_, no) => { soltar.push(() => no(new Error("504"))); });
  if (modo === "clave") return new Response("", { status: 401 });
  if (modo === "caido") return new Response("", { status: 503 });
  if (String(url).includes("/todas")) return new Response(JSON.stringify({ datos: "https://x/datos", estado: 200 }));
  return new Response(JSON.stringify(LECTURAS));
};
const sinEspera = globalThis.setTimeout;
beforeEach(() => { globalThis.setTimeout = (f, ms) => sinEspera(f, ms >= 5000 ? 50 : 0); });

test("AEMET caído y sin lecturas guardadas: error (la app avisa)", async () => {
  guardado.clear();
  modo = "caido";
  const r = await estacionesAemetConRespaldo("clave");
  assert.match(r.error, /503/);
});

test("AEMET bien: devuelve las lecturas y las guarda de respaldo", async () => {
  guardado.clear();
  modo = "bien";
  const r = await estacionesAemetConRespaldo("clave");
  assert.equal(r["1082"].pres, 1010);
  assert.equal(guardado.size, 1);
});

test("AEMET caído después: sirve las últimas lecturas reales, marcadas como respaldo", async () => {
  modo = "caido";
  const r = await estacionesAemetConRespaldo("clave");
  assert.equal(r["1082"].pres, 1010);
  assert.equal(r["1082"].actualizado, "2026-10-03T15:00:00");
  assert.match(r._respaldo, /AEMET no responde/);
  assert.equal(r.error, undefined);
});

// 2027-01-01: AEMET colgado dejaba /prevision entera en 42 s.
const contexto = () => { const c = { env: { AEMET_API_KEY: "clave" }, pendientes: [], waitUntil: (p) => c.pendientes.push(p) }; return c; };

test("AEMET colgado: la previsión no espera y se dice que no responde", async () => {
  guardado.clear();
  modo = "colgado";
  const c = contexto();
  const r = await estacionesAemetSinBloquear(c); // AEMET no ha contestado nunca
  assert.match(r.error, /AEMET no responde \(sin respuesta en/);
  assert.equal(c.pendientes.length, 1, "la petición sigue por detrás");

  // Con el fallo apuntado, la siguiente visita ni espera; y como AEMET ya
  // contesta por detrás, la de después trae las lecturas de verdad.
  modo = "bien";
  const c2 = contexto();
  assert.match((await estacionesAemetSinBloquear(c2)).error, /hace menos de 30 min/);
  await Promise.all(c2.pendientes);
  const r3 = await estacionesAemetSinBloquear(contexto());
  assert.equal(r3["1082"].pres, 1010);
  assert.equal(r3._respaldo, undefined);
});

test("AEMET colgado con lecturas guardadas: se sirven esas", async () => {
  modo = "colgado";
  const r = await estacionesAemetSinBloquear(contexto());
  assert.equal(r["1082"].pres, 1010);
  assert.match(r._respaldo, /últimas lecturas guardadas/);
});

test("AEMET bien: las lecturas de ahora, sin marca de respaldo", async () => {
  guardado.clear();
  modo = "bien";
  const r = await estacionesAemetSinBloquear(contexto());
  assert.equal(r["1082"].pres, 1010);
  assert.equal(r._respaldo, undefined);
});

// 2027-01-02: el motivo real quedaba tapado por «falló hace menos de 30 min».
test("El motivo real del fallo se ve también en las visitas siguientes", async () => {
  guardado.clear();
  modo = "clave";
  const c = contexto();
  await estacionesAemetSinBloquear(c);
  await Promise.all(c.pendientes);
  assert.match((await estacionesAemetSinBloquear(contexto())).error, /hace menos de 30 min: .*HTTP 401/);
});

test("El motivo se apunta en el primer intento, sin esperar al segundo", async () => {
  guardado.clear();
  modo = "clave";
  const motivos = [];
  // El segundo intento no arranca hasta que la prueba suelta la espera.
  let soltarEspera;
  const enEspera = new Promise((avisar) => {
    globalThis.setTimeout = (f, ms) => {
      if (ms !== 1500) return sinEspera(f, ms);
      soltarEspera = f;
      avisar();
    };
  });
  const trabajo = estacionesAemetConRespaldo("clave", { alFallar: (e) => motivos.push(String(e)) });
  await enEspera;
  assert.equal(motivos.length, 1);
  soltarEspera();
  await trabajo;
  assert.equal(motivos.length, 2);
});
