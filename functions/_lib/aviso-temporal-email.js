// functions/_lib/aviso-temporal-email.js
// Email «🌊 Temporal este fin de semana: mejor en tierra» (2026-12-17,
// CLAUDE.md «Aviso de temporal»). Lógica pura, sin red ni IA: la usa
// functions/avisar-temporal.js y la prueba test/aviso-temporal.test.js.
// Mismos textos que la ventana de la app (assets/js/aviso-temporal.js), en
// es/en/pt. HTML para clientes de correo: tablas y estilos en línea, sin CSS
// externo ni imágenes; y la versión en texto plano.
import { resumenAviso, TEXTOS, idiomaValido, NIVELES } from "../../assets/js/aviso-temporal.js";
import { esc } from "./email.js";

export const ORIGEN = "https://costaviva.org";
export const MAX_ZONAS_EMAIL = 6;
export const TOKEN_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Interruptor global (Cloudflare Pages): solo el texto "true" lo enciende.
export function avisoTemporalActivo(env) {
  return env?.AVISO_TEMPORAL_ACTIVO === "true";
}

export function enlaceBajaTemporal(token, idioma = "es") {
  return `${ORIGEN}/baja-temporal?t=${encodeURIComponent(token)}&l=${idiomaValido(idioma)}`;
}

function enlaceApp(r) {
  const utm = "utm_source=email&utm_medium=email&utm_campaign=temporal";
  return r.spot && /^[a-z0-9_-]{1,64}$/i.test(r.spot) ? `${ORIGEN}/?spot=${encodeURIComponent(r.spot)}&${utm}` : `${ORIGEN}/?${utm}`;
}

