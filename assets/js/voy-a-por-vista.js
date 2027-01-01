// assets/js/voy-a-por-vista.js — la hoja «🎯 Hoy voy a por…» (2027-01-01).
// Lógica pura y el porqué en assets/js/voy-a-por.js. Aquí solo la página:
// botón → hoja con la rejilla de especies → los mejores spots de hoy para
// esa especie (una llamada a /hoy-especie por spot cercano, en paralelo, con
// la caché de 30 min del edge) + cebos, técnicas y talla mínima.
// Sin on*= (CSP): todo con addEventListener. Textos en es/en/pt (voyapor.*).
import * as V from "./voy-a-por.js";
import { premiumEn } from "./plan.js";

const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function pedirJson(url, ms = 8000) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { signal: c.signal });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

// Las técnicas van en español en los datos; las que cambian de nombre, con
// las claves del diario (las demás se dicen igual en los tres idiomas).
const CLAVE_TECNICA = {
  "Curricán": "diario.tec.currican", "Fondo": "diario.tec.fondo", "Flotador/Corcheo": "diario.tec.flotador",
  "Submarina: espera": "diario.tec.sub_espera", "Submarina: agachón": "diario.tec.sub_agachon", "Submarina: rececho": "diario.tec.sub_rececho",
};

let cssPuesto = false;
function css() {
  if (cssPuesto || typeof document === "undefined") return;
  cssPuesto = true;
  const s = document.createElement("style");
  s.textContent = `
    .vap-fondo { position: fixed; inset: 0; z-index: 3500; background: rgba(5, 15, 35, 0.6); display: flex; align-items: flex-end; justify-content: center; }
    @media (min-width: 640px) { .vap-fondo { align-items: center; } }
    .vap { background: var(--superficie, #fff); color: var(--tinta, #0F2A8F); width: 100%; max-width: 520px; max-height: 92dvh; overflow-y: auto;
      border-radius: 18px 18px 0 0; padding: 18px 16px calc(18px + env(safe-area-inset-bottom)); font-family: var(--f-texto, system-ui); box-shadow: 0 -8px 30px rgba(9,26,102,0.3); }
    @media (min-width: 640px) { .vap { border-radius: 18px; padding: 22px; } }
    .vap-cab { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
    .vap h2 { margin: 0; font-family: var(--f-titulo, inherit); font-size: 21px; }
    .vap-cerrar { border: 0; background: transparent; font-size: 22px; cursor: pointer; color: inherit; width: 40px; height: 40px; border-radius: 50%; }
    .vap-intro { font-size: 13px; color: var(--tinta-2, #42585F); margin: 6px 0 12px; line-height: 1.4; }
    .vap-rejilla { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; list-style: none; margin: 0; padding: 0; }
    .vap-rejilla button { width: 100%; min-height: 48px; display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-radius: 12px;
      border: 1px solid var(--linea, #CFD8EA); background: var(--superficie-2, #F3F6FC); color: inherit; font: inherit; font-size: 14px; font-weight: 600; text-align: left; cursor: pointer; }
    .vap-rejilla button:focus-visible { outline: 2px solid var(--tinta, #0F2A8F); outline-offset: 1px; }
    .vap-rejilla .vap-fuera { font-weight: 400; opacity: 0.7; }
    .vap-rejilla small { display: block; font-size: 10.5px; font-weight: 400; color: var(--tinta-2, #42585F); }
    .vap-todas { margin-top: 10px; width: 100%; min-height: 44px; border-radius: 12px; border: 1px solid var(--tinta, #0F2A8F); background: transparent; color: inherit; font: inherit; font-size: 14px; font-weight: 700; cursor: pointer; }
    .vap-volver { border: 0; background: transparent; color: inherit; font: inherit; font-size: 13px; padding: 4px 0; cursor: pointer; text-decoration: underline; }
    .vap-estado { font-size: 13px; color: var(--tinta-2, #42585F); margin: 10px 0; }
    .vap-spots { list-style: none; margin: 10px 0 0; padding: 0; }
    .vap-spots li + li { margin-top: 8px; }
    .vap-spot { display: grid; grid-template-columns: 34px 1fr auto; align-items: center; gap: 10px; padding: 12px; border-radius: 12px; text-decoration: none; color: inherit;
      border: 1px solid var(--linea, #CFD8EA); background: var(--superficie-2, #F3F6FC); }
    .vap-spot:first-child, .vap-spots li:first-child .vap-spot { border-color: var(--acento, #F2B705); border-width: 2px; }
    .vap-pos { font-family: var(--f-titulo, inherit); font-size: 20px; text-align: center; }
    .vap-nombre { font-weight: 700; font-size: 15px; }
    .vap-sub { display: block; font-size: 12px; color: var(--tinta-2, #42585F); margin-top: 2px; }
    .vap-nota { font-family: var(--f-titulo, inherit); font-size: 22px; font-weight: 700; text-align: right; }
    .vap-nota small { display: block; font-family: var(--f-texto, system-ui); font-size: 10.5px; font-weight: 600; }
    .vap-nota[data-nivel="bueno"] { color: var(--ok, #1E7A4C); }
    .vap-nota[data-nivel="malo"] { color: var(--tinta-2, #42585F); }
    .vap-practico { margin: 14px 0 0; padding: 0; list-style: none; font-size: 13px; line-height: 1.45; }
    .vap-practico li + li { margin-top: 6px; }
    .vap-veda { background: var(--peligro-fondo, #FDECEC); border: 1px solid var(--peligro-borde, #F3B8B8); color: var(--peligro-texto, #8A1C1C); border-radius: 8px; padding: 6px 8px; }
    .vap-legal { font-size: 11px; color: var(--tinta-2, #42585F); margin-top: 10px; }
    .vap-ficha { display: inline-block; margin-top: 8px; font-size: 12.5px; }
    .vap-premium { display: block; margin-top: 10px; padding: 10px 12px; border-radius: 12px; border: 1px dashed var(--tinta, #0F2A8F); color: inherit; font-size: 13px; font-weight: 600; text-decoration: none; }
  `;
  document.head.appendChild(s);
}

