// scripts/seo/informe-paises.mjs — bloque «Search Console por país» del
// email diario (daily-report.yml). Sin IA y sin coste: Nueva Zelanda, España
// y Portugal, 7 días cerrados frente a los 7 anteriores, y top 3 de búsquedas
// y páginas de Nueva Zelanda. Formato en informe-paises-lib.mjs.
//
// Solo email: el texto se escribe en el fichero que se pasa como argumento
// (no en stdout), así las búsquedas no quedan en los logs del repo público ni
// en el Issue; el paso del email lo añade al final.
// Credenciales: las de Google del paso de autenticación del informe (Workload
// Identity Federation, sin clave guardada).
import { writeFileSync } from "node:fs";
import { MERCADOS, filtroPais, ultimoDiaCerrado, ventanas, formatearSeccion } from "./informe-paises-lib.mjs";
import { sumarDias } from "./efectividad-lib.mjs";
import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";

const fichero = process.argv[2];
if (!fichero) {
  console.error("Uso: node informe-paises.mjs <fichero-de-salida>");
  process.exit(2);
}
// Hora de Madrid a propósito, como efectividad.mjs: el informe sale de
// mañana en España.
const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());

let texto;
try {
  const { GoogleAuth } = await import("google-auth-library");
  const auth = new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/webmasters.readonly"] });
  const token = (await (await auth.getClient()).getAccessToken()).token;
  const cab = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const sites = await (await fetchConTiempo("https://www.googleapis.com/webmasters/v3/sites", { headers: cab }, TIEMPO.lote)).json();
  const sitio = sites.siteEntry?.[0]?.siteUrl;
  if (!sitio) throw new Error("la cuenta de servicio no ve ninguna propiedad");
  const consulta = async (desde, hasta, dimensions, rowLimit, pais) => {
    const cuerpo = { startDate: desde, endDate: hasta, dimensions, rowLimit, dataState: "final", ...(pais ? { dimensionFilterGroups: filtroPais(pais) } : {}) };
    const r = await fetchConTiempo(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(sitio)}/searchAnalytics/query`, {
      method: "POST", headers: cab, body: JSON.stringify(cuerpo),
    }, TIEMPO.lote);
    if (!r.ok) throw new Error(`Search Console ${r.status}`);
    return (await r.json()).rows || [];
  };

  const ultimo = ultimoDiaCerrado(await consulta(sumarDias(hoy, -10), hoy, ["date"], 20), hoy);
  const v = ventanas(ultimo);
  const mercados = [];
  for (const m of MERCADOS) {
    try {
      const dato = {
        nombre: m.nombre,
        actual: await consulta(v.actual.desde, v.actual.hasta, [], 1, m.pais),
        anterior: await consulta(v.anterior.desde, v.anterior.hasta, [], 1, m.pais),
      };
      if (m.detalle) {
        dato.busquedas = await consulta(v.actual.desde, v.actual.hasta, ["query"], 3, m.pais);
        dato.paginas = await consulta(v.actual.desde, v.actual.hasta, ["page"], 3, m.pais);
      }
      mercados.push(dato);
    } catch (e) {
      mercados.push({ nombre: m.nombre, error: e.message });
      process.exitCode = 1;
    }
  }
  texto = formatearSeccion({ ultimo, mercados });
} catch (e) {
  texto = `- Search Console por país: N/D (${e.message})`;
  process.exitCode = 1;
}
writeFileSync(fichero, texto + "\n");
console.log(`Bloque por país escrito (${texto.split("\n").length} líneas; solo va en el email).`);
