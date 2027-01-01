// scripts/vigia/fugas-logica.mjs — lógica pura del vigía de fugas
// (2027-01-01, Mikel: «sin fuga de datos ni interacciones que no se deban
// dar»). La usa scripts/vigia/fugas.mjs; test/vigia-fugas.test.js.
//
// Mira lo que ve CUALQUIERA desde fuera, en producción, solo con GET y la
// clave publicable: (1) cada tabla de public por la API REST de Supabase sin
// sesión; (2) cada Function de GET sin sesión y con un token falso. Nunca
// imprime lo que encuentra: solo el tipo («email», «jwt»…) y dónde.

// Tablas que se leen sin sesión A PROPÓSITO (datos abiertos o de robots,
// con su policy `lectura pública` en el baseline). Cualquier otra que
// devuelva filas a anon es una fuga. Una tabla nueva pública se añade aquí
// con su motivo en la misma PR que su migración.
// spots_usuario salió de aquí el 2027-01-01 (Mikel: «1 sí»): las ubicaciones
// «públicas» daban a anon el user_id y el GPS exacto del dueño; ahora solo
// las ven los usuarios con sesión (20270101190000_spots_usuario_sin_anon.sql).
export const TABLAS_PUBLICAS = {
  camara_estado: "estado de las webcams de terceros (robot)",
  coeficiente_marea_actual: "coeficiente de marea (dato abierto)",
  euskalmet_rios: "lluvia y presión de Euskalmet (dato abierto)",
  flota_parados: "flota parada agregada por zona (AIS, sin barcos)",
  flota_zonas: "zonas de flota faenando (celdas con 3 barcos o más)",
  flota_zonas_dia: "histórico de zonas de flota (agregado)",
  gfw_esfuerzo: "esfuerzo pesquero de Global Fishing Watch (agregado)",
  oleaje_camara_lecturas: "oleaje medido por cámara (robot)",
  presion_historico: "presión por spot (robot)",
  sinonimos_especie: "sinónimos de nombres de especies",
  turbidez_historico: "turbidez por spot (robot)",
};

// Columnas que nunca deben llegar a anon con valor, ni en una tabla pública.
export const COLUMNAS_PERSONALES = ["user_id", "email", "creado_por", "ip", "telefono", "nombre_usuario", "stripe_customer_id", "token"];

// Functions que sin sesión (o con un token falso) tienen que decir que no.
export const SOLO_CON_SESION = ["admin-invitaciones", "admin-resumen", "comunidad-moderar", "escamas-conceder", "rayos-cerca"];

// Direcciones propias que sí pueden salir (contacto y remitentes).
const DOMINIOS_PROPIOS = /@(costaviva\.org|etxeapala\.com|example\.(com|org)|ejemplo\.test)$/i;

const PATRONES = [
  ["jwt", /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
  ["clave secreta de Supabase", /\bsb_secret_[A-Za-z0-9_-]{10,}/],
  ["service_role", /"role"\s*:\s*"service_role"|service_role_key/i],
  ["clave de Stripe", /\b(sk|rk)_live_[A-Za-z0-9]{10,}|\bwhsec_[A-Za-z0-9]{10,}/],
  ["clave de Resend", /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{8,}/],
  ["token de GitHub", /\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{30,}/],
  ["clave de Anthropic", /\bsk-ant-[A-Za-z0-9_-]{10,}/],
  ["id de usuario", /"(user_id|creado_por|usuario_id)"\s*:\s*"[0-9a-f]{8}-[0-9a-f]{4}-/i],
];

// Tipos de fuga en un texto. Nunca devuelve el valor encontrado.
export function escanearTexto(texto) {
  const t = String(texto || "");
  const tipos = new Set();
  for (const m of t.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g)) {
    const e = m[0];
    // Ficheros con @ en el nombre (p. ej. icono@2x.png) no son emails.
    if (/\.(png|jpe?g|webp|svg|gif|js|css)$/i.test(e)) continue;
    if (!DOMINIOS_PROPIOS.test(e)) { tipos.add("email"); break; }
  }
  for (const [tipo, re] of PATRONES) if (re.test(t)) tipos.add(tipo);
  return [...tipos];
}

// Respuesta de GET /rest/v1/<tabla>?select=*&limit=5 con la clave publicable.
export function evaluarTablaAnon(tabla, status, cuerpo) {
  if (status === 401 || status === 403 || status === 404) return null;
  if (status !== 200 && status !== 206) return `${tabla}: respuesta rara sin sesión (HTTP ${status})`;
  let filas;
  try { filas = JSON.parse(cuerpo); } catch { return `${tabla}: respuesta sin sesión que no es JSON`; }
  if (!Array.isArray(filas) || !filas.length) return null;
  if (!Object.prototype.hasOwnProperty.call(TABLAS_PUBLICAS, tabla)) return `${tabla}: anon (sin sesión) LEE filas de una tabla privada`;
  const cols = COLUMNAS_PERSONALES.filter((c) => filas.some((f) => f && f[c] != null && f[c] !== ""));
  if (cols.length) return `${tabla}: tabla pública que enseña a anon columnas personales (${cols.join(", ")})`;
  const tipos = escanearTexto(cuerpo);
  return tipos.length ? `${tabla}: anon ve ${tipos.join(", ")} en una tabla pública` : null;
}

// Respuesta de GET /<function> sin sesión (y con token falso si aplica).
export function evaluarFunction(nombre, { status, cuerpo, statusTokenFalso }) {
  const problemas = [];
  if (SOLO_CON_SESION.includes(nombre)) {
    if (status >= 200 && status < 300) problemas.push(`/${nombre}: responde ${status} SIN sesión (debería ser 401/403)`);
    if (statusTokenFalso != null && statusTokenFalso >= 200 && statusTokenFalso < 300) problemas.push(`/${nombre}: responde ${statusTokenFalso} con un token FALSO`);
  }
  if (status >= 500) problemas.push(`/${nombre}: error ${status} sin sesión (¿roto?)`);
  const tipos = escanearTexto(cuerpo);
  if (tipos.length) problemas.push(`/${nombre}: la respuesta pública contiene ${tipos.join(", ")}`);
  return problemas;
}

// Nombres de las Functions de primer nivel con GET (o cualquier método).
export function functionsConGet(ficheros) {
  return ficheros
    .filter((f) => f.nombre.endsWith(".js") && !f.nombre.startsWith("_"))
    .filter((f) => /export\s+(async\s+)?(function|const)\s+onRequest(Get)?\b/.test(f.texto))
    .map((f) => f.nombre.replace(/\.js$/, ""))
    .sort();
}
