// functions/identificar-captura.js
// Identifica especie/talla/peso aproximados a partir de una foto de una
// captura, usando la API de Anthropic (Claude, con visión). Pedido
// explícito del usuario: al añadir una captura, poder sacar/elegir una
// foto y que rellene especie/talla/peso en vez de escribirlo a mano.
//
// Requiere sesión real (igual que sos-alerta.js: el token del que
// llama, nunca service_role) — analizar una foto tiene coste real en la
// API de Anthropic, así que este endpoint no puede quedar abierto a
// cualquiera sin cuenta.
//
// Talla y peso son SIEMPRE una estimación, nunca un dato medido — el
// modelo solo debe dar una talla si hay algo en la foto que sirva de
// referencia de escala (una mano, un aparejo de tamaño conocido...); si
// no la hay, debe devolver null en vez de inventar un número con
// aspecto fiable (mismo principio de "nunca inventar" de todo el
// proyecto). El cliente muestra esto siempre como editable, nunca como
// un dato ya confirmado.

// La foto aprende a calcular la talla (2026-11-09): calibración por especie
// del aprendizaje semanal (assets/js/talla-foto.js).
import { aplicarCalibracion, claveEspecie } from "../assets/js/talla-foto.js";
import CALIBRACION_TALLA from "../assets/js/talla-foto-calibracion.js";

// Registro del gasto en public.uso_claude (comun, estandares/claude-api.md C5).
const FUNCION_USO = "identificar-captura";

// Modelo (2026-10-08, aprobado por Mikel): Claude Haiku 5.5 en vez de Haiku
// 4.5. Cuesta una décima parte por token (0,10/0,50 USD por millón frente a
// 1/5) y en la evaluación de scripts/eval-identificacion/ acertó al menos
// igual (resultados en CLAUDE.md, sección "Identificación por foto: Haiku
// 5.5 y límites"). AJUSTES_MODELO se exporta porque el script de evaluación
// usa exactamente esta petición para los dos modelos.
//
// Haiku 5.5 piensa por defecto (pensamiento adaptativo, esfuerzo "medium") y
// ese pensamiento cuenta dentro de max_tokens. Para una clasificación corta
// basta con esfuerzo "low" (skill claude-api, migración a Haiku 5.5: se baja
// el esfuerzo, no se desactiva el pensamiento), y max_tokens sube de 300 a
// 1024 para que el pensamiento no deje la respuesta cortada. Sin temperature
// ni prefill: en Haiku 5.5 los dos dan un 400.
export const MODELO = "claude-haiku-5-5";
export const AJUSTES_MODELO = {
  "claude-haiku-5-5": { maxTokens: 1024, esfuerzo: "low" },
  // Solo para la evaluación (el modelo anterior, tal como estaba).
  "claude-haiku-4-5-20251001": { maxTokens: 300, esfuerzo: null },
};
const MAX_TOKENS = AJUSTES_MODELO[MODELO].maxTokens;

// Topes por usuario (comun, estandares/claude-api.md C6). Se cuentan sobre
// public.uso_claude, que ya registra cada llamada con su user_id.
//  * 30 llamadas en 24 h (2026-10-07): corta el abuso de una cuenta que se
//    ponga a mandar fotos en bucle. Cuenta todas las llamadas, también las
//    fallidas.
//  * 100 identificaciones por mes natural, hora de Madrid (2026-10-08,
//    pedido de Mikel). Cuenta solo las que salieron bien (ok = true): una
//    caída del proveedor no le gasta el cupo a nadie. Desde 80 usadas la
//    app avisa de cuántas quedan; al llegar a 100 la captura se sigue
//    guardando a mano.
const LIMITE_DIARIO = 30;
export const LIMITE_MENSUAL = 100;

import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "../assets/js/supabase-publica.js";
import { fetchConTiempo, TIEMPO } from "./_lib/fetch-con-tiempo.js";
// Récord de Escamas (2026-12-24): modo "record" de este mismo endpoint, con
// los mismos topes y el mismo registro en uso_claude (CLAUDE.md «Escamas»).
import { cuerpoPeticionRecord, interpretarRecord, validarPeticionRecord, prepararRecord, guardarRecord, fotoBase64 } from "./_lib/escamas-record.js";
import { escamasActivo } from "./_lib/escamas.js";
import { clienteServicio } from "./_lib/comunidad.js";
import { leerAssetJson } from "./_lib/assets-memo.js";

