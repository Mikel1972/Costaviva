// ⓘ compartida (2026-12-17, Mikel: «hay mucha letra», «utilizar muchas ⓘ»).
// Generaliza el globo de las filas de /tabla (antes botonInfo/abrirInfo de
// tabla-vista.js) para el mapa, /tabla y la hoja hora a hora.
//
// Marcado (sin on*=, la CSP lo prohíbe; un listener delegado para todas):
//   <button type="button" class="info" data-info="clave" aria-expanded="false"
//     aria-controls="infoPop" aria-label="Qué es…">…</button>
// Contenido, por orden:
//   1. <template data-info-para="clave">…</template> (inerte; para enlaces o
//      texto que pone el JS con InfoPop.poner). Se clona y se traduce con
//      I18n.aplicar, así que dentro vale data-i18n / data-i18n-html.
//   2. La clave de i18n `clave` (texto plano). Título opcional:
//      data-info-titulo="otra.clave".
// Un solo globo (#infoPop) para todas. Cerrado por defecto; tocar abre o
// cierra; tocar fuera o Escape cierra (Escape no cierra la hoja ni la
// ventana que haya debajo). En ordenador se abre también al pasar el ratón
// y con el teclado (Tab, :focus-visible). Zona táctil de 44 px (CSS). No
// guarda nada.
(function () {
  "use strict";
  var ID = "infoPop";
  var ICONO = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="8" cy="4.6" r="1.05" fill="currentColor"/><path d="M8 7.2v4.6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
  var E = { boton: null, modo: null, temporizador: null };

  function tr(clave, vars) {
    return window.I18n && typeof window.I18n.t === "function" ? window.I18n.t(clave, vars) : clave;
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  // HTML del botón. opciones: titulo (clave), etiqueta (texto ya traducido
  // para aria-label), clase extra.
  function boton(clave, opciones) {
    var o = opciones || {};
    var etiqueta = o.etiqueta || tr("comun.info");
    return '<button type="button" class="info' + (o.clase ? " " + esc(o.clase) : "") + '" data-info="' + esc(clave) + '"'
      + (o.titulo ? ' data-info-titulo="' + esc(o.titulo) + '"' : "")
      + ' aria-expanded="false" aria-controls="' + ID + '" aria-label="' + esc(etiqueta) + '">' + ICONO + "</button>";
  }
  function plantilla(clave) {
    var lista = document.querySelectorAll("template[data-info-para]");
    for (var i = 0; i < lista.length; i++) if (lista[i].getAttribute("data-info-para") === clave) return lista[i];
    return null;
  }
  // Pone (o cambia) el contenido de una ⓘ desde el JS: nodos o texto plano.
  // Crea la <template> si no existe.
  function poner(clave, contenido) {
    var tpl = plantilla(clave);
    if (!tpl) {
      tpl = document.createElement("template");
      tpl.setAttribute("data-info-para", clave);
      document.body.appendChild(tpl);
    }
    tpl.content.textContent = "";
    if (contenido == null) return tpl;
    if (typeof contenido === "string") tpl.content.appendChild(document.createTextNode(contenido));
    else tpl.content.appendChild(contenido);
    return tpl;
  }
  function globo() {
    var pop = document.getElementById(ID);
    if (pop) return pop;
    pop = document.createElement("div");
    pop.id = ID;
    pop.className = "info-pop";
    pop.hidden = true;
    document.body.appendChild(pop);
    return pop;
  }
  function colocar() {
    var pop = document.getElementById(ID), b = E.boton;
    if (!pop || !b) return;
    var r = b.getBoundingClientRect();
    var ancho = Math.min(300, window.innerWidth - 16);
    pop.style.width = ancho + "px";
    var izq = Math.max(8, Math.min(r.left + r.width / 2 - 28, window.innerWidth - ancho - 8));
    pop.style.left = Math.round(izq) + "px";
    pop.style.setProperty("--flecha-x", Math.round(Math.max(12, Math.min(ancho - 12, r.left + r.width / 2 - izq))) + "px");
    var alto = pop.offsetHeight;
    var abajo = r.bottom + 10 + alto <= window.innerHeight - 8 || r.top - 10 - alto < 8;
    pop.style.top = Math.round(abajo ? r.bottom + 10 : r.top - 10 - alto) + "px";
    pop.setAttribute("data-lado", abajo ? "abajo" : "arriba");
  }
  function abrir(b, modo) {
    clearTimeout(E.temporizador);
    var pop = globo();
    if (E.boton && E.boton !== b) cerrar();
    var clave = b.getAttribute("data-info");
    var titulo = b.getAttribute("data-info-titulo");
    pop.textContent = "";
    if (titulo) {
      var s = document.createElement("strong");
      s.textContent = tr(titulo);
      pop.appendChild(s);
    }
    var tpl = plantilla(clave);
    var cuerpo = document.createElement("span");
    if (tpl) {
      cuerpo.appendChild(tpl.content.cloneNode(true));
      if (window.I18n && typeof window.I18n.aplicar === "function") window.I18n.aplicar(cuerpo);
    } else {
      cuerpo.textContent = tr(clave);
    }
    pop.appendChild(cuerpo);
    // Con enlaces dentro no es un «tooltip» (no admite nada interactivo).
    if (pop.querySelector("a, button")) pop.removeAttribute("role"); else pop.setAttribute("role", "tooltip");
    pop.hidden = false;
    E.boton = b;
    E.modo = modo;
    b.setAttribute("aria-expanded", "true");
    b.setAttribute("aria-describedby", ID);
    colocar();
  }
  function cerrar() {
    clearTimeout(E.temporizador);
    var pop = document.getElementById(ID);
    if (pop) pop.hidden = true;
    if (E.boton) { E.boton.setAttribute("aria-expanded", "false"); E.boton.removeAttribute("aria-describedby"); }
    E.boton = null;
    E.modo = null;
  }
  function dentro(e, sel) { return e.target && e.target.closest ? e.target.closest(sel) : null; }

  document.addEventListener("click", function (e) {
    var b = dentro(e, "button.info[data-info]");
    if (b) {
      e.preventDefault();
      e.stopPropagation();
      // Abierto con el ratón o el teclado: el clic lo deja fijo; fijo: lo cierra.
      if (E.boton === b && E.modo === "clic") cerrar(); else abrir(b, "clic");
      return;
    }
    if (E.boton && !dentro(e, "#" + ID)) cerrar();
  }, true);
  document.addEventListener("pointerover", function (e) {
    if (e.pointerType !== "mouse") return;
    var b = dentro(e, "button.info[data-info]");
    if (b && E.boton !== b) abrir(b, "raton");
    else if (b || dentro(e, "#" + ID)) clearTimeout(E.temporizador);
  });
  document.addEventListener("pointerout", function (e) {
    if (e.pointerType !== "mouse" || E.modo !== "raton") return;
    var de = dentro(e, "button.info[data-info], #" + ID);
    var a = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest("button.info[data-info], #" + ID) : null;
    if (de && !a) E.temporizador = setTimeout(cerrar, 200);
  });
  document.addEventListener("focusin", function (e) {
    var b = dentro(e, "button.info[data-info]");
    if (b && b.matches(":focus-visible") && E.boton !== b) abrir(b, "foco");
  });
  document.addEventListener("focusout", function (e) {
    if (E.modo === "foco" && e.target === E.boton) cerrar();
  });
  // Escape cierra el globo y nada más.
  window.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" || !E.boton) return;
    var b = E.boton;
    cerrar();
    b.focus({ preventScroll: true });
    e.stopPropagation();
    e.preventDefault();
  }, true);
  window.addEventListener("resize", function () { if (E.boton) colocar(); });
  document.addEventListener("scroll", function () { if (E.boton) colocar(); }, true);

  window.InfoPop = { boton: boton, poner: poner, abrir: abrir, cerrar: cerrar, ICONO: ICONO, ID: ID, abierto: function () { return E.boton; } };
})();
