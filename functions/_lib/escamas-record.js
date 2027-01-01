// functions/_lib/escamas-record.js
// Récord por especie de «Escamas» (2026-12-24, ampliación aprobada por Mikel;
// CLAUDE.md «Escamas»). La verificación la hace la IA que ya existe
// (/identificar-captura, Claude Haiku 5.5 con esfuerzo low, mismos topes por
// usuario y mismo registro en uso_claude): es IA en tiempo real lanzada por la
// persona al pulsar «Competir por el récord», no un robot. Aquí: el prompt,
// la petición, la lectura de la respuesta y lo que se guarda. El veredicto lo
// da veredictoRecord() de assets/js/escamas-logica.js (sin IA, con tolerancias
// fijas), así que la IA solo LEE la foto (cinta, báscula) y nunca decide.
//
// Las fotos se descargan del bucket privado comunidad-fotos con service_role:
// la de la medida es la de la publicación (la que ve la Comunidad) y la de la
// báscula está en la carpeta del usuario y NO se muestra nunca (solo se usa
// para verificar y la ve Mikel en la página de «Conceder»).

import { SUPABASE_URL } from "../../assets/js/supabase-publica.js";
import { fetchConTiempo, TIEMPO } from "./fetch-con-tiempo.js";
import { UUID_RE } from "../../assets/js/comunidad-logica.js";
import { paramsEspecie, veredictoRecord, paisDeZona } from "../../assets/js/escamas-logica.js";

export const PROMPT_RECORD = `Eres el verificador de un concurso de pesca recreativa. Te doy UNA o DOS fotos:
1. Un pez con una cinta métrica, regla o tabla de medir extendida a su lado.
2. (Si la hay) la báscula o pesador con ese pez colgado y el número visible.

No adivines nunca. Lee solo lo que se ve claro.
- "especie": nombre común en español del pez de la foto 1, o "" si no estás seguro.
- "cientifico": su nombre científico, o "".
- "referencia_visible": true solo si en la foto 1 hay una cinta, regla o tabla de medir con números legibles extendida a lo largo del pez.
- "largo_estimado_cm": la longitud total (de la punta de la boca al final de la cola) que se LEE en esa referencia, en cm; null si referencia_visible es false.
- "lectura_bascula_kg": el número que marca la báscula de la foto 2, pasado a kg (si marca gramos o libras, conviértelo); null si no hay foto 2 o no se lee.
- "cara_visible": true si en la foto 1 se ve la cara de alguna persona.
- "motivo": una frase corta con lo que has visto (por ejemplo "cinta legible, cola en 63 cm").

Responde ÚNICAMENTE con el JSON, sin texto antes ni después:
{"especie": "...", "cientifico": "...", "referencia_visible": true, "largo_estimado_cm": 0, "lectura_bascula_kg": null, "cara_visible": false, "motivo": "..."}`;

// imagenes: [{ data (base64), mime }]. Mismo modelo y ajustes que la identificación.
export function cuerpoPeticionRecord({ imagenes, modelo, ajustes }) {
  const cuerpo = {
    model: modelo,
    max_tokens: ajustes.maxTokens,
    messages: [{
      role: "user",
      content: [
        ...imagenes.map((i) => ({ type: "image", source: { type: "base64", media_type: i.mime || "image/jpeg", data: i.data } })),
        { type: "text", text: PROMPT_RECORD },
      ],
    }],
  };
  if (ajustes.esfuerzo) cuerpo.output_config = { effort: ajustes.esfuerzo };
  return cuerpo;
}

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() && Number.isFinite(Number(v.replace(",", "."))) ? Number(v.replace(",", ".")) : null);

// Misma lectura que interpretarRespuesta de identificar-captura (stop_reason
// primero, solo bloques "text").
export function interpretarRecord(datos) {
  if (datos?.stop_reason === "max_tokens") return { codigo: "respuesta_cortada" };
  if (datos?.stop_reason === "refusal") return { codigo: "rechazada" };
  const texto = (datos?.content || []).filter((b) => b?.type === "text" && typeof b.text === "string").map((b) => b.text).join("\n");
  const m = texto.match(/\{[\s\S]*\}/);
  let r;
  try { r = m ? JSON.parse(m[0]) : null; } catch { return { codigo: "respuesta_invalida" }; }
  if (!r) return { codigo: "respuesta_invalida" };
  return {
    resultado: {
      especie: typeof r.especie === "string" ? r.especie.trim().slice(0, 80) : "",
      cientifico: typeof r.cientifico === "string" ? r.cientifico.trim().slice(0, 80) : "",
      referencia_visible: r.referencia_visible === true,
      largo_estimado_cm: num(r.largo_estimado_cm),
      lectura_bascula_kg: num(r.lectura_bascula_kg),
      cara_visible: r.cara_visible === true,
      motivo: typeof r.motivo === "string" ? r.motivo.trim().slice(0, 200) : "",
    },
  };
}