// Degradación cuando la IA no está disponible (añadido 2026-09-25, pedido
// explícito del usuario: "asegúrate que cuando no hay saldo nada se
// rompe"). El 2026-09-24 la cuenta de Anthropic se quedó sin saldo y este
// endpoint devolvía un 502 con el texto CRUDO del proveedor — quien subía
// la foto de su captura veía en pantalla "Your credit balance is too
// low..." junto al request_id interno. Dos problemas en uno: una
// experiencia rota por un motivo que no es asunto suyo, y una fuga de
// detalle interno de infraestructura.
//
// A partir de ahora el fallo se CLASIFICA y nunca se reenvía el cuerpo del
// proveedor al cliente: se devuelve un motivo legible y un `codigo` estable
// para que el frontend (diario.html) y el smoke test puedan distinguir "la
// IA no está disponible ahora mismo" (degradación esperada, se rellena a
// mano) de un fallo real del endpoint. Identificar la foto es una ayuda
// opcional: la captura se guarda igual sin ella, así que esto nunca debe
// presentarse como un error de la app.
// SI APARECE UN SEGUNDO ENDPOINT QUE LLAME A ANTHROPIC, extrae esta función
// a functions/_lib/ antes de copiarla. Pólizas.ai tiene el equivalente
// (clasificarFalloClaude en functions/api/polizas/_claude.js) reutilizado por
// 8 endpoints, y ahí compensa de sobra. Aquí todavía no: con un solo uso, un
// helper compartido sería una indirección sin beneficio.
//
// (El robot de mejores prácticas propuso el 2026-09-25 unificar esto con el
// manejo de errores de crear-checkout-stripe.js. Se revisó y se descartó: no
// son la misma idea. Esto CLASIFICA fallos de servicio en un mensaje para el
// usuario; aquello DETECTA una condición concreta y recuperable —un cliente
// de Stripe que ya no existe— para reintentar. Lo único común es el
// try/JSON.parse del cuerpo de error, cinco líneas. Unirlos habría hecho el
// código más difícil de leer, no menos.)
function clasificarFalloProveedor(status, textoCrudo) {
  let tipo = "", mensajeProveedor = "";
  try {
    const cuerpo = JSON.parse(textoCrudo);
    tipo = cuerpo?.error?.type || "";
    mensajeProveedor = cuerpo?.error?.message || "";
  } catch (e) {
    mensajeProveedor = "";
  }
  const dice = (t) => mensajeProveedor.toLowerCase().includes(t);

  // Saldo agotado. Anthropic lo devuelve como invalid_request_error (400),
  // no como un 402/403, así que hay que reconocerlo por el mensaje — un 400
  // a secas sí sería un fallo nuestro (imagen mal formada, etc.).
  if (dice("credit balance") || dice("billing") || dice("purchase credits")) {
    return { status: 503, codigo: "sin_credito",
      error: "La identificación automática está sin servicio ahora mismo." };
  }
  // Límite de peticiones o modelo saturado: temporal, se reintenta luego.
  if (status === 429 || status === 529 || tipo === "overloaded_error" || tipo === "rate_limit_error") {
    return { status: 503, codigo: "saturado",
      error: "La identificación automática está saturada ahora mismo; inténtalo en unos minutos." };
  }
  return { status: 502, codigo: "fallo_proveedor",
    error: "La identificación automática ha fallado." };
}

