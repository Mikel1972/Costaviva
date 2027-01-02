// functions/avisar-ciclo-vida.js
// Endpoint de los emails del ciclo de vida tras el alta (2027-01-02). Todo
// lo que hace y sus guardas están en functions/_lib/ciclo-vida-envio.js;
// aquí solo el secreto y la configuración de precios. Lo llama cada 30 min
// .github/workflows/notificar-altas.yml con X-Cron-Secret. APAGADO salvo
// CICLO_VIDA_ACTIVO=true en Cloudflare Pages.

import { secretoValido } from "./_lib/secreto.js";
import CONFIG_PRECIOS from "./_lib/precios-zonas.json";
import { ejecutarCicloVida } from "./_lib/ciclo-vida-envio.js";

function json(cuerpo, status = 200) {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
}

export async function onRequestPost(context) {
  const { env, request } = context;
  if (!secretoValido(request.headers.get("X-Cron-Secret"), env.CRON_SECRET)) return json({ error: "no autorizado" }, 401);
  const { status, cuerpo } = await ejecutarCicloVida({ env, config: CONFIG_PRECIOS });
  return json(cuerpo, status);
}
