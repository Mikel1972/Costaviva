// test/reel-acierto.test.js — reel «Acertamos… otra vez!!» (scripts/marketing/reel-acierto.mjs,
// 2026-12-04), en español, inglés (NZ) y portugués. Comprueba, sin red ni navegador:
//   - que la nota guardada en <acierto>.resultado.json es la del motor de la
//     app (se recalcula con los datos guardados al lado: ERA5 y Copernicus
//     IBI desde el 2026-12-21, nunca Open-Meteo);
//   - que el vídeo y el post enseñan esa nota y que «acertamos» solo sale con
//     nivel bueno («otra vez», solo con un acierto anterior comprobable);
//   - que nada visible (vídeo, texto del post, hashtags) nombra el sitio, da
//     coordenadas o nombra a personas, ni hace claims indemostrables;
//   - que el JSON del acierto no lleva coordenadas, emails ni ids;
//   - que solo se resaltan las especies que el motor pone arriba;
//   - la plantilla corta (variantes A y B; 17 s desde el 2026-12-21): 3
//     tarjetas (franja, a favor/en contra y nota), sin la lista de especies,
//     pocas palabras por pantalla, y que la variante llega a la campaña y a
//     posts-publicados.jsonl.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import * as VA from "../assets/js/ventana-actividad.js";
import { serieHoraria } from "../assets/js/condiciones-salida.js";
import {
  DIR_ACIERTOS, CLIP_ACIERTO, VARIANTES, IDIOMAS, TEXTOS, cargarAcierto, calcularAcierto, rutaResultado, piezaAcierto,
  captionAcierto, textosVisibles, hayAciertoPrevio, fraseLema, textoCapturas, cuandoFue,
  VARIANTE_POR_DEFECTO, DURACION_ACIERTO, normalizarVariante, esLista, campanaDeAcierto,
} from "../scripts/marketing/reel-acierto.mjs";

