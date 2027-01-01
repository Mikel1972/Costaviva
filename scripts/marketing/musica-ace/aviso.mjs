// Aviso discreto en el texto del post cuando la música es de ACE-Step
// (2026-12-23, CLAUDE.md «Música con ACE-Step»). Solo si la pista salió de
// verdad de ACE-Step: con la sintetizada de musica.py (respaldo) no se pone.
import { readFileSync, rmSync } from "node:fs";

export const AVISO_MUSICA = {
  es: "Música generada con IA (ACE-Step)",
  en: "Music generated with AI (ACE-Step)",
  pt: "Música gerada com IA (ACE-Step)",
};

// Instagram corta en 2.200 caracteres UTF-16 (String.length en JS). Margen
// para lo que se añade al publicar: el enlace de captionParaRed (si el texto
// no trae MARCA_ENLACE) y la línea «📊 más datos» de pieza-issue.mjs.
export const LIMITE_CAPTION = 2200;
export const MARGEN_PUBLICAR = 240;

export function avisoMusica(idioma = "es") {
  return AVISO_MUSICA[idioma] || AVISO_MUSICA.es;
}

// Añade la línea al final. Si no cabe, quita hashtags del final hasta que
// quepa (nunca el aviso).
export function conAvisoMusica(caption, idioma = "es", { limite = LIMITE_CAPTION - MARGEN_PUBLICAR } = {}) {
  const linea = avisoMusica(idioma);
  let texto = String(caption ?? "").replace(/\s+$/, "");
  if (texto.includes(linea)) return texto;
  const unir = (t) => `${t}\n\n${linea}`;
  while (unir(texto).length > limite) {
    const sin = texto.replace(/\s*#[^\s#]+$/u, "");
    if (sin === texto) {
      texto = texto.slice(0, Math.max(0, limite - linea.length - 3)).replace(/\s+\S*$/, "") + "…";
      break;
    }
    texto = sin;
  }
  return unir(texto);
}

// Lee (y borra) el informe que deja musica.py con MUSICA_INFORME.
export function leerInformeMusica(ruta) {
  try {
    const info = JSON.parse(readFileSync(ruta, "utf8"));
    rmSync(ruta, { force: true });
    return info;
  } catch {
    return { fuente: "sintetizada", motivo: "sin informe" };
  }
}

export const esDeAce = (info) => info?.fuente === "ace";
