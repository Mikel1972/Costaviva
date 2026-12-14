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
import { PAGINAS_VACIA, destinoVaciaElMar } from "../functions/_lib/vacia-el-mar.js";
import { onRequestGet as redirigir } from "../functions/vacia-el-mar/index.js";
import { execFileSync } from "node:child_process";
import { GUIONES_ZONAS, ZONAS_REEL, rotulos, masDe, puntoEje, TIEMPOS, TIEMPOS_CC } from "../scripts/vacia-el-mar/guiones.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const leer = (r) => readFileSync(join(RAIZ, r), "utf8");
const zona = (id) => JSON.parse(leer(`assets/vacia-el-mar/zonas/${id}.json`));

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
  assert.deepEqual(PAGINAS_VACIA.map((p) => p.zona).sort(), [...ZONAS].sort(), "una página por zona");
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
    assert.match(html, p.idioma === "en" ? /GEBCO/ : /EMODnet/);
    if (p.zona === "vasco") assert.match(html, /EMODnet[\s\S]*SHOM[\s\S]*MAPA|MAPA[\s\S]*SHOM/);
    if (p.idioma === "es") assert.match(html, /Instituto Geográfico Nacional/);
    if (p.zona === "vasco") assert.match(html, /Licence Ouverte/);
    if (p.idioma === "en") assert.match(html, /LINZ[\s\S]*CC BY 4\.0/);
    if (p.idioma === "pt") assert.match(html, /Direção-Geral do Território[\s\S]*CC BY 4\.0/);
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
    if (ZONAS_REEL[id].patron === "ciudad-cañon") continue;   // su propio test, abajo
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

// Nazaré (2026-12-13, Mikel): primera zona en portugués, con el patrón
// «ciudad-cañón» (storyboard de Mikel): sobre la Nazaré con el mar ya
// bajando, mar adentro por encima del cañón, entra por el final, lo recorre
// hasta la cabecera, sube al cielo, gira y el mar vuelve.
test("nazaré: patrón ciudad-cañón, del pueblo al final del cañón y de vuelta por dentro, rótulos en pt", () => {
  const D = zona("nazare"), c = ZONAS_REEL.nazare, G = GUIONES_ZONAS.nazare;
  const T = TIEMPOS_CC, v = { x: 0, y: 0, d: 100 };
  assert.equal(D.idioma, "pt");
  assert.equal(G.patron, "ciudad-cañon");
  assert.ok(G.duracion >= 20 && G.duracion <= 23);
  const e0 = G.guion(0, v, D), e1 = G.guion(1 / 30, v, D);
  assert.ok(Math.abs(e0.nivel) < 1e-9 && e1.nivel < 0, "el mar baja desde el primer fotograma");
  assert.ok(Math.hypot(e0.x - c.puerto[0], e0.y - c.puerto[1]) < 0.5 && e0.d < 4, "empieza bajo, sobre la Nazaré");
  assert.ok(resolucionFoto(D, ...c.puerto) < 2.5, "foto fina en la Nazaré");
  const alto = G.guion(T.alto[1], v, D);
  assert.ok(alto.d > 40 && alto.x < c.eje.at(-1)[0] + 2, "mar adentro, alto, hasta el final del cañón");
  const a = G.guion(T.recorrer[0] + 0.2, v, D), b = G.guion(T.recorrer[1] - 0.2, v, D);
  assert.ok(b.x > a.x + 60, "dentro del cañón, del fondo hacia la costa");
  assert.ok(Math.abs(G.guion((T.recorrer[0] + T.recorrer[1]) / 2, v, D).nivel - D.min_m) < 1, "con el mar vacío");
  assert.ok(G.guion(T.subir[1], v, D).d > 80, "sube al cielo");
  const gi = G.guion(T.girar[0], v, D).rumbo, gf = G.guion(T.girar[1], v, D).rumbo;
  assert.ok(Math.abs(((gf - gi + 540) % 360) - 180) > 60, "gira para mirar el cañón y el mar");
  assert.ok(Math.abs(G.guion(G.duracion, v, D).nivel) < 0.5, "vuelve el mar");
  for (let t = 0; t <= G.duracion; t += 0.25) {
    const e = G.guion(t, v, D);
    assert.ok(e.nivel <= 0 && e.nivel >= D.min_m - 1 && e.d > 0.5 && Number.isFinite(e.rumbo), `t=${t}`);
    assert.ok(Math.abs(e.x) <= D.ancho_km / 2 && Math.abs(e.y) <= D.alto_km / 2, `t=${t}: dentro de la caja`);
  }
  const R = rotulos("nazare", D, "/pt/esvazia-o-mar/nazare");
  assert.match(R.rotulos[0].texto, /O que há debaixo<br>do mar da Nazaré\?/);
  assert.ok(R.rotulos[0].desde === 0 && R.rotulos[0].hasta <= 3);
  assert.match(R.rotulos[0].sub, /^Um canhão de mais de 4\.100 m/);
  assert.equal(R.rotulos[2].sub, "mais de 4.100 m de profundidade");
  assert.equal(R.rotulos.at(-1).texto, "…e o mar volta");
  assert.ok(R.rotulos.every((r, i) => r.desde < r.hasta && (i === 0 || r.desde >= R.rotulos[i - 1].hasta - 1e-9)));
  assert.equal(R.cierre.comparte, "Envie a quem<br>pesca consigo");
  assert.equal(masDe(-4172, "pt"), "mais de 4.100 m de profundidade");
  assert.ok(D.etiquetas.find((e) => e.texto === "Cabeça do canhão").alt_m < -200);
});

