// «Vacía el mar» (2026-12-12, prototipo): cuentas puras, datos de cada zona
// coherentes con sus .bin, créditos y aviso de navegación, y la página
// registrada como pública (lista blanca, sitemap, pruebas del navegador).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { resolucionFoto, distanciaMinimaFoto, finasNecesarias, LOD_FINAS } from "../assets/js/vacia-el-mar-calculo.js";
import { ZONAS, zonaDePagina, fmtNivel, nivelDeDeslizador, deslizadorDeNivel, teselasNecesarias, rectTesela, sinSolapes } from "../assets/js/vacia-el-mar-calculo.js";
import { esRutaPermitida } from "../functions/_lib/rutas-publicas.js";
import { PAGINAS_VACIA, destinoVaciaElMar, hrefAlta } from "../functions/_lib/vacia-el-mar.js";
import { campanaVacia, paginaContada, visitaDeBaliza, conContador } from "../functions/_lib/visitas.js";
import { onRequestGet as redirigir } from "../functions/vacia-el-mar/index.js";
import { execFileSync } from "node:child_process";
import { REELS_PESCA, guionPesca, momentoEtiqueta, portadaPescaMs } from "../scripts/vacia-el-mar/pesca.mjs";
import { GUIONES_ZONAS, ZONAS_REEL, tiemposCostaCanon, rotulos, masDe, puntoEje, fraccionEje, guionCiudadCanon, LUZ_PAGINA, TIEMPOS, TIEMPOS_CC, TIEMPOS_COSTA, RECORTE_INICIO, GANCHO_MIN, rotulosMontados, portadaMs, recorteDe, tiemposZona } from "../scripts/vacia-el-mar/guiones.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const leer = (r) => readFileSync(join(RAIZ, r), "utf8");
const zona = (id) => JSON.parse(leer(`assets/vacia-el-mar/zonas/${id}.json`));
const NZ_VACIA = ["hauraki", "kaikoura", "cook-strait"];
const PT_VACIA = ["nazare", "setubal"];

test("cifra del nivel: menos de verdad y punto de miles", () => {
  assert.equal(fmtNivel(0), "0 m");
  assert.equal(fmtNivel(-0.3), "0 m");
  assert.equal(fmtNivel(-50.4), "−50 m");
  assert.equal(fmtNivel(-3398.7), "−3.399 m");
  assert.equal(fmtNivel(-3398.7, "en"), "−3,399 m");
});

test("deslizador cuadrático: ida y vuelta, el veril de 50 m cerca del principio", () => {
  const min = -3398.73;
  assert.equal(nivelDeDeslizador(0, min), -0);
  assert.equal(nivelDeDeslizador(1000, min), min);
  for (const m of [-10, -50, -200, -1000, -3000]) assert.ok(Math.abs(nivelDeDeslizador(deslizadorDeNivel(m, min), min) - m) < 8, `${m}`);
  assert.ok(deslizadorDeNivel(-50, min) < 150, "el veril cae en el primer 15 % del recorrido");
});

test("la zona de la página solo puede ser una de la lista (nunca una ruta)", () => {
  assert.equal(zonaDePagina(undefined), "vasco");
  assert.equal(zonaDePagina("hauraki"), "hauraki");
  assert.equal(zonaDePagina("../../functions/x"), "vasco");
  assert.deepEqual([...new Set(PAGINAS_VACIA.map((p) => p.zona))].sort(), [...ZONAS].sort(), "páginas de todas las zonas y solo de ellas");
  // Espejo de idiomas (2027-01-01): cada zona en español, inglés y portugués, con la misma dirección final.
  for (const z of ZONAS) {
    const v = PAGINAS_VACIA.filter((p) => p.zona === z);
    assert.deepEqual(v.map((p) => p.idioma).sort(), ["en", "es", "pt"], `${z}: una página por idioma`);
    assert.equal(new Set(v.map((p) => p.ruta.split("/").pop())).size, 1, `${z}: el mismo slug en los tres idiomas`);
  }
});

test("/vacia-el-mar y ?zona= del prototipo redirigen (301) a la página de la zona", () => {
  assert.equal(destinoVaciaElMar(""), "/vacia-el-mar/costa-vasca");
  assert.equal(destinoVaciaElMar("?zona=vasco&m=200"), "/vacia-el-mar/costa-vasca?m=200");
  assert.equal(destinoVaciaElMar("?zona=hauraki"), "/en/drain-the-sea/hauraki-gulf");
  assert.equal(destinoVaciaElMar("?zona=x&m=javascript:1"), "/vacia-el-mar/costa-vasca");
  const r = redirigir({ request: new Request("https://costaviva.org/vacia-el-mar?zona=hauraki&m=30") });
  assert.equal(r.status, 301);
  assert.equal(r.headers.get("location"), "/en/drain-the-sea/hauraki-gulf?m=30");
});

test("de cerca, la cámara no se acerca más de lo que da la foto; fotos finas, pocas a la vez", () => {
  const D = zona("vasco");
  const puerto = [-33.93, -37.43];   // puerto de Bermeo: franja con fotos finas
  assert.ok(resolucionFoto(D, ...puerto) < 2, "foto fina en Bermeo");
  assert.ok(distanciaMinimaFoto(resolucionFoto(D, ...puerto), 400, 38) < 0.8, "en Bermeo manda DIST_MIN");
  const interior = [-20, -55];       // tierra adentro, sin foto fina
  assert.ok(resolucionFoto(D, ...interior) > 10);
  assert.ok(distanciaMinimaFoto(resolucionFoto(D, ...interior), 400, 38) > 3);
  assert.ok(finasNecesarias(D.fotos_finas, ...puerto, 6).length <= LOD_FINAS.max);
  assert.deepEqual(finasNecesarias(D.fotos_finas, ...puerto, 20), []);
});

test("Hauraki: foto propia horneada (sin clave de LINZ), tierra menos exagerada que el fondo", () => {
  const D = zona("hauraki");
  assert.ok(D.foto && existsSync(join(RAIZ, "assets/vacia-el-mar/zonas", D.foto)), "foto general en el repo");
  assert.equal(D.foto_linz, undefined, "nada de teselas de LINZ Basemaps en vivo");
  assert.ok(D.fotos_finas.length > 0 && D.fotos_finas.every((f) => existsSync(join(RAIZ, "assets/vacia-el-mar/zonas", f.archivo))));
  assert.ok(D.exageracion_tierra > 1 && D.exageracion_tierra < D.exageracion);
  assert.match(D.aviso, /×3 on land/);
  const waiheke = [-8.9, -15.5];
  assert.ok(resolucionFoto(D, ...waiheke) < 25, "foto general a 4096 px");
  assert.ok(D.fuentes_foto.some((f) => /LINZ/.test(f) && /CC BY 4\.0/.test(f)));
});

test("etiquetas sin pisarse: se queda la primera", () => {
  assert.deepEqual(sinSolapes([{ x0: 0, x1: 10, y0: 0, y1: 10 }, { x0: 5, x1: 15, y0: 5, y1: 15 }, null, { x0: 20, x1: 30, y0: 0, y1: 10 }]), [true, false, false, true]);
});

for (const id of ZONAS) {
  test(`zona ${id}: tamaños de los .bin, teselas, créditos y aviso`, () => {
    const D = zona(id);
    assert.equal(D.zona, id);
    assert.equal(statSync(join(RAIZ, "assets/vacia-el-mar/zonas", D.alturas)).size, D.nx * D.ny * 2, "vista general");
    assert.ok(D.min_m < D.max_m && D.exageracion > 1);
    assert.match(D.aviso, /No sirve para navegar|Not for navigation|Não serve para navegar/);
    if (D.foto) assert.ok(existsSync(join(RAIZ, "assets/vacia-el-mar/zonas", D.foto)), D.foto);
    for (const t of D.teselas) if (t.foto) assert.ok(existsSync(join(RAIZ, "assets/vacia-el-mar/zonas", t.foto)), t.foto);
    assert.ok(D.fuentes.some((f) => /EMODnet|GEBCO/.test(f)), "crédito de la batimetría");
    for (const t of D.teselas) {
      const f = join(RAIZ, "assets/vacia-el-mar/zonas", t.archivo);
      assert.ok(existsSync(f), t.archivo);
      assert.equal(statSync(f).size, t.nx * t.ny * 2, t.archivo);
      const r = rectTesela(t);
      assert.ok(r.x0 >= -D.ancho_km / 2 - 0.2 && r.x1 <= D.ancho_km / 2 + 0.2 && r.yS >= -D.alto_km / 2 - 0.2 && r.yN <= D.alto_km / 2 + 0.2, `${t.archivo} dentro de la caja`);
    }
    // Solo pueblos y rasgos del fondo: nada de puntos de pesca concretos.
    for (const e of D.etiquetas) assert.ok(["pueblo", "veril", "rasgo"].includes(e.tipo), e.texto);
    // Lejos no se carga ninguna tesela; de cerca, pocas.
    assert.deepEqual(teselasNecesarias(D.teselas, 0, 0, 200), []);
    if (D.teselas.length) {
      // Cerca de una tesela se carga (y pocas): mirando al centro de la primera.
      const r0 = rectTesela(D.teselas[0]);
      const cerca = teselasNecesarias(D.teselas, (r0.x0 + r0.x1) / 2, (r0.yS + r0.yN) / 2, 5);
      assert.ok(cerca.length > 0 && cerca.length <= 25, `${cerca.length} teselas a 5 km`);
    }
  });
}

test("vasco: las teselas finas (Capbreton y Bermeo–Getaria) se cargan al acercarse", () => {
  const D = zona("vasco");
  const finas = D.teselas.filter((t) => t.nivel === 2 && t.id.startsWith("capbreton"));
  assert.ok(finas.length && finas.every((t) => t.paso_km <= 0.03));
  assert.ok(D.fuentes.some((f) => /SHOM/.test(f)) && D.fuentes.some((f) => /MAPA/.test(f)));
  assert.ok(teselasNecesarias(D.teselas, 63.7, -10.3, 5).some((t) => finas.includes(t)));
  assert.ok(!teselasNecesarias(D.teselas, 63.7, -10.3, 40).some((t) => finas.includes(t)));
  // De Bermeo a Getaria, también a 25 m (isóbatas del MAPA).
  assert.ok(teselasNecesarias(D.teselas, -34, -36.5, 4).some((t) => t.nivel === 2 && t.id.startsWith("bermeo-getaria")));
});

test("páginas generadas al día (node scripts/vacia-el-mar/generar-paginas.mjs)", () => {
  execFileSync(process.execPath, [join(RAIZ, "scripts/vacia-el-mar/generar-paginas.mjs"), "--check"]);
});