// Llamadas de este usuario a este endpoint desde `desde` (ISO), o null si
// no se puede saber (sin service_role, tabla sin crear, red). Con null se
// responde 503 (falla cerrado, auditoría 2026-11-30): la identificación es
// una ayuda opcional y la captura se guarda a mano igual. `userId`
// sale del JWT verificado por Supabase y aun así se codifica (supabase.md
// D14).
async function contarUsos(env, userId, desde, { soloOk = false } = {}) {
  if (!userId || !env.SUPABASE_SERVICE_ROLE_KEY) return null;
  try {
    const resp = await fetchConTiempo(
      `${SUPABASE_URL}/rest/v1/uso_claude?select=id&funcion=eq.${FUNCION_USO}` +
        `&user_id=eq.${encodeURIComponent(userId)}&creado_en=gte.${encodeURIComponent(desde)}` +
        (soloOk ? "&ok=eq.true" : ""),
      {
        method: "HEAD",
        headers: {
          apikey: env.SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
          Prefer: "count=exact",
        },
      }
    );
    if (!resp.ok) return null;
    const total = Number(resp.headers.get("content-range")?.split("/")?.[1]);
    return Number.isFinite(total) ? total : null;
  } catch (e) {
    return null;
  }
}

// Fila de public.uso_claude (mismas columnas que registrarUsoClaude de
// functions/_lib/uso-claude.js, comun claude-api.md C5).
const entero = (v) => (Number.isFinite(v) ? Math.trunc(v) : 0);
function filaUso({ modelo = MODELO, usage = null, ok = true, codigo = null, userId = null } = {}) {
  const u = usage || {};
  return {
    funcion: FUNCION_USO, modelo,
    input_tokens: entero(u.input_tokens), output_tokens: entero(u.output_tokens),
    cache_creation_input_tokens: entero(u.cache_creation_input_tokens),
    cache_read_input_tokens: entero(u.cache_read_input_tokens),
    max_tokens: MAX_TOKENS, ok: ok !== false, codigo: codigo ?? null, user_id: userId ?? null,
  };
}
const cabecerasServicio = (env, extra = {}) => ({
  apikey: env.SUPABASE_SERVICE_ROLE_KEY,
  Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
  "content-type": "application/json",
  ...extra,
});

// Reserva el uso ANTES de llamar a Anthropic (auditoría 2026-11-30): la
// fila cuenta ya para el tope diario (ok=false, codigo "en_curso"), así
// que unas cuantas peticiones a la vez no se cuelan todas. Devuelve el id
// o null; con null no se llama a Claude (falla cerrado).
async function reservarUso(env, userId) {
  try {
    const resp = await fetchConTiempo(`${SUPABASE_URL}/rest/v1/uso_claude?select=id`, {
      method: "POST",
      headers: cabecerasServicio(env, { Prefer: "return=representation" }),
      body: JSON.stringify(filaUso({ ok: false, codigo: "en_curso", userId })),
    });
    if (!resp.ok) {
      console.error(`identificar-captura: no se pudo reservar el uso (HTTP ${resp.status})`);
      return null;
    }
    const filas = await resp.json();
    return filas?.[0]?.id ?? null;
  } catch (e) {
    console.error(`identificar-captura: no se pudo reservar el uso: ${String(e)}`);
    return null;
  }
}

