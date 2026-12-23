// test/bienvenida.test.js — bienvenida de tres pasos de las cuentas nuevas
// (assets/js/bienvenida.js, 2026-12-17). Sin red ni DOM: corre en tests.yml.
// Lo que protegen:
//   - Solo sale a cuentas de la prueba (≤ 14 días) sin favoritos y sin el
//     aviso de mar bueno, y nunca otra vez tras hacerla o saltarla (en la
//     cuenta o en este navegador). Con cualquier dato desconocido, no sale.
//   - Paso 1: los spots públicos más cercanos y el buscador de la tabla.
//   - Sin SQL: usa spots_favoritos, fijar_aviso_mar_bueno, eventos_uso y
//     user_metadata; ninguna migración nueva la menciona.
//   - Las páginas la cargan, y sin on*= (CSP).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

globalThis.I18n = { t: (k) => k, distancia: (x) => `${x} km` };
const B = await import("../assets/js/bienvenida.js");
const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");

const AHORA = Date.parse("2026-12-17T10:00:00Z");
const nuevo = (extra = {}) => ({ id: "u1", created_at: "2026-12-15T09:00:00Z", user_metadata: {}, ...extra });

test("debeMostrar: cuenta nueva, sin favoritos y sin aviso", () => {
  assert.equal(B.debeMostrar({ usuario: nuevo(), favoritos: 0, aviso: false, ahora: AHORA }), true);
  // Prueba aún en curso (13 días): también.
  assert.equal(B.debeMostrar({ usuario: nuevo({ created_at: "2026-12-04T11:00:00Z" }), favoritos: 0, aviso: false, ahora: AHORA }), true);
});

test("debeMostrar: no con favoritos, con el aviso o sin saberlo", () => {
  for (const [favoritos, aviso] of [[1, false], [0, true], [null, false], [0, null], [undefined, undefined]]) {
    assert.equal(B.debeMostrar({ usuario: nuevo(), favoritos, aviso, ahora: AHORA }), false, `${favoritos}/${aviso}`);
  }
});

test("debeMostrar: no a cuentas viejas ni sin fecha", () => {
  assert.equal(B.debeMostrar({ usuario: nuevo({ created_at: "2026-11-20T09:00:00Z" }), favoritos: 0, aviso: false, ahora: AHORA }), false);
  assert.equal(B.debeMostrar({ usuario: nuevo({ created_at: undefined }), favoritos: 0, aviso: false, ahora: AHORA }), false);
  assert.equal(B.debeMostrar({ usuario: null, favoritos: 0, aviso: false, ahora: AHORA }), false);
});

test("nunca otra vez: hecha o saltada, en la cuenta o en el navegador", () => {
  for (const estado of B.ESTADOS_FIN) {
    assert.equal(B.debeMostrar({ usuario: nuevo({ user_metadata: { bienvenida: estado } }), favoritos: 0, aviso: false, ahora: AHORA }), false);
    assert.equal(B.debeMostrar({ usuario: nuevo(), local: estado, favoritos: 0, aviso: false, ahora: AHORA }), false);
  }
  // Un valor raro guardado no la bloquea.
  assert.equal(B.estadoGuardado(nuevo(), "x"), null);
  assert.equal(B.claveLocal({ id: "u1" }), "cv-bienvenida:u1");
});

const SPOTS = [
  { slug: "bakio", nombre: "Bakio", lat: 43.4297, lon: -2.8103 },
  { slug: "mundaka", nombre: "Mundaka", lat: 43.4047, lon: -2.6989 },
  { slug: "getxo", nombre: "Getxo", lat: 43.3443, lon: -3.0128 },
  { slug: "roto", nombre: "Roto", error: "sin datos", lat: 43.4, lon: -2.7 },
  { slug: "bakio", nombre: "Bakio repetido", lat: 0, lon: 0 },
  { slug: "piha", nombre: "Piha", lat: -36.95, lon: 174.47 },
];

