// assets/js/planificador-vista.js
//
// «🧭 Planificador» de admin.html (2026-12-04). SOLO ADMIN por ahora: lo
// importa únicamente admin.html, que solo enseña su contenido si
// admin_listar_usuarios() (es_admin() en Postgres) responde. El cálculo es
// el de assets/js/planificador-datos.js (el mismo que el CLI) con
// /prevision y /meteo/* de la propia app; sin IA y sin claves.
//
// Dos modos: «Lugar» (spot + radio, fechas, modalidad, especie) y «Ruta en
// barco» (origen, destino, ida y vuelta, velocidad, parada). Resultado en
// tarjetas y, en la ruta, un mapa Leaflet (la librería de index.html, ya
// en la CSP) con la costa de OpenStreetMap del repo, sin capas de teselas:
// tramos coloreados por seguridad con su hora de paso, paradas numeradas,
// candidatos tenues, plan B, zonas sin pesca en rojo suave y refugios ⚓.
// «Abrir JSON del CLI» pinta un resultado de
// scripts/planificador/planificar.mjs --json sin volver a calcular.
// Sin on*=: todo con addEventListener (CSP con nonce).

import * as D from "./planificador-datos.js";
import { perfilUsuario, COLOR_SEGURIDAD, NO_SUSTITUYE, tituloDia } from "./planificador.js";

const $ = (id) => document.getElementById(id);
function el(tag, props = {}, ...hijos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") n.className = v; else if (k === "text") n.textContent = v; else if (v !== null && v !== undefined) n.setAttribute(k, v);
  }
  for (const h of hijos.flat()) if (h !== null && h !== undefined && h !== false) n.append(h instanceof Node ? h : String(h));
  return n;
}

export function ioNavegador() {
  const pedirJson = async (url, cab = {}) => {
    try { const r = await fetch(url, { headers: cab }); return r.ok ? await r.json() : null; } catch { return null; }
  };
  return {
    pedir: (ruta) => pedirJson(ruta),
    asset: (ruta) => pedirJson(`/assets/datos/${ruta}`),
    externo: (url, cab = {}) => pedirJson(url, cab),
    base64: (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)),
  };
}

const COLOR_NIVEL = { bueno: "var(--nivel-bueno, #4ADE80)", medio: "var(--nivel-medio, #FFC24B)", malo: "var(--nivel-malo, #FF6B6B)" };
export function tarjeta(r, extra = null) {
  const lista = (titulo, cosas) => (cosas?.length ? el("p", { class: "pl-linea" }, el("strong", { text: `${titulo}: ` }), cosas.join("; ")) : null);
  return el("article", { class: "pl-tarjeta" },
    el("header", {},
      el("span", { class: "pl-nota", style: `background:${COLOR_NIVEL[r.nivel] || "#A9B4D0"}`, text: String(r.nota) }),
      el("div", {},
        el("strong", { text: `${extra ? `${extra} ` : ""}${r.especie.emoji || ""} ${r.especie.nombre}` }),
        el("div", { class: "pl-meta", text: `${r.modalidad === "embarcacion" ? "En barco" : r.modalidad === "costa" ? "Desde costa" : "Submarina"} · ${r.punto.nombre} · ${tituloDia(r.fecha)} de ${r.desde} a ${r.hasta}` }))),
    r.punto.que ? el("p", { class: "pl-linea", text: `Qué es: ${r.punto.que}` }) : null,
    r.abrigo ? el("p", { class: "pl-linea", text: r.abrigo.texto }) : null,
    lista("Por qué", r.porque),
    lista(`A las ${r.mejor_hora}`, r.condiciones),
    lista("En contra", r.en_contra),
    r.tecnica ? lista("Técnica o cebo", [r.tecnica]) : null,
    ...(r.avisos || []).map((a) => el("p", { class: `pl-aviso ${a.nivel === "no" ? "pl-no" : ""}`, text: `${a.nivel === "no" ? "⛔" : "⚠️"} ${a.texto}` })),
    ...(r.zonas || []).map((z) => el("p", { class: "pl-aviso pl-no", text: `🚫 ${z.dentro ? "Dentro de" : `A ${z.km} km de`} ${z.nombre}${z.regla ? `: ${z.regla}` : ""}` })),
    r.freza ? el("p", { class: "pl-linea", text: r.freza }) : null,
    el("p", { class: "pl-meta", text: `Confianza: ${r.confianza?.texto || "solo modelo"}` }));
}

