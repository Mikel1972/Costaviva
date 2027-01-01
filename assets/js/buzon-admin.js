// assets/js/buzon-admin.js — «💬 Ideas y mejoras» en admin.html (2026-12-06).
// Lista lo que mandan los usuarios desde la ventana de assets/js/buzon.js con
// filtros por tipo y estado; el admin cambia el estado y escribe una nota
// interna. Todo por RPC con es_admin() en Postgres (admin_sugerencias,
// admin_marcar_sugerencia; migración 20261206120000_sugerencias.sql). El
// email solo llega si la persona marcó «Podéis responderme». Sin innerHTML
// con datos de usuarios: todo con textContent. Solo en español (admin).

import { esEspecieNueva } from "./especie-nueva-logica.js";

export const TIPO = { mejora: "🔧 Algo no va bien", otra: "💬 Algo más (ideas, propuestas…)", idea: "💡 Idea" };
// «¿Falta tu especie?» (2026-12-24): tipo 'otra' con el texto «🐟 Especie nueva: …».
export const TIPO_ESPECIE = "🐟 Especie para añadir";
export const etiquetaTipo = (s) => (esEspecieNueva(s) ? TIPO_ESPECIE : TIPO[s?.tipo] || s?.tipo || "");
export const ESTADO = { nueva: "Nueva", vista: "Vista", hecha: "Hecha", descartada: "Descartada" };
const DISPOSITIVO = { movil: "📱 Móvil", tableta: "📱 Tableta", ordenador: "💻 Ordenador" };

// Recuento para la cabecera: «N (X algo no va bien, Y otras)».
export function recuento(lista = []) {
  const mejoras = lista.filter((s) => s.tipo === "mejora").length;
  const especies = lista.filter(esEspecieNueva).length;
  const otras = lista.length - mejoras - especies;
  return `${lista.length} (${mejoras} «algo no va bien», ${especies ? `${especies} ${especies === 1 ? "especie" : "especies"} para añadir, ` : ""}${otras} ${otras === 1 ? "otra" : "otras"})`;
}

// Hora de Madrid a propósito: el admin (Mikel) está en España.
export function fechaCorta(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("es-ES", { timeZone: "Europe/Madrid", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function el(tag, props = {}, ...hijos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "text") n.textContent = v;
    else if (k === "class") n.className = v;
    else if (v !== undefined && v !== null && v !== false) n.setAttribute(k, v === true ? "" : v);
  }
  for (const h of hijos) if (h) n.append(h);
  return n;
}

export async function montarBuzonAdmin({ supabase }) {
  const $ = (id) => document.getElementById(id);
  const estado = $("buzonEstado"), lista = $("buzonLista"), fTipo = $("buzonFiltroTipo"), fEstado = $("buzonFiltroEstado");
  if (!estado || !lista) return;

  async function cargar() {
    estado.textContent = "Cargando…";
    const { data, error } = await supabase.rpc("admin_sugerencias", {
      p_estado: fEstado.value || null, p_tipo: fTipo.value || null, p_limite: 300,
    });
    if (error) {
      estado.textContent = /admin_sugerencias|does not exist|PGRST202|PGRST205/.test(`${error.message} ${error.code}`)
        ? "Todavía no disponible: falta aplicar la migración 20261206120000_sugerencias.sql."
        : "No se han podido leer los mensajes.";
      lista.replaceChildren();
      return;
    }
    const filas = Array.isArray(data) ? data : [];
    estado.textContent = filas.length ? `Mensajes: ${recuento(filas)}.` : "No hay mensajes con estos filtros.";
    lista.replaceChildren(...filas.map(tarjeta));
  }

  function tarjeta(s) {
    const sel = el("select", { "aria-label": "Estado" }, ...Object.entries(ESTADO).map(([k, v]) => el("option", { value: k, text: v, selected: k === s.estado })));
    const nota = el("textarea", { rows: "2", maxlength: "2000", placeholder: "Nota interna (solo la ves tú)", "aria-label": "Nota interna" });
    nota.value = s.nota_admin || "";
    const msg = el("span", { class: "buzon-admin-msg", role: "status" });
    const guardar = el("button", { type: "button", text: "Guardar" });
    guardar.addEventListener("click", async () => {
      guardar.disabled = true;
      const { error } = await supabase.rpc("admin_marcar_sugerencia", { p_id: s.id, p_estado: sel.value, p_nota: nota.value });
      guardar.disabled = false;
      msg.textContent = error ? `Error: ${error.message}` : "Guardado.";
      if (!error) { s.estado = sel.value; tarjetaEl.dataset.estado = sel.value; }
    });
    const rapido = (valor, texto) => {
      const b = el("button", { type: "button", text: texto });
      b.addEventListener("click", () => { sel.value = valor; guardar.click(); });
      return b;
    };
    const datos = [
      fechaCorta(s.creado_en),
      s.pagina || "",
      DISPOSITIVO[s.dispositivo] || s.dispositivo || "",
      s.navegador || "",
      s.idioma ? s.idioma.toUpperCase() : "",
      s.version_app ? `v${s.version_app}` : "",
    ].filter(Boolean).join(" · ");
    const responder = s.responder
      ? (s.email ? el("a", { href: `mailto:${s.email}`, text: `✉️ Responder a ${s.email}` }) : el("span", { text: "✉️ Se puede responder" }))
      : el("span", { text: "No quiere respuesta" });
    const tarjetaEl = el("li", { class: "buzon-admin-item", "data-estado": s.estado },
      el("div", { class: "buzon-admin-cab" }, el("strong", { text: etiquetaTipo(s) }), el("span", { class: "fecha", text: datos })),
      el("p", { class: "buzon-admin-texto", text: s.texto }),
      el("div", { class: "buzon-admin-resp" }, responder),
      el("div", { class: "fila-botones" }, sel, rapido("vista", "👁 Vista"), rapido("hecha", "✅ Hecha"), rapido("descartada", "🗑 Descartar")),
      nota,
      el("div", { class: "fila-botones" }, guardar, msg),
    );
    return tarjetaEl;
  }

  fTipo.addEventListener("change", cargar);
  fEstado.addEventListener("change", cargar);
  await cargar();
}