test("paso 1: los más cercanos primero, sin repetidos ni spots en error", () => {
  const c = B.spotsCercanos(SPOTS, { lat: 43.41, lon: -2.72 }, 3);
  assert.deepEqual(c.map((s) => s.slug), ["mundaka", "bakio", "getxo"]);
  assert.ok(c[0].km < c[1].km);
  assert.deepEqual(B.spotsCercanos(SPOTS, null), []);
  assert.equal(B.normalizarSpots(SPOTS).length, 4);
});

test("paso 1: el buscador de la tabla, solo spots públicos", () => {
  assert.deepEqual(B.buscarSpots("mun", SPOTS).map((s) => s.slug), ["mundaka"]);
  assert.deepEqual(B.buscarSpots("BAKIO", SPOTS).map((s) => s.slug), ["bakio"]);
  assert.deepEqual(B.buscarSpots("a", SPOTS), []);
  assert.deepEqual(B.buscarSpots("pi", SPOTS).map((s) => s.tipo), ["spot"]);
});

test("paso 3: enlace del mapa con la ficha del spot", () => {
  assert.equal(B.enlaceSpotMapa({ slug: "bakio", lat: 43.4297, lon: -2.8103 }), "/?spot=bakio&lat=43.4297&lon=-2.8103");
  assert.equal(B.enlaceSpotMapa({ slug: "bakio" }), "/?spot=bakio");
});

test("decidir: lee sus favoritos y su perfil; ante un error, no sale", async () => {
  const sb = (fav, perfil) => ({
    from: (tabla) => {
      const q = { select: () => q, eq: () => q, limit: () => Promise.resolve(fav), maybeSingle: () => Promise.resolve(perfil) };
      return tabla === "spots_favoritos" || tabla === "perfiles" ? q : null;
    },
  });
  globalThis.localStorage = { getItem: () => null, setItem: () => {} };
  const u = nuevo();
  assert.equal(await B.decidir({ supabase: sb({ data: [] }, { data: { aviso_mar_bueno: false } }), usuario: u, ahora: AHORA }), true);
  assert.equal(await B.decidir({ supabase: sb({ data: [{ id: 1 }] }, { data: { aviso_mar_bueno: false } }), usuario: u, ahora: AHORA }), false);
  assert.equal(await B.decidir({ supabase: sb({ data: [] }, { data: { aviso_mar_bueno: true } }), usuario: u, ahora: AHORA }), false);
  assert.equal(await B.decidir({ supabase: sb({ error: { message: "x" } }, { data: { aviso_mar_bueno: false } }), usuario: u, ahora: AHORA }), false);
  assert.equal(await B.decidir({ supabase: sb({ data: [] }, { data: null }), usuario: u, ahora: AHORA }), false);
  globalThis.localStorage = { getItem: () => "hecha", setItem: () => {} };
  assert.equal(await B.decidir({ supabase: sb({ data: [] }, { data: { aviso_mar_bueno: false } }), usuario: u, ahora: AHORA }), false);
  delete globalThis.localStorage;
});

