// functions/registrar-presion.js
// Guarda, una vez por hora:
//   1) una lectura real de presión atmosférica por spot (Fase 4 del plan
//      de mejoras) — para que la tendencia de presión se pueda calcular
//      contra historia real, no solo comparando dentro del mismo
//      forecast de Open-Meteo (calcularPresion() en prevision.js).
//   2) el coeficiente de marea real por spot (coeficientePorSpot() en
//      prevision.js) — MOVIDO AQUÍ el 2026-09-13 tras dos intentos
//      fallidos de calcularlo dentro de /prevision en cada petición: la
//      ventana de datos ancha que necesita (~24 días, para cubrir un
//      ciclo vivas-muertas completo) daba primero 503 (payload
//      demasiado grande) y, tras reducirlo a una sola variable, seguía
//      dando "error 1102" (límite de recursos) de forma intermitente
//      con los 95 spots a la vez. Calculándolo aquí, una vez por hora,
//      un fallo puntual solo deja el valor cacheado sin actualizar esa
//      hora (se reintenta la siguiente) — /prevision nunca falla por
//      esto, solo sirve un valor con hasta 1h de antigüedad.
//
// Llamado por .github/workflows/presion-historico.yml — que ahora hace
// VARIAS peticiones por pasada en vez de una sola (ver NUM_LOTES más
// abajo): cada petición HTTP a un Worker de Cloudflare tiene su propio
// presupuesto de CPU, así que repartir los 95 spots en lotes más
// pequeños (cada uno en su propia petición) reduce el trabajo de CPU de
// CADA petición (parsear el JSON de la Marine API + el bucle de
// coeficientePorSpot) en vez de intentar reducirlo dentro de una sola —
// eso último ya se había probado (ver más abajo) y seguía dando 1102
// intermitente con los 95 spots de golpe.
//
// Protegido con un secreto compartido (cabecera X-Cron-Secret, variable
// de entorno CRON_SECRET en Cloudflare Pages) para que no sea un
// endpoint de escritura abierto al público — ver la nota de seguridad en
// supabase/migrations/20260912220000_presion_historico.sql sobre el
// riesgo residual aceptado (la anon key es pública por diseño).
// (Ese riesgo residual ya no se acepta desde 2026-10-07: ver más abajo.)

import { secretoValido } from "./_lib/secreto.js";
import { SPOTS, SPOTS_ES, coeficientePorSpot, pedirPorZona } from "./prevision.js";
import { zonaDeSpot } from "../assets/js/regiones.js";
import { pedirDatosMeteo } from "./_lib/fuentes.js";
import { fetchConTiempo, TIEMPO } from "./_lib/fetch-con-tiempo.js";

const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";
// Escrituras con SUPABASE_SERVICE_ROLE_KEY (secreto de Cloudflare Pages, el
// mismo que ya usan notificar-altas.js / stripe-webhook.js / rayos-cerca.js),
// no con la anon key: desde 2026-10-07 presion_historico y
// coeficiente_marea_actual no tienen policy de escritura para anon
// (migración ..._escrituras_solo_service_role.sql, estándar D7 de
// Mikel1972/comun). Con la anon key fija en el código cualquiera podía
// escribir directamente por REST saltándose el X-Cron-Secret de esta Function.

// Número de peticiones en las que se reparte el cálculo de coeficientes
// (la parte pesada — ver comentario de arriba). La parte de presión
// (ligera, un único valor "current" por spot) sigue yendo siempre
// entera en la petición sin `?lote=`.
const NUM_LOTES_COEFICIENTES = 4;

