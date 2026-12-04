// scripts/marketing/medir-metricas-instagram.mjs
// Corrido a diario por .github/workflows/metricas-instagram.yml. Pedido
// explícito del usuario (2026-09-19): llevar cuenta de impacto/
// impresiones de cada post publicado por el robot de marketing, para ir
// afinando qué contenido funciona mejor -- mismo criterio que el resto de
// calibraciones del repo (nunca inventar un número, y si la API no lo da,
// se guarda null en vez de estimarlo).
//
// Lee scripts/marketing/posts-publicados.jsonl (lo escribe
// publicar-post-instagram.yml al publicar de verdad), mide con la API de
// Instagram los posts de 48h o más que aún no se hayan medido (las
// métricas de Instagram tardan en asentarse, medir demasiado pronto da
// números artificialmente bajos), y guarda el resultado real en
// CALIBRACION.jsonl -- el mismo fichero que ya usa el resto de
// calibraciones (oleaje, mareas, corrientes...), para tener todo el
// historial de "cuánto de fiable es cada cosa que hacemos" en un solo
// sitio.

import { readFileSync, writeFileSync, appendFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const RAIZ_REPO = join(__dirname, "..", "..");
const RUTA_POSTS = join(__dirname, "posts-publicados.jsonl");
const RUTA_CALIBRACION = join(RAIZ_REPO, "CALIBRACION.jsonl");

import { hashtagsDeTexto } from "./hashtags.mjs";
import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";
const PAGE_ACCESS_TOKEN = process.env.META_PAGE_ACCESS_TOKEN;
if (!PAGE_ACCESS_TOKEN) {
  console.error("Falta META_PAGE_ACCESS_TOKEN");
  process.exit(1);
}

const MARGEN_MINIMO_MS = 48 * 60 * 60 * 1000; // 48h -- a las métricas de Instagram les hace falta asentarse

function leerLineasJsonl(ruta) {
  if (!existsSync(ruta)) return [];
  return readFileSync(ruta, "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => JSON.parse(l));
}

// Detección de token de Meta caducado/inválido (añadido 2026-09-25).
// Caso real: el token se guardó el 2026-09-19 a las 17:47 UTC y caducó a
// las 19:00 UTC del mismo día — era un token de CORTA duración del Graph
// API Explorer (~1h), no uno de larga duración. El robot publicó un único
// post y desde entonces falló en silencio 6 días, porque el informe diario
// solo decía "Posts publicados (24h): 0", que parece normal.
//
// Un token caducado no es un fallo del repo ni de la tarea: es una
// credencial que hay que renovar. Se distingue con el código de error 190
// de Meta (subcódigo 463 = sesión expirada) para que el workflow avise con
// la causa escrita en vez de un rojo genérico. SALIDA_TOKEN_CADUCADO es el
// código de salida que los workflows reconocen.
const SALIDA_TOKEN_CADUCADO = 3;
function esTokenCaducado(datos) {
  const e = datos?.error;
  if (!e) return false;
  return e.code === 190 || e.type === "OAuthException";
}
function abortarPorTokenCaducado(datos) {
  const mensaje = datos?.error?.message || "sin detalle";
  console.error("TOKEN_META_CADUCADO");
  console.error(`El token de Meta (META_PAGE_ACCESS_TOKEN) no es válido: ${mensaje}`);
  console.error("Hay que regenerarlo y volver a guardarlo como secret. Ver CLAUDE.md, sección del token de Instagram.");
  process.exit(SALIDA_TOKEN_CADUCADO);
}

async function medirPost(postId) {
  // "reach" (alcance de cuentas distintas) está disponible para casi
  // cualquier versión de la API; "impressions" se pidió aparte porque
  // Meta lo ha ido deprecando/renombrando en distintas versiones -- si
  // falla, se guarda null en vez de romper la medición del resto.
  let alcance = null;
  let impresiones = null;
  try {
    const resp = await fetchConTiempo(
      `https://graph.facebook.com/v21.0/${postId}/insights?metric=reach&access_token=${PAGE_ACCESS_TOKEN}`
    , {}, TIEMPO.lote);
    const datos = await resp.json();
    if (resp.ok) alcance = datos.data?.find((m) => m.name === "reach")?.values?.[0]?.value ?? null;
    // Antes esto solo hacía console.warn y guardaba null: un token muerto
    // producía métricas vacías indistinguibles de "el post no tuvo alcance".
    else if (esTokenCaducado(datos)) abortarPorTokenCaducado(datos);
    else console.warn(`No se pudo leer "reach" de ${postId}: ${JSON.stringify(datos)}`);
  } catch (e) {
    console.warn(`Error pidiendo "reach" de ${postId}: ${e.message}`);
  }
  try {
    const resp = await fetchConTiempo(
      `https://graph.facebook.com/v21.0/${postId}/insights?metric=impressions&access_token=${PAGE_ACCESS_TOKEN}`
    , {}, TIEMPO.lote);
    const datos = await resp.json();
    if (resp.ok) impresiones = datos.data?.find((m) => m.name === "impressions")?.values?.[0]?.value ?? null;
  } catch (e) {
    console.warn(`"impressions" no disponible para ${postId} (esperado en algunas versiones de la API): ${e.message}`);
  }

  let likes = null, comentarios = null, guardados = null, hashtags = null, tipoMedia = null;
  try {
    const resp = await fetchConTiempo(
      `https://graph.facebook.com/v21.0/${postId}?fields=like_count,comments_count,caption,media_product_type&access_token=${PAGE_ACCESS_TOKEN}`
    , {}, TIEMPO.lote);
    const datos = await resp.json();
    if (resp.ok) {
      likes = datos.like_count ?? null;
      comentarios = datos.comments_count ?? null;
      // Hashtags de la pieza (2026-11-19, Mikel: "chequear qué pasa con esos
      // hashtags"): para comparar alcance y seguidores según los que lleve.
      hashtags = typeof datos.caption === "string" ? hashtagsDeTexto(datos.caption) : null;
      tipoMedia = datos.media_product_type ?? null;
    }
  } catch (e) {
    console.warn(`No se pudo leer like_count/comments_count de ${postId}: ${e.message}`);
  }
  try {
    const resp = await fetchConTiempo(
      `https://graph.facebook.com/v21.0/${postId}/insights?metric=saved&access_token=${PAGE_ACCESS_TOKEN}`
    , {}, TIEMPO.lote);
    const datos = await resp.json();
    if (resp.ok) guardados = datos.data?.find((m) => m.name === "saved")?.values?.[0]?.value ?? null;
  } catch (e) {
    console.warn(`"saved" no disponible para ${postId}: ${e.message}`);
  }

  // Reproducciones, compartidos y seguidores ganados (2026-11-19): en los
  // reels es lo que cuenta hoy ("impressions" ya no lo da Meta y sale null).
  // Cada una aparte: si una no existe para ese tipo de pieza, null y se sigue.
  const extra = {};
  for (const [metrica, campo] of [["views", "reproducciones"], ["shares", "compartidos"], ["follows", "seguidores_ganados"], ["profile_visits", "visitas_perfil"]]) {
    extra[campo] = null;
    try {
      const resp = await fetchConTiempo(`https://graph.facebook.com/v21.0/${postId}/insights?metric=${metrica}&access_token=${PAGE_ACCESS_TOKEN}`, {}, TIEMPO.lote);
      const datos = await resp.json();
      if (resp.ok) extra[campo] = datos.data?.find((m) => m.name === metrica)?.values?.[0]?.value ?? null;
    } catch (e) {
      console.warn(`"${metrica}" no disponible para ${postId}: ${e.message}`);
    }
  }

  return { alcance, impresiones, likes, comentarios, guardados, ...extra, hashtags, tipo_media: tipoMedia };
}

// Seguidores de la cuenta, una foto al día (2026-10-11, robot de palabras
// clave de comun: "seguidores nuevos" por semana junto a las métricas de la
// web). followers_count es un campo básico de la cuenta (instagram_basic).
// Si falla, se dice y se sigue: nunca se apunta un número que no sea real.
async function fotoSeguidores() {
  const igId = process.env.META_IG_BUSINESS_ACCOUNT_ID;
  if (!igId) { console.warn("Sin META_IG_BUSINESS_ACCOUNT_ID: no se apuntan seguidores."); return false; }
  const hoy = new Date().toISOString().slice(0, 10);
  if (leerLineasJsonl(RUTA_CALIBRACION).some((l) => l.tipo === "instagram_cuenta" && String(l.fecha).startsWith(hoy))) return false;
  try {
    const resp = await fetchConTiempo(`https://graph.facebook.com/v21.0/${igId}?fields=followers_count,media_count&access_token=${PAGE_ACCESS_TOKEN}`, {}, TIEMPO.lote);
    const datos = await resp.json();
    if (!resp.ok) {
      if (esTokenCaducado(datos)) abortarPorTokenCaducado(datos);
      console.warn(`No se pudieron leer los seguidores: ${datos?.error?.message || resp.status}`);
      return false;
    }
    if (datos.followers_count == null) return false;
    appendFileSync(RUTA_CALIBRACION, JSON.stringify({ fecha: new Date().toISOString(), tipo: "instagram_cuenta", seguidores: datos.followers_count, publicaciones: datos.media_count ?? null }) + "\n");
    console.log(`✓ Seguidores de Instagram: ${datos.followers_count}`);
    return true;
  } catch (e) {
    console.warn(`Error pidiendo los seguidores: ${e.message}`);
    return false;
  }
}

async function main() {
  await fotoSeguidores();
  const posts = leerLineasJsonl(RUTA_POSTS);
  if (!posts.length) {
    console.log("No hay posts_publicados.jsonl todavía, nada que medir.");
    return;
  }

  const ahora = Date.now();
  let algunoMedido = false;

  for (const post of posts) {
    if (post.medido) continue;
    const edadMs = ahora - new Date(post.fecha).getTime();
    if (edadMs < MARGEN_MINIMO_MS) {
      console.log(`⏳ ${post.postId} todavía no tiene 48h (publicado ${post.fecha}), se mide otro día`);
      continue;
    }

    console.log(`Midiendo ${post.postId}…`);
    const metricas = await medirPost(post.postId);
    const entrada = {
      fecha: new Date().toISOString(),
      tipo: "instagram_metricas",
      postId: post.postId,
      publicadoEn: post.fecha,
      issueNumber: post.issueNumber ?? null,
      campana: post.campana ?? null,
      // Variante del gancho (A/B del reel del acierto), para comparar las 48 h.
      ...(post.variante ? { variante: post.variante } : {}),
      ...metricas,
      nota: "medido 48h después de publicar, para que las métricas de Instagram ya estén asentadas",
    };
    appendFileSync(RUTA_CALIBRACION, JSON.stringify(entrada) + "\n");
    console.log(`✓ ${post.postId}: alcance=${metricas.alcance} impresiones=${metricas.impresiones} likes=${metricas.likes} comentarios=${metricas.comentarios} guardados=${metricas.guardados} reproducciones=${metricas.reproducciones} compartidos=${metricas.compartidos} seguidores=${metricas.seguidores_ganados}`);
    post.medido = true;
    algunoMedido = true;
  }

  if (algunoMedido) {
    writeFileSync(RUTA_POSTS, posts.map((p) => JSON.stringify(p)).join("\n") + "\n");
    console.log("✓ posts-publicados.jsonl actualizado");
  } else {
    console.log("Nada nuevo que medir hoy.");
  }
}

main().catch((e) => {
  console.error("Fallo midiendo métricas:", e);
  process.exit(1);
});
