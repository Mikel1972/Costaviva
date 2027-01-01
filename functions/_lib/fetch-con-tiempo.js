// functions/_lib/fetch-con-tiempo.js
// fetch con tiempo máximo (comun, estandares/web-y-despliegue.md W16).
//
// Toda llamada HTTP saliente de las Functions y de los robots de scripts/
// pasa por aquí, para que una fuente colgada (Open-Meteo, AEMET, un SAIH,
// Stripe, Resend, Anthropic, una cámara) no deje una Function o un robot
// esperando sin fin. La espera no gasta CPU: el límite de 10 ms del plan
// gratis (trampa 26) no cambia; lo que se evita es la petición colgada.
//
// - Sin reintentos: un POST que no es idempotente (Stripe sin
//   Idempotency-Key, Resend, Anthropic) no se repite por un tiempo agotado.
// - Al agotarse lanza un Error con name "TimeoutError", igual que un fallo
//   de red, así que los catch y los respaldos que ya había (Open-Meteo ->
//   fuentes gratuitas, siguiente fuente de la cámara...) lo tratan igual. El
//   mensaje no lleva la URL (puede llevar la apikey en la query).
// - Si quien llama trae su propia `signal`, se respetan las dos.
// - El tiempo cubre también la lectura del cuerpo (res.json(), res.body).

export const TIEMPO = Object.freeze({
  usuario: 8000, // por defecto: una persona esperando (Supabase, cámaras, APIs públicas)
  proveedor: 15000, // Stripe y Resend: POST sin reintentos
  datos: 20000, // fuentes meteorológicas lentas o con muchas coordenadas (Open-Meteo, MET, AEMET, SAIH)
  lote: 30000, // robots de scripts/ y Functions que llaman los workflows
  propia: 100000, // otra Function de Costaviva (/prevision): Cloudflare ya corta a los ~100 s
  claude: 120000, // Anthropic sin streaming
  descarga: 300000, // robots que bajan o suben ficheros grandes
});

export async function fetchConTiempo(url, opts = {}, ms = TIEMPO.usuario) {
  const o = opts || {};
  const limite = AbortSignal.timeout(ms);
  const signal = o.signal
    ? (typeof AbortSignal.any === "function" ? AbortSignal.any([o.signal, limite]) : o.signal)
    : limite;
  try {
    return await fetch(url, { ...o, signal });
  } catch (e) {
    if (limite.aborted && !o.signal?.aborted) {
      const err = new Error(`Tiempo agotado: sin respuesta en ${ms} ms`, { cause: e });
      err.name = "TimeoutError";
      throw err;
    }
    throw e;
  }
}