// Completa la fila reservada con el resultado real. Nunca lanza ni cambia la
// respuesta; si falla, la fila se queda como "en_curso" (cuenta para el día,
// no para el mes).
function cerrarUso(env, ctx, id, datos) {
  const p = (async () => {
    try {
      const resp = await fetchConTiempo(`${SUPABASE_URL}/rest/v1/uso_claude?id=eq.${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: cabecerasServicio(env, { Prefer: "return=minimal" }),
        body: JSON.stringify(filaUso(datos)),
      });
      if (!resp.ok) console.warn(`uso_claude: HTTP ${resp.status} al completar la fila ${id}`);
    } catch (e) {
      console.warn(`uso_claude: fallo al completar la fila ${id}: ${String(e)}`);
    }
  })();
  if (typeof ctx?.waitUntil === "function") { ctx.waitUntil(p); return Promise.resolve(); }
  return p;
}

// Hora de Madrid a propósito (ZONA_NEGOCIO): el cupo mensual es del negocio.
// Partes de fecha/hora de `fecha` en hora de Madrid.
function partesMadrid(fecha) {
  const p = {};
  for (const { type, value } of new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Madrid", hourCycle: "h23", // a propósito (ZONA_NEGOCIO)
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(fecha)) p[type] = Number(value);
  return p;
}

// Instante (Date) en que empezó el mes natural en curso en Madrid: el día 1
// a las 00:00 hora de Madrid (CET o CEST según la fecha). Exportada para el
// test.
export function inicioMesMadrid(ahora = new Date()) {
  const { year, month } = partesMadrid(ahora);
  // Primera aproximación: medianoche UTC del día 1; se corrige con el
  // desfase que tenga Madrid en ese momento (1 o 2 horas).
  const aprox = Date.UTC(year, month - 1, 1);
  const m = partesMadrid(new Date(aprox));
  const desfase = Date.UTC(m.year, m.month - 1, m.day, m.hour, m.minute, m.second) - aprox;
  return new Date(aprox - desfase);
}

// Mismo criterio de acceso que el paywall de la app: se llama a la propia
// mi_estado_suscripcion() con el token del usuario (no con service_role),
// así que el bypass del admin, los accesos permanentes, los 14 días de
// prueba y las suscripciones trialing/active son exactamente los mismos y
// no hay una segunda copia de la regla que pueda divergir. Devuelve true,
// false, o null si no se pudo saber (red, RPC caída): con null se responde
// 503 "sin_comprobar" (falla cerrado desde la auditoría del 2026-11-30;
// antes se dejaba pasar y cualquiera gastaba mientras la RPC fallaba).
async function tieneAcceso(token) {
  try {
    const resp = await fetchConTiempo(`${SUPABASE_URL}/rest/v1/rpc/mi_estado_suscripcion`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: "{}",
    });
    if (!resp.ok) return null;
    const estado = await resp.json();
    if (estado?.con_acceso === true) return true;
    if (estado?.con_acceso === false) return false;
    return null;
  } catch (e) {
    return null;
  }
}

function json(status, obj) {
  return new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json" } });
}

// Rasgos para distinguir especies parecidas, escritos a mano (no de
// memoria del modelo). Se usan en el prompt fijo y, cuando el aprendizaje
// semanal publica una confusión «dijo X y era Y», detrás de esa línea con
// los rasgos de Y (textoConfusiones). Claves = claveEspecie() del nombre.
// Espáridos rojizos (2026-12-13, Mikel: «No ha detectado la breca en
// ninguna de las dos fotos»; el 2026-12-06 otra breca salió como «Pargo»).
// «El carmín de la branquia» es de Mikel, pescador con experiencia.
export const RASGOS_ESPECIE = {
  breca: "Breca (Pagellus erythrinus): rosa-rojiza, con el borde del opérculo y la branquia de color carmín intenso (\"el carmín de la branquia\"), puntitos azules en la parte alta de los costados cuando está fresca, SIN mancha negra en el nacimiento de la pectoral ni al principio de la línea lateral; cuerpo más bajo y alargado que el pargo y hocico más puntiagudo.",
  besugo: "Besugo (Pagellus bogaraveo): gris rojizo, ojo muy grande y una mancha negra grande al principio de la línea lateral, encima de la pectoral; sin el carmín de la branquia de la breca.",
  aligote: "Aligote (Pagellus acarne): rosado plateado y más pálido, con una mancha oscura en la axila (base) de la aleta pectoral; sin el carmín de la branquia de la breca.",
  pargo: "Pargo (Pagrus pagrus): rosa-rojo también con puntitos azules, pero de cuerpo más alto, perfil de la frente empinado y puntas de la cola blanquecinas; sin el carmín de la branquia de la breca.",
  sargo: "Sargo (Diplodus sargus): gris plateado con bandas verticales oscuras y una mancha negra en el pedúnculo de la cola; nunca rosa-rojizo.",
};
const ROJIZOS = ["breca", "besugo", "aligote", "pargo", "sargo"];

export const PROMPT_IDENTIFICACION = `Eres un asistente de pesca recreativa en España. Te doy una foto de un pez recién pescado.

Identifica, si puedes:
- "especie": el nombre común en español más probable, el oficial de España y uno solo (ej. "Lubina", "Sargo", "Congrio", "Calamar / chipirón", "Breca"; nunca "Pandora" ni "Pagel" para la breca). Si no estás razonablemente seguro de la especie, pon "" (cadena vacía) — no adivines al azar.
- "cientifico": el nombre científico de esa especie (ej. "Pagellus erythrinus"), o "" si "especie" es "".
- "talla_cm": longitud aproximada en centímetros, SOLO si en la foto hay algo que sirva de referencia real de escala (una mano, un aparejo o cebo de tamaño reconocible, el suelo con baldosas, etc.). Si no hay ninguna referencia de escala fiable en la imagen, pon null — nunca inventes un número de talla sin base real en la foto.
- "peso_g": peso aproximado en gramos, estimado a partir de la especie y la talla — pon null si talla_cm es null o la especie es incierta.
- "confianza": "alta", "media" o "baja", tu propia confianza en el conjunto de la estimación.

Peces alargados como serpientes (2026-11-10: dos congrios pescados en el mar se tomaron por anguilas). Distínguelos así:
- Congrio: boca grande que llega por lo menos al centro del ojo; la mandíbula de ARRIBA sobresale un poco o igual que la de abajo; la aleta dorsal empieza muy cerca de la punta de la aleta pectoral; borde oscuro en las aletas dorsal y anal; gris o gris oscuro por encima y claro por debajo; ojo grande. Es de mar y roca: es lo habitual pescando en el mar.
- Anguila: la mandíbula de ABAJO más larga que la de arriba; la aleta dorsal empieza mucho más atrás, bastante después de la pectoral; ojo pequeño; pardo, verdoso o amarillento (o plateada); sobre todo de ríos y estuarios. Es especie protegida en España: dilo solo si lo ves claro.
- Morena: sin aletas pectorales, dibujo jaspeado o moteado y dientes muy visibles.
Si no se distinguen la boca ni dónde empieza la dorsal, pon la más probable en el mar (congrio) y confianza "baja".

Espáridos rosados o rojizos (breca, besugo, aligote, pargo) y el sargo. Mira primero el borde del opérculo, la base de la pectoral y el principio de la línea lateral:
${ROJIZOS.map((k) => `- ${RASGOS_ESPECIE[k]}`).join("\n")}
Un espárido rosa-rojizo con el carmín en la branquia y sin manchas negras es una breca. Si dudas entre ellos, pon el más probable con confianza "media" o "baja" en vez de "".

Responde ÚNICAMENTE con el JSON, sin texto antes ni después:
{"especie": "...", "cientifico": "...", "talla_cm": ..., "peso_g": ..., "confianza": "..."}`;

// Cuerpo de la petición a la API de mensajes. Lo usan este endpoint y el
// script de evaluación (scripts/eval-identificacion/evaluar.mjs), para que
// la comparación entre modelos sea con la petición real.
// Errores frecuentes que ha aprendido el aprendizaje semanal (calibración de
// talla-foto: confusiones de especie con muestra suficiente): se añaden al
// final del prompt para que no se repitan.
export function textoConfusiones(confusiones = []) {
  const lista = (confusiones || []).filter((c) => c?.dijo && c?.era).slice(0, 8);
  if (!lista.length) return "";
  // Los rasgos de la especie correcta, si están escritos y no van ya en el
  // prompt fijo (los espáridos rojizos ya van).
  const rasgos = (era) => {
    const k = claveEspecie(era);
    return RASGOS_ESPECIE[k] && !ROJIZOS.includes(k) ? ` ${RASGOS_ESPECIE[k]}` : "";
  };
  return `\n\nErrores que has cometido otras veces con fotos de pescadores (revísalos antes de responder):\n${lista.map((c) => `- Dijiste "${c.dijo}" y era "${c.era}" (${c.n} veces).${rasgos(c.era)}`).join("\n")}`;
}

export function cuerpoPeticion({ imagenBase64, tipoMime, modelo = MODELO, confusiones = CALIBRACION_TALLA?.confusiones || [] }) {
  const ajustes = AJUSTES_MODELO[modelo];
  if (!ajustes) throw new Error(`modelo sin ajustes: ${modelo}`);
  const cuerpo = {
    model: modelo,
    max_tokens: ajustes.maxTokens,
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: tipoMime || "image/jpeg", data: imagenBase64 } },
          { type: "text", text: PROMPT_IDENTIFICACION + textoConfusiones(confusiones) },
        ],
      },
    ],
  };
  // effort no existe en Haiku 4.5 (daría error); en Haiku 5.5 es el mando
  // del pensamiento.
  if (ajustes.esfuerzo) cuerpo.output_config = { effort: ajustes.esfuerzo };
  return cuerpo;
}

// Interpreta una respuesta 200 de la API. stop_reason primero (comun
// claude-api.md C4): "max_tokens" = JSON incompleto, "refusal" = el filtro
// de seguridad de Haiku 5.5 rechazó la petición (HTTP 200 con el contenido
// vacío o parcial; Haiku 5.5 no tiene fallback en servidor). En los dos
// casos el contenido no vale. Si no, el texto se lee de los bloques de tipo
// "text": con pensamiento adaptativo la respuesta puede empezar por bloques
// "thinking", así que content[0] ya no es necesariamente la respuesta.
export function interpretarRespuesta(datos) {
  if (datos?.stop_reason === "max_tokens") return { codigo: "respuesta_cortada" };
  if (datos?.stop_reason === "refusal") return { codigo: "rechazada" };
  const texto = (datos?.content || [])
    .filter((b) => b?.type === "text" && typeof b.text === "string")
    .map((b) => b.text)
    .join("\n");
  const match = texto.match(/\{[\s\S]*\}/);
  let r = {};
  try {
    r = match ? JSON.parse(match[0]) : {};
  } catch (e) {
    return { codigo: "respuesta_invalida" };
  }
  return {
    resultado: {
      especie: typeof r.especie === "string" && r.especie.trim() ? r.especie.trim() : null,
      cientifico: typeof r.cientifico === "string" && r.cientifico.trim() ? r.cientifico.trim().slice(0, 80) : null,
      talla_cm: typeof r.talla_cm === "number" ? r.talla_cm : null,
      peso_g: typeof r.peso_g === "number" ? r.peso_g : null,
      confianza: r.confianza || null,
    },
  };
}

export async function onRequestPost(context) {
  const auth = context.request.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return json(401, { error: "falta la sesión" });
  const token = auth.slice(7);

  const verifResp = await fetchConTiempo(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${token}` },
  });
  if (!verifResp.ok) return json(401, { error: "sesión no válida" });
  // Para atribuir el gasto de Claude al usuario y contar sus topes; si no se
  // puede leer, se registra sin user_id (nunca cambia la respuesta).
  let userId = null;
  try {
    userId = (await verifResp.json())?.id || null;
  } catch (e) {
    userId = null;
  }

  if (!context.env.ANTHROPIC_API_KEY) {
    // 503 + codigo, no 500: para quien usa la app es exactamente el mismo
    // caso que el saldo agotado (la ayuda no está, la captura se guarda a
    // mano igual), y el smoke test lo trata igual.
    console.error("identificar-captura: falta ANTHROPIC_API_KEY en el entorno");
    return json(503, { codigo: "sin_configurar", disponible: false,
      error: "La identificación automática no está configurada." });
  }

  // El cuerpo se lee antes para saber si es el modo «record» de Escamas.
  let cuerpo;
  try {
    cuerpo = await context.request.json();
  } catch (e) {
    cuerpo = undefined;
  }
  const modoRecord = cuerpo?.modo === "record";

  const [acceso, usosDia, usosMes] = await Promise.all([
    tieneAcceso(token),
    contarUsos(context.env, userId, new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()),
    contarUsos(context.env, userId, inicioMesMadrid().toISOString(), { soloOk: true }),
  ]);

  // Sin suscripción activa (ni prueba, ni admin, ni acceso permanente): la
  // app ya le manda a suscripcion.html, pero el endpoint no puede fiarse de
  // eso — es quien gasta.
  // Escamas: competir por el récord es del concurso, abierto a cualquier
  // concursante (también del plan gratis); los topes son los mismos.
  if (acceso === false && !modoRecord) {
    return json(403, { codigo: "sin_suscripcion", disponible: false,
      error: "La identificación automática es parte de la suscripción." });
  }
  // Falla cerrado: sin saber si tiene acceso o cuánto ha gastado, no se
  // llama a Claude. 503 + codigo: la app lo trata como "la ayuda no está",
  // y la captura se rellena a mano.
  if ((acceso === null && !modoRecord) || usosDia === null || usosMes === null || !userId) {
    console.error(`identificar-captura: no se pudo comprobar ${acceso === null ? "la suscripción" : "el uso"}; no se llama a Claude`);
    return json(503, { codigo: "sin_comprobar", disponible: false,
      error: "La identificación automática no está disponible ahora mismo." });
  }

  if (usosDia >= LIMITE_DIARIO) {
    return json(429, { codigo: "limite_diario", disponible: false,
      error: "Has llegado al límite diario de identificaciones automáticas." });
  }
  if (usosMes >= LIMITE_MENSUAL) {
    return json(429, { codigo: "limite_mensual", disponible: false,
      limite_mes: LIMITE_MENSUAL, restantes_mes: 0,
      error: `Has usado las ${LIMITE_MENSUAL} identificaciones automáticas de este mes.` });
  }

  if (cuerpo === undefined) return json(400, { error: "cuerpo inválido" });
  if (modoRecord) return verificarRecord(context, userId, cuerpo);
  const { imagenBase64, tipoMime } = cuerpo;
  if (!imagenBase64) return json(400, { error: "falta la imagen" });

  const idUso = await reservarUso(context.env, userId);
  if (idUso === null) {
    return json(503, { codigo: "sin_comprobar", disponible: false,
      error: "La identificación automática no está disponible ahora mismo." });
  }

  let usoRegistrado = false;
  try {
    const resp = await fetchConTiempo("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": context.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify(cuerpoPeticion({ imagenBase64, tipoMime })),
    }, TIEMPO.claude);
    if (!resp.ok) {
      const textoCrudo = await resp.text();
      // El cuerpo del proveedor se queda SOLO en el log del Worker (para
      // poder diagnosticar), nunca viaja al cliente.
      console.error(`identificar-captura: Anthropic HTTP ${resp.status}: ${textoCrudo}`);
      const c = clasificarFalloProveedor(resp.status, textoCrudo);
      usoRegistrado = true;
      await cerrarUso(context.env, context, idUso, { usage: null, ok: false, codigo: c.codigo, userId });
      return json(c.status, { codigo: c.codigo, disponible: false, error: c.error });
    }
    const datos = await resp.json();
    const interpretado = interpretarRespuesta(datos);
    usoRegistrado = true;
    await cerrarUso(context.env, context, idUso, {
      modelo: datos?.model || MODELO, usage: datos?.usage, userId,
      ...(interpretado.codigo ? { ok: false, codigo: interpretado.codigo } : {}),
    });
    if (interpretado.codigo === "respuesta_cortada") {
      console.error(`identificar-captura: respuesta cortada por max_tokens (${MAX_TOKENS})`);
      return json(502, { codigo: "respuesta_cortada", disponible: false,
        error: "La identificación automática ha fallado." });
    }
    if (interpretado.codigo === "rechazada") {
      // Rechazo del filtro de seguridad: no es un fallo de la app ni se
      // reintenta (C8); se dice en tono neutro y se rellena a mano.
      console.warn(`identificar-captura: rechazada (${datos?.stop_details?.category ?? "sin categoría"})`);
      return json(422, { codigo: "rechazada", disponible: false,
        error: "No se ha podido analizar esta foto." });
    }
    if (interpretado.codigo) {
      // respuesta_invalida: JSON mal formado. Queda en uso_claude con su
      // nombre; al cliente, el fallo genérico de siempre.
      return json(502, { codigo: "fallo_proveedor", disponible: false,
        error: "La identificación automática ha fallado." });
    }

    return json(200, {
      ...aplicarCalibracion(interpretado.resultado, CALIBRACION_TALLA),
      limite_mes: LIMITE_MENSUAL,
      // Contando la de ahora (aún no está en uso_claude: se escribe con
      // waitUntil). null si no se pudo contar.
      restantes_mes: usosMes === null ? null : Math.max(0, LIMITE_MENSUAL - usosMes - 1),
    });
  } catch (e) {
    // Fallo de red/parseo por nuestro lado: mismo criterio, el detalle al
    // log y al cliente solo algo que pueda leer sin alarmarse.
    console.error(`identificar-captura: fallo inesperado: ${String(e)}`);
    if (!usoRegistrado) {
      await cerrarUso(context.env, context, idUso, { usage: null, ok: false, codigo: "fallo_proveedor", userId });
    }
    return json(502, { codigo: "fallo_proveedor", disponible: false,
      error: "La identificación automática ha fallado." });
  }
}

