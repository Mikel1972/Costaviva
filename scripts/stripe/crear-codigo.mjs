// scripts/stripe/crear-codigo.mjs — crea en Stripe un código promocional
// (cupón + promotion code) para un grupo o colaborador (2026-11-29, Mikel:
// «crea el cupón del 10%» para el grupo de Facebook «pesca vizcaya»). Sin IA.
//
// La app ya deja escribir códigos de Stripe en la pantalla de pago
// (allow_promotion_codes en functions/crear-checkout-stripe.js), así que no
// hace falta tocar la app. Idempotente: si el código ya existe, no crea nada y
// lo dice. Nunca borra ni modifica códigos existentes.
//
// Uso: STRIPE_SECRET_KEY=… node crear-codigo.mjs --codigo PESCAVIZCAYA
//        --porcentaje 10 [--duracion once|forever|repeating] [--meses N]
//        [--max-usos N] [--caduca AAAA-MM-DD] [--comprobar]
import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";
const API = "https://api.stripe.com/v1";

export function validar({ codigo, porcentaje, duracion = "once", meses, maxUsos, caduca }) {
  const errores = [];
  if (!/^[A-Z0-9]{4,20}$/.test(codigo || "")) errores.push("codigo: 4-20 letras mayúsculas o números");
  const p = Number(porcentaje);
  if (!(p > 0 && p <= 50)) errores.push("porcentaje: entre 1 y 50");
  if (!["once", "forever", "repeating"].includes(duracion)) errores.push("duracion: once, forever o repeating");
  if (duracion === "repeating" && !(Number(meses) >= 1 && Number(meses) <= 36)) errores.push("meses: 1-36 con repeating");
  if (maxUsos != null && maxUsos !== "" && !(Number(maxUsos) >= 1)) errores.push("max-usos: 1 o más");
  if (caduca && !/^\d{4}-\d{2}-\d{2}$/.test(caduca)) errores.push("caduca: AAAA-MM-DD");
  return errores;
}

// Parámetros de Stripe (form-urlencoded) del cupón y del código.
export function paramsCupon({ codigo, porcentaje, duracion = "once", meses }) {
  const p = new URLSearchParams();
  p.append("percent_off", String(Number(porcentaje)));
  p.append("duration", duracion);
  if (duracion === "repeating") p.append("duration_in_months", String(Number(meses)));
  p.append("name", `${codigo} ${Number(porcentaje)}%`.slice(0, 40));
  p.append("metadata[costaviva_origen]", "codigo-grupo");
  return p;
}
export function paramsCodigo({ codigo, cuponId, maxUsos, caduca }) {
  const p = new URLSearchParams();
  p.append("coupon", cuponId);
  p.append("code", codigo);
  if (maxUsos) p.append("max_redemptions", String(Number(maxUsos)));
  // Fin del día en Madrid (aprox.: 23:59 UTC+1).
  if (caduca) p.append("expires_at", String(Math.floor(Date.parse(`${caduca}T22:59:59Z`) / 1000)));
  p.append("metadata[costaviva_origen]", "codigo-grupo");
  return p;
}

async function main() {
  const arg = (n) => (process.argv.includes(`--${n}`) ? process.argv[process.argv.indexOf(`--${n}`) + 1] : undefined);
  const datos = { codigo: String(arg("codigo") || "").toUpperCase(), porcentaje: arg("porcentaje"), duracion: arg("duracion") || "once", meses: arg("meses"), maxUsos: arg("max-usos"), caduca: arg("caduca") };
  const errores = validar(datos);
  if (errores.length) { console.error(errores.join("\n")); process.exit(1); }
  const clave = process.env.STRIPE_SECRET_KEY;
  if (!clave) { console.error("Falta STRIPE_SECRET_KEY"); process.exit(1); }
  const headers = { Authorization: `Bearer ${clave}`, "content-type": "application/x-www-form-urlencoded" };
  const ya = await (await fetchConTiempo(`${API}/promotion_codes?code=${encodeURIComponent(datos.codigo)}&limit=1`, { headers }, TIEMPO.lote)).json();
  if (ya.error) { console.error(ya.error.message); process.exit(1); }
  if (ya.data?.length) {
    const c = ya.data[0];
    console.log(`Ya existe ${datos.codigo} (${c.id}, ${c.coupon?.percent_off}% ${c.coupon?.duration}, activo: ${c.active}, usos: ${c.times_redeemed}). No se crea nada.`);
    return;
  }
  if (process.argv.includes("--comprobar")) { console.log(`Se crearía ${datos.codigo}: ${datos.porcentaje}% (${datos.duracion}).`); return; }
  const cupon = await (await fetchConTiempo(`${API}/coupons`, { method: "POST", headers, body: paramsCupon(datos) }, TIEMPO.lote)).json();
  if (cupon.error) { console.error(cupon.error.message); process.exit(1); }
  const codigo = await (await fetchConTiempo(`${API}/promotion_codes`, { method: "POST", headers, body: paramsCodigo({ ...datos, cuponId: cupon.id }) }, TIEMPO.lote)).json();
  if (codigo.error) { console.error(codigo.error.message); process.exit(1); }
  console.log(`Creado ${codigo.code}: ${cupon.percent_off}% (${cupon.duration}) · código ${codigo.id} · cupón ${cupon.id}${codigo.max_redemptions ? ` · máx. ${codigo.max_redemptions} usos` : ""}${codigo.expires_at ? ` · caduca ${new Date(codigo.expires_at * 1000).toISOString().slice(0, 10)}` : ""}`);
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
