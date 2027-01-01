// scripts/marketing/pieza-issue.mjs
// La pieza (post o reel) viaja dentro de su Issue de revisión como un bloque
// JSON invisible, para que el workflow manual "Publicar post de Instagram"
// la publique en Instagram y/o Facebook con solo el número del Issue
// (2026-10-09). Lógica pura: test/calendario-marketing.test.js.

const INICIO = "<!-- PIEZA ";
const FIN = " -->";

export function incrustarPieza(pieza) {
  // "--" no puede ir dentro de un comentario HTML: se escapa en el JSON.
  return `${INICIO}${JSON.stringify(pieza).replace(/--/g, "-\\u002d")}${FIN}`;
}

export function extraerPieza(cuerpo) {
  const texto = String(cuerpo || "");
  const i = texto.lastIndexOf(INICIO);
  if (i < 0) return null;
  const j = texto.indexOf(FIN, i + INICIO.length);
  if (j < 0) return null;
  try {
    const p = JSON.parse(texto.slice(i + INICIO.length, j));
    return p && typeof p === "object" ? p : null;
  } catch {
    return null;
  }
}

// Input "redes" del workflow -> lista. Por defecto, las dos.
export function redesPedidas(texto) {
  const t = String(texto || "").toLowerCase();
  if (t.includes("solo instagram")) return ["instagram"];
  if (t.includes("solo facebook")) return ["facebook"];
  return ["instagram", "facebook"];
}

// Errores de Meta: 190/OAuthException = token caducado (código de salida 3,
// el de siempre); 10/200/(#200)/permisos = falta un permiso (código 4).
export const SALIDA_TOKEN_CADUCADO = 3;
export const SALIDA_SIN_PERMISO = 4;
export function tipoDeError(datos) {
  const e = datos?.error;
  if (!e) return null;
  if (e.code === 190) return "token";
  if (e.code === 10 || e.code === 200 || (e.code >= 200 && e.code < 300) || /permission|permiso/i.test(e.message || "")) return "permiso";
  // 2026-10-30: Meta también manda type OAuthException con code -1/1/2
  // ("Fatal", errores pasajeros o un contenedor caducado): eso no es el
  // token. Solo 190 y 102 (sesión) lo son.
  if (e.type === "OAuthException" && e.code === 102) return "token";
  return "otro";
}

// Texto del Issue de revisión (los dos textos, cuándo publicar, cómo).
// automatica / publicaEn (2026-10-11): con PUBLICACION_AUTOMATICA=true la
// pieza sale sola a esa hora salvo veto (veto.mjs).
export function cuerpoIssue({ pieza, previa, cuando, caduca, facebookListo, automatica = false, publicaEn = "" }) {
  const esReel = !!pieza.esReel;
  // Nueva Zelanda (2026-10-11): en inglés y para las 07:00 de allí; `cuando`
  // ya trae también la hora de España (textoCuando).
  const nz = pieza.mercado === "nz";
  return [
    nz
      ? `🇳🇿 Pieza de **Nueva Zelanda**, en inglés, preparada para **${cuando}**. Aún no se ha publicado nada en ninguna red.`
      : `Pieza preparada para **${cuando}** (hora de España). Aún no se ha publicado nada en ninguna red.`,
    "",
    esReel ? `🎬 Vídeo: ${previa}` : `![vista previa](${previa})`,
    "",
    "**Texto para Instagram:**",
    "",
    "```",
    pieza.captionInstagram,
    "```",
    "",
    "**Texto para Facebook:**",
    "",
    "```",
    pieza.captionFacebook,
    "```",
    "",
    "---",
    "",
    "### Para publicarla a mano (ya, sin esperar)",
    "",
    "Actions → **Publicar post de Instagram** → *Run workflow* → `issue_number`: el número de este Issue. En `redes` elige las dos (por defecto), solo Instagram o solo Facebook.",
    "",
    pieza.creationId
      ? `- Instagram: borrador listo (contenedor \`${pieza.creationId}\`), **caduca ${caduca}**. Si caduca, vuelve a lanzar el robot para esa fecha.`
      : "- Instagram: no se pudo crear el borrador (mira el log del robot).",
    facebookListo
      ? "- Facebook: se publica directamente al aprobar (Facebook no guarda borradores por la API); nada sale antes."
      : "- Facebook: **sin configurar** (falta la variable META_PAGE_ID o el permiso pages_manage_posts del token; ver CLAUDE.md, \"Facebook\").",
    "",
    ...(automatica
      ? [
        `### ⏰ Se publica SOLA el ${publicaEn || cuando} si no la vetas`,
        "",
        "Para vetarla (basta una): pon la etiqueta `veto` a este Issue, o escribe un comentario con **no** o **veto**. Al publicarse se cierra este Issue con el enlace.",
      ]
      : ["Publicación automática desactivada (variable `PUBLICACION_AUTOMATICA` distinta de `true`): si no la publicas a mano, no sale."]),
    "",
    incrustarPieza(pieza),
  ].join("\n");
}

// Línea «más datos reales» en todos los textos de reels y posts (2026-12-18,
// Mikel: «en el de mañana y en los demás pon que para más datos reales, vaya
// a la página»). Se añade al publicar, para todos los robots y formatos, una
// sola vez (si el texto ya la trae, no se toca). Va justo DEBAJO DE LA PRIMERA
// FRASE (2026-12-18, Mikel: «si no, no vienen»): Instagram solo enseña las
// primeras líneas sin pulsar «más».
export const LINEA_MAS_DATOS = {
  es: "📊 Para más datos reales de tu zona (boyas, oleaje, viento y mareas, hora a hora), entra en costaviva.org",
  en: "📊 For more real data for your spot (buoys, swell, wind and tides, hour by hour), visit costaviva.org/en",
  pt: "📊 Para mais dados reais da sua zona (boias, ondulação, vento e marés, hora a hora), visite costaviva.org/pt",
};

export function conMasDatos(texto, idioma = "es") {
  if (typeof texto !== "string" || !texto.trim()) return texto;
  // Ya la trae (p. ej. añadida a mano más abajo): se quita para ponerla arriba.
  texto = texto.split("\n\n").filter((p) => !Object.values(LINEA_MAS_DATOS).includes(p.trim())).join("\n\n");
  if (texto.includes("📊")) return texto;
  const linea = LINEA_MAS_DATOS[idioma] || LINEA_MAS_DATOS.es;
  // Si el texto ya trae una línea antigua de «más datos» (sin 📊 no puede ser),
  // se coloca tras el primer párrafo (el gancho).
  const parrafos = texto.split("\n\n");
  parrafos.splice(Math.min(1, parrafos.length), 0, linea);
  return parrafos.join("\n\n");
}

const IDIOMA_CUENTA = { es: "es", nz: "en", pt: "pt" };

export function piezaConMasDatos(pieza, cuenta = "es") {
  if (!pieza) return pieza;
  const idioma = IDIOMA_CUENTA[cuenta] || "es";
  return { ...pieza, captionInstagram: conMasDatos(pieza.captionInstagram, idioma), captionFacebook: conMasDatos(pieza.captionFacebook, idioma) };
}