// opciones:
//   boton          el botón que abre la hoja
//   I18n           window.I18n
//   centro()       { lat, lon } de la zona (centro del mapa, spot guardado…)
//   modalidad()    "costa" | "embarcacion" | "submarina"
//   spots()        [{ slug, nombre, lat, lon }] o null (entonces /prevision)
//   alAbrirSpot(slug)  opcional; si no, va a /?spot=<slug>
//   premium()      ¿ve la lista entera? Por defecto Plan.premiumEn con
//                  window.estadoPlan en España y Portugal (sin estado, sí).
export function montarVoyAPor({ boton, I18n = globalThis.I18n, centro = () => null, modalidad = () => "costa", spots = () => null, alAbrirSpot = null, premium = () => premiumEn(globalThis.estadoPlan ?? null, "es") } = {}) {
  if (!boton || !I18n) return;
  const t = (k, v) => I18n.t(k, v);
  let datos = null, tabla = null;
  const cargarDatos = async () => {
    if (!datos) datos = await pedirJson("/assets/datos/especies.json", 10000);
    if (!tabla) tabla = await pedirJson("/assets/datos/objetivo-tecnica.json", 8000);
    return datos;
  };
  const listaSpots = async () => {
    const propios = spots();
    if (Array.isArray(propios) && propios.length) return propios;
    const p = await pedirJson("/prevision", 10000);
    return p?.spots || [];
  };

  const mostrarBoton = () => { boton.hidden = !V.regionDisponible(centro()); };
  mostrarBoton();

  boton.addEventListener("click", async () => {
    css();
    const c = centro();
    const region = V.regionDisponible(c);
    if (!region) return;
    const fondo = document.createElement("div");
    fondo.className = "vap-fondo";
    fondo.innerHTML = `<div class="vap" role="dialog" aria-modal="true" aria-labelledby="vapTitulo">
      <div class="vap-cab"><h2 id="vapTitulo">${esc(t("voyapor.titulo"))}</h2><button type="button" class="vap-cerrar" aria-label="${esc(t("voyapor.cerrar"))}">✕</button></div>
      <div class="vap-cuerpo"><p class="vap-estado" role="status">${esc(t("voyapor.cargando"))}</p></div></div>`;
    document.body.appendChild(fondo);
    document.documentElement.style.overflow = "hidden";
    const cuerpo = fondo.querySelector(".vap-cuerpo");
    const cerrar = () => { fondo.remove(); document.documentElement.style.overflow = ""; document.removeEventListener("keydown", tecla); boton.focus(); };
    const tecla = (e) => { if (e.key === "Escape") cerrar(); };
    document.addEventListener("keydown", tecla);
    fondo.addEventListener("click", (e) => { if (e.target === fondo) cerrar(); });
    fondo.querySelector(".vap-cerrar").addEventListener("click", cerrar);
    fondo.querySelector(".vap-cerrar").focus();

    const d = await cargarDatos();
    const mes = new Date().getMonth() + 1;
    const mod = modalidad() || "costa";
    if (!d) { cuerpo.innerHTML = `<p class="vap-estado">${esc(t("voyapor.error"))}</p>`; return; }
    const { top, todas } = V.especiesParaElegir(d, { region, mes, modalidad: mod });
    const todosSpots = await listaSpots();
    const candidatos = V.spotsCandidatos(todosSpots, c);
    const zona = candidatos[0]?.nombre || "";

    const boton1 = (e, extra = "") => `<li><button type="button" data-especie="${esc(e.id)}"${extra}>${esc(e.emoji || "🐟")} <span>${esc(I18n.nombre(e))}</span></button></li>`;
    const pintarRejilla = (verTodas = false) => {
      const lista = verTodas
        ? [...todas].sort((a, b) => (b.temporada - a.temporada) || I18n.nombre(a.especie).localeCompare(I18n.nombre(b.especie), I18n.locale()))
          .map((x) => `<li><button type="button" data-especie="${esc(x.especie.id)}"${x.temporada ? "" : ' class="vap-fuera"'}>${esc(x.especie.emoji || "🐟")} <span>${esc(I18n.nombre(x.especie))}${x.temporada ? "" : `<small>${esc(t(x.veda ? "voyapor.en_veda" : "voyapor.fuera_temporada"))}</small>`}</span></button></li>`).join("")
        : top.map((e) => boton1(e)).join("");
      cuerpo.innerHTML = `<p class="vap-intro">${esc(zona ? t("voyapor.intro_zona", { zona }) : t("voyapor.intro"))}</p>
        ${lista ? `<ul class="vap-rejilla">${lista}</ul>` : `<p class="vap-estado">${esc(t("voyapor.sin_especies"))}</p>`}
        ${verTodas ? "" : `<button type="button" class="vap-todas">${esc(t("voyapor.ver_todas", { n: todas.length }))}</button>`}`;
      cuerpo.querySelector(".vap-todas")?.addEventListener("click", () => pintarRejilla(true));
      cuerpo.querySelectorAll("[data-especie]").forEach((b) => b.addEventListener("click", () => elegir(b.dataset.especie, verTodas)));
    };

    async function elegir(id, veniaDeTodas) {
      const e = d.especies.find((x) => x.id === id);
      if (!e) return;
      const nombre = I18n.nombre(e);
      const ficha = V.fichaPractica(e, { region, centro: c, mes, modalidad: mod, tabla, grupos: d.reglas_expertas?.grupos_especies || {} });
      cuerpo.innerHTML = `<button type="button" class="vap-volver">${esc(t("voyapor.otra"))}</button>
        <h3 style="margin:6px 0 0; font-size:18px;">${esc(t("voyapor.especie_hoy", { especie: `${e.emoji || "🐟"} ${nombre}` }))}</h3>
        <p class="vap-estado" role="status">${esc(t("voyapor.buscando"))}</p>
        <ul class="vap-spots"></ul>
        <ul class="vap-practico"></ul>`;
      cuerpo.querySelector(".vap-volver").addEventListener("click", () => pintarRejilla(veniaDeTodas));
      // Lo práctico sale ya, sin esperar a las notas.
      const practico = cuerpo.querySelector(".vap-practico");
      const filas = [];
      if (ficha.veda) filas.push(`<li class="vap-veda">${esc(t("voyapor.veda", { especie: nombre }))}</li>`);
      if (ficha.cebos.length) filas.push(`<li>🪱 <b>${esc(t("voyapor.cebos"))}</b> ${esc(ficha.cebos.map((x) => I18n.dato(x, "nombre")).join(", "))}</li>`);
      if (ficha.tecnicas.length) filas.push(`<li>🎣 <b>${esc(t("voyapor.tecnicas"))}</b> ${esc(ficha.tecnicas.map((x) => (CLAVE_TECNICA[x] ? t(CLAVE_TECNICA[x]) : x)).join(", "))}</li>`);
      if (ficha.talla) filas.push(`<li>📏 <b>${esc(t("voyapor.talla"))}</b> ${esc(I18n.centimetros ? I18n.centimetros(ficha.talla.cm) : `${ficha.talla.cm} cm`)}${ficha.talla.fuente?.ambito_corto ? ` <span class="vap-sub" style="display:inline">(${esc(I18n.dato(ficha.talla.fuente, "ambito_corto"))})</span>` : ""}</li>`);
      practico.innerHTML = filas.join("");
      if (ficha.talla || ficha.veda) practico.insertAdjacentHTML("afterend", `<p class="vap-legal">${esc(I18n.dato(d, "aviso_legal"))}</p>`);
      practico.insertAdjacentHTML("afterend", `<a class="vap-ficha" href="/especies/${esc(V.slugEspecie(e.id))}">${esc(t("voyapor.ficha", { especie: nombre }))}</a>`);

      const idioma = I18n.idioma ? I18n.idioma() : "es";
      const respuestas = await Promise.all(candidatos.map(async (s) => {
        const q = new URLSearchParams({ spot: s.slug, especie: V.slugEspecie(e.id) });
        if (idioma !== "es") q.set("lang", idioma);
        return { spot: s, r: await pedirJson(`/hoy-especie?${q}`, 10000) };
      }));
      if (!cuerpo.isConnected || !cuerpo.querySelector(".vap-spots")) return;
      const res = V.ordenarSpots(respuestas);
      const estado = cuerpo.querySelector(".vap-estado");
      const ul = cuerpo.querySelector(".vap-spots");
      if (!res.mejores.length) {
        estado.textContent = t(res.fueraTemporada ? "voyapor.fuera_zona" : "voyapor.sin_datos", { especie: nombre });
        return;
      }
      // Cuenta gratis: el mejor spot de hoy; Premium: todos (2027-01-03).
      const { visibles, ocultos } = V.recortarPorPlan(res.mejores, premium());
      estado.textContent = t(ocultos ? "voyapor.mejor_gratis" : "voyapor.mejores", { n: visibles.length });
      ul.innerHTML = visibles.map((x, k) => {
        const m = x.mejorHora;
        const cuando = m ? t(m.dia === "manana" ? "empieza.indice.mejor_hora_manana" : "empieza.indice.mejor_hora", { hora: m.hora, v: m.puntuacion }) : "";
        const ahora = x.ahora ? t("voyapor.ahora", { v: x.ahora.puntuacion }) : "";
        const nivel = m?.nivel || x.ahora?.nivel || "";
        return `<li><a class="vap-spot" href="/?spot=${encodeURIComponent(x.slug)}" data-spot="${esc(x.slug)}">
          <span class="vap-pos" aria-hidden="true">${k + 1}</span>
          <span><span class="vap-nombre">${esc(x.nombre)}</span><span class="vap-sub">${esc([cuando, ahora].filter(Boolean).join(" · "))}</span><span class="vap-sub">${esc(I18n.distancia ? I18n.distancia(x.km, 0) : `${Math.round(x.km)} km`)}</span></span>
          <span class="vap-nota" data-nivel="${esc(nivel)}">${esc(String(x.nota))}<small>${esc(nivel ? t(`empieza.indice.${nivel}`) : "")}</small></span>
        </a></li>`;
      }).join("");
      if (ocultos) ul.insertAdjacentHTML("afterend", `<a class="vap-premium" href="/suscripcion?desde=voy-a-por">${esc(t("voyapor.premium_mas", { n: ocultos }))}</a>`);
      if (alAbrirSpot) {
        ul.querySelectorAll("[data-spot]").forEach((a) => a.addEventListener("click", (ev) => { ev.preventDefault(); cerrar(); alAbrirSpot(a.dataset.spot); }));
      }
    }
    pintarRejilla(false);
  });
  return { actualizar: mostrarBoton };
}
