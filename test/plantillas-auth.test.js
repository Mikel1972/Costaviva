// Plantillas de los emails de Supabase Auth en español, inglés y portugués
// europeo (2026-12-14). Se pegan en Supabase → Authentication → Emails →
// Templates; el idioma sale de user_metadata.idioma (o
// condiciones_alta_idioma), sin él, español. Lógica pura, sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const leer = (r) => readFileSync(join(RAIZ, r), "utf8");
const PLANTILLAS = ["confirmation", "magic_link", "recovery", "email_change"];
const ASUNTOS = JSON.parse(leer("supabase/templates/asuntos.json"));

// Palabras que solo salen en el bloque de cada idioma.
const MARCAS = {
  es: [/Pulsa el botón/, /ignora este email/, /copia este enlace/],
  en: [/Tap the button/, /ignore this email/, /copy this link/],
  pt: [/Toque no botão/, /ignore este email/, /copie esta ligação/],
};
// Portugués europeo y formal (como pt.js): nada de Brasil ni de tuteo.
const BRASIL = /\b(senha|cadastr\w*|clique|tela|link|você pode|seu e-mail|arquivo|celular|usuário)\b/i;

// Reparte la plantilla en sus tres ramas: {{ if eq $i "en" }} … {{ else if eq $i "pt" }} … {{ else }} … {{ end }}
function ramas(t) {
  const m = t.match(/\{\{ if eq \$i "en" \}\}([\s\S]*)\{\{ else if eq \$i "pt" \}\}([\s\S]*)\{\{ else \}\}([\s\S]*)\{\{ end \}\}/);
  assert.ok(m, "tres ramas en, pt y es (else)");
  return { en: m[1], pt: m[2], es: m[3] };
}

const CABECERA = '{{- $i := "es" -}}{{- with .Data -}}{{- $a := printf "%v" .idioma -}}{{- $b := printf "%v" .condiciones_alta_idioma -}}{{- if eq $a "es" "en" "pt" -}}{{- $i = $a -}}{{- else if eq $b "en" "pt" -}}{{- $i = $b -}}{{- end -}}{{- end -}}';

test("cada plantilla elige el idioma con user_metadata y sin fallar si no hay metadatos", () => {
  for (const n of PLANTILLAS) {
    const t = leer(`supabase/templates/${n}.html`);
    // printf "%v" y `with`: un metadato ausente o nulo no rompe la plantilla
    // (comprobado con text/template y html/template de Go el 2026-12-14).
    assert.ok(t.startsWith(CABECERA), `${n}: empieza eligiendo el idioma`);
    assert.match(t, /<html lang="\{\{ \$i \}\}">/, n);
    const aperturas = (t.match(/\{\{-? (if|with) /g) || []).length;
    const cierres = (t.match(/\{\{-? end -?\}\}/g) || []).length;
    assert.equal(aperturas, cierres, `${n}: cada if/with tiene su end`);
  }
});

test("las plantillas están en los tres idiomas, con el enlace en cada uno", () => {
  for (const n of PLANTILLAS) {
    const r = ramas(leer(`supabase/templates/${n}.html`));
    for (const [idioma, cuerpo] of Object.entries(r)) {
      for (const marca of MARCAS[idioma]) assert.match(cuerpo, marca, `${n} (${idioma}): ${marca}`);
      for (const [otro, marcas] of Object.entries(MARCAS)) {
        if (otro !== idioma) for (const marca of marcas) assert.doesNotMatch(cuerpo, marca, `${n} (${idioma}) no lleva texto en ${otro}`);
      }
      assert.equal((cuerpo.match(/\{\{ \.ConfirmationURL \}\}/g) || []).length, 3, `${n} (${idioma}): botón y enlace para copiar`);
      if (n === "email_change") assert.match(cuerpo, /\{\{ \.NewEmail \}\}/, `${n} (${idioma}): el email nuevo`);
    }
    assert.doesNotMatch(r.pt, BRASIL, `${n}: portugués europeo`);
  }
});

test("asuntos en los tres idiomas y de 255 caracteres como mucho", () => {
  for (const n of PLANTILLAS) {
    const a = ASUNTOS[n];
    // Supabase limita el asunto a 255 caracteres (2026-12-14): cabecera corta
    // que solo mira user_metadata.idioma; el cuerpo mantiene la completa.
    const CAB_ASUNTO = '{{$i := printf "%v" .Data.idioma}}';
    assert.ok(typeof a === "string" && a.startsWith(CAB_ASUNTO), `${n}: asunto`);
    assert.ok(a.length <= 255, `${n}: asunto de ${a.length} caracteres (máx. 255)`);
    assert.doesNotMatch(a, /\n/, `${n}: el asunto es una sola línea`);
    const m = a.slice(CAB_ASUNTO.length).match(/^\{\{if eq \$i "en"\}\}([^{}]+)\{\{else if eq \$i "pt"\}\}([^{}]+)\{\{else\}\}([^{}]+)\{\{end\}\}$/);
    assert.ok(m, `${n}: asunto con ramas en, pt y es`);
    const [, en, pt, es] = m;
    assert.ok(new Set([en, pt, es]).size === 3, `${n}: tres asuntos distintos`);
    for (const s of [en, pt, es]) assert.match(s, /Costaviva/, `${n}: ${s}`);
    assert.doesNotMatch(pt, BRASIL, `${n}: asunto pt europeo`);
  }
});

test("el alta manda el idioma y cada entrada lo guarda si falta (para el «olvidé mi contraseña»)", () => {
  const html = leer("login.html");
  assert.match(html, /shouldCreateUser: true,[\s\S]{0,400}idioma: I18n\.idioma\(\)/, "signInWithOtp del alta con data.idioma");
  assert.match(html, /async function guardarIdiomaSiFalta\(session\) \{[\s\S]{0,200}user_metadata\?\.idioma\) return;[\s\S]{0,120}updateUser\(\{ data: \{ idioma: I18n\.idioma\(\) \} \}\)/);
  assert.match(html, /async function entrarTrasCanje\(elMensaje\) \{\n[^\n]*getSession\(\);\n\s*await guardarIdiomaSiFalta\(session\);/);
});