function pintarLugar(res, cont) {
  cont.replaceChildren();
  cont.append(el("p", { class: "resumen", text: `${res.lugar} y ${res.radio_km} km alrededor: ${res.puntos.length} puntos mirados.` }));
  if (!res.plan.grupos.length) cont.append(el("p", { class: "resumen", text: "No hay ninguna ventana «buena» (60 o más) en ese rango." }));
  for (const g of res.plan.grupos) {
    cont.append(el("h3", { class: "pl-grupo", text: g.titulo }));
    for (const r of g.items) cont.append(tarjeta(r));
  }
}

function tramosLista(p) {
  return el("ol", { class: "pl-tramos" }, ...p.tramos.map((t) => el("li", { class: `pl-tramo pl-${t.seguridad}` },
    t.parada_antes_h ? el("div", { class: "pl-meta", text: `🎣 parada de ${String(t.parada_antes_h).replace(".", ",")} h en ${t.de}` }) : null,
    el("strong", { text: `${t.sale} → ${t.llega} ` }), `${t.de} → ${t.a} (${String(t.mn).replace(".", ",")} mn, rumbo ${t.rumbo_texto})`,
    el("div", { class: "pl-meta", text: [t.ola != null ? `ola ${t.ola} m${t.periodo ? `/${t.periodo} s` : ""}${t.ola_respecto ? ` ${t.ola_respecto}` : ""}` : null, t.viento != null ? `viento ${t.viento} km/h del ${t.viento_desde}${t.viento_respecto ? ` (${t.viento_respecto})` : ""}` : null, t.rachas != null ? `rachas ${t.rachas}` : "rachas sin dato", `paso entre ${t.llega_rango[0]} y ${t.llega_rango[1]}`].filter(Boolean).join(" · ") }),
    ...t.avisos.map((a) => el("div", { class: `pl-aviso ${a.nivel === "no" ? "pl-no" : ""}`, text: `${a.nivel === "no" ? "⛔" : "⚠️"} ${a.texto}` })),
    t.corriente_radar?.texto ? el("div", { class: "pl-meta", text: `〰 ${t.corriente_radar.texto}` }) : null,
    t.refugio ? el("div", { class: "pl-meta", text: `⚓ Refugio: ${t.refugio}` }) : null)));
}

