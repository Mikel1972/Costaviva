// scripts/fuentes/cache-disco.mjs
// Copia en disco de las instantáneas del bucket para los robots (2026-12-14,
// egress de Supabase). prevision-precalculada.yml corre cada 30 min y cada
// pasada bajaba entero mar/spots.json (3,4 MB), mar/nz/spots.json (1,7 MB),
// atmosfera/todos.json, nz.json y los pasados: ~0,5 GB al día solo desde
// GitHub Actions. Con CV_CACHE_INSTANTANEAS=<carpeta> (y actions/cache que la
// guarda entre pasadas), leerConCache de functions/_lib/instantaneas.js
// guarda cada fichero con su ETag y SIEMPRE pregunta a Supabase con
// If-None-Match: si no cambió, 304 sin cuerpo. Datos igual de frescos que
// antes, sin volver a bajar lo mismo.
//
// Importar este módulo basta: lo instala si existe la variable.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, readdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";

const maxAge = (cc) => {
  const m = /(?:s-maxage|max-age)=(\d+)/.exec(cc || "");
  return m ? Number(m[1]) : 0;
};

// Doble de la Cache API (match/put) sobre una carpeta. Respeta el max-age.
export function cacheDisco(dir, { ahora = () => Date.now() } = {}) {
  mkdirSync(dir, { recursive: true });
  const nombre = (k) => createHash("sha256").update(typeof k === "string" ? k : k.url).digest("hex").slice(0, 40);
  return {
    revalidarSiempre: true,
    async match(k) {
      const n = nombre(k);
      try {
        const meta = JSON.parse(readFileSync(join(dir, `${n}.meta`), "utf8"));
        if (!(meta.expira > ahora())) return undefined;
        return new Response(readFileSync(join(dir, `${n}.bin`)), { headers: meta.cabeceras });
      } catch {
        return undefined;
      }
    },
    async put(k, r) {
      const segundos = maxAge(r.headers.get("cache-control"));
      if (!segundos) return;
      const n = nombre(k);
      writeFileSync(join(dir, `${n}.bin`), Buffer.from(await r.arrayBuffer()));
      writeFileSync(join(dir, `${n}.meta`), JSON.stringify({ url: typeof k === "string" ? k : k.url, expira: ahora() + segundos * 1000, cabeceras: Object.fromEntries(r.headers) }));
    },
  };
}

// Borra lo caducado (para que la carpeta de actions/cache no crezca).
export function podarCacheDisco(dir, ahora = Date.now()) {
  let borrados = 0;
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".meta"))) {
    try {
      const meta = JSON.parse(readFileSync(join(dir, f), "utf8"));
      if (meta.expira > ahora) continue;
    } catch {
      // meta ilegible: fuera.
    }
    for (const x of [f, f.replace(/\.meta$/, ".bin")]) {
      try { unlinkSync(join(dir, x)); } catch { /* ya no estaba */ }
    }
    borrados++;
  }
  return borrados;
}

const DIR = process.env.CV_CACHE_INSTANTANEAS;
if (DIR && !globalThis.__cvCacheInstantaneas) {
  globalThis.__cvCacheInstantaneas = cacheDisco(DIR);
  podarCacheDisco(DIR);
}
