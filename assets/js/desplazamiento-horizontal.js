// assets/js/desplazamiento-horizontal.js — mover la tabla de horas a la
// derecha sin bajar hasta su final (2026-12-13, Mikel: «debo poder moverte
// hacia la derecha sin necesidad de bajar hasta abajo»).
//
// La barra de desplazamiento propia de #detalleTabla está al pie de la tabla,
// y la tabla vive dentro de la hoja que baja con el dedo (#hojaScroll): para
// llegar a ella había que bajar la hoja entera. Aquí, una fila pegada al pie
// de la pantalla (position: sticky) mientras la tabla está a la vista, con
// ‹ › (un día, o una pantalla si el día es más ancho) y una barra propia
// (pista y pulgar) que refleja el scrollLeft de la tabla y lo mueve al
// arrastrarla, tocarla, con la rueda o con las flechas del teclado. La rueda
// con mayúsculas, el trackpad y el dedo siguen funcionando sobre la tabla.
// Sin on*= (CSP): todo con addEventListener.
//
// Lógica pura arriba (test/desplazamiento-horizontal.test.js); DOM abajo.

// Hay que desplazar en horizontal: más ancha que su caja (con 1 px de
// margen por redondeos de zoom).
export function desborda(anchoContenido, anchoVisible) {
  return anchoContenido - anchoVisible > 1;
}

// Pulgar de la barra propia (pintada por nosotros: las barras nativas se
// esconden solas en macOS, en el móvil y en Chromium sin cabeza). Mide, en
// proporción a la pista, lo que se ve de la tabla; nunca menos de 32 px.
export function pulgar({ izquierda, max, anchoContenido, anchoVisible, anchoPista }) {
  if (!(anchoContenido > 0) || !(anchoPista > 0)) return { ancho: 0, izquierda: 0 };
  const ancho = Math.min(anchoPista, Math.max(32, Math.round((anchoPista * anchoVisible) / anchoContenido)));
  const recorrido = anchoPista - ancho;
  const p = max > 0 ? Math.min(1, Math.max(0, izquierda / max)) : 0;
  return { ancho, izquierda: Math.round(p * recorrido) };
}

// Al revés: con el pulgar en x (px desde el borde de la pista), dónde va la tabla.
export function desplazamientoDePulgar({ x, anchoPista, anchoPulgar, max }) {
  const recorrido = anchoPista - anchoPulgar;
  if (!(recorrido > 0) || !(max > 0)) return 0;
  return Math.round((Math.min(recorrido, Math.max(0, x)) / recorrido) * max);
}

// La fila se enseña si la tabla está en pantalla (algo de ella entre el
// borde de arriba y el de abajo de la vista) y desborda.
export function filaVisible({ arribaTabla, abajoTabla, arribaVista, abajoVista, desborda: d }) {
  return !!d && arribaTabla < abajoVista - 8 && abajoTabla > arribaVista + 8;
}

// A dónde lleva ‹ (dir −1) o › (dir +1): al principio del día anterior o
// siguiente (bordes = offsetLeft de cada día, menos el ancho de la columna
// fija de nombres), pero nunca más de casi una pantalla de golpe (hoy y
// mañana van hora a hora: un día entero no cabe en el móvil).
export function destinoSalto({ actual, dir, bordes = [], fija = 0, visible, max }) {
  const pagina = Math.max(40, Math.round((visible - fija) * 0.9));
  const objetivos = bordes.map((b) => Math.max(0, Math.min(max, Math.round(b - fija)))).sort((a, b) => a - b);
  let d;
  if (dir > 0) {
    const sig = objetivos.find((o) => o > actual + 4);
    d = Math.min(sig ?? max, actual + pagina, max);
  } else {
    const ant = [...objetivos].reverse().find((o) => o < actual - 4);
    d = Math.max(ant ?? 0, actual - pagina, 0);
  }
  return d;
}