// Lo que manda la app. → { ok, datos } | { ok: false, error }.
export function validarPeticionRecord(c = {}, userId) {
  if (!UUID_RE.test(String(c.publicacion_id || ""))) return { ok: false, error: "publicacion" };
  const largo = Number(c.largo_cm);
  if (!(largo > 0 && largo < 400)) return { ok: false, error: "largo" };
  const peso = c.peso_kg == null || c.peso_kg === "" ? null : Number(c.peso_kg);
  if (peso != null && !(peso > 0 && peso < 1000)) return { ok: false, error: "peso" };
  const bascula = c.foto_bascula == null || c.foto_bascula === "" ? null : String(c.foto_bascula);
  if (bascula && !new RegExp(`^${userId}/[A-Za-z0-9._-]{1,120}\\.jpg$`).test(bascula)) return { ok: false, error: "foto_bascula" };
  return { ok: true, datos: { publicacion_id: c.publicacion_id, largo_cm: Math.round(largo * 10) / 10, peso_kg: peso, foto_bascula: bascula } };
}

// Base64 de una foto del bucket (≤ 2 MB por el límite del bucket).
export async function fotoBase64(env, ruta, fetchImpl = fetchConTiempo) {
  const r = await fetchImpl(`${SUPABASE_URL}/storage/v1/object/comunidad-fotos/${ruta.split("/").map(encodeURIComponent).join("/")}`, {
    headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` },
  }, TIEMPO.usuario);
  if (!r.ok) throw new Error(`foto HTTP ${r.status}`);
  const bytes = new Uint8Array(await r.arrayBuffer());
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

// Antes de llamar a la IA: la publicación es suya, es una captura, juega en
// Escamas, y hay báscula si hace falta. → { ok, contexto } | { ok: false, status, error }.
export async function prepararRecord({ db, userId, datos, especiesDatos, pesoLongitud }) {
  const [part, pubs, verifs] = await Promise.all([
    db(`/rest/v1/escamas_participantes?user_id=eq.${userId}&select=user_id`),
    db(`/rest/v1/comunidad_publicaciones?id=eq.${datos.publicacion_id}&user_id=eq.${userId}&tipo=eq.captura&select=id,user_id,especie_id,zona,foto_path,estado,captura:capturas(devuelta)`),
    db(`/rest/v1/escamas_verificacion?publicacion_id=eq.${datos.publicacion_id}&select=verificada`),
  ]);
  if (!part?.[0]) return { ok: false, status: 409, error: "sin_bases" };
  const pub = pubs?.[0];
  if (!pub || pub.estado === "rechazada") return { ok: false, status: 404, error: "publicacion" };
  const especie = (especiesDatos?.especies || []).find((e) => e.id === pub.especie_id) || null;
  if (!especie) return { ok: false, status: 422, error: "especie" };
  const params = paramsEspecie(pesoLongitud, especie.id);
  const devuelta = pub.captura?.devuelta === true;
  if (params && !devuelta && !datos.foto_bascula) return { ok: false, status: 400, error: "falta_bascula" };
  if (params && !devuelta && !(datos.peso_kg > 0)) return { ok: false, status: 400, error: "peso" };
  return { ok: true, contexto: { pub, especie, params, devuelta, verificacion: verifs?.[0] || null } };
}

// Después de la IA: veredicto sin IA y fila de escamas_records.
export async function guardarRecord({ db, userId, datos, contexto, ia }) {
  const { pub, especie, params, devuelta, verificacion } = contexto;
  const v = veredictoRecord({ declarado: { largo_cm: datos.largo_cm, peso_kg: datos.peso_kg, devuelta }, ia, especie, params, verificacion });
  const fila = {
    publicacion_id: pub.id, user_id: userId, especie_id: especie.id, pais: paisDeZona(pub.zona),
    largo_cm: datos.largo_cm, peso_kg: v.peso_kg, peso_calculado: v.peso_calculado, devuelta, por: v.por,
    ok: v.ok, motivos: v.motivos, ia, foto_bascula_path: devuelta || !params ? null : datos.foto_bascula,
  };
  await db("/rest/v1/escamas_records?on_conflict=publicacion_id", { method: "POST", body: fila, prefer: "resolution=merge-duplicates,return=minimal" });
  return v;
}
