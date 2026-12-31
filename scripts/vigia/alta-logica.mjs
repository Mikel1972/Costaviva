// scripts/vigia/alta-logica.mjs — lo puro del vigía del alta (2026-12-31).
//
// Mikel: «un agente que, todos los días, intente un alta por cada uno de los
// sitios posibles». El 19/12 el alta se rompió sin avisar: días con 0 altas
// mientras /empieza recibía cientos de visitas de los reels. Aquí están las
// entradas, los navegadores, cómo se juzga lo que pasa al pulsar y la regla
// «visitas sin altas». Lo que abre el navegador está en alta.mjs.
//
// Sin IA ni API de pago. Nunca se completa un alta: Google se corta antes de
// salir de Supabase y el envío del email se contesta aquí, sin llegar a
// Supabase (no se crea ninguna cuenta ni sale ningún email).

export const WEB = "https://costaviva.org";
export const SUPABASE = "https://imncbmizxkorotpeisic.supabase.co";
// Dirección inventada de un dominio reservado (RFC 6761): aunque algo se
// escapara, no existe ni puede recibir correo. Nunca se imprime.
export const EMAIL_FALSO = "vigia@example.invalid";
// Un clic que en este tiempo no lleva a ninguna parte es un FALLO.
export const ESPERA_CLIC_MS = 8000;
// El email pasa por /login y el CAPTCHA (Turnstile): más margen.
export const ESPERA_EMAIL_MS = 20000;

// Sitios por los que entra la gente (los de verdad: bio, reels, Facebook,
// login, y los de Nueva Zelanda y Portugal). `ruta` es lo que se abre; las
// redirecciones (/ig, /nz, /pt) se siguen como en el móvil.
export const ENTRADAS = [
  { id: "bio-ig", nombre: "Bio de Instagram (/ig)", ruta: "/ig", idioma: "es", pagina: "empieza" },
  { id: "reel-zona", nombre: "Reel con zona (/empieza?zona=…)", ruta: "/empieza?zona=costa-vasca&utm_source=instagram&utm_medium=social&utm_campaign=reel-costa-vasca", idioma: "es", pagina: "empieza" },
  { id: "reel-corto", nombre: "Enlace corto de reel (/ig/lubina/costa-vasca)", ruta: "/ig/lubina/costa-vasca", idioma: "es", pagina: "empieza" },
  { id: "facebook", nombre: "Enlace desde Facebook (/empieza?utm_source=facebook)", ruta: "/empieza?utm_source=facebook&utm_medium=social&utm_campaign=reel-costa-vasca&fbclid=IwVigiaAlta", idioma: "es", pagina: "empieza" },
  { id: "login", nombre: "Login (/login)", ruta: "/login", idioma: "es", pagina: "login" },
  { id: "login-alta", nombre: "Alta directa (/login?alta=1)", ruta: "/login?alta=1&utm_source=instagram&utm_medium=social&utm_campaign=bio", idioma: "es", pagina: "login" },
  { id: "en-bio", nombre: "Bio de NZ, inglés (/nz)", ruta: "/nz", idioma: "en", pagina: "empieza" },
  { id: "en-login", nombre: "Alta en inglés (/login?alta=1&lang=en)", ruta: "/login?alta=1&lang=en", idioma: "en", pagina: "login" },
  { id: "pt-bio", nombre: "Bio de Portugal (/pt)", ruta: "/pt", idioma: "pt", pagina: "empieza" },
  { id: "pt-login", nombre: "Alta en portugués (/login?alta=1&lang=pt)", ruta: "/login?alta=1&lang=pt", idioma: "pt", pagina: "login" },
];