for (const p of PAGINAS_VACIA) {
  test(`página ${p.ruta}: pública, en el sitemap y en las pruebas del navegador, con créditos, OG y sin on*=`, () => {
    assert.ok(esRutaPermitida(p.ruta) && esRutaPermitida(`${p.ruta}.html`));
    assert.ok(leer("sitemap.xml").includes(`<loc>https://costaviva.org${p.ruta}</loc>`));
    assert.ok(leer("test/navegador/navegador.test.mjs").includes(`"${p.ruta}"`));
    const html = leer(p.archivo);
    assert.ok(html.includes(`<link rel="canonical" href="https://costaviva.org${p.ruta}" />`));
    assert.ok(html.includes(`<html lang="${p.idioma}"`) && html.includes(`data-zona="${p.zona}"`));
    assert.ok(existsSync(join(RAIZ, p.og.slice(1))), `imagen OG ${p.og}`);
    assert.match(html, /Copernicus DEM/);
    // Los créditos van por el país de la zona, no por el idioma de la página.
    const pais = NZ_VACIA.includes(p.zona) ? "nz" : PT_VACIA.includes(p.zona) ? "pt" : "es";
    assert.match(html, pais === "nz" ? /GEBCO/ : /EMODnet/);
    if (p.zona === "vasco") assert.match(html, /EMODnet[\s\S]*SHOM[\s\S]*MAPA|MAPA[\s\S]*SHOM/);
    if (pais === "es") assert.match(html, /Instituto Geográfico Nacional/);
    if (p.zona === "vasco") assert.match(html, /Licence Ouverte/);
    if (pais === "nz") assert.match(html, /LINZ[\s\S]*CC BY 4\.0/);
    if (pais === "pt") assert.match(html, /Direção-Geral do Território[\s\S]*CC BY 4\.0/);
    // hreflang de las tres versiones y enlaces a las otras dos.
    for (const v of PAGINAS_VACIA.filter((x) => x.zona === p.zona)) {
      assert.ok(html.includes(`hreflang="${v.idioma === "pt" ? "pt-PT" : v.idioma}" href="https://costaviva.org${v.ruta}"`), `hreflang ${v.ruta}`);
      if (v !== p) assert.ok(html.includes(`<a href="${v.ruta}" hreflang=`), `enlace a ${v.ruta}`);
    }
    assert.match(html, /hreflang="x-default" href="https:\/\/costaviva\.org\/vacia-el-mar\//);
    assert.match(html, { es: /No sirve para navegar/, en: /Not for navigation/, pt: /Não serve para navegar/ }[p.idioma]);
    assert.match(html.match(/<script\b[^>]*>/g).find((x) => !/application\/json/.test(x)), /errores-navegador\.js/, "errores-navegador.js el primero");
    assert.doesNotMatch(html, /\son[a-z]+=/i);
  });
}

test("cada URL de datos lleva la huella de la zona (caché vieja) y los shaders piden highp", () => {
  const js = leer("assets/js/vacia-el-mar.js");
  assert.equal((js.match(/\$\{DIR_ZONAS\}\//g) || []).length, 1, "solo dentro de datos()");
  assert.equal((js.match(/precision highp float; precision highp int; precision highp sampler2D;/g) || []).length, 2);
  assert.doesNotMatch(js, /sin\(q\.x/, "sin rizado periódico en el agua (rejilla de manchas en iOS)");
  for (const p of PAGINAS_VACIA) assert.match(leer(p.archivo), /data-version="[0-9a-f]{12}"/);
  // Los mandos de grabación (vista, nivel...) solo existen con ?grabar=1.
  assert.match(js, /if \(GRABAR\) Object\.assign\(window\.__vaciaElMar, \{\s*vista:/);
});

test("three.js alojado aquí con su licencia MIT", () => {
  const dir = "assets/vendor/three-0.170.0";
  assert.match(leer(`${dir}/LICENSE.txt`), /MIT License/);
  assert.match(leer(`${dir}/three.module.min.js`).slice(0, 200), /SPDX-License-Identifier: MIT/);
  assert.match(leer(`${dir}/OrbitControls.js`), /from '\.\/three\.module\.min\.js'/);
});

// Zonas nuevas (2026-12-13): ligeras, con foto fina solo en el puerto del
// reel, y guiones con cifras sacadas de los datos.
test("zonas nuevas: ligeras (menos de 8 MB) y con pocas fotos finas", () => {
  const dir = join(RAIZ, "assets/vacia-el-mar/zonas");
  const peso = (ruta) => { const st = statSync(ruta); if (!st.isDirectory()) return st.size; return execFileSync("du", ["-sb", ruta], { encoding: "utf8" }).split("\t")[0] * 1; };
  for (const id of ["asturias", "tenerife", "rias-baixas", "cantabria", "cook-strait", "nazare", "kaikoura", "setubal"]) {
    const D = zona(id);
    const total = peso(join(dir, `${id}.json`)) + peso(join(dir, D.alturas)) + peso(join(dir, D.alturas.replace(/\.bin$/, "")));
    assert.ok(total < 8e6, `${id}: ${(total / 1e6).toFixed(1)} MB`);
    assert.ok(D.fotos_finas.length > 0 && D.fotos_finas.length <= 16, `${id}: pocas fotos finas`);
    assert.ok(D.fotos_finas.every((f) => existsSync(join(dir, f.archivo))));
  }
});

test("guiones nuevos: norte arriba, mar a 0 al principio y al final, fondo entero, puerto a su cota", () => {
  for (const [id, G] of Object.entries(GUIONES_ZONAS)) {
    if (ZONAS_REEL[id].patron) continue;   // ciudad-cañón y costa-cañón: su propio test, abajo
    const D = zona(id), c = ZONAS_REEL[id];
    const v = { x: 0, y: 0, d: 100 };
    assert.ok(resolucionFoto(D, ...c.puerto) < 2.5, `${id}: foto fina en el puerto del reel`);
    assert.equal(G.duracion, TIEMPOS.duracion);
    assert.ok(G.duracion >= 20 && G.duracion <= 23, "reel corto (22 s + 2 s de cierre)");
    // Curva de retención: el mar ya baja y la cámara ya se mueve desde el primer fotograma.
    const a = G.guion(0, v, D), b = G.guion(1 / 30, v, D), c1 = G.guion(1, v, D);
    assert.ok(b.nivel < a.nivel && c1.nivel < -10, `${id}: el mar baja desde el principio`);
    assert.ok(b.d !== a.d || b.x !== a.x, `${id}: la cámara se mueve desde el principio`);
    for (let t = 0; t <= G.duracion; t += 0.5) {
      const e = G.guion(t, v, D);
      // Norte arriba, salvo el vuelo a lo largo del cañón (rumboEje, Nazaré): ahí
      // la cámara mira hacia donde va, y vuelve a norte arriba en el puerto.
      if (!c.rumboEje || t < TIEMPOS.bajar[0] || t >= TIEMPOS.puerto[0]) assert.equal(e.rumbo, 0, `${id} t=${t}: norte arriba`);
      else assert.ok(Number.isFinite(e.rumbo) && Math.abs(e.rumbo) <= 180, `${id} t=${t}: rumbo ${e.rumbo}`);
      assert.ok(e.nivel <= 0 && e.nivel >= D.min_m - 1, `${id} t=${t}: nivel ${e.nivel}`);
      assert.ok(e.d > 0.5 && Number.isFinite(e.x) && Number.isFinite(e.y));
      assert.ok(Math.abs(e.x) <= D.ancho_km / 2 && Math.abs(e.y) <= D.alto_km / 2, `${id} t=${t}: dentro de la caja`);
    }
    assert.ok(Math.abs(G.guion(0, v, D).nivel) < 1e-9, "mar lleno al principio");
    assert.ok(Math.abs(G.guion(G.duracion, v, D).nivel) < 0.5, "vuelve el mar");
    for (let t = TIEMPOS.puerto[0]; t <= G.duracion; t += 0.25) assert.ok(G.guion(t, v, D).d <= 5.5, `${id} t=${t}: cerca del puerto, dentro del alcance de las fotos finas`);
    assert.ok(Math.abs(G.guion(TIEMPOS.vaciar[1], v, D).nivel - D.min_m) < 1, "se vacía entero");
    assert.equal(G.guion(16.5, v, D).nivel, c.nivelPuerto);
    // El rasgo del rótulo está en los datos y su profundidad se redondea hacia abajo.
    const R = rotulos(id, D, "/x");
    const e = D.etiquetas.find((x) => x.texto === c.rasgo.etiqueta);
    assert.equal(R.rasgo.alt_m, e.alt_m);
    assert.ok(Number(R.rotulos[2].sub.replace(/[^0-9]/g, "")) <= Math.abs(e.alt_m));
    assert.ok(R.rotulos[3].texto.includes(String(Math.abs(c.nivelPuerto))), "el rótulo del puerto dice la cota del guion");
    // Y solo cuando el mar ya está a esa cota (el contador no dice otra cosa).
    for (let t = R.rotulos[3].desde; t < R.rotulos[3].hasta; t += 0.1) assert.ok(Math.abs(G.guion(t, v, D).nivel - c.nivelPuerto) < 1, `${id} t=${t.toFixed(1)}: rótulo del puerto con el mar a su cota`);
    // La cifra más llamativa (real, redondeada hacia abajo) en los 3 primeros segundos.
    assert.ok(R.rotulos[0].desde === 0 && R.rotulos[0].hasta <= 3 && /\d/.test(R.rotulos[0].sub), "cifra en el gancho");
    assert.ok(Number(R.rotulos[0].sub.match(/\d[\d.,]*/)[0].replace(/[.,]/g, "")) <= Math.abs(e.alt_m), "la primera cifra del gancho es la profundidad, hacia abajo");
    assert.ok(c.historia.includes(`−${Math.abs(c.nivelPuerto)} m`), "el pie dice la misma cota");
    assert.ok(R.rotulos.every((r, i) => r.desde < r.hasta && (i === 0 || r.desde >= R.rotulos[i - 1].hasta - 1e-9)), "rótulos en orden, sin pisarse");
  }
  assert.equal(masDe(-3279, "es"), "más de 3.200 m de profundidad");
  assert.equal(masDe(-1614, "en"), "over 1,600 m deep");
  assert.deepEqual(puntoEje([[0, 0], [10, 0]], 0.5), [5, 0]);
});

// Altura (m) de la zona en (x, y) km: la tesela más fina que la cubre o la rejilla general.
function alturaZona(D, x, y) {
  const bin = (f) => { const b = readFileSync(join(RAIZ, "assets/vacia-el-mar/zonas", f)); return new Uint16Array(b.buffer, b.byteOffset, b.byteLength / 2); };
  D._t ??= [...D.teselas].sort((a, b) => b.nivel - a.nivel);
  for (const t of D._t) {
    const i = (x - t.x0) / t.paso_km, j = (t.y0 - y) / t.paso_km;
    if (i >= 0 && j >= 0 && i <= t.nx - 1 && j <= t.ny - 1) { t._q ??= bin(t.archivo); return t.min_m + t._q[Math.round(j) * t.nx + Math.round(i)] / 65535 * (t.max_m - t.min_m); }
  }
  D._q ??= bin(D.alturas);
  const i = Math.round((x + D.ancho_km / 2) / D.paso_km - 0.5), j = Math.round((D.alto_km / 2 - y) / D.paso_km - 0.5);
  return D.min_m + D._q[j * D.nx + i] / 65535 * (D.max_m - D.min_m);
}
const masHondoCerca = (D, x, y, r = 0.8) => { let m = Infinity; for (let dx = -r; dx <= r + 1e-9; dx += 0.1) for (let dy = -r; dy <= r + 1e-9; dy += 0.1) m = Math.min(m, alturaZona(D, x + dx, y + dy)); return m; };

// Variante «trepar la pared final» (2026-12-14, Mikel tras ver los reels de
// la Nazaré y Kaikōura): más despacio por el cañón, trepa la pared final con
// la cámara baja y sale al cielo con la cabecera y la costa en el encuadre.
function comprobarTrepar(id, D, c, G, { orilla = true } = {}) {
  const T = G.tiempos, v = { x: 0, y: 0, d: 100 };
  assert.equal(G.patron, "ciudad-cañon");
  assert.ok(G.duracion >= 20 && G.duracion <= 23, "22,5 s + 2 de cierre: entre 22 y 25 s");
  const e0 = G.guion(0, v, D), e1 = G.guion(1 / 30, v, D);
  assert.ok(Math.abs(e0.nivel) < 1e-9 && e1.nivel < 0, "el mar baja desde el primer fotograma");
  assert.ok(e1.d !== e0.d || e1.x !== e0.x, "la cámara se mueve desde el primer fotograma");
  assert.ok(Math.hypot(e0.x - c.puerto[0], e0.y - c.puerto[1]) < 0.5 && e0.d < 4, "empieza bajo, sobre el pueblo");
  assert.ok(G.guion(T.vaciar[1], v, D).nivel <= D.min_m + 1, "vacío antes de entrar en el cañón");
  // Más despacio: velocidad del punto mirado dentro del cañón, en km/s, y relativa a la distancia.
  let pico = 0, picoRel = 0;
  for (let t = T.recorrer[0]; t < T.recorrer[1]; t += 0.1) {
    const a = G.guion(t, v, D), b = G.guion(t + 0.1, v, D), vel = Math.hypot(b.x - a.x, b.y - a.y) / 0.1;
    pico = Math.max(pico, vel); picoRel = Math.max(picoRel, vel / a.d);
  }
  assert.ok(pico < 5.5, `${id}: dentro del cañón a ${pico.toFixed(1)} km/s como mucho (antes, más de 30)`);
  assert.ok(picoRel < 0.8, `${id}: lo que se ve pasar, ${picoRel.toFixed(2)} distancias/s (antes ~2,8)`);
  // El punto mirado va por el fondo (z) y zEje sale de los datos.
  c.zEje.forEach((z, k) => { const hondo = masHondoCerca(D, ...c.eje[k]); assert.ok(Math.abs(z - hondo) < 200, `${id}: zEje[${k}] ${z} m y el fondo ${Math.round(hondo)} m`); });
  const mitad = G.guion((T.recorrer[0] + T.recorrer[1]) / 2, v, D);
  assert.ok(mitad.z < -300 && Math.abs(mitad.nivel - D.min_m) < 1, "por el fondo y con el mar vacío");
  const a = G.guion(T.recorrer[0], v, D), b = G.guion(T.recorrer[1], v, D);
  const kA = fraccionEje([...c.eje].reverse(), [a.x, a.y]), kB = fraccionEje([...c.eje].reverse(), [b.x, b.y]);
  assert.ok(kA > 0.3 && kB > 0.99, "recorre solo el último tramo del cañón, hasta la cabecera");
  // Trepa: el punto mirado sube por la pared, la cámara baja y cerca, mirando pendiente arriba.
  let zAntes = -Infinity;
  for (let t = T.trepar[0]; t <= T.trepar[1]; t += 0.25) { const e = G.guion(t, v, D); assert.ok(e.z >= zAntes - 1e-9, `${id} t=${t}: sube la pared`); zAntes = e.z; }
  const tr = G.guion((T.trepar[0] * 0.3 + T.trepar[1] * 0.7), v, D);
  assert.ok(tr.d <= c.trepar.d + 0.01 && tr.elev <= 20, `${id}: trepa bajo y cerca (d ${tr.d.toFixed(1)}, elev ${tr.elev.toFixed(0)})`);
  // Sesimbra: la cabeza está a 10 km de la costa; la pared acaba en la plataforma (−50 m).
  if (orilla) assert.ok(G.guion(T.trepar[1], v, D).z >= 0, "acaba en la orilla");
  else assert.ok(G.guion(T.trepar[1], v, D).z > -100, "acaba arriba, en la plataforma");
  // Sale al cielo con la cabecera y la costa en el encuadre, y el mar vuelve.
  const fin = G.guion(T.llenar[0], v, D);
  assert.ok(fin.d >= 3 * c.trepar.d && fin.elev >= 30, "sube al cielo");
  const cab = D.etiquetas.find((e) => e.tipo === "rasgo" && /head|Cabeça/.test(e.texto));
  assert.ok(Math.hypot(fin.x - c.farol.x, fin.y - c.farol.y) < fin.d / 2 && Math.hypot(fin.x - cab.x, fin.y - cab.y) < fin.d / 2, "la cabecera y la etiqueta del reel, juntas en el encuadre");
  assert.ok(Math.abs(G.guion(G.duracion, v, D).nivel) < 0.5, "vuelve el mar");
  for (let t = 0; t <= G.duracion; t += 0.25) {
    const e = G.guion(t, v, D);
    assert.ok(e.nivel <= 0 && e.nivel >= D.min_m - 1 && e.d > 0.5 && Number.isFinite(e.rumbo) && Number.isFinite(e.z), `${id} t=${t}`);
    assert.ok(Math.abs(e.x) <= D.ancho_km / 2 && Math.abs(e.y) <= D.alto_km / 2, `${id} t=${t}: dentro de la caja`);
  }
  // Rótulos: pregunta y cifra en los 3 primeros segundos, la pared, la etiqueta del reel y el mar que vuelve.
  const R = rotulos(id, D, "/x");
  assert.ok(R.rotulos[0].desde === 0 && R.rotulos[0].hasta <= 3 && /\d/.test(R.rotulos[0].sub));
  assert.equal(R.rotulos[3].desde, T.trepar[0]);
  assert.deepEqual([R.rotulos[4].texto, R.rotulos[4].sub], [c.farol.rotulo.texto, c.farol.rotulo.sub]);
  assert.equal(R.rotulos.at(-1).hasta, G.duracion);
  assert.ok(R.rotulos.every((r, i) => r.desde < r.hasta && (i === 0 || r.desde >= R.rotulos[i - 1].hasta - 1e-9)), "rótulos en orden, sin pisarse");
  return R;
}

// Nazaré (2026-12-13, Mikel): primera zona en portugués, con el patrón
// «ciudad-cañón» (storyboard de Mikel); v3 (14/12) con la pared final y el farol.
test("nazaré: ciudad-cañón v3, despacio por el cañón, trepa la pared y sale al cielo junto al farol; rótulos en pt", () => {
  const D = zona("nazare"), c = ZONAS_REEL.nazare, G = GUIONES_ZONAS.nazare;
  assert.equal(D.idioma, "pt");
  assert.ok(resolucionFoto(D, ...c.puerto) < 2.5, "foto fina en la Nazaré");
  const R = comprobarTrepar("nazare", D, c, G);
  assert.match(R.rotulos[0].texto, /O que há debaixo<br>do mar da Nazaré\?/);
  assert.match(R.rotulos[0].sub, /^Um canhão de mais de 4\.100 m/);
  assert.equal(R.rotulos[2].sub, "mais de 4.100 m de profundidade");
  assert.equal(R.rotulos[3].texto, "…e subimos pela<br>última parede");
  assert.equal(R.rotulos.at(-1).texto, "…e o mar volta");
  assert.deepEqual(R.cierre, { grande: "Link", ocre: "na bio", prueba: "14 dias grátis, sem cartão", web: "costaviva.org" });
  // Farol da Nazaré (39,6055 N −9,0857 O) en la proyección de la zona, y la cifra del rótulo, de los datos.
  const lat = (D.caja.sur + D.caja.norte) / 2, lon = (D.caja.oeste + D.caja.este) / 2;
  assert.ok(Math.abs((-9.0857 - lon) * 111.32 * Math.cos(lat * Math.PI / 180) - c.farol.x) < 0.1 && Math.abs((39.6055 - lat) * 110.57 - c.farol.y) < 0.1);
  assert.equal(c.farol.texto, "Farol da Nazaré");
  let cerca = Infinity;
  for (let x = c.farol.x - 1.2; x <= c.farol.x + 1.2; x += 0.05) for (let y = c.farol.y - 1.2; y <= c.farol.y + 1.2; y += 0.05) if (alturaZona(D, x, y) < -150) cerca = Math.min(cerca, Math.hypot(x - c.farol.x, y - c.farol.y));
  assert.ok(cerca < 1, `o canhão passa dos 150 m a ${cerca.toFixed(2)} km do farol`);
  assert.match(c.farol.rotulo.sub, /150 m a menos de 1 km/);
  assert.equal(masDe(-4172, "pt"), "mais de 4.100 m de profundidade");
  assert.ok(D.etiquetas.find((e) => e.texto === "Cabeça do canhão").alt_m < -200);
  assert.ok(c.historia.includes("Farol da Nazaré"));
});

// Kaikōura v4 (18/12, Mikel: «sigue la estética del de costa vasca que
// funcionó bien»; «un recorrido corto y lento por el cañón, viendo bien sus
// paredes, pero sin cometer el error de Cantabria»): patrón costa-cañón, como
// Cantabria v4, con el tramo por encima de los bordes. La v3 (ciudad-cañón)
// tenía 9,5 s de azul de un solo color dentro del cañón (revisión, PR #941).
test("kaikōura v4: costa-cañón, aérea de la costa y el cañón, tramo corto y lento por encima de los bordes, sube la pared, Kaikōura, vuelta y llenado entero", () => {
  const D = zona("kaikoura"), c = ZONAS_REEL.kaikoura, G = GUIONES_ZONAS.kaikoura, T = G.tiempos, v = { x: 0, y: 0, d: 100 };
  assert.equal(D.idioma, "en");
  assert.equal(G.patron, "costa-cañon");
  assert.ok(G.duracion - recorteDe("kaikoura") + 2 >= 20 && G.duracion - recorteDe("kaikoura") + 2 <= 25, "20-25 s montado, con el cierre");
  const et = (n) => D.etiquetas.find((x) => x.texto === n);
  // Primer encuadre: el pueblo, la cabecera y el cañón hasta su llanura, norte arriba; el mar ya baja.
  const a = G.guion(0, v, D), b = G.guion(1 / 30, v, D);
  assert.ok(Math.abs(a.nivel) < 1e-9 && b.nivel < 0 && b.d !== a.d, "el mar baja y la cámara se mueve desde el primer fotograma");
  for (let t = 0; t < T.ir[0]; t += 0.25) assert.equal(G.guion(t, v, D).rumbo, 0, `t=${t}: aérea con norte arriba`);
  const ancho = 2 * a.d * Math.tan((38 / 2) * Math.PI / 180) * 540 / 960;
  for (const n of ["Kaikōura", "Canyon head", "Kaikōura Canyon"]) assert.ok(Math.abs(et(n).x - a.x) < ancho / 2, `${n} en el primer encuadre`);
  assert.ok(G.guion(T.aereo[1], v, D).nivel <= et("Kaikōura Canyon").alt_m, "el cañón ya al aire en la aérea");
  // Tramo corto y lento, por encima de los bordes (el error de Cantabria: abajo, todo azul).
  let largo = 0; for (let i = 1; i < c.eje.length; i++) largo += Math.hypot(c.eje[i][0] - c.eje[i - 1][0], c.eje[i][1] - c.eje[i - 1][1]);
  assert.ok(largo < 15, `tramo corto: ${largo.toFixed(1)} km`);
  assert.ok(T.recorrer[1] - T.recorrer[0] >= 3.5 && T.recorrer[1] - T.recorrer[0] <= 5, "3,5-5 s por el cañón");
  let pico = 0, picoRel = 0;
  for (let t = T.recorrer[0]; t < T.recorrer[1]; t += 0.1) {
    const p = G.guion(t, v, D), q = G.guion(t + 0.1, v, D), vel = Math.hypot(q.x - p.x, q.y - p.y) / 0.1;
    pico = Math.max(pico, vel); picoRel = Math.max(picoRel, vel / p.d);
    assert.ok(p.nivel <= D.min_m + 1 && p.z > masHondoCerca(D, p.x, p.y, 0.5) + 50, `t=${t.toFixed(1)}: punto mirado por encima del fondo, con el mar vacío`);
    assert.ok(p.d >= 18 && p.elev >= 22, `t=${t.toFixed(1)}: alto, con las dos paredes y la costa (d ${p.d}, elev ${p.elev})`);
    assert.ok(p.color < 0.8 && p.realce > 0.5, `t=${t.toFixed(1)}: rampa más clara y relieve realzado`);
  }
  assert.ok(pico < 4.5 && picoRel < 0.25, `despacio: ${pico.toFixed(1)} km/s, ${picoRel.toFixed(2)} distancias/s`);
  c.zEje.forEach((z, k) => { const hondo = masHondoCerca(D, ...c.eje[k]); assert.ok(Math.abs(z - hondo) < 200, `zEje[${k}] ${z} m y el fondo ${Math.round(hondo)} m`); });
  // El tramo acaba en la cabecera, al pie de la pared bajo la península.
  const cab = et("Canyon head"), pue = et("Kaikōura");
  assert.ok(Math.hypot(c.eje.at(-1)[0] - cab.x, c.eje.at(-1)[1] - cab.y) < 2, "acaba en la cabecera");
  // Carteles de profundidad solo del reel: junto al tramo y a la decena, de los datos.
  assert.ok(c.marcas.length >= 2);
  for (const m of c.marcas) {
    assert.ok(Math.abs(alturaZona(D, m.x, m.y) - m.alt_m) < 15, `${m.texto}: ${m.alt_m} y los datos ${Math.round(alturaZona(D, m.x, m.y))}`);
    assert.equal(Number(m.texto.replace(/[^\d]/g, "")), Math.round(Math.abs(m.alt_m) / 10) * 10);
    const p = puntoEje(c.eje, fraccionEje(c.eje, [m.x, m.y]));
    assert.ok(Math.hypot(p[0] - m.x, p[1] - m.y) < 1.5, `${m.texto} junto al tramo`);
    assert.ok(m.hasta <= T.volar[0]);
  }
  // Sube la pared de la cabecera (el punto mirado, del fondo a la plataforma) y vuela a Kaikōura.
  let zAntes = -Infinity;
  for (let t = T.subir[0]; t <= T.subir[1]; t += 0.25) { const e = G.guion(t, v, D); assert.ok(e.z >= zAntes - 1e-9, `t=${t}: sube`); zAntes = e.z; }
  assert.ok(alturaZona(D, c.cielo[0], c.cielo[1]) > -200, "arriba de la pared, en la plataforma");
  assert.ok(resolucionFoto(D, ...c.puerto) < 2.5, "foto fina en Kaikōura");
  const llega = G.guion(T.girar[0], v, D), vuelta = G.guion(T.llenar[0], v, D);
  assert.ok(Math.hypot(llega.x - pue.x, llega.y - pue.y) < 3 && llega.d <= 6.5, "llega a Kaikōura");
  assert.ok(Math.abs(((llega.rumbo - vuelta.rumbo + 540) % 360) - 180) >= 120, "se da la vuelta, hacia mar adentro");
  for (let t = T.aereo[1]; t < T.llenar[0]; t += 0.25) assert.ok(G.guion(t, v, D).nivel <= D.min_m + 1, `t=${t}: todo vacío hasta que vuelve el mar`);
  // El llenado entero, de lo más hondo a 0 m.
  assert.ok(T.llenar[1] - T.llenar[0] >= 4 && T.duracion - T.llenar[1] <= 1);
  let antes = -Infinity;
  for (let t = T.llenar[0]; t <= T.llenar[1]; t += 0.1) { const n = G.guion(t, v, D).nivel; assert.ok(n >= antes - 1e-9, "el mar solo sube"); antes = n; }
  assert.ok(G.guion(T.llenar[0], v, D).nivel <= D.min_m + 1 && Math.abs(G.guion(T.llenar[1], v, D).nivel) < 0.5, "de lo más hondo a 0 m");
  // La península, en tierra (etiqueta solo del reel).
  assert.ok(alturaZona(D, c.farol.x, c.farol.y) > 0, "la península, en tierra");
  // −1.000 m a menos de 5 km de la orilla (la cifra del gancho y de la cabecera).
  let cerca = Infinity;
  const tierra = [];
  for (let x = -30; x <= -14; x += 0.2) for (let y = 8; y <= 15; y += 0.2) if (alturaZona(D, x, y) > 0) tierra.push([x, y]);
  for (let x = -26; x <= -18; x += 0.2) for (let y = 2; y <= 8; y += 0.2) if (alturaZona(D, x, y) < -1000) for (const [tx, ty] of tierra) cerca = Math.min(cerca, Math.hypot(x - tx, y - ty));
  assert.ok(cerca < 5, `más de 1.000 m a ${cerca.toFixed(1)} km de la orilla`);
  const R = rotulos("kaikoura", D, "/en/drain-the-sea/kaikoura");
  assert.match(R.rotulos[0].texto, /What's under<br>the sea off Kaikōura\?/);
  assert.equal(R.rotulos[0].sub, "A canyon over 1,000 m deep,<br>under 5 km from shore");
  assert.equal(R.rotulos[2].sub, "over 2,200 m deep");
  assert.equal(R.rotulos[3].sub, "under 5 km from shore");
  assert.match(cab.sub, /past 1,000 m less than 5 km/);
  assert.equal(R.rotulos[4].texto, "We turn around…");
  assert.equal(R.rotulos.at(-1).texto, "…and the sea comes back");
  assert.deepEqual(R.cierre, { grande: "Link", ocre: "in bio", prueba: "14-day free trial, no card", web: "costaviva.org" });
  assert.ok(R.rotulos.every((r, i) => r.desde < r.hasta && (i === 0 || r.desde >= R.rotulos[i - 1].hasta - 1e-9)), "rótulos en orden, sin pisarse");
  for (let t = 0; t <= G.duracion; t += 0.25) {
    const e = G.guion(t, v, D);
    assert.ok(e.nivel <= 0 && e.nivel >= D.min_m - 1 && Math.abs(e.rumbo) <= 180 && Number.isFinite(e.z), `t=${t}`);
    assert.ok(Math.abs(e.x) <= D.ancho_km / 2 && Math.abs(e.y) <= D.alto_km / 2, `t=${t}: dentro de la caja`);
  }
});


// Asturias v2 (2026-12-20, Mikel: «Cuando se vacía el mar, tiene que ir por
// un cañón y volver por el otro, siempre desde una altura superior al cañón
// para que no se vea todo azul»).
test("asturias v2: dos cañones, baja por el de Avilés y vuelve por el de al lado, siempre alto y dentro del bloque, Cudillero, vuelta y llenado entero", () => {
  const D = zona("asturias"), c = ZONAS_REEL.asturias, G = GUIONES_ZONAS.asturias, T = G.tiempos, v = { x: 0, y: 0, d: 100 };
  assert.equal(G.patron, "costa-cañon");
  assert.deepEqual(T, tiemposCostaCanon(c));
  const montado = G.duracion - recorteDe("asturias") + 2;
  assert.ok(montado >= 20 && montado <= 25, `20-25 s montado, con el cierre: ${montado}`);
  // El eje: baja por un cañón hasta la junta y sube por el otro (fondo de los datos).
  const kJ = fraccionEje(c.eje, c.vuelta.en), iJ = c.eje.findIndex((p) => p[0] === c.vuelta.en[0] && p[1] === c.vuelta.en[1]);
  assert.ok(iJ > 3 && iJ < c.eje.length - 4 && kJ > 0.4 && kJ < 0.65, "la junta, hacia la mitad del vuelo");
  c.zEje.forEach((z, k) => { const hondo = masHondoCerca(D, ...c.eje[k]); assert.ok(Math.abs(z - hondo) < 200, `zEje[${k}] ${z} m y el fondo ${Math.round(hondo)} m`); });
  for (let k = 1; k <= iJ; k++) assert.ok(c.zEje[k] < c.zEje[k - 1] + 50, `ida: baja (vértice ${k})`);
  assert.equal(Math.min(...c.zEje), c.zEje[iJ], "la junta es lo más hondo del vuelo");
  assert.ok(c.zEje[0] > -1300 && c.zEje.at(-1) > -800, "empieza y acaba en las cabeceras");
  assert.ok(Math.hypot(c.eje[0][0] - c.eje.at(-1)[0], c.eje[0][1] - c.eje.at(-1)[1]) > 6, "dos cañones distintos");
  // El cañón de Avilés del gacetero de Marine Regions (MRGID 36126: 43,916667 N, 6,316667 O), junto a la ida.
  const lat0 = (D.caja.sur + D.caja.norte) / 2, lon0 = (D.caja.oeste + D.caja.este) / 2;
  const mr = [(-6.316667 - lon0) * 111.32 * Math.cos(lat0 * Math.PI / 180), (43.916667 - lat0) * 110.57];
  const ida = c.eje.slice(0, iJ + 1), pIda = puntoEje(ida, fraccionEje(ida, mr));
  assert.ok(Math.hypot(pIda[0] - mr[0], pIda[1] - mr[1]) < 3.5, "el gacetero, junto al eje de la ida");
  // La junta: más de 4.500 m (la cifra del gancho).
  assert.ok(alturaZona(D, ...c.vuelta.en) < -4500 && /4\.500 m/.test(c.gancho));
  // Siempre alto y con la cámara sobre el bloque (si no, sale el borde y el vacío).
  for (let t = T.recorrer[0]; t < T.recorrer[1]; t += 0.1) {
    const p = G.guion(t, v, D), r = p.rumbo * Math.PI / 180, h = p.d * Math.cos(p.elev * Math.PI / 180);
    const cam = [p.x + h * Math.sin(r), p.y - h * Math.cos(r)];
    assert.ok(Math.abs(cam[0]) <= D.ancho_km / 2 && Math.abs(cam[1]) <= D.alto_km / 2, `t=${t.toFixed(1)}: cámara dentro del bloque (${cam.map((a) => a.toFixed(1))})`);
    assert.ok(p.d >= 40 && p.elev >= 50, `t=${t.toFixed(1)}: alto (d ${p.d}, elev ${p.elev})`);
    assert.ok(p.color < 0.4 && p.realce > 0.5 && p.z > masHondoCerca(D, p.x, p.y, 0.5) + 50 && p.nivel <= D.min_m + 1, `t=${t.toFixed(1)}: rampa clara, relieve realzado, por encima del fondo`);
    const q = G.guion(t + 0.1, v, D);
    assert.ok(Math.abs(((q.rumbo - p.rumbo + 540) % 360) - 180) < 4, `t=${t.toFixed(1)}: gira despacio`);
  }
  // La junta, en el rótulo de la vuelta.
  const enJunta = G.guion(T.volver, v, D);
  assert.ok(Math.hypot(enJunta.x - c.vuelta.en[0], enJunta.y - c.vuelta.en[1]) < 1.5, "el rótulo de la vuelta, en la junta");
  for (const m of c.marcas) {
    assert.ok(Math.abs(alturaZona(D, m.x, m.y) - m.alt_m) < 15, `${m.texto}: ${m.alt_m} y los datos ${Math.round(alturaZona(D, m.x, m.y))}`);
    assert.equal(Number(m.sub.replace(/[^\d]/g, "")), Math.round(Math.abs(m.alt_m) / 10) * 10);
    assert.ok(m.hasta <= T.subir[0]);
  }
  // Cudillero, la vuelta y el llenado entero.
  assert.ok(resolucionFoto(D, ...c.puerto) < 2.5, "foto fina en Cudillero");
  const pue = D.etiquetas.find((x) => x.texto === "Cudillero"), llega = G.guion(T.girar[0], v, D), vuelta = G.guion(T.llenar[0], v, D);
  assert.ok(Math.hypot(llega.x - pue.x, llega.y - pue.y) < 1 && llega.d <= 6.5, "llega a Cudillero");
  assert.ok(Math.abs(((llega.rumbo - vuelta.rumbo + 540) % 360) - 180) >= 150, "se da la vuelta, hacia mar adentro");
  for (let t = T.aereo[1]; t < T.llenar[0]; t += 0.25) assert.ok(G.guion(t, v, D).nivel <= D.min_m + 1, `t=${t}: vacío hasta que vuelve el mar`);
  let antes = -Infinity;
  for (let t = T.llenar[0]; t <= T.llenar[1]; t += 0.1) { const n = G.guion(t, v, D).nivel; assert.ok(n >= antes - 1e-9, "el mar solo sube"); antes = n; }
  assert.ok(T.llenar[1] - T.llenar[0] >= 4 && Math.abs(G.guion(T.llenar[1], v, D).nivel) < 0.5, "de lo más hondo a 0 m, entero");
  // Rótulos.
  const R = rotulos("asturias", D, "/vacia-el-mar/asturias");
  assert.equal(R.rotulos[0].texto, "¿Qué hay bajo<br>el mar de Asturias?");
  assert.equal(R.rotulos[0].sub, "Dos cañones que se juntan<br>a más de 4.500 m");
  assert.equal(R.rotulos[2].texto, "…bajamos por el<br>cañón de Avilés");
  assert.equal(R.rotulos[3].desde, T.volver);
  assert.match(R.rotulos[3].texto, /volvemos por<br>el cañón de al lado/);
  assert.equal(R.rotulos[4].texto, "…y volamos<br>a Cudillero");
  assert.equal(R.rotulos.at(-1).texto, "…y vuelve el mar");
  assert.deepEqual(R.cierre, { grande: "Enlace", ocre: "en la bio", prueba: "14 días gratis, sin tarjeta", web: "costaviva.org" });
  assert.ok(R.rotulos.every((r, i) => r.desde < r.hasta && (i === 0 || r.desde >= R.rotulos[i - 1].hasta - 1e-9)), "rótulos en orden, sin pisarse");
  assert.ok(!/mar vasco/i.test(c.historia) && c.revisado);
  for (let t = 0; t <= G.duracion; t += 0.25) {
    const e = G.guion(t, v, D);
    assert.ok(e.nivel <= 0 && e.nivel >= D.min_m - 1 && Math.abs(e.rumbo) <= 180 && Number.isFinite(e.z), `t=${t}`);
  }
});

// Cantabria (2026-12-17, Mikel: «haz como el otro [el vasco]. Vete al
// cañón a un punto más al norte y vuelve por él para salir en Santander»; v4:
// tramo corto y lento por encima de los bordes, sube, vuela a Santander, se
// da la vuelta y se ve el llenado entero).
test("cantabria v4: costa-cañón, aérea de toda la costa y los cañones, tramo corto y lento del cañón, vuelo a Santander, vuelta y llenado entero", () => {
  const D = zona("cantabria"), c = ZONAS_REEL.cantabria, G = GUIONES_ZONAS.cantabria, T = G.tiempos, v = { x: 0, y: 0, d: 100 };
  assert.equal(G.patron, "costa-cañon");
  assert.deepEqual(T, TIEMPOS_COSTA);
  assert.ok(G.duracion + 2 >= 22 && G.duracion + 2 <= 27, "22-27 s con el cierre (Mikel: el llenado entero)");
  // Toda la costa de Cantabria en la caja (de San Vicente de la Barquera a Castro Urdiales) y los dos cañones.
  for (const n of ["San Vicente de la Barquera", "Comillas", "Santander", "Cabo Mayor", "Santoña", "Laredo", "Castro Urdiales"]) {
    const e = D.etiquetas.find((x) => x.texto === n);
    assert.ok(e && e.alt_m > 0, `${n}, en tierra`);
  }
  // Cifras de las etiquetas, de los datos (hacia abajo a la centena; las del eje, a la decena).
  const et = (n) => D.etiquetas.find((x) => x.texto === n);
  assert.equal(et("Cañón de Santander").sub, masDe(et("Cañón de Santander").alt_m, "es"));
  assert.equal(et("Cañón de Torrelavega").sub, masDe(et("Cañón de Torrelavega").alt_m, "es"));
  const cab = et("Cabecera del cañón de Santander"), stdr = et("Santander");
  assert.ok(cab.alt_m <= -700 && Math.hypot(cab.x - stdr.x, cab.y - stdr.y) < 25, "la cabecera, a más de 700 m y a menos de 25 km de Santander");
  assert.match(cab.sub, /^más de 700 m a menos de 25 km de Santander$/);
  const tags = D.etiquetas.filter((x) => /^−[\d.]+ m$/.test(x.texto));
  assert.ok(tags.length >= 4, "profundidades por el eje del cañón");
  for (const e of tags) assert.equal(Number(e.texto.replace(/[^\d]/g, "")), Math.round(Math.abs(e.alt_m) / 10) * 10, `${e.texto}: de los datos (${e.alt_m})`);
  const cercaDelTramo = tags.filter((e) => { const p = puntoEje(c.eje, fraccionEje(c.eje, [e.x, e.y])); return Math.hypot(p[0] - e.x, p[1] - e.y) < 1.5; });
  assert.ok(cercaDelTramo.length >= 2, "carteles de profundidad junto al tramo del vuelo");
  // Primer encuadre: toda la costa y los cañones, norte arriba; el mar ya baja.
  const a = G.guion(0, v, D), b = G.guion(1 / 30, v, D);
  assert.ok(Math.abs(a.nivel) < 1e-9 && b.nivel < 0 && b.d !== a.d, "el mar baja y la cámara se mueve desde el primer fotograma");
  for (let t = 0; t < T.ir[0]; t += 0.25) assert.equal(G.guion(t, v, D).rumbo, 0, `t=${t}: aérea con norte arriba`);
  const ancho = 2 * a.d * Math.tan((38 / 2) * Math.PI / 180) * 540 / 960;   // campo horizontal de la cámara (38° en vertical, 9:16)
  for (const n of ["San Vicente de la Barquera", "Castro Urdiales"]) assert.ok(Math.abs(et(n).x - a.x) < ancho / 2, `${n} en el primer encuadre`);
  assert.ok(G.guion(T.aereo[1] - 0.3, v, D).nivel <= et("Cañón de Santander").alt_m, "los cañones ya al aire en la aérea");
  // Tramo corto (como el vasco, no todo el cañón) y lento, por encima de los bordes.
  let largo = 0; for (let i = 1; i < c.eje.length; i++) largo += Math.hypot(c.eje[i][0] - c.eje[i - 1][0], c.eje[i][1] - c.eje[i - 1][1]);
  assert.ok(largo < 25, `tramo corto: ${largo.toFixed(1)} km`);
  assert.ok(T.recorrer[1] - T.recorrer[0] >= 6.5, "al menos 6,5 s por el cañón");
  let pico = 0, picoRel = 0;
  for (let t = T.recorrer[0]; t < T.recorrer[1]; t += 0.1) {
    const p = G.guion(t, v, D), q = G.guion(t + 0.1, v, D), vel = Math.hypot(q.x - p.x, q.y - p.y) / 0.1;
    pico = Math.max(pico, vel); picoRel = Math.max(picoRel, vel / p.d);
    const fondoAqui = masHondoCerca(D, p.x, p.y, 0.5);
    assert.ok(p.nivel <= D.min_m + 1 && p.z > fondoAqui + 50, `t=${t.toFixed(1)}: punto mirado por encima del fondo, con el mar vacío`);
    assert.ok(p.color < 0.5 && p.luz[1] < 0.5 && p.realce > 0.5, `t=${t.toFixed(1)}: luz rasante, fondo más claro y relieve realzado`);
  }
  assert.ok(pico < 4.5 && picoRel < 0.45, `despacio por el cañón: ${pico.toFixed(1)} km/s, ${picoRel.toFixed(2)} distancias/s (el vasco, ~15 km/s)`);
  // El punto mirado sigue el fondo: zEje sale de los datos.
  c.zEje.forEach((z, k) => { const hondo = masHondoCerca(D, ...c.eje[k]); assert.ok(Math.abs(z - hondo) < 200, `zEje[${k}] ${z} m y el fondo ${Math.round(hondo)} m`); });
  // Sube y vuela a Santander mirando hacia donde va; allí se da la vuelta.
  assert.ok(G.guion(T.subir[1], v, D).d >= 50, "sube");
  assert.ok(resolucionFoto(D, ...c.puerto) < 2.5, "foto fina en Santander");
  const llega = G.guion(T.girar[0], v, D), vuelta = G.guion(T.llenar[0], v, D);
  assert.ok(Math.hypot(llega.x - stdr.x, llega.y - stdr.y) < 3 && llega.d <= 6.5, "llega a Santander");
  assert.ok(Math.abs(((llega.rumbo - vuelta.rumbo + 540) % 360) - 180) >= 150, "se da la vuelta");
  for (let t = T.aereo[1]; t < T.llenar[0]; t += 0.25) assert.ok(G.guion(t, v, D).nivel <= D.min_m + 1, `t=${t}: todo vacío hasta que vuelve el mar`);
  // El llenado entero, de lo más hondo a 0 m, en 4-5 s y sin cortes.
  assert.ok(T.llenar[1] - T.llenar[0] >= 4 && T.duracion - T.llenar[1] <= 1);
  let antes = -Infinity;
  for (let t = T.llenar[0]; t <= T.llenar[1]; t += 0.1) { const n = G.guion(t, v, D).nivel; assert.ok(n >= antes - 1e-9, "el mar solo sube"); antes = n; }
  assert.ok(G.guion(T.llenar[0], v, D).nivel <= D.min_m + 1 && Math.abs(G.guion(T.llenar[1], v, D).nivel) < 0.5, "de lo más hondo a 0 m");
  const R = rotulos("cantabria", D, "/vacia-el-mar/cantabria");
  assert.equal(R.rotulos[0].desde, 0); assert.ok(R.rotulos[0].hasta <= 3);
  assert.equal(R.rotulos[0].sub, "Un cañón de más de 3.600 m frente a Santander");
  assert.equal(R.rotulos[2].sub, "más de 3.600 m de profundidad");
  assert.equal(R.rotulos[3].sub, cab.sub);
  assert.equal(R.rotulos[3].texto, "…y volamos<br>a Santander");
  assert.equal(R.rotulos[4].texto, "Nos damos la vuelta…");
  assert.equal(R.rotulos[5].desde, T.llenar[0]);
  assert.ok(R.rotulos.every((r, i) => r.desde < r.hasta && (i === 0 || r.desde >= R.rotulos[i - 1].hasta - 1e-9)), "rótulos en orden, sin pisarse");
  assert.equal(R.rotulos.at(-1).hasta, G.duracion);
  assert.deepEqual(R.cierre, { grande: "Enlace", ocre: "en la bio", prueba: "14 días gratis, sin tarjeta", web: "costaviva.org" });
  for (let t = 0; t <= G.duracion; t += 0.25) {
    const e = G.guion(t, v, D);
    assert.ok(e.nivel <= 0 && e.nivel >= D.min_m - 1 && Math.abs(e.rumbo) <= 180 && Number.isFinite(e.z), `t=${t}`);
    assert.ok(Math.abs(e.x) <= D.ancho_km / 2 && Math.abs(e.y) <= D.alto_km / 2, `t=${t}: dentro de la caja`);
  }
});

// 2026-12-17: el reel de Cantabria v4 abría con mar azul, «0 m» y SIN texto
// (el gancho entraba con fundido) y esa era también la portada: 8
// espectadores en 30 min y Mikel lo borró. En todos los «Vacía el mar»: el
// primer fotograma ya con fondo (recorte del principio), el gancho entero
// desde el fotograma 0 y una portada con el fondo vacío.
test("Vacía el mar: gancho visible desde el fotograma 0, primer fotograma con fondo y portada", () => {
  assert.ok(RECORTE_INICIO > 0 && RECORTE_INICIO <= 1.5);
  const montar = readFileSync(join(RAIZ, "scripts/vacia-el-mar/montar-reel.mjs"), "utf8");
  assert.match(montar, /rotulosMontados\(/, "montar-reel usa los rótulos montados");
  assert.match(montar, /r\.fijo \? ""/, "el gancho entra sin fundido");
  assert.match(montar, /"-ss", String\(recorte\)/, "se recorta el principio de la grabación");
  for (const zona of Object.keys(ZONAS_REEL)) {
    const D = JSON.parse(readFileSync(join(RAIZ, "assets/vacia-el-mar/zonas", `${zona}.json`), "utf8"));
    const T = tiemposZona(zona), rec = recorteDe(zona);
    const R = rotulosMontados(rotulos(zona, D, "/x").rotulos, rec, T.duracion - rec);
    assert.equal(R[0].desde, 0, `${zona}: gancho desde 0`);
    assert.ok(R[0].fijo && R[0].hasta >= GANCHO_MIN, `${zona}: gancho entero ${GANCHO_MIN} s`);
    assert.ok(R[0].sub, `${zona}: la cifra con la pregunta`);
    assert.ok(R.every((r, i) => r.desde < r.hasta && (i === 0 || (!r.fijo && r.desde >= R[i - 1].hasta - 1e-9))), `${zona}: sin pisarse`);
    assert.ok(R.at(-1).hasta <= T.duracion - rec + 1e-9);
    // El primer fotograma: el mar ya ha bajado (no «0 m»).
    assert.ok(GUIONES_ZONAS[zona].guion(rec, { x: 0, y: 0, d: 100 }, D).nivel < -50, `${zona}: el primer fotograma ya enseña fondo`);
    // Portada: el fondo ya vacío, después del gancho y antes del llenado.
    const p = portadaMs(zona);
    assert.ok(Number.isInteger(p) && p / 1000 + rec >= T.vaciar[1] && p / 1000 + rec < T.llenar[0], `${zona}: portada ${p} ms`);
    const ps = p / 1000;
    assert.ok(R.every((r) => !(ps > r.hasta - 0.3 && ps < r.hasta) && !(r.desde > 0 && ps >= r.desde && ps < r.desde + 0.3)), `${zona}: la portada no cae en un fundido`);
  }
  // Cantabria: el gancho completo de 0 a 3 s y la portada con el fondo vacío.
  const D = JSON.parse(readFileSync(join(RAIZ, "assets/vacia-el-mar/zonas/cantabria.json"), "utf8"));
  const R = rotulosMontados(rotulos("cantabria", D, "/vacia-el-mar/cantabria").rotulos, recorteDe("cantabria"), 24);
  assert.deepEqual([R[0].desde, R[0].hasta, R[1].desde], [0, 3, 3]);
  assert.equal(R[0].texto, "¿Qué hay bajo<br>el mar de Cantabria?");
  assert.equal(R[0].sub, "Un cañón de más de 3.600 m frente a Santander");
  // Portada: el mar recién vaciado con la pregunta aún entera (2,6 s).
  assert.equal(portadaMs("cantabria"), 2600);
});

// Llamada al alta (2026-12-18, embudo de los reels: el de Cantabria hizo 8.190
// reproducciones, 16 visitas a /empieza y 2 altas): en cada página, fija bajo
// los mandos y flotante tras vaciar el mar o a los 15 s, a /empieza en su
// idioma con utm_source=vacia y la campaña de la zona.
for (const p of PAGINAS_VACIA) {
  test(`página ${p.ruta}: llamada al alta con su campaña, su idioma y el centro de la zona`, () => {
    const html = leer(p.archivo);
    const campana = campanaVacia(p.ruta);
    // Inglés: «nz-» solo en las zonas de Nueva Zelanda (precios en NZD en /empieza); las demás, «en-».
    assert.match(campana, p.idioma === "en" ? (NZ_VACIA.includes(p.zona) ? /^vacia-nz-/ : /^vacia-en-/) : p.idioma === "pt" ? /^vacia-pt-/ : /^vacia-(?!nz-|pt-|en-)[a-z]/);
    const href = hrefAlta(p);
    assert.equal(href, `/empieza?${p.idioma === "es" ? "" : `lang=${p.idioma}&`}utm_source=vacia&utm_campaign=${campana}`);
    const enlaces = [...html.matchAll(/<a class="boton-alta" href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));
    assert.deepEqual(enlaces, [href, href], "la fija y la flotante");
    assert.match(html, /<section class="cta-alta" id="cta-alta" aria-labelledby="cta-alta-t">/);
    assert.match(html, /<aside class="cta-flota" id="cta-flota" aria-labelledby="cta-flota-t" hidden>/);
    assert.match(html, /<button type="button" class="cerrar" id="cta-flota-cerrar" aria-label="[^"]+">/);
    assert.match(html, { es: /¿Cuándo pescar aquí\?[\s\S]*14 días gratis, sin tarjeta/, en: /When to fish here\?[\s\S]*14-day free trial, no card/, pt: /Quando pescar aqui\?[\s\S]*14 dias grátis, sem cartão/ }[p.idioma]);
    assert.ok(html.includes('<script type="module" src="/assets/js/vacia-el-mar-cta.js"></script>'));
    assert.ok(html.includes(`data-campana="${campana}"`));
    const D = zona(p.zona);
    const [lat, lon] = p.centro;
    assert.ok(lat > D.caja.sur && lat < D.caja.norte && lon > D.caja.oeste && lon < D.caja.este, "el centro cae en la zona");
    // El contador se carga en la página (middleware) y el clic en su llamada lleva la zona.
    assert.equal(paginaContada(p.ruta), "vacia");
    assert.ok(conContador(new Request(`https://costaviva.org${p.ruta}`), { status: 200, headers: new Headers({ "content-type": "text/html" }) }));
  });
}

test("contador de «Vacía el mar»: la visita y el clic llevan la campaña de la zona; con utm, la del enlace", () => {
  const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 360.0.0";
  const baliza = (cuerpo) => new Request("https://costaviva.org/contar-visita", { method: "POST", headers: { origin: "https://costaviva.org", "user-agent": UA }, body: JSON.stringify(cuerpo) });
  const visita = { ruta: "/vacia-el-mar/cantabria", referer: "https://l.instagram.com/" };
  assert.deepEqual(visitaDeBaliza(visita, baliza(visita)), { p_pagina: "vacia", p_fuente: "instagram", p_campana: "vacia-cantabria" });
  const conUtm = { ruta: "/en/drain-the-sea/kaikoura?utm_source=facebook&utm_campaign=reel-drain-kaikoura", referer: "" };
  assert.deepEqual(visitaDeBaliza(conUtm, baliza(conUtm)), { p_pagina: "vacia", p_fuente: "facebook", p_campana: "reel-drain-kaikoura" });
  const cta = { paso: "cta", ruta: "/pt/esvazia-o-mar/nazare", referer: "" };
  assert.deepEqual(visitaDeBaliza(cta, baliza(cta)), { p_pagina: "paso_cta", p_fuente: "directo", p_campana: "vacia-pt-nazare" });
  // Las demás páginas, como siempre.
  const otra = { paso: "cta", ruta: "/mareas/bakio", referer: "" };
  assert.equal(visitaDeBaliza(otra, baliza(otra)).p_campana, "mareas");
  assert.equal(campanaVacia("/vacia-el-mar/Cantabria.html"), "vacia-cantabria");
  assert.equal(campanaVacia("/vacia-el-mar/"), null);
  assert.equal(campanaVacia("/vacia-el-mar/a/../b"), null);
  assert.equal(campanaVacia("/mareas/bakio"), null);
});

test("tarjeta flotante: tras vaciar o llenar el mar o a los 15 s; nunca al grabar un reel ni en pantalla completa", () => {
  const js = leer("assets/js/vacia-el-mar-cta.js");
  assert.match(js, /export const ESPERA_MS = 15000;/);
  assert.match(js, /addEventListener\("vacia:nivel"/);
  assert.match(js, /get\("grabar"\) === "1"/);
  assert.match(js, /if \(flota && !grabando\)/);
  assert.match(js, /pantalla-completa/);
  const vacia = leer("assets/js/vacia-el-mar.js");
  assert.match(vacia, /new CustomEvent\("vacia:nivel"/);
  assert.equal((vacia.match(/avisar\("vaciado"\)/g) || []).length, 3, "animación, deslizador y paradas");
  assert.match(vacia, /avisar\("llenado"\)/);
  assert.match(leer("assets/css/vacia-el-mar.css"), /html\.pantalla-completa \.cta-flota \{ display: none; \}/);
  // /empieza: las campañas de NZ (vacia-nz-…) enseñan los precios en NZD.
  assert.match(leer("empieza.html"), /\/\(\^\|-\)nz\(-\|\$\)\/\.test/);
});

// Cap de Creus (2026-12-23, Mikel): el primer «Vacía el mar» del Mediterráneo,
// con pesca. Regla de Mikel: «el que lo ve debe saber desde el segundo 1 lo
// que viene»: la promesa en el fotograma 0 y las etiquetas de pesca mientras
// se vacía, cada una sobre su sitio y sacada de nuestros datos.
test("Cap de Creus: cifras de la página sacadas de los datos", () => {
  const D = zona("cap-de-creus"), et = (t) => D.etiquetas.find((e) => e.texto === t);
  const cabo = et("Cap de Creus");
  // «más de 300 m a 4 km del cabo»: el primer punto de más de 300 m, a 4 km (y poco) del faro.
  let cerca = Infinity;
  for (let x = -10; x <= 2; x += 0.1) for (let y = 2; y <= 12; y += 0.1) if (alturaZona(D, x, y) < -300) cerca = Math.min(cerca, Math.hypot(x - cabo.x, y - cabo.y));
  assert.ok(cerca >= 3.5 && cerca < 4.25, `−300 m a ${cerca.toFixed(2)} km del faro`);
  assert.ok(et("Cabecera del cañón").alt_m < -300);
  assert.ok(et("Cañón de Cap de Creus").alt_m < -1300 && et("Cañón de Cap de Creus").sub === "más de 1.300 m de profundidad");
  const pl = et("Plataforma continental").alt_m;
  assert.ok(pl < -90 && pl > -120, `plataforma a unos 100 m (${pl})`);
  assert.equal(D.idioma, "es");
});

test("Cap de Creus: reel de pesca, gancho en el fotograma 0 y etiquetas de pesca de nuestros datos mientras se vacía", () => {
  const D = zona("cap-de-creus"), c = REELS_PESCA["cap-de-creus"], G = guionPesca("cap-de-creus"), T = c.tiempos, v = { x: 0, y: 0, d: 100 };
  const E = JSON.parse(leer("assets/datos/especies.json"));
  const ficha = (id) => E.especies.find((e) => e.id === id);
  // Texto exacto de Mikel: «dónde buscar», no «dónde se esconden».
  assert.equal(c.gancho, "Vaciamos el mar en el Cap de Creus: dónde buscar los peces");
  assert.doesNotMatch(JSON.stringify(c), /esconden|golfo de Bizkaia|mar vasco/i);
  assert.match(c.ganchoSub, /según nuestros datos/);
  // Tiempos: gancho desde 0, pastilla entre 2 y 5 s, ≥ 4 s de relieve vacío, cierre ≤ 2 s.
  // v4 (24/12, Mikel: «puede durar algo más para que dé tiempo a ir con calma»): hasta 35 s.
  assert.equal(T.gancho[0], 0);
  assert.ok(T.pastilla[0] >= 2 && T.pastilla[1] <= 5);
  assert.ok(T.vacio[1] - T.vacio[0] >= 4 && T.vacio[0] >= T.vaciar[1]);
  assert.ok(T.cierre[1] - T.cierre[0] <= 2 && T.cierre[1] === T.duracion && T.duracion <= 35);
  assert.equal(G.duracion, T.duracion);
  // El mar ya ha bajado en el fotograma 0 y baja en cada fotograma hasta vaciarse; la cámara nunca se para y siempre norte arriba.
  const e0 = G.guion(0, v, D);
  assert.ok(e0.nivel < 0 && G.guion(1 / 30, v, D).nivel < e0.nivel, "fotograma 0: mar ya bajando");
  assert.ok(Math.abs(G.guion(T.vaciar[1], v, D).nivel - D.min_m) < 1, "vacío del todo");
  let previo = e0;
  for (let i = 1; i <= Math.round(T.duracion * 30); i++) {
    const t = i / 30, e = G.guion(t, v, D);
    if (t <= T.vaciar[1]) assert.ok(e.nivel < previo.nivel, `t=${t.toFixed(2)}: el mar baja`);
    // «…y vuelve el mar» (como el vasco): sube en cada fotograma hasta 0 m.
    if (t > T.llenar[0] + 1 / 30 && t <= T.llenar[1]) assert.ok(e.nivel > previo.nivel, `t=${t.toFixed(2)}: el mar vuelve`);
    const mov = Math.hypot(e.x - previo.x, e.y - previo.y) + Math.abs(e.d - previo.d);
    assert.ok(mov > 0.005, `t=${t.toFixed(2)}: la cámara se mueve (${mov.toFixed(4)} km)`);
    // Norte arriba en lo alto, al vaciarse y al volver el mar; por el cañón, mirando hacia donde va (al este).
    if (t <= T.vaciar[1] || t >= T.llenar[0]) assert.ok(Math.abs(e.rumbo) < 5, `t=${t.toFixed(2)}: norte arriba`);
    else assert.ok(e.rumbo <= 5 && e.rumbo >= -130, `t=${t.toFixed(2)}: rumbo ${e.rumbo}`);
    assert.ok(Math.abs(e.x) < D.ancho_km / 2 && Math.abs(e.y) < D.alto_km / 2);
    previo = e;
  }
  // Etiquetas de pesca: cota de la rejilla de la zona, cifra del texto redondeada a la decena,
  // ya con el mar vacío y cada una al pasar la cámara (2 s de lectura antes de salir del cañón).
  let antes = -1;
  for (const m of c.marcas) {
    const z = alturaZona(D, m.x, m.y);
    if (m.alt_m >= 0) assert.ok(z > -2, `${m.texto}: en la orilla (${z.toFixed(1)} m)`);
    else assert.ok(Math.abs(z - m.alt_m) < 5, `${m.texto}: ${m.alt_m} m y la zona da ${z.toFixed(1)} m`);
    const n = /a (\d+) m/.exec(m.texto);
    if (n) assert.equal(Number(n[1]), Math.round(Math.abs(m.alt_m) / 10) * 10, m.texto);
    const t = momentoEtiqueta("cap-de-creus", m, D.min_m);
    assert.ok(t >= antes && t >= T.vaciar[1] && t < m.hasta - 2, `${m.texto}: sale a ${t.toFixed(2)} s`);
    antes = t;
    // Cuando sale, la cámara la tiene cerca (dentro de media distancia).
    const e = G.guion(t, v, D);
    assert.ok(Math.hypot(e.x - m.x, e.y - m.y) < e.d / 3, `${m.texto}: a la vista al salir`);
    assert.ok(m.fuente && m.especies.length);
    assert.equal(m.hasta, T.resumen[1], `${m.texto}: se quita al salir del cañón`);
    for (const id of m.especies) assert.ok(ficha(id)?.presencia?.mediterraneo, `${id}: en el Mediterráneo`);
  }
  // v4 (storyboard de Mikel): primero, en lo alto, los pueblos (GeoNames / OSM, pueblos-costa.json), uno a uno.
  const pueblosCosta = JSON.parse(leer("assets/datos/pueblos-costa.json")).pueblos;
  const pueblos = c.carteles.filter((k) => k.tipo === "pueblo");
  for (const k of pueblos) {
    const pc = pueblosCosta.find((p) => p[0].toLowerCase() === k.texto.trim().toLowerCase());
    assert.ok(pc, `${k.texto}: en pueblos-costa.json`);
    assert.ok(Math.abs((pc[2] - 3.40) * 111.32 * Math.cos(42.285 * Math.PI / 180) - k.x) < 0.1 && Math.abs((pc[1] - 42.285) * 110.57 - k.y) < 0.1, `${k.texto}: en su sitio`);
  }
  const primeros = pueblos.filter((k) => k.desde < T.vaciar[1]);
  assert.ok(primeros.length >= 5 && primeros.every((k) => k.hasta <= c.marcas[0].desde), "los pueblos, antes que los peces");
  assert.ok(primeros.some((k) => /Girona/.test(k.sub || "")), "se sabe en qué parte de España está");
  // Y al final, de vuelta sobre Cadaqués, mientras vuelve el mar.
  const vuelta = pueblos.find((k) => k.desde >= T.resumen[1]);
  assert.ok(/Cadaqués/.test(vuelta.texto) && vuelta.desde <= T.llenar[0] && vuelta.hasta >= T.llenar[1] - 0.5);
  const sobre = G.guion((T.llenar[0] + T.llenar[1]) / 2, v, D);
  assert.ok(Math.hypot(sobre.x - vuelta.x, sobre.y - vuelta.y) < 1.5 && sobre.elev >= 55, "vuelve el mar visto desde arriba, sobre Cadaqués");
  assert.equal(c.vuelve, "…y vuelve el mar");
  assert.ok(Math.abs(G.guion(T.llenar[1], v, D).nivel) < 0.5, "el mar vuelve entero");
  // Cada especie, con su apoyo en especies.json.
  assert.match(ficha("lubina").habitat.valor, /desembocaduras/);
  const pos = E.reglas_expertas.reglas.find((r) => r.id === "posidonia_cerca");
  assert.ok(["dorada", "sepia"].every((id) => pos.ambito.especies.includes(id)) && pos.ambito.regiones.includes("mediterraneo"));
  assert.ok(ficha("cabracho").sustrato.preferido.includes("roca") && /Cap de Creus/.test(ficha("cabracho").habitat.valor));
  assert.match(ficha("besugo").habitat.valor, /cañones submarinos/);
  const especies = c.marcas.flatMap((m) => m.especies).map((id) => ficha(id).nombres.es.split(" ")[0].toLowerCase());
  assert.equal(c.resumen.toLowerCase(), `${especies.slice(0, -1).join(", ")} y ${especies.at(-1)}`);
  // v2 (Mikel: «Iría por el cañón y, entonces, aparecerían los carteles»): tras
  // vaciarse, la cámara recorre el cañón mar adentro (hacia el este) y los
  // carteles de lo hondo salen al pasar por su sitio, ya con el mar vacío.
  const cab = c.marcas.find((m) => /130 m/.test(m.texto)).desde;
  const xs = [cab, (cab + T.resumen[1]) / 2, T.resumen[1]].map((t) => G.guion(t, v, D).x);
  assert.ok(xs[0] < xs[1] && xs[1] < xs[2] && xs[2] - xs[0] > 10, `recorre el cañón mar adentro (${xs.map((x) => x.toFixed(1))})`);
  for (const m of c.marcas.filter((m) => m.alt_m < -100)) assert.ok(momentoEtiqueta("cap-de-creus", m, D.min_m) >= T.vaciar[1], `${m.texto}: sale ya en el cañón`);
  // Sargo (Mikel): en la orilla de acantilado del cabo, con su regla.
  const roca = E.reglas_expertas.reglas.find((r) => r.id === "orilla_roca_espuma");
  assert.ok(roca.ambito.especies.includes("sargo") && roca.condiciones[0].valor.includes("acantilado"));
  assert.ok(ficha("sargo").sustrato.preferido.includes("roca"));
  // Portada: en lo alto, con los pueblos ya fuera, el mar casi vacío y el gancho aún entero.
  const p = portadaPescaMs("cap-de-creus") / 1000;
  assert.ok(p > Math.max(...primeros.map((k) => k.desde)) + 0.5 && G.guion(p, v, D).nivel < D.min_m * 0.6 && p < T.gancho[1] - 0.3);
  // Nombre del cañón (24/12, Mikel: «otro cartel en otro color con el nombre del cañón»):
  // en arena/ámbar, sobre su eje, antes de los carteles de lo hondo, con la cifra de la página.
  const canon = c.carteles.find((k) => k.tipo === "canon");
  assert.ok(canon && /Cañón de Cap de Creus/.test(canon.texto));
  assert.ok(Math.abs(alturaZona(D, canon.x, canon.y) - canon.alt_m) < 5, `cañón: ${canon.alt_m} m`);
  assert.ok(canon.desde >= T.vaciar[0] && canon.desde < Math.min(...c.marcas.filter((m) => m.alt_m < -100).map((m) => m.desde)));
  const fondoCanon = D.etiquetas.find((e) => e.texto === "Cañón de Cap de Creus").alt_m;
  assert.ok(fondoCanon < -1300 && /más de 1\.300 m/.test(canon.sub));
  assert.match(c.css, /\.et\.canon \.txt \{ background: #F2C46D/);
  // Las etiquetas de la página que se ocultan existen.
  for (const t of c.ocultar) assert.ok(D.etiquetas.some((e) => e.texto === t), t);
});

// Rías Baixas (2026-12-24): el segundo «Vacía el mar» con pesca, el primero de
// Galicia, con el mismo motor que el Cap de Creus: la cámara recorre la ría de
// Vigo hasta la boca y sube por fuera hasta Ons y la ría de Pontevedra; cada
// cartel sale al pasar por su sitio y lo respaldan nuestros datos.
test("Rías Baixas: reel de pesca con la cámara por la ría y carteles de nuestros datos", () => {
  const D = zona("rias-baixas"), c = REELS_PESCA["rias-baixas"], G = guionPesca("rias-baixas"), T = c.tiempos, v = { x: 0, y: 0, d: 100 };
  const E = JSON.parse(leer("assets/datos/especies.json"));
  const F = JSON.parse(leer("assets/datos/tipo-fondo.json")).spots;
  const R = JSON.parse(leer("assets/datos/rios.json")).rios;
  const ficha = (id) => E.especies.find((e) => e.id === id);
  assert.equal(c.gancho, "Vaciamos el mar en las Rías Baixas: dónde buscar los peces");
  assert.equal(c.ganchoBr.replace(/<br>/g, " "), c.gancho);
  assert.equal(c.resumenBr.replace(/<br>/g, " "), c.resumen);
  // Preferencias de Mikel (24/12): carteles que entran a 1,6x con rebote en 0,4 s
  // y la pastilla dentro de la banda del gancho (no tapa el mapa ni los carteles).
  assert.ok(c.pastillaTop >= 560 && c.pastillaTop <= 620);
  assert.match(leer("scripts/vacia-el-mar/grabar-reel.mjs"), /1 \+ 0\.6 \* Math\.exp/);
  assert.match(leer("scripts/vacia-el-mar/montar-reel-pesca.mjs"), /c\.pastillaTop/);
  assert.doesNotMatch(JSON.stringify(c), /esconden|golfo de Vizcaya|mar vasco|agua tomada/i);
  assert.equal(T.gancho[0], 0);
  assert.ok(T.pastilla[0] >= 2 && T.pastilla[1] <= 5);
  assert.ok(T.cierre[1] - T.cierre[0] <= 2 && T.cierre[1] === T.duracion && T.duracion <= 25);
  const e0 = G.guion(0, v, D);
  assert.ok(e0.nivel <= -15 && e0.nivel > -30, "fotograma 0: mar ya bajando");
  let previo = e0;
  for (let i = 1; i <= Math.round(T.duracion * 30); i++) {
    const t = i / 30, e = G.guion(t, v, D);
    if (t <= T.vaciar[1]) assert.ok(e.nivel < previo.nivel, `t=${t.toFixed(2)}: el mar baja`);
    const mov = Math.hypot(e.x - previo.x, e.y - previo.y) + Math.abs(e.d - previo.d);
    assert.ok(mov > 0.005, `t=${t.toFixed(2)}: la cámara se mueve (${mov.toFixed(4)} km)`);
    assert.ok(Math.abs(e.rumbo) < 1, `t=${t.toFixed(2)}: norte arriba`);
    assert.ok(Math.abs(e.x) < D.ancho_km / 2 && Math.abs(e.y) < D.alto_km / 2);
    previo = e;
  }
  // La ría de Vigo: de Vigo hacia la boca (al oeste) en el vaciado.
  assert.ok(G.guion(0, v, D).x - G.guion(T.vaciar[1], v, D).x > 10, "recorre la ría hacia la boca");
  let antes = -1;
  for (const m of c.marcas) {
    const z = alturaZona(D, m.x, m.y);
    if (m.alt_m >= 0) assert.ok(z > -2, `${m.texto}: en la orilla (${z.toFixed(1)} m)`);
    else assert.ok(Math.abs(z - m.alt_m) < 5, `${m.texto}: ${m.alt_m} m y la zona da ${z.toFixed(1)} m`);
    const n = /a (\d+) m/.exec(m.texto);
    if (n) assert.equal(Number(n[1]), Math.round(Math.abs(m.alt_m) / 10) * 10, m.texto);
    const t = momentoEtiqueta("rias-baixas", m, D.min_m);
    assert.ok(t >= antes && t < T.cierre[0] - 2, `${m.texto}: sale a ${t.toFixed(2)} s`);
    antes = t;
    const e = G.guion(t, v, D);
    assert.ok(Math.hypot(e.x - m.x, e.y - m.y) < e.d / 3, `${m.texto}: a la vista al salir`);
    assert.ok(m.fuente && m.especies.length && m.hasta <= T.cierre[0] && m.hasta - t >= 1.8, m.texto);
    for (const id of m.especies) assert.ok(ficha(id)?.presencia?.atlantico_norte, `${id}: en Galicia (atlantico_norte)`);
  }
  assert.equal(momentoEtiqueta("rias-baixas", c.marcas[0], D.min_m), 0, "la primera etiqueta, en el fotograma 0");
  // Cada cartel, con su dato.
  const lagares = R.find((r) => r.rio === "Lagares").puntos.at(-1);
  assert.ok(lagares.lat === c.marcas[0].lat && lagares.lon === c.marcas[0].lon && /Ría de Vigo/.test(lagares.tramo));
  assert.match(ficha("lubina").habitat.valor, /desembocaduras/);
  assert.match(ficha("besugo").habitat.valor, /veriles/);
  assert.equal(F.ons.orilla.tipo, "roca");
  const roca = E.reglas_expertas.reglas.find((r) => r.id === "orilla_roca_espuma");
  assert.ok(["maragota", "sargo"].every((id) => roca.ambito.especies.includes(id) && ficha(id).sustrato.preferido.includes("roca")));
  assert.ok(F.sanxenxo.fondo_500.arena >= 0.7 && F.sanxenxo.fondo_1000.arena >= 0.7);
  assert.ok(ficha("rodaballo").sustrato.preferido.includes("arena"));
  const especies = c.marcas.flatMap((m) => m.especies).map((id) => ficha(id).nombres.es.split(" ")[0].toLowerCase());
  assert.equal(c.resumen.toLowerCase(), `${especies.slice(0, -1).join(", ")} y ${especies.at(-1)}`);
  const p = portadaPescaMs("rias-baixas") / 1000;
  assert.ok(p > momentoEtiqueta("rias-baixas", c.marcas[1], D.min_m) && p < T.gancho[1] - 0.3);
  for (const t of c.ocultar) assert.ok(D.etiquetas.some((e) => e.texto === t), t);
});

// Espejo de idiomas (2027-01-01): las páginas en otro idioma que el JSON de la
// zona traen sus etiquetas traducidas (vacia-el-mar.js las cambia al pintarlas).
test("espejo de idiomas: etiquetas del relieve y texto de compartir en el idioma de la página", () => {
  const js = leer("assets/js/vacia-el-mar.js");
  assert.match(js, /txt\.textContent = traducir\(et\.texto\)/);
  assert.match(js, /s\.textContent = traducir\(et\.sub\)/);
  assert.match(js, /text: T\.compartirTexto \|\| D\.texto_compartir/);
  for (const p of PAGINAS_VACIA) {
    const D = zona(p.zona);
    if (D.idioma === p.idioma) { assert.equal(p.textos.etiquetas, undefined, p.ruta); continue; }
    const E = p.textos.etiquetas;
    assert.ok(E && p.textos.compartirTexto, `${p.ruta}: etiquetas y texto de compartir`);
    for (const k of Object.keys(E)) assert.ok(D.etiquetas.some((e) => e.texto === k || e.sub === k), `${p.ruta}: «${k}» ya no está en la zona`);
    // Todo subtexto (la explicación) está traducido; los nombres propios pueden quedarse.
    for (const e of D.etiquetas) if (e.sub) assert.ok(e.sub in E, `${p.ruta}: falta traducir «${e.sub}»`);
    assert.ok(leer(p.archivo).includes(JSON.stringify(p.textos).replace(/</g, "\\u003c")), `${p.ruta}: textos en la página`);
  }
});