// Setúbal (2026-12-14, contenido de Portugal): mismo patrón que la Nazaré,
// empieza sobre Sesimbra y recorre el canhão de Setúbal del fondo a la cabeza.
test("setúbal: patrón ciudad-cañón desde Sesimbra, cifras de los datos y rótulos en pt", () => {
  const D = zona("setubal"), c = ZONAS_REEL.setubal, G = GUIONES_ZONAS.setubal;
  const T = TIEMPOS_CC, v = { x: 0, y: 0, d: 100 };
  assert.equal(D.idioma, "pt");
  assert.equal(G.patron, "ciudad-cañon");
  const e0 = G.guion(0, v, D), e1 = G.guion(1 / 30, v, D);
  assert.ok(Math.abs(e0.nivel) < 1e-9 && e1.nivel < 0, "el mar baja desde el primer fotograma");
  const ses = D.etiquetas.find((e) => e.texto === "Sesimbra");
  assert.ok(Math.hypot(e0.x - ses.x, e0.y - ses.y) < 1.5 && e0.d < 4, "empieza bajo, sobre Sesimbra");
  assert.ok(resolucionFoto(D, ...c.puerto) < 2.5, "foto fina en Sesimbra");
  const alto = G.guion(T.alto[1], v, D);
  assert.ok(alto.d > 40 && alto.x < c.eje.at(-1)[0] + 2, "mar adentro, alto, hasta el final del cañón");
  const a = G.guion(T.recorrer[0] + 0.2, v, D), b = G.guion(T.recorrer[1] - 0.2, v, D);
  assert.ok(b.x > a.x + 60, "dentro del cañón, del fondo hacia la costa");
  assert.ok(G.guion(T.subir[1], v, D).d > 80, "sube al cielo");
  assert.ok(Math.abs(G.guion(G.duracion, v, D).nivel) < 0.5, "vuelve el mar");
  for (let t = 0; t <= G.duracion; t += 0.25) {
    const e = G.guion(t, v, D);
    assert.ok(e.nivel <= 0 && e.nivel >= D.min_m - 1 && e.d > 0.5 && Number.isFinite(e.rumbo), `t=${t}`);
    assert.ok(Math.abs(e.x) <= D.ancho_km / 2 && Math.abs(e.y) <= D.alto_km / 2, `t=${t}: dentro de la caja`);
  }
  // Las cifras salen de los datos: el cañón, a −4.272 m (rótulo «mais de 4.200 m»).
  const canhao = D.etiquetas.find((e) => e.texto === "Canhão de Setúbal");
  assert.ok(canhao.alt_m <= -4200 && canhao.alt_m > -4300, `canhão a ${canhao.alt_m} m`);
  assert.ok(D.etiquetas.find((e) => e.texto === "Cabeça do canhão").alt_m < -300);
  const R = rotulos("setubal", D, "/pt/esvazia-o-mar/sesimbra");
  assert.match(R.rotulos[0].texto, /O que há debaixo<br>do mar de Sesimbra\?/);
  assert.ok(R.rotulos[0].desde === 0 && R.rotulos[0].hasta <= 3);
  assert.match(R.rotulos[0].sub, /^Um canhão de mais de 4\.200 m ao largo de Sesimbra$/);
  assert.equal(R.rotulos[2].sub, "mais de 4.200 m de profundidade");
  assert.ok(R.rotulos.every((r, i) => r.desde < r.hasta && (i === 0 || r.desde >= R.rotulos[i - 1].hasta - 1e-9)));
  assert.equal(R.cierre.comparte, "Envie a quem<br>pesca consigo");
  assert.equal(R.cierre.web, "costaviva.org/pt/esvazia-o-mar/sesimbra");
});