const MOVIL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 };
// Los teléfonos, todos en 390×844 (ver PANTALLA_MOVIL).
const ANDROID = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2.625 };
// User agents reales de cada navegador (los de las apps, como los manda
// Instagram o Facebook en su navegador de dentro).
export const PERFILES = [
  {
    id: "ig-android", nombre: "Instagram Android", app: "Instagram", so: "android", ...ANDROID,
    userAgent: "Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36 Instagram 361.0.0.35.82 Android (34/14; 480dpi; 1080x2340; samsung; SM-S918B; dm3q; qcom; es_ES; 674675155)",
  },
  {
    id: "ig-ios", nombre: "Instagram iPhone", app: "Instagram", so: "ios", ...MOVIL,
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 361.0.0.24.84 (iPhone15,3; iOS 18_1; es_ES; es; scale=3.00; 1290x2796; 668409562)",
  },
  {
    id: "fb-android", nombre: "Facebook Android", app: "Facebook", so: "android", ...ANDROID,
    userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/489.0.0.66.81;]",
  },
  {
    id: "chrome-android", nombre: "Chrome Android", app: null, so: "android", ...ANDROID,
    userAgent: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  },
  {
    id: "safari-iphone", nombre: "Safari iPhone", app: null, so: "ios", ...MOVIL,
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  },
  {
    id: "chrome-pc", nombre: "Chrome ordenador", app: null, so: "otro", viewport: { width: 1366, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1,
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  },
];

export const LOCALE = { es: "es-ES", en: "en-NZ", pt: "pt-PT" };

// Las pruebas de cada caso: Google siempre, el email siempre y, dentro de una
// app de móvil, el «Ábrelo en Safari/Chrome».
// Y, en el móvil y en las páginas tipo /empieza, que «Continuar con Google» se
// vea sin desplazar cuando ya han cargado los datos («pliegue»): lo que de
// verdad se rompió (#1063: el alta debajo de la tarjeta del dato, Google en
// y≈858 en un móvil de 844 px con /ig/lubina/costa-vasca).
export function pruebasDe(perfil, entrada = null) {
  const p = ["google", "email"];
  if (perfil.app && perfil.so !== "otro") p.push("navegador");
  if (perfil.isMobile && entrada?.pagina === "empieza") p.push("pliegue");
  return p;
}

export function casos(entradas = ENTRADAS, perfiles = PERFILES) {
  const out = [];
  for (const entrada of entradas) for (const perfil of perfiles) for (const prueba of pruebasDe(perfil, entrada)) out.push({ entrada, perfil, prueba });
  return out;
}

// Los teléfonos se miden en 390×844 (iPhone 14/15), el más común entre las
// visitas de los reels: si Google se ve ahí, se ve en casi todos.
export const PANTALLA_MOVIL = { width: 390, height: 844 };

// { bottom, alto } en px (getBoundingClientRect sin desplazar); sinDatos: la
// tarjeta «Hoy en tu zona» se ocultó porque su dato no llegó (con ella fuera,
// Google sube y la medida no vale: AVISO, no OK).
export function comprobarPliegue({ bottom, alto, sinDatos = false } = {}) {
  if (!Number.isFinite(bottom) || !Number.isFinite(alto)) return { resultado: "FALLO", detalle: "no se pudo medir dónde queda «Continuar con Google»" };
  const b = Math.round(bottom);
  if (b > alto) return { resultado: "FALLO", detalle: `«Continuar con Google» acaba en y=${b} px y la pantalla mide ${alto}: no se ve sin desplazar` };
  if (sinDatos) return { resultado: "AVISO", detalle: `la tarjeta del dato no cargó (oculta): Google en y=${b}, pero con el dato podría quedar fuera` };
  return { resultado: "OK", detalle: `Google se ve sin desplazar (acaba en y=${b} de ${alto} px)` };
}

// Portada: quien llega sin campaña va al login (las cuentas que vuelven) y
// quien llega de un enlace con utm_source, a /empieza (#1165, 2026-12-31).
export const REDIRECCIONES = [
  { nombre: "Portada sin campaña (/)", ruta: "/", destino: "/login" },
  { nombre: "Portada con utm_source (/?utm_source=instagram)", ruta: "/?utm_source=instagram", destino: "/empieza" },
];
export function comprobarRedireccion(caso, { estado, location, error } = {}) {
  if (error) return { resultado: "FALLO", detalle: `no contesta (${error})` };
  if (![301, 302, 303, 307, 308].includes(estado)) return { resultado: "FALLO", detalle: `HTTP ${estado}, no redirige a ${caso.destino}` };
  let p;
  try { p = new URL(location, WEB); } catch { return { resultado: "FALLO", detalle: "redirige a una URL ilegible" }; }
  if (!esWeb(p.href)) return { resultado: "FALLO", detalle: `redirige fuera de costaviva.org (${p.hostname})` };
  if (p.pathname.replace(/\.html$/, "") !== caso.destino) return { resultado: "FALLO", detalle: `redirige a ${p.pathname}, no a ${caso.destino}` };
  return { resultado: "OK", detalle: `${estado} a ${p.pathname}` };
}