export async function onRequestPost(context) {
  const secretoEsperado = context.env.CRON_SECRET;
  const secretoRecibido = context.request.headers.get("X-Cron-Secret");
  if (!secretoValido(secretoRecibido, secretoEsperado)) {
    return new Response(JSON.stringify({ error: "no autorizado" }), {
      status: 401,
      headers: { "content-type": "application/json" },
    });
  }
  const serviceRoleKey = context.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) {
    // Nunca se cae a la anon key: sin service_role no se escribe.
    return new Response(JSON.stringify({ ok: false, error: "Falta SUPABASE_SERVICE_ROLE_KEY" }), {
      status: 503,
      headers: { "content-type": "application/json" },
    });
  }

  const lote = new URL(context.request.url).searchParams.get("lote");

  // Las dos partes son independientes (fuentes y tablas distintas) — un
  // fallo en una no debe impedir que la otra se guarde, así que cada una
  // reporta su propio resultado en vez de que un throw corte a la otra.
  // Además, desde que se reparte en lotes, cada petición solo hace UNA
  // de las dos partes (presión si no hay `?lote=`, un lote de
  // coeficientes si lo hay) — nunca las dos a la vez.
  const resultado = { presion: null, coeficientes: null };

  if (lote === null) {
  try {
    const lats = SPOTS.map((s) => s.lat).join(",");
    const lons = SPOTS.map((s) => s.lon).join(",");
    // Solo `current` (el valor de ahora): la zona no cambia el dato, así que
    // va una sola consulta para todos los spots, con la de Madrid de siempre
    // (a propósito).
    const datos = await pedirDatosMeteo(
      "forecast",
      `latitude=${lats}&longitude=${lons}&current=pressure_msl&timezone=Europe%2FMadrid`,
      { env: context.env }
    );
    // Con más de una localización, Open-Meteo devuelve un array (uno por
    // coordenada, mismo orden que se pidió) en vez de un único objeto —
    // mismo criterio que previsionTodosSpots() en prevision.js.
    const lista = Array.isArray(datos) ? datos : [datos];
    const filas = SPOTS.map((spot, i) => ({
      spot_slug: spot.slug,
      valor_hpa: lista[i]?.current?.pressure_msl,
    })).filter((f) => Number.isFinite(f.valor_hpa));

    if (!filas.length) throw new Error("Open-Meteo no devolvió ninguna presión válida");

    const insertResp = await fetchConTiempo(`${SUPABASE_URL}/rest/v1/presion_historico`, {
      method: "POST",
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        "content-type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify(filas),
    }, TIEMPO.lote);
    if (!insertResp.ok) throw new Error(`Supabase insert HTTP ${insertResp.status}: ${await insertResp.text()}`);
    resultado.presion = { ok: true, filas: filas.length };
  } catch (e) {
    resultado.presion = { ok: false, error: String(e) };
  }
  } else {
    const numLote = Number(lote);
    if (!Number.isInteger(numLote) || numLote < 0 || numLote >= NUM_LOTES_COEFICIENTES) {
      return new Response(JSON.stringify({ error: "lote inválido" }), {
        status: 400,
        headers: { "content-type": "application/json" },
      });
    }
    // Sin los spots de NZ (fase 2 de NZ): allí el coeficiente sale de LINZ
    // (mareas-linz.js), así que pedir 24 días de Open-Meteo sería gastar
    // cuota para nada. Con NZ apagada, SPOTS_ES y SPOTS son lo mismo.
    const spotsLote = SPOTS_ES.filter((_, i) => i % NUM_LOTES_COEFICIENTES === numLote);

    try {
      // Ventana ancha (~24 días, cubre un ciclo vivas-muertas completo),
      // una sola variable — igual que se probó en real antes de mover
      // esto aquí (~1.37MB con los 95 spots de golpe, de ahí el reparto
      // en lotes de arriba: cada lote pide y parsea solo ~1/4 de eso).
      // Al correr en un cron y no en la petición de cada usuario, un
      // fallo puntual (o que esto tarde más de lo normal) no afecta a
      // nadie visitando la web esa hora.
      // Una consulta por zona horaria (los días del coeficiente son días
      // locales del spot: Canarias va aparte, ver pedirPorZona).
      const lista = await pedirPorZona(
        spotsLote,
        "marine",
        "past_days=8&forecast_days=16&hourly=sea_level_height_msl",
        { env: context.env }
      );
      const filas = spotsLote
        .map((spot, i) => ({
          spot_slug: spot.slug,
          valor: coeficientePorSpot(lista[i]?.hourly?.time || [], lista[i]?.hourly?.sea_level_height_msl || [], zonaDeSpot(spot)),
        }))
        .filter((f) => Number.isFinite(f.valor));

      if (!filas.length) throw new Error("no se pudo calcular ningún coeficiente de este lote");

      const upsertResp = await fetchConTiempo(`${SUPABASE_URL}/rest/v1/coeficiente_marea_actual?on_conflict=spot_slug`, {
        method: "POST",
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          "content-type": "application/json",
          Prefer: "resolution=merge-duplicates,return=minimal",
        },
        body: JSON.stringify(filas.map((f) => ({ ...f, actualizado_en: new Date().toISOString() }))),
      }, TIEMPO.lote);
      if (!upsertResp.ok) throw new Error(`Supabase upsert HTTP ${upsertResp.status}: ${await upsertResp.text()}`);
      resultado.coeficientes = { ok: true, lote: numLote, filas: filas.length };
    } catch (e) {
      resultado.coeficientes = { ok: false, lote: numLote, error: String(e) };
    }
  }

  const status = resultado.presion?.ok || resultado.coeficientes?.ok ? 200 : 502;
  return new Response(JSON.stringify(resultado), { status, headers: { "content-type": "application/json" } });
}
