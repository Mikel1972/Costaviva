// functions/_lib/email-html.js
// Versión HTML de un email de texto (2026-12-24): las mismas líneas, con los
// enlaces como botones o texto enlazado en vez de URLs largas a la vista
// (con los utm de la medición, functions/_lib/utm.js, se hacían ilegibles).
// El texto plano sigue saliendo igual al lado (text + html). Sin imágenes
// remotas ni seguimiento de aperturas.
//
// Reglas, línea a línea:
//   ""                       separa párrafos
//   "👉 Etiqueta: URL"       botón
//   "Etiqueta: URL (nota)"   enlace con la etiqueta (y la nota en pequeño)
//   "URL"                    enlace con la dirección corta (sin https ni ?…)
//   "- algo"                 punto de una lista
//   "# Título"               título de un apartado (en el texto plano sale
//                            sin la almohadilla: textoDesdeLineas)
//   "—"                      lo que sigue es el pie (letra pequeña)
// Todo lo demás se escapa (E6 de comun/estandares/emails.md).

import { esc } from "./email.js";

const URL_RE = "(https:\\/\\/[^\\s]+)";
const BOTON_RE = new RegExp(`^👉\\s*(.+?):\\s+${URL_RE}$`);
const ENLACE_RE = new RegExp(`^(.{1,90}?):\\s+${URL_RE}(?:\\s+\\((.+)\\))?$`);
const SOLO_URL_RE = new RegExp(`^${URL_RE}$`);

const C = { fondo: "#EEF2FB", tinta: "#0A1745", gris: "#5A6690", azul: "#1636B0", raya: "#E3E8F5", oro: "#FFC94D", oroTinta: "#1B1300" };
const LETRA = "Arial,Helvetica,sans-serif";

function corta(url) {
  try {
    const u = new URL(url);
    return `${u.hostname}${u.pathname === "/" ? "" : u.pathname}`;
  } catch { return url; }
}

function lineaHtml(l, pie) {
  let m;
  if ((m = BOTON_RE.exec(l))) {
    return `<p style="margin:14px 0;"><a href="${esc(m[2])}" style="display:inline-block;background:${C.oro};color:${C.oroTinta};font:700 15px/1.25 ${LETRA};text-decoration:none;padding:13px 20px;border-radius:999px;">${esc(m[1])}</a></p>`;
  }
  if ((m = ENLACE_RE.exec(l))) {
    const nota = m[3] ? ` <span style="color:${C.gris};font-size:${pie ? 11 : 13}px;">(${esc(m[3])})</span>` : "";
    return `<a href="${esc(m[2])}" style="color:${C.azul};font-weight:700;">${esc(m[1])}</a>${nota}`;
  }
  if ((m = SOLO_URL_RE.exec(l))) return `<a href="${esc(m[1])}" style="color:${C.azul};">${esc(corta(m[1]))}</a>`;
  return esc(l);
}

// El texto plano de las mismas líneas (quita la marca de los títulos).
export function textoDesdeLineas(lineas) {
  return lineas.map((l) => l.replace(/^# /, "")).join("\n");
}

// lineas: el cuerpo del email de texto, ya partido en líneas.
export function htmlDesdeLineas(lineas, { idioma = "es", titulo = "Costaviva", previa = "" } = {}) {
  const corte = lineas.indexOf("—");
  const cuerpo = corte >= 0 ? lineas.slice(0, corte) : lineas;
  const pie = corte >= 0 ? lineas.slice(corte + 1) : [];

  const bloques = (ls, esPie) => {
    const out = [];
    let parrafo = [];
    let lista = [];
    const tam = esPie ? `12px/1.5 ${LETRA};color:${C.gris}` : `15px/1.55 ${LETRA};color:${C.tinta}`;
    const cerrarParrafo = () => { if (parrafo.length) out.push(`<p style="margin:0 0 12px;font:${tam};">${parrafo.join("<br>")}</p>`); parrafo = []; };
    const cerrarLista = () => { if (lista.length) out.push(`<ul style="margin:0 0 12px;padding-left:20px;font:${tam};">${lista.map((x) => `<li style="margin:0 0 4px;">${x}</li>`).join("")}</ul>`); lista = []; };
    for (const l of ls) {
      if (!l.trim()) { cerrarParrafo(); cerrarLista(); continue; }
      if (/^# /.test(l)) { cerrarParrafo(); cerrarLista(); out.push(`<p style="margin:18px 0 4px;font:700 17px/1.3 ${LETRA};color:${C.tinta};">${esc(l.slice(2))}</p>`); continue; }
      if (/^- /.test(l)) { cerrarParrafo(); lista.push(lineaHtml(l.slice(2), esPie)); continue; }
      cerrarLista();
      const h = lineaHtml(l, esPie);
      if (h.startsWith("<p ")) { cerrarParrafo(); out.push(h); continue; }
      parrafo.push(h);
    }
    cerrarParrafo(); cerrarLista();
    return out.join("\n");
  };

  return `<!doctype html>
<html lang="${esc(idioma)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(titulo)}</title></head>
<body style="margin:0;padding:0;background:${C.fondo};">
${previa ? `<div style="display:none;max-height:0;overflow:hidden;">${esc(previa)}</div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.fondo};">
<tr><td align="center" style="padding:20px 10px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#FFFFFF;border-radius:16px;overflow:hidden;">
<tr><td bgcolor="#0D2A4A" style="background:#0D2A4A;background-image:linear-gradient(170deg,#071426 0%,#0D2A4A 60%,#163D63 100%);padding:20px 24px;">
<div style="font:700 13px/1 ${LETRA};letter-spacing:.08em;text-transform:uppercase;color:${C.oro};margin:0 0 8px;">🎣 Costaviva</div>
<div style="font:700 21px/1.25 Georgia,'Times New Roman',serif;color:#FFFFFF;">${esc(titulo)}</div>
</td></tr>
<tr><td style="padding:20px 24px 8px;">
${bloques(cuerpo, false)}
</td></tr>
${pie.length ? `<tr><td style="padding:4px 24px 20px;"><div style="border-top:1px solid ${C.raya};padding-top:12px;">
${bloques(pie, true)}
</div></td></tr>` : ""}
</table>
</td></tr>
</table>
</body></html>`;
}