const esWeb = (u) => { try { const x = new URL(u); return x.protocol === "https:" && (x.hostname === "costaviva.org" || x.hostname === "www.costaviva.org"); } catch { return false; } };

// ¿La salida a Google es la buena? URL de /auth/v1/authorize de NUESTRO
// Supabase, provider=google y la vuelta (redirect_to) a costaviva.org.
export function comprobarAuthorize(url, { supabase = SUPABASE } = {}) {
  let u;
  try { u = new URL(url); } catch { return { ok: false, motivo: "URL de Google ilegible" }; }
  if (u.origin === "https://accounts.google.com") return { ok: true, motivo: "directo a accounts.google.com" };
  if (u.origin !== supabase) return { ok: false, motivo: `sale a ${u.hostname}, no a nuestro Supabase` };
  if (u.pathname !== "/auth/v1/authorize") return { ok: false, motivo: `ruta ${u.pathname}, no /auth/v1/authorize` };
  if (u.searchParams.get("provider") !== "google") return { ok: false, motivo: `provider=${u.searchParams.get("provider") || "(nada)"}` };
  const vuelta = u.searchParams.get("redirect_to");
  if (!vuelta) return { ok: false, motivo: "sin redirect_to (volvería a la Site URL de Supabase)" };
  if (!esWeb(vuelta)) return { ok: false, motivo: `redirect_to fuera de costaviva.org (${hostDe(vuelta)})` };
  return { ok: true, motivo: `vuelta a ${new URL(vuelta).pathname}` };
}

// ¿El envío del email (POST /auth/v1/otp) es el bueno? Nunca devuelve el
// email ni el token: solo si están y son lo esperado.
export function comprobarOtp({ metodo, url, cuerpo }, { email = EMAIL_FALSO, supabase = SUPABASE } = {}) {
  if (metodo !== "POST") return { ok: false, motivo: `método ${metodo}` };
  let u;
  try { u = new URL(url); } catch { return { ok: false, motivo: "URL ilegible" }; }
  if (u.origin !== supabase || u.pathname !== "/auth/v1/otp") return { ok: false, motivo: `endpoint ${u.hostname}${u.pathname}` };
  if (!cuerpo || typeof cuerpo !== "object") return { ok: false, motivo: "cuerpo vacío o no JSON" };
  if (cuerpo.email !== email) return { ok: false, motivo: "el email enviado no es el que se escribió" };
  if (cuerpo.create_user !== true) return { ok: false, motivo: "create_user no es true (no daría de alta)" };
  if (!cuerpo.gotrue_meta_security?.captcha_token) return { ok: false, motivo: "sin token del CAPTCHA (Supabase lo rechazaría)" };
  const vuelta = u.searchParams.get("redirect_to");
  if (!vuelta) return { ok: false, motivo: "sin redirect_to (el enlace del email iría a la Site URL)" };
  if (!esWeb(vuelta)) return { ok: false, motivo: `redirect_to fuera de costaviva.org (${hostDe(vuelta)})` };
  if (!cuerpo.data?.condiciones_alta_version) return { ok: false, motivo: "sin la aceptación de las condiciones en data" };
  return { ok: true, motivo: `envío correcto, vuelta a ${new URL(vuelta).pathname}` };
}

