// scripts/vigia/visitas-sin-altas.mjs — «visitas sin altas» (2026-12-31).
//
// Segunda comprobación del vigía del alta, sin navegador: si en las últimas
// 48 h (por días UTC, como visitas_publicas) /empieza y /login tuvieron 40
// visitas o más y no hay NINGUNA cuenta nueva, el alta está rota aunque los
// botones parezcan funcionar (p. ej. Supabase rechaza el alta por dentro, o
// el email no llega). Es lo que pasó desde el 19/12.
//
// Solo lectura de producción con SUPABASE_SERVICE_ROLE_KEY (GET por REST,
// como scripts/kpis/recoger.mjs). En el log y en el resumen, solo los dos
// números: nunca emails, ids ni filas.
import { appendFileSync } from "node:fs";
import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";
import { SUPABASE, PAGINAS_ALTA, desdeVentana, sumarVisitas, contarAltas, reglaVisitasSinAltas, HORAS_VENTANA, MIN_VISITAS } from "./alta-logica.mjs";

async function leer(url, key) {
  const cab = { apikey: key, Authorization: `Bearer ${key}` };
  const desde = desdeVentana();
  const r = await fetchConTiempo(`${url}/rest/v1/visitas_publicas?select=dia,pagina,visitas&dia=gte.${desde}&pagina=in.(${PAGINAS_ALTA.join(",")})`, { headers: cab }, TIEMPO.lote);
  if (!r.ok) throw new Error(`visitas_publicas: HTTP ${r.status}`);
  const visitas = sumarVisitas(await r.json(), desde);
  let altas = 0;
  for (let page = 1; page < 50; page++) {
    const u = await fetchConTiempo(`${url}/auth/v1/admin/users?page=${page}&per_page=1000`, { headers: cab }, TIEMPO.lote);
    if (!u.ok) throw new Error(`auth admin users: HTTP ${u.status}`);
    const lista = (await u.json()).users ?? [];
    altas += contarAltas(lista, `${desde}T00:00:00Z`);
    if (lista.length < 1000) break;
  }
  return { visitas, altas, desde };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const url = process.env.SUPABASE_URL || SUPABASE;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  let res;
  if (!key) res = { resultado: "FALLO", detalle: "falta el secret SUPABASE_SERVICE_ROLE_KEY: no se pueden leer visitas ni altas" };
  else {
    try {
      const d = await leer(url, key);
      res = { ...reglaVisitasSinAltas(d), desde: d.desde };
    } catch (e) {
      res = { resultado: "FALLO", detalle: `no se pudo leer producción (${String(e.message).slice(0, 80)})` };
    }
  }
  const linea = `${res.resultado === "OK" ? "✅" : "❌"} Visitas sin altas (desde ${res.desde || "?"} UTC, umbral ${MIN_VISITAS} visitas en ${HORAS_VENTANA} h): ${res.detalle}`;
  console.log(linea);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Visitas sin altas\n\n${linea}\n\n`);
  if (res.resultado !== "OK") { console.log(`::error::${res.detalle}`); process.exit(1); }
}
