// assets/js/vista-3d-vaciar.js
//
// «Vaciar el mar» dentro de la vista 3D de la app (2026-12-17, aprobado por
// Mikel el 14/12; lo pidió un usuario tras el reel de «Vacía el mar»). Lo
// mismo que las páginas públicas /vacia-el-mar (deslizador cuadrático,
// «▶ Vaciar» de 11 s, contador «Nivel del mar», misma rampa de color del
// fondo), pero en el sitio que el usuario esté mirando en el mapa MapLibre
// de assets/js/vista-3d.js, en España, Portugal, Canarias y Nueva Zelanda.
//
// Cómo se vacía sin una malla propia: el relieve 3D de MapLibre ya trae el
// fondo (EMODnet o AWS Terrain Tiles hasta zoom 10). Solo cambia el color
// por altura de la capa «profundidad» (color-relief): por debajo del nivel,
// agua con el azul de siempre según la columna de agua que queda; entre el
// nivel y 0 m, el fondo al aire con la rampa de la página pública y un filo
// ocre en la orilla nueva. Una capa de sombreado del fondo se enciende al
// empezar. Sin teselas ni peticiones nuevas: en el móvil cuesta un cambio de
// paleta (unas 20 paradas) cada ~60 ms mientras anima.
//
// Lo puro (paleta, fondo de la vista, paradas) se prueba en
// test/vista-3d-vaciar.test.js; el botón, en test/navegador/vista-3d.test.mjs.

import { RAMPA, fmtNivel, nivelDeDeslizador, deslizadorDeNivel } from "./vacia-el-mar-calculo.js";

export const DURACION_VACIAR_MS = 11000;   // como «▶ Vaciar» de /vacia-el-mar
export const DURACION_LLENAR_MS = 2500;
export const PASO_PINTADO_MS = 60;         // como mucho ~16 cambios de paleta por segundo
// Más somero que esto no cuenta como mar (la orilla de 0 a −2 m es ruido de la rejilla).
export const FONDO_MINIMO_M = -3;
export const COLOR_FILO = "#FFC640";
export const TRANSPARENTE = "rgba(0,0,0,0)";
// Muestras para buscar el fondo de lo que se ve: rejilla de la parte baja de
// la pantalla (arriba, con la vista inclinada, puede haber cielo).
export const MUESTRAS = { columnas: 6, filas: 8, desde: 0.08 };

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const aHex = (v) => "#" + v.map((x) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, "0")).join("");

// Color de la rampa de la página pública a una profundidad d (m, positiva).
export function colorRampa(d) {
  if (d <= RAMPA[0][0]) return RAMPA[0][1];
  for (let i = 1; i < RAMPA.length; i++) {
    const [d1, c1] = RAMPA[i], [d0, c0] = RAMPA[i - 1];
    if (d <= d1) {
      const t = (d - d0) / (d1 - d0), a = hex(c0), b = hex(c1);
      return aHex(a.map((x, k) => x + (b[k] - x) * t));
    }
  }
  return RAMPA.at(-1)[1];
}

// Isóbatas del fondo al aire (m, positivas) hasta la profundidad `hasta`.
export function isobatas(hasta) {
  const r = [];
  for (let d = 50; d <= Math.min(200, hasta - 2); d += 50) r.push(d);
  for (let d = 250; d <= hasta - 2; d += 250) if (d > 200) r.push(d);
  return r;
}
// Color del fondo al aire: la rampa un punto más oscura (la página la
// multiplica por su luz; aquí la luz la pone el sombreado) y las isóbatas
// más oscuras todavía.
const oscurecer = (c, k) => aHex(hex(c).map((x) => x * k));
export const colorFondoAlAire = (d, linea = false) => oscurecer(colorRampa(d), linea ? 0.72 : 0.92);

