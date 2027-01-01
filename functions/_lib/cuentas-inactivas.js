// functions/_lib/cuentas-inactivas.js
// Cuentas inactivas (RGPD R9 de comun estandares/datos-personales.md;
// decisión de Mikel del 2026-12-02): aviso por email a los 24 meses sin
// entrar, segundo aviso a los 35 y borrado a los 36, SOLO si se enviaron
// los dos avisos y no ha vuelto a entrar. Nunca una cuenta con pago vivo
// (suscripción de Stripe activa, en prueba o pendiente de cobro, o año de
// Bizum vigente), ni de administrador, ni con acceso permanente.
//
// Quién está en qué paso lo decide la base de datos
// (public.cuentas_inactivas_candidatas(), migración
// 20261202171000_cuentas_inactivas.sql), con la última actividad más
// conservadora que se puede medir: la mayor de último inicio de sesión
// (auth.users.last_sign_in_at), alta, última renovación de la sesión
// (auth.sessions: la app no vuelve a "iniciar sesión" mientras el token se
// renueva solo) y último evento de uso. Un aviso solo vale si es posterior
// a esa actividad: si la persona entra, vuelve a empezar de cero.
//
// Sin IA. Lo lanza cada semana .github/workflows/cuentas-inactivas.yml.
// Doble cerrojo para escribir: modo "aplicar" en la petición Y
// CUENTAS_INACTIVAS_ACTIVO=true en Cloudflare Pages. Si falta uno, la pasada
// solo cuenta. Tope por pasada (semanal) de avisos y de borrados.
import { SUPABASE_URL } from "../../assets/js/supabase-publica.js";
import { fetchConTiempo, TIEMPO } from "./fetch-con-tiempo.js";
import { enviarEmail } from "./email.js";
import { borrarCuenta, idiomaDe } from "./borrar-cuenta.js";

export const TOPE_AVISOS = 50; // por paso (primer aviso, segundo aviso) y semana
export const TOPE_BORRADOS = 10; // por semana
export const PASOS = ["aviso1", "aviso2", "borrar"];

export function activo(env) {
  return env?.CUENTAS_INACTIVAS_ACTIVO === "true";
}

// Fecha de borrado que se anuncia: 36 meses después de la última actividad,
// y nunca antes de 30 días desde hoy (el borrado exige 30 días desde el
// segundo aviso).
export function fechaBorrado(ultimaActividad, ahora = Date.now()) {
  const d = new Date(ultimaActividad);
  d.setUTCMonth(d.getUTCMonth() + 36);
  const minimo = ahora + 31 * 86400000;
  return new Date(Math.max(d.getTime(), minimo));
}

