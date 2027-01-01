// functions/_lib/sugerencias.js
// «💬 Ideas y mejoras» en el email del informe diario (2026-12-06, Mikel).
// Una línea con lo que llegó en las últimas 24 h y el texto recortado de los
// «🔧 Algo no va bien». Como «Errores en el navegador» y el embudo, va SOLO
// en el email (functions/informe-diario-email.js), nunca en el Issue ni en
// el repo: es público y los mensajes son de personas. Sin IA.
// Lee public.sugerencias con la service_role (migración
// 20261206120000_sugerencias.sql); sin ella, la línea lo dice.

import { SUPABASE_URL } from "../../assets/js/supabase-publica.js";
import { fetchConTiempo, TIEMPO } from "./fetch-con-tiempo.js";
import { esEspecieNueva, nombreDeTexto } from "../../assets/js/especie-nueva-logica.js";

export const TITULO = "Ideas y mejoras nuevas";
const MAX_LISTA = 10;
const MAX_CARACTERES = 160;

export async function resumenSugerencias(env, {
  fetchImpl = (url, opts) => fetchConTiempo(url, opts, TIEMPO.usuario),
  ahora = Date.now(),
} = {}) {
  const SVC = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!SVC) return { estado: "sin_clave" };
  const desde = new Date(ahora - 24 * 3600e3).toISOString();
  const url = `${SUPABASE_URL}/rest/v1/sugerencias?select=tipo,texto,pagina,creado_en&creado_en=gte.${encodeURIComponent(desde)}&order=creado_en.asc&limit=500`;
  try {
    const r = await fetchImpl(url, { headers: { apikey: SVC, Authorization: `Bearer ${SVC}` } });
    if (!r.ok) {
      const texto = await r.text().catch(() => "");
      return { estado: r.status === 404 || /PGRST205|42P01/.test(texto) ? "sin_tabla" : "fallo" };
    }
    const filas = await r.json();
    if (!Array.isArray(filas)) return { estado: "fallo" };
    return { estado: "ok", filas };
  } catch (e) {
    console.error("[sugerencias] no se pudieron leer:", e?.message || e);
    return { estado: "fallo" };
  }
}

// Recorta en una línea: sin saltos, sin «|» (rompería la tabla del HTML).
export function recortar(texto, max = MAX_CARACTERES) {
  const t = String(texto ?? "").replace(/\s+/g, " ").replace(/\|/g, "/").trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

const MOTIVO = {
  sin_clave: "falta SUPABASE_SERVICE_ROLE_KEY en Cloudflare",
  sin_tabla: "falta aplicar la migración 20261206120000_sugerencias.sql",
  fallo: "no se pudo leer",
};

export function seccionSugerencias(r) {
  if (r?.estado !== "ok") return `- ${TITULO}: sin datos (${MOTIVO[r?.estado] || MOTIVO.fallo}).`;
  const filas = r.filas || [];
  const mejoras = filas.filter((f) => f.tipo === "mejora");
  // «¿Falta tu especie?» (2026-12-24): filas 'otra' con «🐟 Especie nueva: …».
  const especies = filas.filter(esEspecieNueva);
  const otras = filas.length - mejoras.length - especies.length;
  const trozoEspecies = especies.length ? `${especies.length} ${especies.length === 1 ? "especie" : "especies"} para añadir, ` : "";
  const lineas = [`- ${TITULO}: ${filas.length} (${mejoras.length} «algo no va bien», ${trozoEspecies}${otras} ${otras === 1 ? "otra" : "otras"}). Últimas 24 h; se leen y se marcan en admin → «💬 Ideas y mejoras».`];
  for (const f of mejoras.slice(0, MAX_LISTA)) {
    lineas.push(`  - 🔧 ${recortar(f.texto)}${f.pagina ? ` (${recortar(f.pagina, 40)})` : ""}`);
  }
  if (mejoras.length > MAX_LISTA) lineas.push(`  - … y ${mejoras.length - MAX_LISTA} más en el panel.`);
  if (especies.length) lineas.push(`  - 🐟 Especies para añadir: ${especies.slice(0, MAX_LISTA).map((f) => recortar(nombreDeTexto(f.texto), 60)).join(", ")}${especies.length > MAX_LISTA ? "…" : ""}`);
  return lineas.join("\n");
}