// Paleta de color-relief con el mar en `nivel` (m, ≤ 0). `agua` son los
// colores de siempre por profundidad ([m < 0, color], de hondo a somero,
// COLORES_PROFUNDIDAD de vista-3d.js): con el mar lleno sale exactamente la
// paleta normal. Las paradas van separadas al menos 0,5 m: MapLibre las
// empaqueta como alturas del DEM y dos iguales dividirían entre cero.
export function paletaVaciado(nivel, agua) {
  const L = Math.min(0, Number(nivel) || 0);
  const paradas = [];
  if (L > -1) {
    for (const [m, c] of agua) paradas.push([m, c]);
    paradas.push([0, TRANSPARENTE]);
  } else {
    // Agua: el azul de siempre según la columna que queda encima del fondo.
    for (const [m, c] of agua) paradas.push([L + m, c]);
    // Filo ocre donde el agua corta el fondo (como la página pública).
    const ancho = Math.min(25, Math.max(1, -L * 0.012));
    paradas.push([L, COLOR_FILO]);
    if (L + ancho < -1) {
      paradas.push([L + ancho, COLOR_FILO]);
      // Fondo al aire: la rampa de /vacia-el-mar, del nivel hacia la orilla,
      // con isóbatas finas (como la página pública: cada 50 m hasta −200 y
      // cada 250 m más abajo).
      const desde = L + ancho + 0.5;
      const alturas = new Set([desde]);
      for (const [d] of RAMPA) alturas.add(-Math.max(d, 0.5));
      for (const d of isobatas(-desde)) for (const k of [-0.75, 0, 0.75]) alturas.add(-d + k);
      const lineas = new Set(isobatas(-desde).map((d) => -d));
      for (const e of [...alturas].filter((e) => e >= desde && e < 0).sort((a, b) => a - b)) {
        paradas.push([e, colorFondoAlAire(-e, lineas.has(e))]);
      }
    }
    paradas.push([0, TRANSPARENTE]);
  }
  const exp = ["interpolate", ["linear"], ["elevation"]];
  let ultima = -Infinity;
  for (const [e, c] of paradas) {
    if (e - ultima < 0.5) continue;
    exp.push(Math.round(e * 100) / 100, c);
    ultima = e;
  }
  return exp;
}

// Fondo de lo que se ve (m) a partir de las alturas de las muestras, o null
// si no hay mar a la vista.
export function fondoDeMuestras(alturas) {
  const v = alturas.filter((x) => Number.isFinite(x));
  if (!v.length) return null;
  const min = Math.min(...v);
  return min <= FONDO_MINIMO_M ? Math.floor(min) : null;
}

// Paradas del botón con «reducir movimiento» (sin animación), hasta el fondo.
export function paradasHasta(fondo) {
  const fijas = [-10, -25, -50, -100, -200, -500, -1000, -2000, -3000, -4000];
  return [...fijas.filter((p) => p > fondo + 1), fondo];
}
export function siguienteParada(nivel, fondo) {
  return paradasHasta(fondo).find((p) => p < nivel - 1) ?? fondo;
}

// ---------------------------------------------------------------------------
// Navegador

// Puntos de pantalla donde mirar la altura (px CSS).
export function puntosMuestra(ancho, alto, { columnas, filas, desde } = MUESTRAS) {
  const pts = [];
  for (let f = 0; f < filas; f++) {
    for (let c = 0; c < columnas; c++) {
      pts.push([ancho * (c + 0.5) / columnas, alto * (desde + (1 - desde) * (f + 0.5) / filas)]);
    }
  }
  return pts;
}

function medirFondo(m, exageracion) {
  const lienzo = m.getCanvas();
  const ancho = lienzo.clientWidth, alto = lienzo.clientHeight;
  const alturas = [];
  for (const p of puntosMuestra(ancho, alto)) {
    try {
      const ll = m.unproject(p);
      const e = m.queryTerrainElevation(ll);
      if (e != null) alturas.push(e / exageracion);
    } catch { /* fuera del mundo */ }
  }
  return fondoDeMuestras(alturas);
}