// ¿El «Ábrelo en Safari/Chrome» es una URL bien formada que abre costaviva.org?
export function comprobarCambioNavegador(url, so) {
  const s = String(url || "");
  if (so === "ios") {
    if (!s.startsWith("x-safari-https://")) return { ok: false, motivo: "en iPhone no es x-safari-https://" };
    return esWeb(s.slice("x-safari-".length)) ? { ok: true, motivo: "x-safari-https a costaviva.org" } : { ok: false, motivo: "x-safari a otra web" };
  }
  const m = s.match(/^intent:\/\/([^/?#]+)([^#]*)#Intent;(.*)end$/);
  if (!m) return { ok: false, motivo: "en Android no es un intent:// bien formado" };
  if (!/(^|;)scheme=https;/.test(m[3])) return { ok: false, motivo: "intent sin scheme=https" };
  return esWeb(`https://${m[1]}${m[2]}`) ? { ok: true, motivo: "intent a costaviva.org" } : { ok: false, motivo: `intent a ${m[1]}` };
}

// ¿Qué contesta Supabase a esa salida? Tiene que ser una redirección a
// accounts.google.com. Si el `state` es un JWT (versiones de GoTrue que lo
// usan; la de 2026-12 manda uno opaco), su `referrer` es la vuelta aceptada:
// fuera de costaviva.org = redirect_to no está en la lista de Supabase
// (Authentication → URL Configuration). No se imprime nada del state.
export function comprobarRespuestaAuthorize(resp) {
  if (!resp) return { ok: true, motivo: "" };
  if (resp.error) return { ok: false, motivo: `Supabase no contesta (${resp.error})` };
  if (![301, 302, 303, 307].includes(resp.estado)) return { ok: false, motivo: `Supabase contesta HTTP ${resp.estado} en vez de mandar a Google (¿proveedor Google apagado?)` };
  let u;
  try { u = new URL(resp.location); } catch { return { ok: false, motivo: "Supabase redirige a una URL ilegible" }; }
  if (u.hostname !== "accounts.google.com") return { ok: false, motivo: `Supabase redirige a ${u.hostname}, no a Google` };
  const estado = u.searchParams.get("state");
  if (estado && estado.split(".").length === 3) {
    let referrer = null;
    try { referrer = JSON.parse(Buffer.from(estado.split(".")[1], "base64url").toString("utf8")).referrer ?? null; } catch { referrer = null; }
    if (referrer && !esWeb(referrer)) return { ok: false, motivo: `Supabase no acepta la vuelta: volvería a ${hostDe(referrer)}` };
  }
  return { ok: true, motivo: "Supabase manda a Google" };
}

function hostDe(u) { try { return new URL(u).hostname; } catch { return "?"; } }

// Lo que pasó al pulsar → resultado. `obs`:
//   prueba: "google" | "email" | "navegador"
//   cargaError: texto si la página no cargó
//   boton: { encontrado, visible, activo }
//   authorize: URL de Google/Supabase capturada (o null)
//   respuestaAuthorize: { estado, location } de Supabase a esa URL (o { error })
//   otp: { metodo, url, cuerpo } capturado (o null)
//   cambio: URL x-safari/intent capturada (o null)
//   respaldo: { pista, google } tras el cambio de navegador
//   mensaje: texto de error visible en la página (o null)
//   captchaPendiente: el CAPTCHA no dio token (robot detectado por Cloudflare)
//   cambioVisible: la página cambió de algún modo (URL, pantalla)
//   errores: errores de JS o ficheros propios que no cargan
export function clasificar(obs) {
  const extra = obs.errores?.length ? ` · ${obs.errores.length} error(es) en la página: ${obs.errores.slice(0, 2).join(" | ")}` : "";
  if (obs.cargaError) return { resultado: "FALLO", detalle: `no carga: ${obs.cargaError}` };
  if (!obs.boton?.encontrado) return { resultado: "FALLO", detalle: `no hay botón de ${NOMBRE_PRUEBA[obs.prueba]}${extra}` };
  if (!obs.boton.visible) return { resultado: "FALLO", detalle: `el botón de ${NOMBRE_PRUEBA[obs.prueba]} no se ve${extra}` };
  if (!obs.boton.activo) return { resultado: "FALLO", detalle: `el botón de ${NOMBRE_PRUEBA[obs.prueba]} está desactivado${extra}` };

  if (obs.prueba === "google") {
    if (obs.authorize) {
      const c = comprobarAuthorize(obs.authorize);
      if (!c.ok) return { resultado: "FALLO", detalle: `Google mal formado: ${c.motivo}${extra}` };
      const s = comprobarRespuestaAuthorize(obs.respuestaAuthorize);
      if (!s.ok) return { resultado: "FALLO", detalle: `Google: ${s.motivo}${extra}` };
      return { resultado: obs.errores?.length ? "AVISO" : "OK", detalle: `Google: ${c.motivo}${s.motivo ? `; ${s.motivo}` : ""}${extra}` };
    }
    if (obs.mensaje) return { resultado: "FALLO", detalle: `no sale a Google; la página dice «${obs.mensaje}»${extra}` };
    return { resultado: "FALLO", detalle: `${obs.cambioVisible ? "cambia la página pero no sale a Google" : "el clic no hace nada"} en ${ESPERA_CLIC_MS / 1000} s${extra}` };
  }
  if (obs.prueba === "email") {
    if (obs.otp) {
      const c = comprobarOtp(obs.otp);
      return c.ok ? { resultado: obs.errores?.length ? "AVISO" : "OK", detalle: `email: ${c.motivo}${extra}` } : { resultado: "FALLO", detalle: `email mal formado: ${c.motivo}${extra}` };
    }
    // Turnstile no da token a un navegador automatizado de un centro de datos:
    // no es el fallo de una persona, pero tampoco se ha podido comprobar.
    if (obs.captchaPendiente) return { resultado: "AVISO", detalle: `el CAPTCHA no dio token al robot: el envío no se pudo comprobar${obs.mensaje ? ` («${obs.mensaje}»)` : ""}${extra}` };
    if (obs.mensaje) return { resultado: "FALLO", detalle: `no envía el email; la página dice «${obs.mensaje}»${extra}` };
    return { resultado: "FALLO", detalle: `${obs.cambioVisible ? "cambia la página pero no envía el email" : "el clic no hace nada"}${extra}` };
  }
  // «Ábrelo en Safari/Chrome» dentro de la app.
  if (!obs.cambio) return { resultado: "FALLO", detalle: `«Ábrelo en el navegador» no intenta abrir nada${extra}` };
  const c = comprobarCambioNavegador(obs.cambio, obs.so);
  if (!c.ok) return { resultado: "FALLO", detalle: `cambio de navegador mal formado: ${c.motivo}${extra}` };
  if (!obs.respaldo?.google) return { resultado: "FALLO", detalle: `${c.motivo}, pero si la app no lo abre no queda un Google que funcione${extra}` };
  if (!obs.respaldo?.pista) return { resultado: "AVISO", detalle: `${c.motivo}; sin la pista «pulsa ··· → Abrir en el navegador»${extra}` };
  return { resultado: obs.errores?.length ? "AVISO" : "OK", detalle: `${c.motivo}; si no abre, pista y Google siguen ahí${extra}` };
}
export const NOMBRE_PRUEBA = { google: "Google", email: "email", navegador: "«Ábrelo en el navegador»", pliegue: "Google sin desplazar", redireccion: "redirección" };

// Errores propios que cuentan: solo de costaviva.org (los de terceros, como
// Turnstile o la analítica de Cloudflare, no son nuestros).
export function errorPropio(url) {
  return esWeb(url);
}

// Limpia un texto antes de imprimirlo (repo y logs públicos): sin emails,
// tokens, JWT, query strings ni números largos.
export function limpiar(texto, max = 160) {
  return String(texto ?? "")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]*/g, "[jwt]")
    .replace(/(https?:\/\/[^\s?#"']+)[?#][^\s"']*/g, "$1")
    .replace(/\b[\w-]{32,}\b/g, "[token]")
    .replace(/\d{6,}/g, "[n]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

// ── «Visitas sin altas» ────────────────────────────────────────────────
export const HORAS_VENTANA = 48;
export const MIN_VISITAS = 40;
export const PAGINAS_ALTA = ["empieza", "login"];

// Primer día (UTC, AAAA-MM-DD) de la ventana: visitas_publicas va por días.
export function desdeVentana(ahora = new Date(), horas = HORAS_VENTANA) {
  return new Date(ahora.getTime() - horas * 3600e3).toISOString().slice(0, 10);
}

export function sumarVisitas(filas, desde) {
  return (filas || []).filter((f) => PAGINAS_ALTA.includes(f.pagina) && String(f.dia) >= desde)
    .reduce((s, f) => s + (Number(f.visitas) || 0), 0);
}

export function contarAltas(usuarios, desdeIso) {
  const t = Date.parse(desdeIso);
  return (usuarios || []).filter((u) => Date.parse(u.created_at) >= t).length;
}

export function reglaVisitasSinAltas({ visitas, altas }, { minimo = MIN_VISITAS } = {}) {
  if (!Number.isFinite(visitas) || !Number.isFinite(altas)) return { resultado: "FALLO", detalle: "no se pudieron leer las visitas o las altas" };
  if (visitas >= minimo && altas === 0) {
    return { resultado: "FALLO", detalle: `${visitas} visitas a /empieza y /login y 0 altas nuevas desde hace ${HORAS_VENTANA} h: el alta puede estar rota` };
  }
  return { resultado: "OK", detalle: `${visitas} visitas a /empieza y /login, ${altas} altas nuevas` };
}

// ── Resumen ────────────────────────────────────────────────────────────
const ICONO = { OK: "✅ OK", AVISO: "⚠️ AVISO", FALLO: "❌ FALLO" };
const celda = (t) => String(t ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");

export function tablaResumen(filas) {
  const n = (r) => filas.filter((f) => f.resultado === r).length;
  const lineas = [
    "### Vigía del alta",
    "",
    `${n("OK")} OK · ${n("AVISO")} avisos · ${n("FALLO")} fallos (${filas.length} pruebas)`,
    "",
    "| Entrada | Navegador | Prueba | Resultado | Detalle |",
    "|---|---|---|---|---|",
  ];
  // Primero lo roto.
  const orden = { FALLO: 0, AVISO: 1, OK: 2 };
  for (const f of [...filas].sort((a, b) => orden[a.resultado] - orden[b.resultado])) {
    lineas.push(`| ${celda(f.entrada)} | ${celda(f.navegador)} | ${celda(NOMBRE_PRUEBA[f.prueba] || f.prueba)} | ${ICONO[f.resultado] || f.resultado} | ${celda(f.detalle)} |`);
  }
  return lineas.join("\n") + "\n";
}

export const hayFallo = (filas) => filas.some((f) => f.resultado === "FALLO");

// ── Aviso (Issue de GitHub, le llega a Mikel por email) ────────────────
// alta: { filas } de alta.mjs --json, o null si no llegó a ejecutarse;
// visitas: la línea de visitas-sin-altas.mjs, o null. Repo público: solo
// textos ya limpios, nunca emails ni tokens.
export function cuerpoAviso({ alta, visitas, runUrl }) {
  const l = ["El vigía del alta ha encontrado un problema hoy.", ""];
  if (!alta) l.push("- ❌ La prueba en el navegador no llegó a ejecutarse (mira el log).");
  else {
    const fallos = alta.filas.filter((f) => f.resultado === "FALLO");
    if (!fallos.length) l.push(`- ✅ Alta en el navegador: ${alta.filas.length} pruebas sin fallos.`);
    else {
      l.push(`- ❌ Alta en el navegador: ${fallos.length} de ${alta.filas.length} pruebas fallan.`, "");
      l.push("| Entrada | Navegador | Prueba | Detalle |", "|---|---|---|---|");
      for (const f of fallos.slice(0, 40)) l.push(`| ${celda(f.entrada)} | ${celda(f.navegador)} | ${celda(NOMBRE_PRUEBA[f.prueba] || f.prueba)} | ${celda(limpiar(f.detalle, 200))} |`);
      if (fallos.length > 40) l.push("", `… y ${fallos.length - 40} más (ver la ejecución).`);
    }
  }
  l.push("", visitas ? `- ${limpiar(visitas, 300)}` : "- ❌ «Visitas sin altas» no llegó a ejecutarse.");
  l.push("", `Ejecución: ${runUrl}`, "", "(Aviso automático de vigia-alta.yml, sin IA. Se cierra solo el primer día que todo vuelva a ir bien.)");
  return l.join("\n") + "\n";
}
