// functions/cuentas-inactivas.js
// POST /cuentas-inactivas (X-Cron-Secret): pasada semanal de cuentas
// inactivas (RGPD R9; lógica y reglas en _lib/cuentas-inactivas.js). La
// llama .github/workflows/cuentas-inactivas.yml.
// Cuerpo: { modo: "contar" | "aplicar" }. Escribe (emails y borrados) solo
// con "aplicar" Y CUENTAS_INACTIVAS_ACTIVO=true en Cloudflare Pages.
// La respuesta no lleva recuentos (el registro de Actions es público).
import { secretoValido } from "./_lib/secreto.js";
import { ejecutarPasada } from "./_lib/cuentas-inactivas.js";

function json(cuerpo, status = 200) {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
}

export async function onRequestPost({ request, env }) {
  if (!secretoValido(request.headers.get("X-Cron-Secret"), env.CRON_SECRET)) {
    return json({ error: "no autorizado" }, 401);
  }
  let cuerpo = {};
  try { cuerpo = await request.json(); } catch { cuerpo = {}; }
  const modo = cuerpo?.modo === "aplicar" ? "aplicar" : "contar";
  try {
    const { status, cuerpo: salida } = await ejecutarPasada({ env, modo });
    return json(salida, status);
  } catch (e) {
    console.error(`cuentas-inactivas: ${String(e.message || e)}`);
    return json({ ok: false, error: "fallo" }, 500);
  }
}