const LOCALE = { es: "es-ES", en: "en-GB", pt: "pt-PT" };
// Hora de Madrid a propósito: el borrado lo hace el negocio en España
// (ZONA_NEGOCIO); la fecha del email es solo el día.
const fmt = (fecha, l) => fecha.toLocaleDateString(LOCALE[l], { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid" });

// Email de servicio (no publicidad): informa de un borrado de la propia cuenta.
export function emailAviso(paso, { idioma, ultimaActividad, ahora = Date.now() }) {
  const l = idiomaDe(idioma);
  const fecha = fmt(fechaBorrado(ultimaActividad, ahora), l);
  const T = {
    es: {
      aviso1: "Tu cuenta de Costaviva lleva 2 años sin usarse",
      aviso2: "Último aviso: borraremos tu cuenta de Costaviva",
      cuerpo: (segundo) => `Hola,\n\n${segundo ? "Este es el segundo y último aviso. " : ""}Hace mucho que no entras en Costaviva. Para no guardar tus datos más de lo necesario, borramos las cuentas que llevan 3 años sin usarse.\n\nSi no entras antes del ${fecha}, borraremos tu cuenta con tu diario, tus fotos, tus spots y el resto de tus datos. No se puede deshacer.\n\nPara conservarla, solo tienes que entrar una vez:\nhttps://costaviva.org/login\n\nSi prefieres que la borremos ya, puedes hacerlo tú en Tu cuenta → Borrar mi cuenta.\n\nTe enviamos este email porque tienes una cuenta en Costaviva; es un aviso sobre tu cuenta, no publicidad. Más información: https://costaviva.org/privacidad#plazos\n`,
    },
    en: {
      aviso1: "Your Costaviva account has not been used for 2 years",
      aviso2: "Last notice: we will delete your Costaviva account",
      cuerpo: (segundo) => `Hi,\n\n${segundo ? "This is the second and last notice. " : ""}You have not signed in to Costaviva for a long time. So as not to keep your data longer than needed, we delete accounts that have not been used for 3 years.\n\nIf you do not sign in before ${fecha}, we will delete your account together with your log, your photos, your spots and the rest of your data. This cannot be undone.\n\nTo keep it, just sign in once:\nhttps://costaviva.org/login\n\nIf you would rather we delete it now, you can do it yourself in Your account → Delete my account.\n\nWe are sending you this email because you have a Costaviva account; it is a notice about your account, not advertising. More information: https://costaviva.org/en/privacy#plazos\n`,
    },
    pt: {
      aviso1: "A sua conta Costaviva está há 2 anos sem ser usada",
      aviso2: "Último aviso: vamos apagar a sua conta Costaviva",
      cuerpo: (segundo) => `Olá,\n\n${segundo ? "Este é o segundo e último aviso. " : ""}Há muito tempo que não entra na Costaviva. Para não guardarmos os seus dados mais do que o necessário, apagamos as contas que estão há 3 anos sem ser usadas.\n\nSe não entrar antes de ${fecha}, apagaremos a sua conta com o seu diário, as suas fotografias, os seus pesqueiros e o resto dos seus dados. Não é possível desfazer.\n\nPara a conservar, basta entrar uma vez:\nhttps://costaviva.org/login\n\nSe preferir que a apaguemos já, pode fazê-lo em A sua conta → Apagar a minha conta.\n\nEnviamos-lhe este email porque tem uma conta Costaviva; é um aviso sobre a sua conta, não publicidade. Mais informação: https://costaviva.org/pt/privacidade#plazos\n`,
    },
  }[l];
  return { subject: T[paso], text: T.cuerpo(paso === "aviso2") };
}

// Pasada semanal. Devuelve { status, cuerpo } — el cuerpo NO lleva recuentos
// (el registro del workflow es público): los recuentos van al log de
// Cloudflare y a la tabla cuentas_inactivas_pasadas.
export async function ejecutarPasada({ env, modo = "contar", ahora = Date.now(), fetchImpl = fetchConTiempo, enviar = enviarEmail, borrar = borrarCuenta }) {
  const key = env?.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return { status: 501, cuerpo: { ok: false, error: "no configurado todavía" } };
  const aplicar = modo === "aplicar" && activo(env);
  const cab = { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" };
  const llamar = (ruta, init = {}) => fetchImpl(`${SUPABASE_URL}${ruta}`, { ...init, headers: { ...cab, ...(init.headers || {}) } }, TIEMPO.lote);

  const r = await llamar("/rest/v1/rpc/cuentas_inactivas_candidatas", { method: "POST", body: "{}" });
  if (!r.ok) {
    const detalle = await r.text();
    if (/PGRST202|42883|42P01|does not exist|Could not find/.test(detalle)) return { status: 200, cuerpo: { ok: true, omitido: "migracion_pendiente" } };
    console.error(`cuentas-inactivas: candidatas HTTP ${r.status}: ${detalle.slice(0, 300)}`);
    return { status: 502, cuerpo: { ok: false, error: "no se pudo leer la lista" } };
  }
  const candidatas = await r.json();
  const porPaso = Object.fromEntries(PASOS.map((p) => [p, candidatas.filter((c) => c.paso === p && c.email)]));
  const res = { aviso1: 0, aviso2: 0, borradas: 0, fallos: 0 };

  if (aplicar) {
    for (const paso of ["aviso1", "aviso2"]) {
      for (const c of porPaso[paso].slice(0, TOPE_AVISOS)) {
        try {
          const envio = await enviar(env, { to: c.email, ...emailAviso(paso, { idioma: c.idioma, ultimaActividad: c.ultima_actividad, ahora }), campana: "cuenta-inactiva" });
          if (!envio?.ok) throw new Error(envio?.error || "envío fallido");
          // Se apunta DESPUÉS del 2xx de Resend (E8 de comun): lo que queda
          // marcado es lo que salió. El primer aviso borra el segundo viejo.
          const fila = paso === "aviso1"
            ? { user_id: c.user_id, aviso1_en: new Date(ahora).toISOString(), aviso2_en: null }
            : { user_id: c.user_id, aviso2_en: new Date(ahora).toISOString() };
          const w = await llamar("/rest/v1/avisos_inactividad?on_conflict=user_id", {
            method: "POST",
            headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
            body: JSON.stringify(fila),
          });
          if (!w.ok) throw new Error(`apuntar aviso HTTP ${w.status}`);
          res[paso]++;
        } catch (e) {
          console.error(`cuentas-inactivas: ${paso} ${c.user_id}: ${String(e.message || e)}`);
          res.fallos++;
        }
      }
    }
    for (const c of porPaso.borrar.slice(0, TOPE_BORRADOS)) {
      try {
        await borrar({ env, userId: c.user_id, email: c.email, idioma: c.idioma, motivo: "inactividad", fetchImpl });
        res.borradas++;
      } catch (e) {
        console.error(`cuentas-inactivas: borrar ${c.user_id}: ${String(e.message || e)}`);
        res.fallos++;
      }
    }
  }

  const resumen = {
    modo: aplicar ? "aplicar" : "contar",
    pendientes_aviso1: porPaso.aviso1.length,
    pendientes_aviso2: porPaso.aviso2.length,
    pendientes_borrar: porPaso.borrar.length,
    avisos1_enviados: res.aviso1,
    avisos2_enviados: res.aviso2,
    borradas: res.borradas,
    fallos: res.fallos,
  };
  console.log(`cuentas-inactivas: ${JSON.stringify(resumen)}`);
  const g = await llamar("/rest/v1/cuentas_inactivas_pasadas", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(resumen) }).catch(() => null);
  if (!g?.ok) console.error(`cuentas-inactivas: no se pudo guardar la pasada (HTTP ${g?.status})`);
  return { status: res.fallos ? 502 : 200, cuerpo: { ok: !res.fallos, modo: resumen.modo } };
}
