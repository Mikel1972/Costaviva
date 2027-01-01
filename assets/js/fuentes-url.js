// assets/js/fuentes-url.js
// Base de los ficheros públicos del bucket "fuentes-gratuitas" (2026-12-14,
// egress de Supabase por encima del plan gratis). En el navegador se piden a
// /fg/ de la propia web (functions/fg/[[ruta]].js: Cache API de Cloudflare
// con revalidación por ETag, sin egress de Supabase). Fuera del navegador
// (robots y tests en Node) se lee el bucket como siempre.
// Único sitio del código del navegador con la URL del bucket:
// test/egress-supabase.test.js falla si aparece en otro.
const BUCKET_SUPABASE = "https://imncbmizxkorotpeisic.supabase.co/storage/v1/object/public/fuentes-gratuitas/";

export function baseFuentes(loc = typeof location !== "undefined" ? location : null) {
  return loc && /^https?:$/.test(loc.protocol || "") && loc.origin ? `${loc.origin}/fg/` : BUCKET_SUPABASE;
}

// Termina en "/".
export const URL_FG = baseFuentes();
