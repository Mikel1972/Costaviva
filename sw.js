// sw.js — abrir el diario sin cobertura (2026-11-19)
//
// Solo hace dos cosas:
//   1. Guarda una copia de la página del diario y de sus ficheros (JS, CSS,
//      textos, letras y la librería de Supabase, alojada en /assets/vendor/
//      desde 2027-01-01) cuando se abren
//      con red, para poder abrir el diario en el mar sin señal.
//   2. Primero SIEMPRE la red: la copia solo se usa si la red falla o no
//      contesta en 8 s. Así un despliegue nuevo nunca se queda con JS viejo
//      (los JS no llevan versión en el nombre, ver _headers).
// Nunca toca la API, Supabase, el tiempo ni nada que no esté en la lista:
// esas peticiones pasan tal cual. Los datos del diario se guardan aparte
// (IndexedDB, assets/js/cola-sin-conexion.js), no aquí.
//
// 3. (2026-12-24) Notificaciones push: el aviso de mar bueno y «El mar de tu
//    finde» (CLAUDE.md «El mar de tu finde y notificaciones push»). Pinta la
//    notificación que manda functions/_lib/web-push.js ({ titulo, cuerpo,
//    url, etiqueta }) y al tocarla abre esa página de Costaviva (solo rutas
//    propias). Lo registra también la cuenta (assets/js/avisos-movil.js).

const CACHE = "costaviva-diario-v1";
const ESPERA_MS = 8000;

const PAGINAS = new Set(["/diario", "/diario.html"]);
// Nada de fuera (2027-01-01): supabase-js ya no viene de esm.sh.
function seGuarda(url) {
  const u = new URL(url);
  if (u.origin !== self.location.origin) return false;
  return PAGINAS.has(u.pathname) || u.pathname.startsWith("/assets/");
}

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

function conPlazo(promesa, ms) {
  return new Promise((ok, ko) => {
    const t = setTimeout(() => ko(new Error("plazo")), ms);
    promesa.then((r) => { clearTimeout(t); ok(r); }, (e) => { clearTimeout(t); ko(e); });
  });
}

async function redPrimero(peticion) {
  const cache = await caches.open(CACHE);
  try {
    const r = await conPlazo(fetch(peticion), ESPERA_MS);
    if (r.ok && (r.type === "basic" || r.type === "cors")) cache.put(clave(peticion), r.clone()).catch(() => {});
    return r;
  } catch (e) {
    const guardada = await cache.match(clave(peticion));
    if (guardada) return guardada;
    throw e;
  }
}

// /diario y /diario.html son la misma página; la consulta (?fecha=...) no cambia el HTML.
function clave(peticion) {
  const u = new URL(peticion.url);
  if (u.origin === self.location.origin && PAGINAS.has(u.pathname)) return `${u.origin}/diario`;
  return peticion.url;
}

// Solo la página del diario y lo que pide ella: el mapa y el resto de
// páginas van directas a la red, sin pasar por la copia.
function esDiario(url) {
  try { return PAGINAS.has(new URL(url).pathname); } catch { return false; }
}
// (2027-01-01, arranque con poca cobertura) Lo que pide una página que no es
// el diario va directo a la red sin pasar por aquí: el navegador lo sabe por
// el Referer (la página que lo pide, con su ruta entera en las peticiones a
// nuestro propio origen). Si no se sabe (p. ej. letras pedidas desde un CSS),
// se mira el cliente como siempre.
function deOtraPagina(p) {
  try {
    const r = new URL(p.referrer);
    const u = new URL(p.url);
    return u.origin === self.location.origin && r.origin === self.location.origin
      && !r.pathname.startsWith("/assets/") && !PAGINAS.has(r.pathname);
  } catch { return false; }
}
self.addEventListener("fetch", (e) => {
  const p = e.request;
  if (p.method !== "GET" || !seGuarda(p.url)) return;
  if (p.mode === "navigate") {
    if (esDiario(p.url)) e.respondWith(redPrimero(p));
    return;
  }
  if (deOtraPagina(p)) return;
  e.respondWith((async () => {
    const cliente = e.clientId ? await self.clients.get(e.clientId) : null;
    return cliente && esDiario(cliente.url) ? redPrimero(p) : fetch(p);
  })());
});

// La página manda, tras cargar con red, la lista de ficheros que ha usado
// (performance.getEntriesByType("resource")): se guardan los de la lista.
self.addEventListener("message", (e) => {
  if (e.data?.tipo !== "guardar" || !Array.isArray(e.data.urls)) return;
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    for (const url of e.data.urls.slice(0, 300)) {
      if (!seGuarda(url)) continue;
      try {
        const r = await fetch(url, { credentials: "same-origin" });
        if (r.ok) await cache.put(clave(new Request(url)), r);
      } catch { /* sin red: ya se guardará la próxima vez */ }
    }
  })());
});

// Notificaciones push (2026-12-24).
const ICONO = "/assets/iconos/icono-192.png";
function urlPropia(url) {
  try {
    const u = new URL(url || "/", self.location.origin);
    return u.origin === self.location.origin ? u.pathname + u.search : "/";
  } catch {
    return "/";
  }
}
self.addEventListener("push", (e) => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch { m = {}; }
  const titulo = String(m.titulo || "Costaviva").slice(0, 120);
  e.waitUntil(self.registration.showNotification(titulo, {
    body: String(m.cuerpo || "").slice(0, 300),
    icon: ICONO,
    badge: ICONO,
    tag: m.etiqueta ? String(m.etiqueta).slice(0, 64) : undefined,
    data: { url: urlPropia(m.url) },
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const destino = urlPropia(e.notification.data?.url);
  e.waitUntil((async () => {
    const abiertas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of abiertas) {
      if (new URL(c.url).origin === self.location.origin && "navigate" in c) {
        await c.focus();
        return c.navigate(destino);
      }
    }
    return self.clients.openWindow(destino);
  })());
});