// ---------------------------------------------------------------------------
// DOM
// ---------------------------------------------------------------------------
// caja: el elemento que desplaza la tabla (#detalleTabla); vista: el que
// desplaza la hoja (#hojaScroll); fila: la fila pegada (#desplazaTabla) con
// [data-salto="-1"], [data-salto="1"] y .pista > .pulgar.
// Devuelve actualizar(), para después de pintar la tabla.
export function montarDesplazamientoHorizontal({ caja, vista, fila }) {
  const pista = fila.querySelector(".pista");
  const dedo = fila.querySelector(".pulgar");
  const antes = fila.querySelector('[data-salto="-1"]');
  const despues = fila.querySelector('[data-salto="1"]');
  const suave = () => (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
  const maxDe = () => Math.max(0, caja.scrollWidth - caja.clientWidth);
  let geo = { ancho: 0, izquierda: 0 };

  // La tabla manda; la barra solo la refleja (sin ida y vuelta).
  function reflejar() {
    const max = maxDe();
    geo = pulgar({ izquierda: caja.scrollLeft, max, anchoContenido: caja.scrollWidth, anchoVisible: caja.clientWidth, anchoPista: pista.clientWidth });
    dedo.style.width = `${geo.ancho}px`;
    dedo.style.transform = `translateX(${geo.izquierda}px)`;
    pista.setAttribute("aria-valuenow", String(max > 0 ? Math.round((caja.scrollLeft / max) * 100) : 0));
    antes.disabled = caja.scrollLeft <= 1;
    despues.disabled = caja.scrollLeft >= max - 1;
  }
  function actualizar() {
    const d = desborda(caja.scrollWidth, caja.clientWidth);
    fila.classList.toggle("desborda", d);
    const rc = caja.getBoundingClientRect(), rv = vista.getBoundingClientRect();
    const ver = filaVisible({ arribaTabla: rc.top, abajoTabla: rc.bottom, arribaVista: rv.top, abajoVista: rv.bottom, desborda: d });
    // visibility (no display): la fila siempre ocupa su sitio, sin saltos.
    fila.classList.toggle("a-la-vista", ver);
    fila.setAttribute("aria-hidden", String(!ver));
    reflejar();
  }
  function saltar(dir) {
    const fija = caja.querySelector('th[scope="row"]')?.offsetWidth ?? 0;
    const bordes = [...caja.querySelectorAll("thead tr.dias th.nuevo-dia")].map((th) => th.offsetLeft);
    const x = destinoSalto({ actual: caja.scrollLeft, dir, bordes, fija, visible: caja.clientWidth, max: maxDe() });
    caja.scrollTo({ left: x, behavior: suave() });
  }
  const irA = (xPulgar) => { caja.scrollLeft = desplazamientoDePulgar({ x: xPulgar, anchoPista: pista.clientWidth, anchoPulgar: geo.ancho, max: maxDe() }); };

  caja.addEventListener("scroll", reflejar, { passive: true });
  vista.addEventListener("scroll", actualizar, { passive: true });
  window.addEventListener("resize", actualizar);
  antes.addEventListener("click", () => saltar(-1));
  despues.addEventListener("click", () => saltar(1));
  // Arrastrar el pulgar (ratón, dedo o lápiz); tocar la pista lo lleva ahí.
  let agarre = null;
  pista.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const r = pista.getBoundingClientRect();
    const dentro = e.target === dedo;
    agarre = dentro ? e.clientX - r.left - geo.izquierda : geo.ancho / 2;
    if (!dentro) irA(e.clientX - r.left - agarre);
    pista.setPointerCapture?.(e.pointerId);
    fila.classList.add("arrastrando");
  });
  pista.addEventListener("pointermove", (e) => {
    if (agarre === null) return;
    irA(e.clientX - pista.getBoundingClientRect().left - agarre);
  });
  const soltar = () => { agarre = null; fila.classList.remove("arrastrando"); };
  pista.addEventListener("pointerup", soltar);
  pista.addEventListener("pointercancel", soltar);
  pista.addEventListener("keydown", (e) => {
    const dir = { ArrowRight: 1, ArrowLeft: -1, PageDown: 1, PageUp: -1 }[e.key];
    if (dir) { e.preventDefault(); saltar(dir); }
    if (e.key === "Home") { e.preventDefault(); caja.scrollTo({ left: 0, behavior: suave() }); }
    if (e.key === "End") { e.preventDefault(); caja.scrollTo({ left: maxDe(), behavior: suave() }); }
  });
  // La rueda normal sobre la fila mueve la tabla a los lados.
  fila.addEventListener("wheel", (e) => {
    if (!fila.classList.contains("desborda") || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    e.preventDefault();
    caja.scrollLeft += e.deltaY;
  }, { passive: false });
  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(actualizar);
    ro.observe(caja);
    ro.observe(vista);
    ro.observe(pista);
    new MutationObserver(() => {
      const t = caja.querySelector("table");
      if (t) ro.observe(t);
      actualizar();
    }).observe(caja, { childList: true });
  }
  actualizar();
  return actualizar;
}