let mapa = null;
export function pintarMapa(ruta, contenedor, { tierra = null, zonas = [] } = {}) {
  const L = window.L;
  if (!L) { contenedor.textContent = "El mapa no ha cargado (Leaflet)."; return null; }
  if (mapa) { mapa.remove(); mapa = null; }
  contenedor.replaceChildren();
  mapa = L.map(contenedor, { zoomControl: true, attributionControl: true, preferCanvas: false });
  mapa.attributionControl.setPrefix(false);
  mapa.attributionControl.addAttribution("Costa © OpenStreetMap (ODbL) · Batimetría EMODnet · Previsión MET Norway · Rachas ECMWF Open Data (CC BY 4.0) · E.U. Copernicus Marine Service");
  // Leaflet pinta la atribución como HTML: la institución viene del NetCDF.
  if (ruta.radar_atribucion) mapa.attributionControl.addAttribution(`Corrientes medidas: ${ruta.radar_atribucion.replace(/^corrientes medidas por /, "")}`.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`));
  if (tierra) L.geoJSON(tierra, { style: { color: "#9C8F74", weight: 0.8, fillColor: "#E9E1CE", fillOpacity: 1 }, interactive: false }).addTo(mapa);
  const g = ruta.geojson;
  const lineas = L.geoJSON({ type: "FeatureCollection", features: g.features.filter((f) => f.properties.tipo === "tramo") }, {
    style: (f) => ({ color: f.properties.color || COLOR_SEGURIDAD[f.properties.seguridad], weight: f.properties.sentido === "vuelta" ? 3 : 5, opacity: 0.95, dashArray: f.properties.sentido === "vuelta" ? "6 6" : null }),
    onEachFeature: (f, capa) => capa.bindTooltip(`${f.properties.sentido === "vuelta" ? "Vuelta" : "Ida"} ${f.properties.sale}→${f.properties.llega}: ${f.properties.de} → ${f.properties.a}${f.properties.avisos?.length ? ` · ${f.properties.avisos.join("; ")}` : ""}`, { sticky: true }),
  }).addTo(mapa);
  const caja = lineas.getBounds();
  if (zonas?.length) {
    const cerca = zonas.filter((z) => { try { return L.geoJSON(z).getBounds().pad(0.2).intersects(caja); } catch { return false; } });
    L.geoJSON({ type: "FeatureCollection", features: cerca }, { style: { color: "#D0021B", weight: 1, fillColor: "#D0021B", fillOpacity: 0.15 } })
      .bindTooltip((c) => `🚫 ${c.feature.properties.nombre}`).addTo(mapa);
  }
  const punto = (f, html, clase, z = 0) => L.marker([f.geometry.coordinates[1], f.geometry.coordinates[0]], { icon: L.divIcon({ className: `pl-icono ${clase}`, html, iconSize: [26, 26], iconAnchor: [13, 13] }), zIndexOffset: z });
  const ficha = (p) => {
    const d = el("div", { class: "pl-ficha" },
      el("strong", { text: `${p.numero ? `${p.numero}. ` : ""}${p.nombre}` }),
      p.que ? el("div", { text: p.que }) : null,
      p.especie ? el("div", { text: `${p.emoji || ""} ${p.especie} · ${p.tecnica || "técnica sin dato"}` }) : null,
      p.desde ? el("div", { text: `${p.fecha ? tituloDia(p.fecha) : ""} de ${p.desde} a ${p.hasta} · nota ${p.nota}` }) : null,
      p.confianza ? el("div", { text: /^comprobado/.test(p.confianza) ? `Comprobado (${p.confianza})` : `Potencial · ${p.confianza}` }) : null,
      p.motivo ? el("div", { text: `Excluido: ${p.motivo}` }) : null);
    return d;
  };
  for (const f of g.features) {
    const p = f.properties;
    let m = null;
    if (p.tipo === "candidato") m = punto(f, "·", "pl-candidato", -100);
    else if (p.tipo === "plan_b") m = punto(f, "B", "pl-planb", 0);
    else if (p.tipo === "excluido") m = punto(f, "🚫", "pl-excluido", 0);
    else if (p.tipo === "refugio") m = punto(f, "⚓", "pl-refugio", 50);
    else if (p.tipo === "parada") m = punto(f, `<span>${p.numero}</span><small>${p.emoji || "🎣"}</small>`, `pl-parada pl-${p.sentido}`, 200);
    if (m) m.bindPopup(() => ficha(p)).addTo(mapa);
  }
  mapa.fitBounds(caja.pad(0.06));
  return mapa;
}

export function pintarRuta(ruta, cont, comunes = null) {
  cont.replaceChildren();
  const avisosNo = [...(ruta.ida?.tramos || []), ...(ruta.vuelta?.tramos || [])].filter((t) => t.seguridad === "no");
  cont.append(
    el("div", { class: "pl-resumen" }, ...ruta.resumen.map((x) => el("p", { text: x }))),
    el("p", { class: `pl-aviso ${avisosNo.length ? "pl-no" : ""}`, text: avisosNo.length ? `⛔ ${avisosNo.length} tramo${avisosNo.length === 1 ? "" : "s"} no recomendable${avisosNo.length === 1 ? "" : "s"}: mira la lista.` : "✅ Ningún tramo marcado como no recomendable con la previsión de hoy." }),
    ruta.sin_rachas ? el("p", { class: "pl-meta", text: "❔ Rachas sin dato en la previsión que da hoy el servidor." }) : null,
    el("p", { class: "pl-meta", text: NO_SUSTITUYE }),
    el("div", { id: "plMapa", class: "pl-mapa", role: "region", "aria-label": "Mapa de la ruta" }),
    el("p", { class: "pl-meta pl-leyenda" }, el("span", { style: `color:${COLOR_SEGURIDAD.ok}`, text: "━ bien" }), " ", el("span", { style: `color:${COLOR_SEGURIDAD.ojo}`, text: "━ con precaución" }), " ", el("span", { style: `color:${COLOR_SEGURIDAD.no}`, text: "━ no recomendable" }), " · vuelta en discontinua · 1, 2, 3… paradas · B plan B · ⚓ refugio · rojo suave: zona sin pesca"));
  const bloque = (titulo, p, paradas, nota) => {
    if (!p) return;
    cont.append(el("h3", { class: "pl-grupo", text: titulo }), nota ? el("p", { class: "pl-meta", text: nota }) : null,
      el("p", { class: "resumen", text: `Salida de ${p.pasos[0].nombre} a las ${p.salida.slice(11, 16)}, llegada a ${p.pasos[p.pasos.length - 1].nombre} hacia las ${p.llegada.slice(11, 16)} (entre ${p.llegada_rango[0]} y ${p.llegada_rango[1]}), ${String(p.mn).replace(".", ",")} mn.` }),
      tramosLista(p));
    paradas.forEach((r, k) => cont.append(tarjeta(r, `${k + 1}. Al pasar por ${r.paso} (${r.hora_paso}):`)));
  };
  bloque(`${tituloDia(ruta.ida.salida.slice(0, 10))} — ida`, ruta.ida, ruta.paradas_ida, ruta.nota_ida);
  if (ruta.plan_destino?.resultados?.length) {
    cont.append(el("h3", { class: "pl-grupo", text: `En ${ruta.destino.nombre} después de llegar` }));
    for (const r of ruta.plan_destino.resultados.slice(0, 4)) cont.append(tarjeta(r));
  }
  if (ruta.vuelta) bloque(`${tituloDia(ruta.vuelta.salida.slice(0, 10))} — vuelta`, ruta.vuelta, ruta.paradas_vuelta, ruta.nota_vuelta);
  const planB = [...(ruta.plan_b?.ida || []), ...(ruta.plan_b?.vuelta || [])];
  if (planB.length) cont.append(el("h3", { class: "pl-grupo", text: "Plan B con mal tiempo" }), el("ul", { class: "pl-lista" }, ...planB.map((c) => el("li", { text: `${c.nombre}: ${c.que}${c.mejor ? ` · lo mejor: ${c.mejor.especie.nombre.toLowerCase()} de ${c.mejor.desde} a ${c.mejor.hasta} (nota ${c.mejor.nota})` : ""}` }))));
  if (ruta.comentarios?.length) cont.append(el("h3", { class: "pl-grupo", text: "Lo que se comenta (sin comprobar)" }), el("ul", { class: "pl-lista" }, ...ruta.comentarios.map((c) => el("li", { text: c.falta ? c.texto : `${c.nombre}: ${c.donde}. ${c.tecnica ? `Técnica: ${c.tecnica}. ` : ""}${c.dias.map((d) => `${tituloDia(d.fecha)}: ${d.mejor ? `${d.mejor.punto.nombre} de ${d.mejor.desde} a ${d.mejor.hasta}, nota ${d.mejor.nota}` : "sin cálculo"}`).join(" · ")}. Normativa: ${c.normativa.join("; ")}.` }))));
  const notas = [ruta.flota?.texto, ...(ruta.limites || []).map((x) => `Límite de los datos: ${x}.`)].filter(Boolean);
  for (const n of notas) cont.append(el("p", { class: "pl-meta", text: n }));
  pintarMapa(ruta, $("plMapa"), { tierra: comunes?.tierra || null, zonas: comunes?.zonas || [] });
}

// Monta el formulario. supabase: el cliente del admin (para «Para mí»: las
// salidas y capturas propias, por RLS, y la matriz con admin_matriz_momentos()).
export async function montarPlanificador({ supabase = null } = {}) {
  const io = ioNavegador();
  const estado = $("plEstado"), cont = $("plResultado");
  let comunes = null;
  const cargar = async () => (comunes ||= await D.cargarComunes(io));
  // Selectores: spots (de /prevision) y puertos.
  try {
    const c = await cargar();
    const spots = [...c.prevision.spots].filter((s) => !s.error).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
    $("plSpot").replaceChildren(...spots.map((s) => el("option", { value: s.slug, text: s.nombre })));
    $("plSpot").value = spots.some((s) => s.slug === "getaria") ? "getaria" : spots[0]?.slug;
    const sitios = [...c.puertos.map((p) => ({ id: p.id, nombre: `⚓ ${p.nombre}` })), ...spots.map((s) => ({ id: s.slug, nombre: s.nombre }))];
    for (const id of ["plOrigen", "plDestino"]) $(id).replaceChildren(...sitios.map((s) => el("option", { value: s.id, text: s.nombre })));
    $("plOrigen").value = sitios.some((s) => s.id === "armintza") ? "armintza" : sitios[0]?.id;
    $("plDestino").value = sitios.some((s) => s.id === "getaria") ? "getaria" : sitios[1]?.id;
    const esp = c.datos.especies.filter((e) => !e.pais || e.pais === "es").sort((a, b) => a.nombres.es.localeCompare(b.nombres.es, "es"));
    $("plEspecie").replaceChildren(el("option", { value: "", text: "Todas" }), ...esp.map((e) => el("option", { value: e.id, text: e.nombres.es })));
    estado.textContent = "Elige lugar o ruta y pulsa Calcular.";
  } catch (e) {
    estado.textContent = `No se han podido cargar los datos: ${e.message}`;
  }
  const modo = () => (document.querySelector('input[name="plModo"]:checked')?.value || "ruta");
  const ponerModo = () => { $("plLugar").hidden = modo() !== "lugar"; $("plRuta").hidden = modo() !== "ruta"; };
  for (const r of document.querySelectorAll('input[name="plModo"]')) r.addEventListener("change", ponerModo);
  ponerModo();
  const matrizDe = async () => {
    if (!supabase) return [];
    try { const { data, error } = await supabase.rpc("admin_matriz_momentos"); return error || !Array.isArray(data) ? [] : data; } catch { return []; }
  };
  const perfilPropio = async (datos) => {
    if (!supabase || !$("plParaMi").checked) return null;
    try {
      const { data: salidas } = await supabase.from("salidas_pesca").select("id,tipo_salida,especies_objetivo,tecnicas_objetivo");
      const ids = (salidas || []).map((s) => s.id);
      const { data: capturas } = ids.length ? await supabase.from("capturas").select("especie,tecnica").in("salida_id", ids) : { data: [] };
      return perfilUsuario({ salidas: salidas || [], capturas: capturas || [], datos });
    } catch { return null; }
  };
  $("plCalcular").addEventListener("click", async () => {
    const boton = $("plCalcular");
    boton.disabled = true;
    estado.textContent = "Calculando con la previsión de la app… (puede tardar 20-40 s)";
    try {
      const c = await cargar();
      const [matriz, perfil] = await Promise.all([matrizDe(), perfilPropio(c.datos)]);
      const especies = $("plEspecie").value ? [$("plEspecie").value] : null;
      if (modo() === "lugar") {
        const modalidades = [...document.querySelectorAll('input[name="plModalidad"]:checked')].map((x) => x.value);
        const res = await D.planificarLugar({ comunes: c, spot: $("plSpot").value, radioKm: Number($("plRadio").value) || 25, desde: $("plDesde").value, hasta: $("plHasta").value, modalidades, especies, perfil, matriz }, io);
        pintarLugar(res, cont);
      } else {
        const conHora = (f, h) => (f ? (h ? `${f}T${h}` : f) : null);
        const ruta = await D.planificarRuta({
          comunes: c, origen: $("plOrigen").value, destino: $("plDestino").value,
          ida: conHora($("plIda").value, $("plIdaHora").value), vuelta: conHora($("plVuelta").value, $("plVueltaHora").value),
          velocidad: Number($("plVelocidad").value) || 11, horasParada: $("plParada").value ? Number($("plParada").value) : null,
          especies, perfil, matriz, comentadas: $("plComentadas").value.split(",").map((s) => s.trim()).filter(Boolean),
        }, io);
        pintarRuta(ruta, cont, c);
      }
      estado.textContent = "Listo.";
    } catch (e) {
      estado.textContent = `No se ha podido calcular: ${e.message}`;
    } finally { boton.disabled = false; }
  });
  $("plAbrirJson").addEventListener("change", async (ev) => {
    const f = ev.target.files?.[0];
    if (!f) return;
    try {
      const res = JSON.parse(await f.text());
      const c = await cargar().catch(() => null);
      if (res.tipo === "ruta") pintarRuta(res, cont, c); else pintarLugar(res, cont);
      estado.textContent = `Resultado del CLI abierto (${f.name}).`;
    } catch (e) { estado.textContent = `Ese fichero no es un resultado del planificador: ${e.message}`; }
  });
}

// ---------------------------------------------------------------------------
// «🎯 Aciertos del índice» (2026-12-04, fase 2): % por especie y modalidad y
// aciertos recientes, de admin_aciertos_indice() (es_admin() en Postgres;
// tabla privada predicciones_guardadas). Nada se publica solo: la lista es
// material para preparar a mano un reel «Acertamos» (scripts/marketing/aciertos/).
// ---------------------------------------------------------------------------
const MOD = { costa: "costa", embarcacion: "barco", submarina: "submarina" };
export function filasAciertos(porEspecie, nombres = {}) {
  return (porEspecie || []).map((x) => {
    const n = (x.aciertos || 0) + (x.fallos || 0);
    return { especie: nombres[x.especie] || x.especie, modalidad: MOD[x.modalidad] || x.modalidad, aciertos: x.aciertos || 0, fallos: x.fallos || 0, pct: n ? Math.round((100 * x.aciertos) / n) : null, n };
  }).sort((a, b) => b.n - a.n || a.especie.localeCompare(b.especie, "es"));
}
export async function montarAciertos({ supabase }) {
  const estado = $("aciertosEstado"), cuerpo = $("filasAciertos"), lista = $("listaAciertos");
  let res;
  try {
    const { data, error } = await supabase.rpc("admin_aciertos_indice", { p_dias: 90 });
    if (error) throw error;
    res = data;
  } catch (e) {
    estado.textContent = /admin_aciertos_indice|does not exist|PGRST202/.test(e?.message || e?.code || "")
      ? "Todavía no hay datos: falta aplicar la migración 20261205100000 (predicciones del índice)."
      : "No se han podido leer los aciertos.";
    return;
  }
  const especies = await fetch("/assets/datos/especies.json").then((r) => r.json()).catch(() => null);
  const nombres = Object.fromEntries((especies?.especies || []).map((e) => [e.id, e.nombres?.es || e.id]));
  const t = res?.totales || {};
  estado.textContent = `Desde el ${res?.desde || "?"}: ${t.predicciones || 0} predicciones guardadas, ${t.verificadas || 0} verificadas (${t.sin_dato || 0} sin dato: nadie fue). Acierto = captura dentro de una ventana buena; fallo = captura fuera, o se buscaba esa especie en una ventana buena y no salió.`;
  const filas = filasAciertos(res?.por_especie, nombres);
  cuerpo.replaceChildren(...(filas.length ? filas.map((f) => el("tr", {}, el("td", { text: f.especie }), el("td", { text: f.modalidad }), el("td", { text: f.pct === null ? "—" : `${f.pct} %` }), el("td", { text: `${f.aciertos} de ${f.n}` })))
    : [el("tr", {}, el("td", { colspan: "4", text: "Aún no hay capturas ni intentos cruzados con una predicción." }))]));
  lista.replaceChildren(...(res?.recientes || []).slice(0, 30).map((x) => {
    const v = (x.ventanas || []).map((w) => `${w.desde}-${w.hasta}`).join(", ") || "sin ventana";
    const ev = (x.resultado?.eventos || []).filter((e) => e.dentro && e.tipo !== "intento");
    return el("li", { text: `${x.fecha} · ${x.spot} · ${nombres[x.especie] || x.especie} (${MOD[x.modalidad] || x.modalidad}): ventana ${v}, nota ${x.nota_max ?? "—"}; ${ev.map((e) => `${e.cantidad} a las ${e.hora}`).join(", ")}` });
  }));
}