test("sin SQL nuevo: tablas y RPC de siempre, eventos nuevos y texto legal del aviso", () => {
  const js = leer("assets/js/bienvenida.js");
  assert.match(js, /from\("spots_favoritos"\)\.insert\(\{ user_id: usuario\.id, spot_slug: s\.slug \}\)/);
  assert.match(js, /rpc\("fijar_aviso_mar_bueno", \{ p_activo: true \}\)/);
  assert.match(js, /updateUser\(\{ data: \{ bienvenida: fin/);
  for (const e of ["bienvenida_vista", "bienvenida_spot", "bienvenida_aviso", "bienvenida_saltar"]) assert.match(js, new RegExp(`"${e}"`), e);
  assert.doesNotMatch(js, /\son[a-z]+=/i, "sin on*= (CSP)");
  const migraciones = readdirSync(new URL("../supabase/migrations/", import.meta.url));
  assert.equal(migraciones.filter((f) => /bienvenida_(spot|aviso|tres|pasos)/.test(f)).length, 0);
  // El aviso cuenta lo mismo que la casilla de «Mi suscripción»: 24 h, mar
  // tranquilo, como mucho uno por semana y baja en cualquier momento.
  for (const l of ["es", "en", "pt"]) {
    const d = leer(`assets/i18n/${l}.js`);
    const linea = d.split("\n").find((x) => x.includes('"bienvenida.p2_texto"'));
    assert.ok(linea, l);
    assert.match(linea, /24/);
    assert.match(linea, /\{spot\}/);
  }
});

test("las páginas la cargan con su hoja de estilos", () => {
  const tabla = leer("tabla.html");
  assert.match(tabla, /import\("\/assets\/js\/bienvenida\.js"\)/);
  assert.match(tabla, /href="\/assets\/css\/bienvenida\.css"/);
  const mapa = leer("index.html");
  assert.match(mapa, /import \{ iniciarBienvenida \} from "\/assets\/js\/bienvenida\.js"/);
  assert.match(mapa, /href="\/assets\/css\/bienvenida\.css"/);
  assert.match(mapa, /window\.cvAbrirSpotMapa = async function/);
  // La guía del mapa se aparta en la visita de la bienvenida.
  assert.match(leer("assets/js/guia.js"), /window\.cvBienvenida\?\.estado/);
});

// --- Paso 1 rehecho (2026-12-22, iPhone de Mikel) ---------------------------
const SPOTS_P1 = [
  { slug: "plentzia", nombre: "Plentzia", lat: 43.4053, lon: -2.9436 },
  { slug: "bakio", nombre: "Bakio", lat: 43.4297, lon: -2.8103 },
  { slug: "getxo", nombre: "Getxo (Ereaga)", lat: 43.3489, lon: -3.0119 },
  { slug: "mundaka", nombre: "Mundaka", lat: 43.4047, lon: -2.6989 },
  { slug: "lekeitio", nombre: "Lekeitio", lat: 43.3647, lon: -2.5089 },
  { slug: "cullera", nombre: "Cullera", lat: 39.16, lon: -0.252 },
];
const PUEBLOS_P1 = [
  { id: "p1", tipo: "pueblo", nombre: "Gorliz", lat: 43.423, lon: -2.94 },
  { id: "p2", tipo: "pueblo", nombre: "Armintza", lat: 43.433, lon: -2.9 },
  { id: "p3", tipo: "pueblo", nombre: "Santurtzi", lat: 43.329, lon: -3.031 },
];

test("cercanosA: los más cercanos por distancia, con km, y si es tierra adentro", () => {
  const r = B.cercanosA(SPOTS_P1, { lat: 43.433, lon: -2.9 }); // Armintza
  assert.deepEqual(r.lista.map((s) => s.slug), ["plentzia", "bakio", "getxo", "mundaka", "lekeitio", "cullera"]);
  for (let i = 1; i < r.lista.length; i++) assert.ok(r.lista[i].km >= r.lista[i - 1].km);
  assert.ok(r.lista[0].km > 3 && r.lista[0].km < 5, String(r.lista[0].km));
  assert.equal(r.lejos, false);
  assert.ok(B.MAX_CERCA >= 5 && B.MAX_CERCA <= 8);
  // Tierra adentro (> 15 km del spot más cercano): Vitoria → Bakio, Mundaka, Lekeitio…
  const v = B.cercanosA(SPOTS_P1, { lat: 42.85, lon: -2.67 });
  assert.equal(v.lejos, true);
  assert.ok(v.lista.length >= 5, "tierra adentro también hay lista");
  assert.ok(v.lista.slice(0, 3).some((s) => s.slug === "mundaka"), String(v.lista.map((s) => s.slug)));
  assert.ok(v.lista[0].km > 40 && v.lista[0].km < 70, String(v.lista[0].km));
  assert.equal(B.KM_INTERIOR, 15);
  assert.deepEqual(B.cercanosA(SPOTS_P1, null).lista, []);
});

test("interpretarBusqueda: spot nuestro, pueblo de costa (sus spots cercanos) o nada", () => {
  assert.equal(B.interpretarBusqueda("a", SPOTS_P1, PUEBLOS_P1).tipo, "vacio");
  const spot = B.interpretarBusqueda("bak", SPOTS_P1, PUEBLOS_P1);
  assert.equal(spot.tipo, "spots");
  assert.deepEqual(spot.lista.map((s) => s.slug), ["bakio"]);
  // Nombre alternativo entre paréntesis.
  assert.deepEqual(B.interpretarBusqueda("ereaga", SPOTS_P1, PUEBLOS_P1).lista.map((s) => s.slug), ["getxo"]);
  // Sin tildes ni mayúsculas: «GÓRLIZ» es el pueblo Gorliz.
  const g = B.interpretarBusqueda("GÓRLIZ", SPOTS_P1, PUEBLOS_P1);
  assert.equal(g.tipo, "lugar");
  assert.deepEqual(g.lugar, { nombre: "Gorliz", lat: 43.423, lon: -2.94 });
  assert.equal(B.interpretarBusqueda("Armintza", SPOTS_P1, PUEBLOS_P1).lugar.nombre, "Armintza");
  // Solo «contiene» no salta a un pueblo; dos letras tampoco.
  assert.equal(B.interpretarBusqueda("rliz", SPOTS_P1, PUEBLOS_P1).tipo, "nada");
  assert.equal(B.interpretarBusqueda("ar", SPOTS_P1, PUEBLOS_P1).tipo, "nada");
  assert.equal(B.interpretarBusqueda("Zarautz", SPOTS_P1, PUEBLOS_P1).tipo, "nada");
  // Ciudades de interior sin red ni pueblos cargados: Vitoria, Madrid, Hamilton.
  assert.deepEqual(B.interpretarBusqueda("vitoria", SPOTS_P1, []).lugar, { nombre: "Vitoria-Gasteiz", lat: 42.85, lon: -2.67 });
  assert.deepEqual(B.interpretarBusqueda("Gasteiz", SPOTS_P1, []).lugar.nombre, "Vitoria-Gasteiz");
  assert.equal(B.interpretarBusqueda("madrid", SPOTS_P1, []).lugar.nombre, "Madrid");
  assert.equal(B.interpretarBusqueda("Taupo", SPOTS_P1, []).lugar.nombre, "Taupō");
});

test("CIUDADES_INTERIOR: bien formadas, en ES/PT/NZ y de verdad tierra adentro", () => {
  const vistos = new Set();
  for (const [nombre, lat, lon, pais] of B.CIUDADES_INTERIOR) {
    assert.ok(nombre && !vistos.has(nombre), nombre);
    vistos.add(nombre);
    assert.ok(["ES", "PT", "NZ"].includes(pais), nombre);
    assert.ok(pais === "NZ" ? lat < -34 && lat > -47 && lon > 166 && lon < 179 : lat > 35.9 && lat < 43.8 && lon > -9.6 && lon < 3.4, nombre);
  }
  for (const c of ["Vitoria-Gasteiz", "Pamplona", "Burgos", "Logroño", "León", "Oviedo", "Lugo", "Ourense", "Santiago de Compostela", "Madrid", "Valladolid", "Salamanca", "Zaragoza", "Sevilla", "Córdoba", "Granada", "Murcia", "Braga", "Coimbra", "Évora", "Hamilton", "Rotorua"]) assert.ok(vistos.has(c), c);
});

test("zonasConSpots: las zonas con spots (a ≤ 150 km); las de NZ, si se piden", () => {
  const ids = B.zonasConSpots(SPOTS_P1).map((z) => z.id);
  for (const id of ["pais-vasco", "cantabria", "valencia"]) assert.ok(ids.includes(id), `${id}: ${ids}`);
  for (const id of ["canarias", "madeira", "algarve", "auckland"]) assert.ok(!ids.includes(id), `${id}: ${ids}`);
  assert.ok(B.zonasConSpots(SPOTS_P1, { conNz: true }).some((z) => z.id === "auckland"));
  for (const z of B.ZONAS) for (const l of ["es", "en", "pt"]) assert.ok(B.nombreZona(z, l), `${z.id}/${l}`);
  assert.equal(B.nombreZona(B.ZONAS[0], "es"), "País Vasco");
});

test("pedirGps: motivo del fallo, 20 s y sin alta precisión", async () => {
  const geo = (fn) => ({ getCurrentPosition: (ok, ko, o) => fn(ok, ko, o) });
  let opciones = null;
  assert.deepEqual(await B.pedirGps(geo((ok, ko, o) => { opciones = o; ok({ coords: { latitude: 43.4, longitude: -2.9 } }); })), { lat: 43.4, lon: -2.9 });
  assert.equal(opciones.enableHighAccuracy, false);
  assert.ok(opciones.timeout >= 15000 && opciones.maximumAge >= 10 * 60e3);
  assert.deepEqual(await B.pedirGps(geo((ok, ko) => ko({ code: 1 }))), { error: "denegado" });
  assert.deepEqual(await B.pedirGps(geo((ok, ko) => ko({ code: 2 }))), { error: "no_disponible" });
  assert.deepEqual(await B.pedirGps(geo((ok, ko) => ko({ code: 3 }))), { error: "tiempo" });
  assert.deepEqual(await B.pedirGps(null), { error: "sin_api" });
  assert.deepEqual(await B.pedirGps(geo(() => { throw new Error("x"); })), { error: "no_disponible" });
});

test("tipoAyudaGps: iPhone, Android, navegador de Instagram y otros", () => {
  assert.equal(B.tipoAyudaGps("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1"), "ios");
  assert.equal(B.tipoAyudaGps("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/22B83 Instagram 357.0.0.25.101"), "app_ios");
  assert.equal(B.tipoAyudaGps("Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131.0 Mobile Safari/537.36 Instagram 357.0"), "app_android");
  assert.equal(B.tipoAyudaGps("Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131.0 Mobile Safari/537.36"), "android");
  assert.equal(B.tipoAyudaGps("Mozilla/5.0 (Windows NT 10.0) Chrome/131.0"), "otro");
});

test("textos nuevos del paso 1 en es/en/pt", () => {
  const claves = ["p1_gps_buscando", "p1_cerca_aprox", "p1_gps_aprox", "p1_gps_denegado", "p1_ayuda_ios", "p1_ayuda_app_ios", "p1_ayuda_app_android", "p1_ayuda_android", "p1_ayuda_otro", "p1_ayuda_mientras", "p1_no_spot", "p1_costa_de", "p1_costa_ti", "p1_geo_boton", "p1_geo_buscando", "p1_geo_nada", "p1_geo_error", "p1_zonas", "p1_de_zona", "p1_propio"];
  for (const l of ["es", "en", "pt"]) {
    const txt = leer(`assets/i18n/${l}.js`);
    for (const c of claves) assert.ok(txt.includes(`"bienvenida.${c}":`), `${l}: ${c}`);
  }
  assert.match(leer("assets/i18n/es.js"), /"bienvenida\.p1_no_spot": "No tenemos «\{lugar\}» como spot; estos son los más cercanos:"/);
  assert.match(leer("assets/i18n/es.js"), /"bienvenida\.p1_costa_de": "La costa más cercana a \{lugar\}"/);
  for (const l of ["es", "en", "pt"]) assert.doesNotMatch(leer(`assets/i18n/${l}.js`), /bienvenida\.p1_lejos/);
});

test("nada bloquea la geolocalización: sin Permissions-Policy geolocation=()", () => {
  for (const f of ["_headers", "functions/_middleware.js"]) assert.doesNotMatch(leer(f), /geolocation=\(\)/, f);
});
