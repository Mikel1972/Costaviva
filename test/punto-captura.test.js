// Punto de cada captura y picada en barco (2026-12-06, Mikel: «el spot de
// salida es uno pero el de capturas irá variando»): assets/js/punto-captura.js,
// su uso en diario.html y en la matriz, y que los grupos no vean el punto.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import * as P from "../assets/js/punto-captura.js";
import * as M from "../scripts/aprendizaje/matriz.mjs";

const DATOS = JSON.parse(readFileSync(new URL("../assets/datos/especies.json", import.meta.url), "utf8"));
const TABLA = JSON.parse(readFileSync(new URL("../assets/datos/objetivo-tecnica.json", import.meta.url), "utf8"));
const ARMINTZA = { lat: 43.4336, lon: -2.8996 };
const LARGO = { lat: 43.52, lon: -2.75 };

test("puntoValido: números, texto del dataset, fuera de rango y vacíos", () => {
  assert.deepEqual(P.puntoValido({ lat: 43.4336123, lon: -2.8996456 }), { lat: 43.43361, lon: -2.89965 });
  assert.deepEqual(P.puntoValido({ lat: "43.5", lon: "-2.7" }), { lat: 43.5, lon: -2.7 });
  for (const malo of [null, {}, { lat: null, lon: null }, { lat: "", lon: "" }, { lat: 91, lon: 0 }, { lat: 0, lon: 0 }, { lat: 43 }]) {
    assert.equal(P.puntoValido(malo), null, JSON.stringify(malo));
  }
});

test("lugarDeMomento y columnasPunto: sin punto, el puerto y nada que guardar", () => {
  const salida = { id: "s", tipo_salida: "embarcacion", ...ARMINTZA, fecha: "2026-12-07" };
  assert.equal(P.lugarDeMomento(salida, null), salida);
  const l = P.lugarDeMomento(salida, LARGO);
  assert.equal(l.lat, LARGO.lat); assert.equal(l.lon, LARGO.lon); assert.equal(l.fecha, "2026-12-07");
  assert.equal(salida.lat, ARMINTZA.lat, "no cambia la salida");
  assert.deepEqual(P.columnasPunto(null), {});
  assert.deepEqual(P.columnasPunto(LARGO), LARGO);
  assert.equal(P.conPuntoPropio(salida), true);
  assert.equal(P.conPuntoPropio({ tipo_salida: "costa" }), false);
});

test("describirPunto y marcaCercana", () => {
  const d = P.describirPunto(LARGO, ARMINTZA);
  assert.equal(d.coords, "43.52000, -2.75000");
  assert.equal(d.millas, 8.3);
  const marcas = [{ id: "a", ...ARMINTZA }, { id: "b", lat: 43.5201, lon: -2.7501 }];
  assert.equal(P.marcaCercana(LARGO, marcas)?.id, "b");
  assert.equal(P.marcaCercana({ lat: 43.6, lon: -2.6 }, marcas), null);
});

test("matriz: en barco cada captura y picada en su punto; la costa y lo que no tiene punto, en la salida", () => {
  const barco = { id: "s1", user_id: "u1", fecha: "2026-11-20", hora_inicio: "08:00:00", hora_fin: "14:00:00", tipo_salida: "embarcacion", ...ARMINTZA, concluida: true };
  const costa = { ...barco, id: "s2", tipo_salida: "costa", fecha: "2026-11-21" };
  const { momentos } = M.momentosDeDiario({
    salidas: [barco, costa],
    capturas: [
      { id: "c1", salida_id: "s1", especie: "Lubina", hora: "09:10:00", ...LARGO },
      { id: "c2", salida_id: "s1", especie: "Lubina", hora: "10:10:00" },
      { id: "c3", salida_id: "s2", especie: "Lubina", hora: "10:10:00", ...LARGO },
    ],
    picadas: [{ id: "p1", salida_id: "s1", hora: "11:00:00", lat: "43.52", lon: "-2.75" }],
    datos: DATOS, tabla: TABLA, hoy: "2026-12-04",
  });
  const por = Object.fromEntries(momentos.map((m) => [m.clave, m]));
  assert.equal(por["captura:c1"].lat, LARGO.lat);
  assert.equal(por["captura:c1"].punto_propio, true);
  assert.equal(por["captura:c2"].lat, ARMINTZA.lat);
  assert.equal(por["captura:c2"].punto_propio, undefined);
  assert.equal(por["picada:p1"].lon, LARGO.lon);
  assert.equal(por["captura:c3"].lat, ARMINTZA.lat, "en costa manda el spot");
});

test("diario.html: condiciones y marea en el punto, botón «Estoy aquí» y textos en los tres idiomas", () => {
  const html = readFileSync(new URL("../diario.html", import.meta.url), "utf8");
  assert.match(html, /import \* as PuntoCaptura from "\/assets\/js\/punto-captura\.js"/);
  assert.match(html, /id="btnCapturaGPS"/);
  assert.match(html, /mareaEnMomento\(lugar\.lat, lugar\.lon/);
  assert.match(html, /condicionesMomento\(PuntoCaptura\.lugarDeMomento\(salida, punto\)/);
  assert.doesNotMatch(html, /\son[a-z]+=/i, "sin on*= (CSP)");
  for (const idioma of ["es", "en", "pt"]) {
    const t = readFileSync(new URL(`../assets/i18n/${idioma}.js`, import.meta.url), "utf8");
    for (const k of ["diario.cap.donde", "diario.cap.donde_ayuda", "diario.cap.puerto", "diario.cap.punto_gps", "diario.cap.estoy_aqui", "diario.cap.punto_texto", "diario.salida.spot", "diario.salida.puerto"]) {
      assert.ok(t.includes(`"${k}"`), `${idioma}: ${k}`);
    }
  }
});

test("migración: columnas con su check y los grupos sin el punto exacto", () => {
  const dir = new URL("../supabase/migrations/", import.meta.url);
  const f = readdirSync(dir).find((x) => x.endsWith("_punto_captura_picada.sql"));
  const sql = readFileSync(new URL(f, dir), "utf8");
  assert.match(sql, /alter table public\.capturas\s+add column if not exists lat double precision/);
  assert.match(sql, /alter table public\.picadas_pesca\s+add column if not exists lat double precision/);
  assert.match(sql, /\(to_jsonb\(c\.\*\) - 'lat' - 'lon'\)/);
  // La última definición de obtener_capturas_grupo en las migraciones es esta.
  const conGrupo = readdirSync(dir).filter((x) => readFileSync(new URL(x, dir), "utf8").includes("function public.obtener_capturas_grupo")).sort();
  assert.equal(conGrupo.at(-1), f);
});

test("al cambiar el pez de una captura en barco, su marca automática cambia de nombre (Pargo -> Breca)", () => {
  const html = readFileSync(new URL("../diario.html", import.meta.url), "utf8");
  assert.match(html, /async function marcaDeCaptura\(salidaId, captura\)/);
  assert.match(html, /capturaAlAbrir\.especie !== especie/);
  assert.match(html, /from\("marcas_pesca"\)\.update\(\{ nombre: especie\.slice\(0, 60\) \}\)\.eq\("id", marca\.id\)/);
  for (const idioma of ["es", "en", "pt"]) {
    const t = readFileSync(new URL(`../assets/i18n/${idioma}.js`, import.meta.url), "utf8");
    assert.match(t, /"diario\.marca_nombre": "✏️ /, idioma);
  }
});
