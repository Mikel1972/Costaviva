// functions/geocodificar.js
// Geocodificación inversa (lat/lon -> nombre real de la costa) para las
// ubicaciones personalizadas del mapa — alcanzable en
// /geocodificar?lat=<lat>&lon=<lon>. El nombre de una ubicación creada
// por un usuario nunca es texto libre que él mismo escriba: siempre sale
// de aquí, para que la lista de spots se enriquezca con nombres reales,
// no apodos.
//
// Añadido 2026-09-17: geocodificación DIRECTA por código postal
// (/geocodificar?cp=48001) — para centrar el mapa de index.html en la
// zona del usuario la primera vez que entra (perfiles.codigo_postal, ver
// el paso 1 del alta en login.html). Mismo proxy, misma razón: Nominatim
// exige User-Agent, que un fetch() de navegador no puede fijar.
//
// Nominatim (OpenStreetMap), gratuito y sin clave, pero exige un
// User-Agent identificando la app en cada petición (política de uso) —
// los navegadores no dejan fijar ese header desde fetch(), así que tiene
// que pasar por este proxy en vez de llamarse directo desde el cliente.
//
// Añadido 2026-12-22: búsqueda DIRECTA por nombre (/geocodificar?q=Gorliz)
// para «¿Dónde pescas?» de la bienvenida (assets/js/bienvenida.js), cuando
// lo escrito no es ninguno de nuestros spots ni de los pueblos de costa de
// assets/datos/pueblos-costa.json: con su lat/lon la app enseña NUESTROS
// spots más cercanos. Política de uso de Nominatim: solo se busca cuando el
// usuario lo pide (botón o Intro, nunca mientras escribe: el autocompletado
// está prohibido), un resultado, solo ES/PT/NZ, solo se manda el texto
// escrito (nada de la cuenta ni de la IP), caché de 30 días en Cloudflare y
// como mucho 1 petición por segundo por instancia.
import { fetchConTiempo } from "./_lib/fetch-con-tiempo.js";

const USER_AGENT = "Mozilla/5.0 (compatible; CostaVivaApp/0.1; +https://costaviva.org)";

function nombreDesdeDireccion(address) {
  return (
    address.town || address.village || address.city || address.municipality ||
    address.suburb || address.county || null
  );
}

// País de Nominatim según la forma del código postal (null si no vale).
export function paisDeCodigoPostal(cp) {
  if (/^[0-9]{5}$/.test(cp || "")) return "Spain";
  if (/^[0-9]{4}$/.test(cp || "")) return "New%20Zealand";
  return null;
}

// Texto de ?q= limpio (null si no vale): 3-80 caracteres, con alguna letra,
// sin saltos de línea ni caracteres de control; espacios juntados.
export function textoBusqueda(q) {
  const t = String(q ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (t.length < 3 || t.length > 80 || !/\p{L}/u.test(t)) return null;
  return t;
}
// Clave de la caché: sin mayúsculas ni tildes, «Górliz» = «gorliz».
export function claveBusqueda(t) {
  return t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}
export const PAISES_BUSQUEDA = "es,pt,nz";
export function urlNominatimBusqueda(t) {
  const p = new URLSearchParams({ q: t, format: "jsonv2", limit: "1", countrycodes: PAISES_BUSQUEDA, addressdetails: "0" });
  return `https://nominatim.openstreetmap.org/search?${p}`;
}
let ultimaBusqueda = 0;
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
const respJson = (cuerpo, status, cache) => new Response(JSON.stringify(cuerpo), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": cache },
});

async function buscarPorNombre(context, q) {
  const t = textoBusqueda(q);
  if (!t) return respJson({ error: "texto inválido" }, 400, "no-store");
  const clave = new Request(`https://cache.costaviva.invalid/geocodificar?q=${encodeURIComponent(claveBusqueda(t))}`);
  const cache = globalThis.caches?.default;
  try { const c = await cache?.match(clave); if (c) return c; } catch { /* sin caché */ }
  // 1 petición por segundo como mucho desde esta instancia.
  const espera = ultimaBusqueda + 1000 - Date.now();
  if (espera > 0) await esperar(Math.min(espera, 1000));
  ultimaBusqueda = Date.now();
  let resp;
  try {
    const r = await fetchConTiempo(urlNominatimBusqueda(t), { headers: { "User-Agent": USER_AGENT, "Accept-Language": "es,pt,en" } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const primero = (await r.json())?.[0];
    const lat = parseFloat(primero?.lat), lon = parseFloat(primero?.lon);
    resp = Number.isFinite(lat) && Number.isFinite(lon)
      ? respJson({ lat, lon, nombre: String(primero.name || primero.display_name || t).split(",")[0].slice(0, 80) }, 200, "public, max-age=2592000")
      : respJson({ error: "no_encontrado" }, 404, "public, max-age=2592000");
  } catch {
    return respJson({ error: "sin_servicio" }, 502, "no-store");
  }
  try { const p = cache?.put(clave, resp.clone()); if (p && context.waitUntil) context.waitUntil(p); else await p; } catch { /* sin caché */ }
  return resp;
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  if (url.searchParams.has("q")) return buscarPorNombre(context, url.searchParams.get("q"));
  const codigoPostal = url.searchParams.get("cp");

  if (codigoPostal !== null) {
    // 5 cifras = España; 4 cifras = Nueva Zelanda (fase 2 de NZ, 2026-10-09).
    const pais = paisDeCodigoPostal(codigoPostal);
    if (!pais) {
      return new Response(JSON.stringify({ error: "código postal inválido" }), {
        status: 400,
        headers: { "content-type": "application/json" },
      });
    }
    try {
      const resp = await fetchConTiempo(
        `https://nominatim.openstreetmap.org/search?postalcode=${codigoPostal}&country=${pais}&format=jsonv2&limit=1`,
        { headers: { "User-Agent": USER_AGENT } }
      );
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const resultados = await resp.json();
      const primero = resultados[0];
      if (!primero) {
        return new Response(
          JSON.stringify({ error: "no se ha podido localizar ese código postal" }),
          { status: 422, headers: { "content-type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({ lat: parseFloat(primero.lat), lon: parseFloat(primero.lon) }),
        {
          headers: {
            "content-type": "application/json; charset=utf-8",
            "cache-control": "public, max-age=86400", // un código postal no cambia de sitio
          },
        }
      );
    } catch (e) {
      return new Response(JSON.stringify({ error: String(e) }), {
        status: 502,
        headers: { "content-type": "application/json" },
      });
    }
  }

  const lat = parseFloat(url.searchParams.get("lat"));
  const lon = parseFloat(url.searchParams.get("lon"));

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return new Response(JSON.stringify({ error: "faltan lat/lon (o ?cp=)" }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  }

  try {
    const resp = await fetchConTiempo(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=14&addressdetails=1`,
      { headers: { "User-Agent": USER_AGENT } }
    );
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const datos = await resp.json();
    const address = datos.address || {};
    const localidad = nombreDesdeDireccion(address);

    if (!localidad) {
      return new Response(
        JSON.stringify({ error: "no se ha podido identificar el nombre de esta zona" }),
        { status: 422, headers: { "content-type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({
        nombre: localidad,
        pais: address.country || null,
        ccaa: address.state || null,
      }),
      {
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "public, max-age=86400", // el nombre de un punto no cambia de un día para otro
        },
      }
    );
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 502,
      headers: { "content-type": "application/json" },
    });
  }
}