// Monta el botón y el panel en la capa de la vista 3D. `obtenerMapa()` da el
// mapa MapLibre (o null mientras se crea). Devuelve { parar } para cerrar.
export function montarVaciar(capa, obtenerMapa, op) {
  const { agua, opacidadNormal, exageracion, registrar } = op;
  const I = globalThis.I18n;
  const tr = (k, respaldo) => (I?.existe?.(k) ? I.t(k) : respaldo);
  const idioma = I?.idioma?.() || "es";
  const fmt = (m) => fmtNivel(m, idioma);
  const reducir = !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const boton = document.createElement("button");
  boton.type = "button";
  boton.className = "v3d-vaciar-boton";
  boton.id = "v3dVaciar";
  boton.textContent = tr("vista3d.vaciar", "🌊 Vaciar el mar");

  const panel = document.createElement("div");
  panel.className = "v3d-vaciar-panel";
  panel.id = "v3dPanel";
  panel.hidden = true;
  panel.setAttribute("role", "group");
  panel.setAttribute("aria-label", tr("vista3d.vaciar_titulo", "Vaciar el mar"));
  const fila = document.createElement("div");
  fila.className = "v3d-fila";
  const nivelTxt = document.createElement("div");
  nivelTxt.className = "v3d-nivel";
  const etiqueta = document.createElement("span");
  etiqueta.textContent = tr("vista3d.nivel", "Nivel del mar");
  const cifra = document.createElement("strong");
  cifra.id = "v3dCifra";
  cifra.textContent = fmt(0);
  nivelTxt.append(etiqueta, cifra);
  const pausa = document.createElement("button");
  pausa.type = "button";
  pausa.id = "v3dPausa";
  const llenar = document.createElement("button");
  llenar.type = "button";
  llenar.id = "v3dLlenar";
  llenar.textContent = tr("vista3d.llenar", "↺ Llenar");
  fila.append(nivelTxt, pausa, llenar);
  const desl = document.createElement("input");
  desl.type = "range";
  desl.id = "v3dNivel";
  desl.min = "0"; desl.max = "1000"; desl.step = "1"; desl.value = "0";
  desl.setAttribute("aria-label", tr("vista3d.nivel", "Nivel del mar"));
  const nota = document.createElement("p");
  nota.className = "v3d-nota";
  nota.textContent = tr("vista3d.nota", "Relieve del fondo con datos oficiales de batimetría, un punto cada ~100–150 m: no se ven rocas sueltas y no es una carta náutica.");
  panel.append(fila, desl, nota);

  const aviso = document.createElement("div");
  aviso.className = "v3d-vaciar-aviso";
  aviso.setAttribute("role", "status");
  aviso.hidden = true;
  capa.append(boton, panel, aviso);

  const est = { seco: false, nivel: 0, fondo: null, anim: null, raf: 0, pintado: 0, activo: false, avisoT: 0 };
  let ultimoPintado = 0;

  function avisar(texto) {
    aviso.textContent = texto;
    aviso.hidden = false;
    clearTimeout(est.avisoT);
    est.avisoT = setTimeout(() => { aviso.hidden = true; }, 3500);
  }

  function pintarMapa(forzar) {
    const m = obtenerMapa();
    if (!m) return;
    const ahora = performance.now();
    if (!forzar && ahora - ultimoPintado < PASO_PINTADO_MS) return;
    ultimoPintado = ahora;
    const L = est.nivel;
    const seco = L <= -1;
    try {
      m.setPaintProperty("profundidad", "color-relief-color", paletaVaciado(L, agua));
      // Con el mar bajando, el fondo se ve también de cerca (de normal se
      // apaga desde zoom 10,5 por los cuadros de la batimetría ampliada).
      m.setPaintProperty("profundidad", "color-relief-opacity", seco ? 1 : opacidadNormal);
      if (seco !== est.seco) { m.setLayoutProperty("sombra-fondo", "visibility", seco ? "visible" : "none"); est.seco = seco; }
      // El agua del mapa (OpenFreeMap) junto a la costa, donde el relieve
      // da 0 m: al vaciar, fondo somero en vez de agua.
      m.setPaintProperty("agua", "fill-color", seco ? ["match", ["get", "class"], "ocean", colorRampa(2), "#93cdea"] : "#93cdea");
    } catch (e) { console.warn("vista-3d: vaciar", e); }
  }

  function ponerNivel(L, { mover = true, forzar = false } = {}) {
    const fondo = est.fondo ?? 0;
    est.nivel = Math.min(0, Math.max(fondo, L));
    cifra.textContent = fmt(est.nivel);
    desl.setAttribute("aria-valuetext", fmt(est.nivel));
    if (mover && fondo < 0) desl.value = String(deslizadorDeNivel(est.nivel, fondo));
    capa.dataset.nivel = String(Math.round(est.nivel));
    pintarMapa(forzar);
  }

  function textoPausa() {
    pausa.textContent = est.anim ? tr("vista3d.pausa", "⏸ Pausa")
      : est.nivel <= (est.fondo ?? 0) + 1 ? tr("vista3d.vaciar_otra", "▶ Otra vez") : tr("vista3d.seguir", "▶ Vaciar");
  }

  function parar() {
    est.anim = null;
    cancelAnimationFrame(est.raf);
    textoPausa();
  }

  function animar(hasta, dur, alAcabar) {
    const desde = est.nivel;
    const s0 = deslizadorDeNivel(desde, est.fondo), s1 = deslizadorDeNivel(hasta, est.fondo);
    let t0 = null;
    const paso = (t) => {
      if (est.anim !== paso) return;
      if (t0 === null) t0 = t;
      const k = Math.min(1, (t - t0) / dur);
      const s = s0 + (s1 - s0) * k;
      desl.value = String(Math.round(s));
      ponerNivel(k >= 1 ? hasta : nivelDeDeslizador(s, est.fondo), { mover: false, forzar: k >= 1 });
      if (k >= 1) { est.anim = null; textoPausa(); alAcabar?.(); return; }
      est.raf = requestAnimationFrame(paso);
    };
    est.anim = paso;
    textoPausa();
    est.raf = requestAnimationFrame(paso);
  }

  function vaciar() {
    if (reducir) { ponerNivel(siguienteParada(est.nivel, est.fondo), { forzar: true }); textoPausa(); return; }
    const resto = Math.abs(est.fondo - est.nivel) / Math.abs(est.fondo || 1);
    animar(est.fondo, Math.max(1500, DURACION_VACIAR_MS * Math.sqrt(resto)));
  }

  function cerrarPanel() {
    parar();
    est.activo = false;
    est.fondo = null;
    panel.hidden = true;
    boton.hidden = false;
    capa.classList.remove("v3d-vaciando");
    ponerNivel(0, { forzar: true });
  }

  async function empezar() {
    const m = obtenerMapa();
    if (!m) { avisar(tr("vista3d.cargando", "Cargando el relieve del fondo…")); return; }
    let fondo = medirFondo(m, exageracion);
    if (fondo === null && !m.areTilesLoaded?.()) {
      avisar(tr("vista3d.cargando", "Cargando el relieve del fondo…"));
      await new Promise((ok) => { m.once("idle", ok); setTimeout(ok, 6000); });
      fondo = medirFondo(m, exageracion);
    }
    if (fondo === null) { avisar(tr("vista3d.sin_mar", "Aquí no se ve mar: acércate a la costa")); return; }
    aviso.hidden = true;
    est.fondo = fondo;
    est.activo = true;
    boton.hidden = true;
    panel.hidden = false;
    capa.classList.add("v3d-vaciando");
    capa.dataset.fondo = String(fondo);
    ponerNivel(0, { forzar: true });
    try { registrar?.("ver_vaciar_mar", { fondo_m: Math.round(fondo) }); } catch { /* nunca rompe */ }
    vaciar();
  }

  boton.addEventListener("click", empezar);
  pausa.addEventListener("click", () => {
    if (est.anim) { parar(); return; }
    if (est.nivel <= est.fondo + 1) ponerNivel(0, { forzar: true });
    vaciar();
  });
  llenar.addEventListener("click", () => {
    parar();
    if (reducir || est.nivel > -1) { cerrarPanel(); return; }
    animar(0, DURACION_LLENAR_MS, cerrarPanel);
  });
  desl.addEventListener("input", () => {
    parar();
    ponerNivel(nivelDeDeslizador(Number(desl.value), est.fondo), { mover: false });
  });
  desl.addEventListener("change", () => pintarMapa(true));
  textoPausa();

  return { parar: () => { parar(); clearTimeout(est.avisoT); }, estado: () => ({ ...est }) };
}
