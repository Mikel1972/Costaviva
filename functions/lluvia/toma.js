// functions/lluvia/toma.js
// GET /lluvia/toma?t=YYYYMMDDHHMM -> paquete binario con las teselas
// comprimidas (sin tocar) de la toma de radar OPERA que cubren España y
// Portugal, para que el navegador las descomprima y pinte
// (assets/js/lluvia-animada.js). Ver functions/_lib/radar-opera.js.
//
// No es un proxy abierto: solo tomas DBZH de OPERA, de las últimas 24 h,
// y solo las teselas de VENTANA. Cada toma es inmutable: se guarda en la
// caché del edge 24 h (lo que dura en el bucket), así que el bucket recibe
// como mucho 3 peticiones por toma y zona de Cloudflare, no por usuario.
import { BUCKETS, CABECERA_BYTES, VENTANA, VENTANA_FINA, desdeSello, claveToma, parsearIfds, teselasVentana, empaquetar } from "../_lib/radar-opera.js";
import { fetchConTiempo } from "../_lib/fetch-con-tiempo.js";

const error = (status, reason) =>
  new Response(JSON.stringify({ error: true, reason }), {
    status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

async function rango(url, desde, hasta) {
  const r = await fetchConTiempo(url, { headers: { range: `bytes=${desde}-${hasta}` } });
  if (r.status !== 206 && r.status !== 200) throw Object.assign(new Error(`bucket ${r.status}`), { status: r.status });
  const b = new Uint8Array(await r.arrayBuffer());
  // Si el servidor ignora el Range (200), se recorta aquí.
  return r.status === 200 ? b.subarray(desde, hasta + 1) : b;
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const t = url.searchParams.get("t") || "";
  const ms = desdeSello(t);
  if (!Number.isFinite(ms) || ms > Date.now() + 5 * 60000 || ms < Date.now() - 24 * 3600000) {
    return error(400, "toma no válida");
  }
  // ?r=2: vista de 2 km (solo la toma más reciente la pide); si no, 4 km.
  const fina = url.searchParams.get("r") === "2";
  const ventana = fina ? VENTANA_FINA : VENTANA;
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const clave = new Request(`${url.origin}/lluvia/toma?t=${t}${fina ? "&r=2" : ""}`, { method: "GET" });
  if (cache) {
    const c = await cache.match(clave);
    if (c) return c;
  }
  // El principal y, si falla, el de respaldo (mismas claves; 2026-12-14).
  let paquete, fallo;
  for (const base of BUCKETS) {
    const origen = base + claveToma(ms);
    try {
      const cab = await rango(origen, 0, CABECERA_BYTES - 1);
      const info = teselasVentana(parsearIfds(cab), ventana);
      // En paralelo (2026-11-09): una tras otra sumaban ~0,5 s por tesela.
      const trozos = await Promise.all(info.teselas.map((tes) => (tes.len ? rango(origen, tes.off, tes.off + tes.len - 1) : new Uint8Array(0))));
      paquete = empaquetar({
        t: new Date(ms).toISOString().replace(".000Z", "Z"),
        ancho: info.ancho, alto: info.alto, tw: info.tw, th: info.th, bandas: info.bandas, factor: ventana.factor,
        teselas: info.teselas.map(({ col, fila, len }) => ({ col, fila, len })),
      }, trozos);
      break;
    } catch (e) {
      fallo = e;
    }
  }
  if (!paquete) {
    return error(fallo?.status === 404 || fallo?.status === 403 ? 404 : 502, "toma de radar no disponible");
  }
  const respuesta = new Response(paquete, {
    headers: { "content-type": "application/octet-stream", "cache-control": "public, max-age=86400, immutable" },
  });
  if (cache) context.waitUntil(cache.put(clave, respuesta.clone()));
  return respuesta;
}

export function onRequest() {
  return error(405, "solo GET");
}