// { asunto, html, texto, cabeceras }. `token` null = envío de prueba (sin
// enlace de baja personal: lleva la página de la cuenta).
export function emailTemporal(aviso, { idioma = "es", favoritos = [], token = null, ahora = Date.now() } = {}) {
  const l = idiomaValido(idioma);
  const T = TEXTOS[l];
  const r = resumenAviso(aviso, { idioma: l, favoritos, ahora, maxZonas: MAX_ZONAS_EMAIL });
  const baja = token ? enlaceBajaTemporal(token, l) : `${ORIGEN}/suscripcion`;
  const app = enlaceApp(r);
  const oficiales = r.oficiales.map((o) => o.nombre);
  const oficialesTxt = oficiales.length > 1 ? `${oficiales.slice(0, -1).join(", ")} ${r.y} ${oficiales.at(-1)}` : oficiales.join("");
  const oficialesHtml = r.oficiales.map((o) => `<a href="${esc(o.url)}" style="color:#1636B0;">${esc(o.nombre)}</a>`);
  const oficialesHtmlTxt = oficialesHtml.length > 1 ? `${oficialesHtml.slice(0, -1).join(", ")} ${esc(r.y)} ${oficialesHtml.at(-1)}` : oficialesHtml.join("");

  const filas = r.zonas.map((z) => {
    const n = NIVELES[z.nivel] || NIVELES.naranja;
    return `<tr>
<td width="10" style="width:10px;background:${n.color};border-radius:3px;font-size:0;line-height:0;">&nbsp;</td>
<td style="padding:8px 10px;font:700 14px/1.3 Arial,Helvetica,sans-serif;color:#0A1745;border-bottom:1px solid #E3E8F5;">${esc(z.nombre)}${z.tuya ? ` <span style="display:inline-block;padding:1px 6px;border-radius:9px;background:#FFC94D;color:#1B1300;font-size:11px;">★ ${esc(z.tuyaTexto)}</span>` : ""}<br><span style="font-weight:400;font-size:12px;color:#5A6690;">${esc(z.nivelTexto)}</span></td>
<td align="right" style="padding:8px 6px;font:700 14px/1.3 Arial,Helvetica,sans-serif;color:#0A1745;white-space:nowrap;border-bottom:1px solid #E3E8F5;">🌊 ${esc(z.ola)}${z.periodo ? `<br><span style="font-weight:400;font-size:12px;color:#5A6690;">${esc(z.periodo)}</span>` : ""}</td>
<td align="right" style="padding:8px 10px 8px 6px;font:14px/1.3 Arial,Helvetica,sans-serif;color:#0A1745;white-space:nowrap;border-bottom:1px solid #E3E8F5;">💨 ${esc(z.racha)}<br><span style="font-size:12px;color:#5A6690;">${esc(z.pico)}</span></td>
</tr>`;
  }).join("\n");

  const html = `<!doctype html>
<html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(r.titulo)}</title></head>
<body style="margin:0;padding:0;background:#EEF2FB;">
<div style="display:none;max-height:0;overflow:hidden;">${esc(r.grande)}. ${esc(r.peor)}.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#EEF2FB;">
<tr><td align="center" style="padding:20px 10px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#FFFFFF;border-radius:16px;overflow:hidden;">
<tr><td bgcolor="#0D2A4A" style="background:#0D2A4A;background-image:linear-gradient(170deg,#071426 0%,#0D2A4A 60%,#163D63 100%);padding:24px 24px 20px;">
<div style="font:700 24px/1.2 Georgia,'Times New Roman',serif;color:#FFFFFF;margin:0 0 8px;">${esc(r.titulo)}</div>
<div style="font:800 20px/1.25 Arial,Helvetica,sans-serif;color:#FFC94D;margin:0 0 6px;">${esc(r.grande)}</div>
${r.peor ? `<div style="font:700 15px/1.4 Arial,Helvetica,sans-serif;color:#FFFFFF;">${esc(r.peor)}</div>` : ""}
${r.general ? `<div style="font:14px/1.4 Arial,Helvetica,sans-serif;color:#D6E4F5;margin:6px 0 0;">${esc(r.general)}</div>` : ""}
</td></tr>
<tr><td style="padding:20px 24px 4px;font:15px/1.5 Arial,Helvetica,sans-serif;color:#0A1745;">
<p style="margin:0 0 12px;">${esc(T.hola)}</p>
<p style="margin:0 0 12px;">${esc(r.casa)}</p>
<p style="margin:0 0 8px;padding:10px 12px;background:#F4F6FC;border-radius:10px;">${esc(r.rocas)}</p>
<p style="margin:0 0 16px;padding:10px 12px;background:#F4F6FC;border-radius:10px;">${esc(r.barco)}</p>
</td></tr>
<tr><td style="padding:0 24px;">
<div style="font:700 12px/1.3 Arial,Helvetica,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#5A6690;margin:0 0 6px;">${esc(r.zonasTitulo)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;border-spacing:0 3px;">
${filas}
</table>
<div style="font:12px/1.4 Arial,Helvetica,sans-serif;color:#5A6690;margin:6px 0 0;"><span style="color:${NIVELES.naranja.color};">■</span> ≥ 4 m &nbsp;<span style="color:${NIVELES.rojo.color};">■</span> ≥ 6 m &nbsp;<span style="color:${NIVELES.morado.color};">■</span> ≥ 8 m · ${esc(r.leyenda)}${r.masZonas ? ` · ${esc(r.masZonas)}` : ""}</div>
</td></tr>
<tr><td align="center" style="padding:20px 24px 8px;">
<a href="${esc(app)}" style="display:inline-block;background:#FFC94D;color:#1B1300;font:700 15px/1 Arial,Helvetica,sans-serif;text-decoration:none;padding:14px 22px;border-radius:999px;">${esc(r.ver)}</a>
</td></tr>
<tr><td style="padding:8px 24px 20px;font:12px/1.5 Arial,Helvetica,sans-serif;color:#5A6690;">
<p style="margin:0 0 10px;">${esc(r.pie)} ${oficialesHtmlTxt}.</p>
<p style="margin:0 0 10px;">${esc(T.cuidaos)}<br>Costaviva</p>
<p style="margin:0;border-top:1px solid #E3E8F5;padding-top:10px;">${esc(T.por)}<br>${esc(T.baja)} <a href="${esc(baja)}" style="color:#1636B0;">${esc(baja)}</a></p>
</td></tr>
</table>
</td></tr>
</table>
</body></html>`;

  const lineas = r.zonas.map((z) => `- ${z.nombre}${z.tuya ? ` (★ ${z.tuyaTexto})` : ""}: ${z.ola}${z.periodo ? ` · ${z.periodo}` : ""} · ${z.racha} · ${z.pico}`);
  const texto = [
    T.hola, "",
    r.titulo, r.grande, r.peor, r.general || null, "",
    r.casa, "",
    r.rocas, r.barco, "",
    `${r.zonasTitulo}:`, ...lineas, r.masZonas ? r.masZonas : null, "",
    `${r.ver}: ${app}`, "",
    `${r.pie} ${oficialesTxt}.`, "",
    T.cuidaos, "Costaviva", "",
    "—", T.por, "", T.baja, baja, "",
  ].filter((x) => x !== null).join("\n");

  const cabeceras = token ? { "List-Unsubscribe": `<${baja}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } : {};
  return { asunto: T.asunto(r.finde), html, texto, cabeceras, resumen: r };
}

// Página que ve quien pulsa el enlace de baja.
export function paginaBajaTemporal(ok, idioma = "es") {
  const l = idiomaValido(idioma);
  const T = {
    es: { t: "Avisos de temporal", ok: "Hecho: ya no te enviaremos avisos de temporal por email.", mal: "Este enlace de baja no es válido.", vuelve: "El aviso seguirá saliendo en la app cuando haya temporal.", app: "Ir a Costaviva" },
    en: { t: "Storm warnings", ok: "Done: we will not email you storm warnings any more.", mal: "This unsubscribe link is not valid.", vuelve: "The warning will still show in the app when there is a storm.", app: "Go to Costaviva" },
    pt: { t: "Avisos de temporal", ok: "Feito: já não lhe enviaremos avisos de temporal por email.", mal: "Este link de cancelamento não é válido.", vuelve: "O aviso continuará a aparecer na app quando houver temporal.", app: "Ir para a Costaviva" },
  }[l];
  return `<!doctype html><html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${T.t}</title>`
    + `<style>body{font-family:system-ui,sans-serif;background:#0b1b2b;color:#f2f5fa;margin:0;padding:40px 16px}main{max-width:480px;margin:0 auto}a{color:#ffc24b}</style></head>`
    + `<body><main><h1>🌊 ${T.t}</h1><p>${ok ? T.ok : T.mal}</p>${ok ? `<p>${T.vuelve}</p>` : ""}<p><a href="/">${T.app}</a></p></main></body></html>`;
}