// --- Récord de Escamas (2026-12-24) ----------------------------------------------
// POST { modo: "record", publicacion_id, largo_cm, peso_kg, foto_bascula }.
// Las fotos se leen del bucket (la de la publicación y la de la báscula), la
// IA solo lee la cinta y la báscula, y el veredicto (tolerancias fijas, sin
// IA) lo da veredictoRecord(). Se guarda en escamas_records con service_role.
async function verificarRecord(context, userId, cuerpo) {
  const { env, request } = context;
  if (!escamasActivo(env)) return json(409, { codigo: "escamas_apagado", disponible: false, error: "Escamas no está activo." });
  if (!env.SUPABASE_SERVICE_ROLE_KEY) return json(503, { codigo: "sin_configurar", disponible: false, error: "No disponible." });
  const v = validarPeticionRecord(cuerpo, userId);
  if (!v.ok) return json(400, { codigo: v.error, error: "Datos del récord no válidos." });
  const db = clienteServicio(env);
  let prep;
  try {
    const [especiesDatos, pesoLongitud] = await Promise.all([
      leerAssetJson(env, new URL("/assets/datos/especies.json", request.url).toString()),
      leerAssetJson(env, new URL("/assets/datos/peso-longitud.json", request.url).toString()),
    ]);
    prep = await prepararRecord({ db, userId, datos: v.datos, especiesDatos, pesoLongitud });
  } catch (e) {
    console.error(`identificar-captura (récord): ${String(e)}`);
    return json(503, { codigo: "sin_comprobar", disponible: false, error: "No disponible ahora mismo." });
  }
  if (!prep.ok) return json(prep.status, { codigo: prep.error, error: "No se puede competir con esta captura." });
  const { pub, params, devuelta } = prep.contexto;
  let imagenes;
  try {
    imagenes = [{ data: await fotoBase64(env, pub.foto_path), mime: "image/jpeg" }];
    if (params && !devuelta) imagenes.push({ data: await fotoBase64(env, v.datos.foto_bascula), mime: "image/jpeg" });
  } catch (e) {
    console.error(`identificar-captura (récord): fotos ${String(e)}`);
    return json(404, { codigo: "foto", error: "No se encuentra la foto." });
  }

  const idUso = await reservarUso(env, userId);
  if (idUso === null) return json(503, { codigo: "sin_comprobar", disponible: false, error: "No disponible ahora mismo." });
  try {
    const resp = await fetchConTiempo("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify(cuerpoPeticionRecord({ imagenes, modelo: MODELO, ajustes: AJUSTES_MODELO[MODELO] })),
    }, TIEMPO.claude);
    if (!resp.ok) {
      const textoCrudo = await resp.text();
      console.error(`identificar-captura (récord): Anthropic HTTP ${resp.status}: ${textoCrudo}`);
      const c = clasificarFalloProveedor(resp.status, textoCrudo);
      await cerrarUso(env, context, idUso, { usage: null, ok: false, codigo: c.codigo, userId });
      return json(c.status, { codigo: c.codigo, disponible: false, error: c.error });
    }
    const datos = await resp.json();
    const r = interpretarRecord(datos);
    await cerrarUso(env, context, idUso, { modelo: datos?.model || MODELO, usage: datos?.usage, userId, ...(r.codigo ? { ok: false, codigo: r.codigo } : {}) });
    if (r.codigo) return json(r.codigo === "rechazada" ? 422 : 502, { codigo: r.codigo, disponible: false, error: "No se ha podido verificar el récord." });
    const veredicto = await guardarRecord({ db, userId, datos: v.datos, contexto: prep.contexto, ia: r.resultado });
    return json(200, { ...veredicto, ia: r.resultado });
  } catch (e) {
    console.error(`identificar-captura (récord): fallo inesperado: ${String(e)}`);
    await cerrarUso(env, context, idUso, { usage: null, ok: false, codigo: "fallo_proveedor", userId });
    return json(502, { codigo: "fallo_proveedor", disponible: false, error: "No se ha podido verificar el récord." });
  }
}