const especiesDatos = JSON.parse(readFileSync(new URL("../assets/datos/especies.json", import.meta.url), "utf8"));
const ficheros = readdirSync(DIR_ACIERTOS).filter((f) => f.endsWith(".json") && !f.endsWith(".resultado.json"));
const CREDITO = "Vídeo: pexels.com";
const fechasPub = (fecha) => {
  const mas = (n) => { const d = new Date(`${fecha}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  return [mas(1), mas(2), mas(30)];
};
const sinTildes = (t) => String(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
// Todas las combinaciones de idioma, variante y fecha de publicación.
const combinaciones = (acierto) => IDIOMAS.flatMap((idioma) => VARIANTES.flatMap((variante) => fechasPub(acierto.fecha).map((fecha) => ({ idioma, variante, fecha }))));
// La afirmación «acertamos» (no «dinos si hemos acertado», que es una pregunta).
const ACIERTO_RE = { es: /\bacertamos\b/i, en: /nailed/i, pt: /acert[aá]mos/i };
const OTRA_VEZ_RE = /otra vez|\bagain\b|outra vez/i;

test("hay al menos un acierto con sus datos", () => {
  assert.ok(ficheros.length >= 1);
});

for (const f of ficheros) {
  const { acierto, marino, tiempo, ruta, posicion } = cargarAcierto(f);
  const res = calcularAcierto(acierto, especiesDatos, marino, tiempo, posicion);
  const visibles = ({ idioma, variante, fecha }) => {
    const p = piezaAcierto(acierto, res, especiesDatos, { fechaPublicacion: fecha, variante, idioma });
    const cap = captionAcierto(acierto, res, { fechaPublicacion: fecha, variante, idioma, credito: CREDITO });
    return { p, cap, todo: textosVisibles(p, cap) };
  };

  test(`${f}: el resultado guardado es el que da el motor de la app`, () => {
    const guardado = JSON.parse(readFileSync(rutaResultado(ruta), "utf8"));
    assert.deepEqual(guardado, JSON.parse(JSON.stringify(res)), "vuelve a generarlo: node reel-acierto.mjs --acierto <fichero> --solo-calculo");
  });

  test(`${f}: la nota coincide con indiceSpot (el índice del panel de la app) a esa hora`, () => {
    const horas = serieHoraria(marino, tiempo);
    const i = horas.findIndex((h) => h.hora === `${acierto.fecha}T${res.hora_referencia}:00`);
    const ind = VA.indiceSpot(especiesDatos, horas, i, { ...posicion, zona: acierto.zona, modalidad: acierto.modalidad });
    assert.equal(Math.round(ind.ranking.find((r) => r.id === acierto.especie).puntuacion), res.nota_referencia);
    assert.deepEqual(
      res.clasificacion.map((c) => [c.id, c.nota]).sort(),
      ind.ranking.map((r) => [r.id, Math.round(r.puntuacion)]).sort(),
    );
  });

  test(`${f}: el JSON y el resultado no llevan coordenadas, emails ni ids`, () => {
    for (const fichero of [ruta, rutaResultado(ruta), join(DIR_ACIERTOS, acierto.datos.marino), join(DIR_ACIERTOS, acierto.datos.tiempo)]) {
      const txt = readFileSync(fichero, "utf8");
      assert.doesNotMatch(txt, /"(lat|lon|latitude|longitude)"\s*:/, `${fichero}: coordenadas`);
      assert.doesNotMatch(txt, /[\w.+-]+@[\w-]+\.\w+/, `${fichero}: email`);
      assert.doesNotMatch(txt, /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i, `${fichero}: id`);
    }
  });

  test(`${f}: los datos del vídeo y del post son los de los hechos y del motor, en los 3 idiomas`, () => {
    const h = acierto.hechos;
    assert.equal(res.luna_motor, h.luna.fase, "la fase de la luna del JSON es la que calcula el motor");
    assert.equal(res.marea_subiendo_toda_la_franja, true, "«marea subiendo» tiene que ser verdad en toda la franja");
    assert.ok(acierto.frase_lema.horas <= h.franja_local[1] - h.franja_local[0], "las horas de la frase caben en la franja registrada");
    assert.equal(acierto.capturas_noche.lista.find((c) => c.id === acierto.especie).cantidad, h.cantidad);
    for (const c of combinaciones(acierto)) {
      const { p, cap } = visibles(c);
      assert.match(cap, new RegExp(`\\b${res.nota_referencia} (sobre|out of|em) 100\\b`), `${c.idioma}: el post da la nota calculada`);
      for (const x of acierto.capturas_noche.lista) {
        const [sing, plur] = x.nombres[c.idioma];
        assert.ok(cap.includes(`${x.cantidad} ${x.cantidad === 1 ? sing : plur}`), `${c.idioma}: falta «${x.cantidad} ${plur}»`);
      }
      if (!esLista(c.variante)) {
        assert.equal(p.tarjetas.nota.valor, res.nota_referencia, "la nota que se ve es la calculada");
        assert.equal(p.tarjetas.nota.nivel, res.nivel_referencia);
        assert.deepEqual(p.tarjetas.franja.horas.map((x) => [x.hora, x.nota, x.nivel]), res.franja.map((x) => [x.hora, x.nota, x.nivel]), "la franja que se ve es la del motor");
        assert.equal(p.tarjetas.franja.pico.numero, h.pico.cantidad);
        assert.equal(p.gancho.resultado.numero, h.cantidad);
        continue;
      }
      assert.equal(p.franja.nota.valor, res.nota_referencia, "la nota que se ve es la calculada");
      assert.equal(p.franja.nota.nivel, res.nivel_referencia);
      assert.deepEqual(p.franja.horas.map((x) => x.nota), res.franja.map((x) => x.nota));
      assert.deepEqual(p.clasificacion.lista.map((x) => x.nota), res.clasificacion.slice(0, p.clasificacion.lista.length).map((x) => x.nota));
      // Los nombres de la clasificación son los de especies.json en ese idioma.
      const top = res.clasificacion.slice(0, p.clasificacion.lista.length);
      p.clasificacion.lista.forEach((fila, k) => {
        const e = especiesDatos.especies.find((x) => x.id === top[k].id);
        assert.ok(fila.nombre.startsWith(e.nombres[c.idioma] || e.nombres.es), `${c.idioma}: ${fila.nombre}`);
      });
    }
    assert.equal(fraseLema(acierto, "es"), `10 txipirones en ${acierto.frase_lema.horas} horas… no está mal 😉`);
    assert.equal(fraseLema(acierto, "en"), `10 squid in ${acierto.frase_lema.horas} hours… not bad 😉`);
    assert.equal(fraseLema(acierto, "pt"), `10 lulas em ${acierto.frase_lema.horas} horas… nada mau 😉`);
    assert.equal(textoCapturas(acierto, "es"), "10 txipirones · 2 pintarrojas · 1 pulpo");
    assert.equal(textoCapturas(acierto, "en"), "10 squid · 2 small-spotted catsharks · 1 octopus");
    assert.equal(textoCapturas(acierto, "pt"), "10 lulas · 2 pata-roxas · 1 polvo");
  });

  test(`${f}: «acertamos» solo con nota buena; «otra vez», solo con un acierto anterior`, () => {
    assert.equal(res.acertamos, res.nivel_referencia === "bueno");
    if (acierto.anterior) {
      assert.ok(acierto.anterior.fecha < acierto.fecha);
      assert.ok(acierto.anterior.indice >= 60, "el acierto anterior tiene que tener el índice en nivel bueno");
    }
    const otraVez = hayAciertoPrevio(acierto);
    for (const c of combinaciones(acierto)) {
      const { todo } = visibles(c);
      if (!res.acertamos) assert.doesNotMatch(todo, ACIERTO_RE[c.idioma], "sin nota buena no se dice «acertamos»");
      if (!otraVez || !res.acertamos) assert.doesNotMatch(todo, OTRA_VEZ_RE, "«otra vez» necesita un acierto anterior comprobable");
    }
    if (res.acertamos) {
      const v1 = (idioma) => visibles({ idioma, variante: "lista", fecha: fechasPub(acierto.fecha)[0] }).p.gancho.lema;
      assert.equal(v1("es"), otraVez ? "¡Acertamos… otra vez!" : "¡Acertamos!");
      assert.equal(v1("en"), otraVez ? "We nailed it… again!" : "We nailed it!");
      assert.equal(v1("pt"), otraVez ? "Acertámos… outra vez!" : "Acertámos!");
      // Plantilla corta: A lleva el lema arriba; B, la pregunta.
      assert.equal(visibles({ idioma: "es", variante: "A", fecha: fechasPub(acierto.fecha)[0] }).p.arriba, v1("es"));
    }
    // Sin nota buena, ni «acertamos» ni «¿cómo sabíamos?» (con un resultado de mentira).
    // B pregunta «¿Lo marcaba nuestro índice?», que no da nada por hecho.
    const flojo = { ...res, acertamos: false, nivel_referencia: "medio" };
    for (const idioma of IDIOMAS) for (const variante of ["A", "B"]) {
      const p = piezaAcierto(acierto, flojo, especiesDatos, { fechaPublicacion: fechasPub(acierto.fecha)[0], variante, idioma });
      const cap = captionAcierto(acierto, flojo, { fechaPublicacion: fechasPub(acierto.fecha)[0], variante, idioma, credito: CREDITO });
      const todo = textosVisibles(p, cap);
      assert.doesNotMatch(todo, ACIERTO_RE[idioma]);
      assert.doesNotMatch(todo, /sab[ií]amos|did we know/i);
      assert.equal(p.gancho.tipo, variante === "B" ? "pregunta" : "resultado");
    }
  });

  test(`${f}: nada visible nombra el sitio, da coordenadas o nombra a personas (3 idiomas)`, () => {
    const prohibidas = [
      ...acierto.lugar_interno.nombre.split(/[\s(),]+/).filter((w) => w.length >= 4).map(sinTildes),
      "armintza", "lemoiz", "lemoniz", "bizkaia", "vizcaya",
    ];
    const coords = [posicion.lat, posicion.lon].flatMap((n) => [String(n), String(n).replace(".", ","), String(Math.abs(n)), String(Math.abs(n)).replace(".", ",")]);
    for (const c of combinaciones(acierto)) {
      const { p, cap, todo: bruto } = visibles(c);
      const todo = sinTildes(bruto);
      for (const w of prohibidas) assert.ok(!todo.includes(w), `${c.idioma}: el texto visible nombra «${w}»`);
      for (const x of coords) assert.ok(!todo.includes(x), `${c.idioma}: coordenada (${x})`);
      const hashtags = cap.match(/#[\p{L}\p{N}_]+/gu) || [];
      assert.ok(hashtags.length >= 5, `${c.idioma}: hashtags`);
      for (const tag of hashtags) for (const w of prohibidas) assert.ok(!sinTildes(tag).includes(w), `hashtag del sitio: ${tag}`);
      // Personas: ni Mikel, ni el pescador, ni menciones.
      assert.doesNotMatch(todo, /mikel|@\w|un pescador|el pescador|a fisherman|the angler|um pescador|o pescador|un tercero|nuestro amigo/);
      // Claims indemostrables (Ley General de Publicidad).
      assert.doesNotMatch(todo, /primera app|first app|gracias a (la app|costaviva|nuestros datos|nuestro indice)|thanks to (the app|costaviva|our)|gracas a|garantiza|guarantee|garante|siempre acert|always right|nunca falla|never fails|predijimos|predicted|te salva/);
      assert.doesNotMatch(textosVisibles(p, ""), /\{ENLACE\}|undefined|NaN|null|\[object/, "hueco sin datos en el vídeo");
      // Hashtags del idioma.
      if (c.idioma === "en") assert.ok(hashtags.includes("#nzfishing") && hashtags.includes("#squidfishing"));
      if (c.idioma === "pt") assert.ok(hashtags.includes("#pescaportugal") && hashtags.includes("#pescadelula"));
      if (c.idioma === "es") assert.ok(hashtags.includes("#txipiron"));
    }
    // En inglés y portugués se dice que es España (el mercado no es el suyo).
    for (const variante of VARIANTES) {
      assert.match(visibles({ idioma: "en", variante, fecha: fechasPub(acierto.fecha)[0] }).cap, /Basque coast of Spain/);
      assert.match(visibles({ idioma: "pt", variante, fecha: fechasPub(acierto.fecha)[0] }).cap, /costa basca \(Espanha\)/);
    }
  });

  test(`${f}: solo se resaltan las especies que el motor pone arriba`, () => {
    const max = acierto.resaltar_puesto_maximo ?? 10;
    for (const r of res.resaltadas) {
      const fila = res.clasificacion.find((c) => c.id === r.id);
      assert.equal(r.resaltada, !!fila && fila.puesto <= max && fila.nivel !== "malo", r.id);
    }
    for (const idioma of IDIOMAS) {
      const { p } = visibles({ idioma, variante: "lista", fecha: fechasPub(acierto.fecha)[0] });
      assert.equal(p.clasificacion.lista.filter((c) => c.marca).length, res.resaltadas.filter((r) => r.resaltada).length);
      assert.ok(p.clasificacion.lista.filter((c) => c.marca).every((c) => c.marca === TEXTOS[idioma].marca));
      assert.ok(p.clasificacion.lista.length <= max);
    }
    const notas = res.clasificacion.map((c) => c.nota);
    assert.deepEqual(notas, [...notas].sort((a, b) => b - a), "de mayor a menor nota");
  });
}

test("el clip del acierto tiene licencia y ninguna persona identificable", () => {
  const ficha = JSON.parse(readFileSync(new URL(`../scripts/marketing/clips/stock/${CLIP_ACIERTO.replace(/\.mp4$/, ".licencia.json")}`, import.meta.url), "utf8"));
  assert.equal(ficha.persona_identificable, false);
  assert.ok(ficha.licencia_url && ficha.cita_licencia);
});

test("cuándo fue: «Ayer», el día de la semana o la fecha (en inglés, siempre la fecha)", () => {
  assert.equal(cuandoFue("2026-12-03", "2026-12-04"), "Ayer");
  assert.equal(cuandoFue("2026-12-03", "2026-12-05"), "El jueves");
  assert.equal(cuandoFue("2026-12-03", "2027-01-10"), "El 3 de diciembre");
  assert.equal(cuandoFue("2026-12-03", "2026-12-04", "en"), "On 3 December");
  assert.equal(cuandoFue("2026-12-03", "2026-12-04", "pt"), "Ontem");
  assert.equal(cuandoFue("2026-12-03", "2026-12-05", "pt"), "Na quinta-feira");
  assert.equal(cuandoFue("2026-12-03", "2027-01-10", "pt"), "A 3 de dezembro");
});

test("Portugal no tiene mercado en el robot (se sube a mano); NZ va con su mercado", () => {
  assert.equal(TEXTOS.pt.mercado, null);
  assert.equal(TEXTOS.en.mercado, "nz");
  assert.equal(TEXTOS.es.mercado, "es");
});

for (const f of ficheros) {
  const { acierto, marino, tiempo, posicion } = cargarAcierto(f);
  const res = calcularAcierto(acierto, especiesDatos, marino, tiempo, posicion);
  const pub = fechasPub(acierto.fecha)[0];
  // Palabras de una pantalla (sin contar emojis ni signos sueltos).
  const palabras = (t) => String(t).replace(/\*/g, "").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

  test(`${f}: plantilla corta (A y B): 3 tarjetas como máximo, sin la lista de especies y pocas palabras`, () => {
    for (const idioma of IDIOMAS) for (const variante of ["A", "B"]) {
      const p = piezaAcierto(acierto, res, especiesDatos, { fechaPublicacion: pub, variante, idioma });
      assert.equal(p.plantilla, "corta");
      assert.equal(p.clasificacion, undefined, "nada de la lista de especies");
      assert.deepEqual(Object.keys(p.tarjetas), ["franja", "factores", "nota"], "3 tarjetas");
      assert.ok(p.tarjetas.factores.favor.items.length <= 3 && p.tarjetas.factores.contra.items.length <= 2);
      const visibles = textosVisibles(p, "");
      // Ningún otro nombre de especie de la clasificación (solo la pescada).
      for (const c of res.clasificacion.filter((c) => c.id !== acierto.especie)) {
        const e = especiesDatos.especies.find((x) => x.id === c.id);
        const nom = e.nombres[idioma] || e.nombres.es;
        assert.ok(!visibles.toLowerCase().includes(nom.toLowerCase()), `${idioma}: sale «${nom}»`);
      }
      const fila = res.clasificacion.find((c) => c.id === acierto.especie);
      assert.ok(p.puesto.includes(String(fila.puesto)) && p.puesto.includes(String(res.clasificacion.length)), p.puesto);
      // Unas 6 palabras por pantalla.
      assert.ok(palabras(p.arriba) <= 6, p.arriba);
      assert.ok(palabras(p.gancho.resultado.texto) <= 6, p.gancho.resultado.texto);
      if (p.gancho.pregunta) assert.ok(palabras(p.gancho.pregunta) <= 6, p.gancho.pregunta);
      for (const x of [...p.tarjetas.factores.favor.items, ...p.tarjetas.factores.contra.items]) assert.ok(palabras(x.texto) <= 4, x.texto);
      assert.ok(palabras(p.compartir) <= 6, p.compartir);
      assert.ok(palabras(p.cierre.pregunta) <= 6, p.cierre.pregunta);
      assert.ok(palabras(p.cierre.cta) <= 6, p.cierre.cta);
      assert.equal(p.cierre.web, "costaviva.org");
      assert.equal(p.gancho.emoji, acierto.emoji);
    }
    const es = (variante, fecha = pub) => piezaAcierto(acierto, res, especiesDatos, { fechaPublicacion: fecha, variante, idioma: "es" });
    assert.equal(es("A").gancho.resultado.texto, `${acierto.hechos.cantidad} txipirones en ${acierto.frase_lema.horas} h`);
    assert.equal(es("A").gancho.tipo, "resultado");
    assert.equal(es("B").gancho.tipo, "pregunta");
    assert.equal(es("B").gancho.pregunta, "¿Lo marcaba nuestro índice?");
    assert.equal(es("B").arriba, "¿Lo marcaba nuestro índice?");
    assert.equal(es("B").tarjetas.nota.antes, `A las ${res.hora_referencia} h, la hora del pico`);
    assert.equal(es("B").cierre.pregunta.replace(/\*/g, ""), "¿Sales esta noche?");
    assert.equal(es("B").cierre.cta, "Luego dinos si hemos acertado 🎣");
    assert.equal(es("B").compartir, "Mándaselo a quien pesca contigo");
    assert.equal(piezaAcierto(acierto, res, especiesDatos, { fechaPublicacion: pub, variante: "A", idioma: "en" }).cierre.pregunta.replace(/\*/g, ""), "Heading out tonight?");
    // A sin nota buena: solo cuándo y dónde, sin «acertamos».
    if (!res.acertamos) assert.equal(es("A").arriba, "Esa noche, en la costa vasca");
    // Los factores solo si son verdad, y los de en contra, los del motor.
    const favor = es("A").tarjetas.factores.favor.items.map((x) => x.texto);
    assert.equal(favor.includes("Marea subiendo"), res.marea_subiendo_toda_la_franja);
    assert.equal(favor.includes("Sin luna"), acierto.hechos.luna.sin_luna_en_la_franja);
    const tRef = res.franja.find((x) => x.hora === res.hora_referencia).tempAgua;
    assert.ok(favor.includes(`Agua a ${tRef.toFixed(1).replace(".", ",")} °C`), favor.join(" | "));
    const contra = es("A").tarjetas.factores.contra.items.map((x) => x.texto);
    assert.equal(contra.includes("Viento de levante"), res.motivos_referencia.some((m) => m.startsWith("▼") && /levante/.test(m)));
    assert.equal(contra.some((x) => x.startsWith("Mar de")), res.motivos_referencia.some((m) => m.startsWith("▼") && /mar de/.test(m)));
  });
}

test("variantes: B por defecto, A para la prueba A/B y la lista de antes", () => {
  assert.equal(VARIANTE_POR_DEFECTO, "B");
  assert.equal(normalizarVariante(""), "B");
  assert.equal(normalizarVariante(undefined), "B");
  assert.equal(normalizarVariante("a"), "A");
  assert.equal(normalizarVariante("1"), "lista");
  assert.equal(normalizarVariante("3"), "lista-3");
  assert.throws(() => normalizarVariante("C"));
  assert.ok(DURACION_ACIERTO >= 15 && DURACION_ACIERTO <= 25, "15-25 s (lecciones de los reels)");
  assert.equal(campanaDeAcierto("2026-12-05", "calamar", "es", "B"), "20261205-reel-acierto-b-calamar");
  assert.equal(campanaDeAcierto("2026-12-05", "calamar", "en", "A"), "20261205-reel-acierto-nz-a-calamar");
});

test("la variante llega de reel-pendiente.json a posts-publicados.jsonl y a la medida de las 48 h", () => {
  const leer = (r) => readFileSync(new URL(`../scripts/marketing/${r}`, import.meta.url), "utf8");
  assert.match(leer("reel-comun.mjs"), /\.\.\.\(variante \? \{ variante \} : \{\}\)/);
  assert.match(leer("publicar-borrador-instagram.mjs"), /pendiente\.variante \? \{ variante: pendiente\.variante \}/);
  assert.match(leer("publicar-pieza.mjs"), /"posts-publicados\.jsonl", \{[^}]*pieza\.variante \? \{ variante: pieza\.variante \}/);
  assert.match(leer("medir-metricas-instagram.mjs"), /post\.variante \? \{ variante: post\.variante \}/);
  assert.match(leer("reel-acierto.mjs"), /apuntarReel\(\{[\s\S]*?variante,[\s\S]*?\}\)/);
});

test("el texto del post no repite el resultado bajo la pregunta (2026-12-05)", async () => {
  const M = await import("../scripts/marketing/reel-acierto.mjs");
  const src = (await import("node:fs")).readFileSync(new URL("../scripts/marketing/reel-acierto.mjs", import.meta.url), "utf8");
  assert.match(src, /const bajoTitular = t\.frase \? \[t\.frase\]/);
  assert.ok(M.captionAcierto);
});

test("datos del acierto sin Open-Meteo: ERA5 y Copernicus IBI, con atribución en el post (2026-12-21)", () => {
  for (const f of ficheros) {
    const { acierto, marino, tiempo } = cargarAcierto(f);
    assert.equal(tiempo.fuente?.fuente, "era5", `${f}: tiempo`);
    assert.equal(marino.fuente?.fuente, "copernicus-ibi", `${f}: marino`);
    assert.doesNotMatch(acierto.datos.origen, /open-meteo\.com|api\.open-meteo/i);
    assert.ok(!("anterior" in acierto) || !/open.?meteo/i.test(JSON.stringify(acierto.anterior)));
    const res = calcularAcierto(acierto, especiesDatos, marino, tiempo, cargarAcierto(f).posicion);
    for (const idioma of IDIOMAS) {
      const cap = captionAcierto(acierto, res, { fechaPublicacion: fechasPub(acierto.fecha)[0], variante: "B", idioma, credito: CREDITO });
      assert.match(cap, /ERA5, Copernicus Climate Change Service \(CC BY 4\.0\)/);
      assert.match(cap, /Generated using E\.U\. Copernicus Marine Service Information/);
      assert.doesNotMatch(cap, /open.?meteo/i);
      // Nunca «datos reales» junto a «previsión».
      assert.doesNotMatch(cap, /datos reales|previsi[oó]n|forecast|previs[aã]o/i);
    }
  }
});
