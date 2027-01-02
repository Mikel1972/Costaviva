// Recuentos de usuarios fuera del repo público (2027-01-01, Mikel, a
// propuesta del CTO; CLAUDE.md, "Recuentos de usuarios fuera del repo
// público"). El repo, sus Issues, los logs de Actions y sus artefactos son
// públicos: ningún robot puede dejar en el repo cuántos usuarios, perfiles,
// altas, activos o suscriptores hay. Los agregados de patrones de uso van a
// Mikel1972/comun (privado) y como artefacto cifrado.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const leer = (f) => readFileSync(join(RAIZ, f), "utf8");

// Claves de recuento de personas que han escrito los robots (patrones de uso,
// KPIs, embudo). Una clave nueva de este tipo se añade aquí.
export const CLAVES_RECUENTO = [
  "usuarios_activos", "usuarios_total", "total_usuarios", "usuarios_registrados",
  "perfiles_total", "perfiles_validos", "perfiles_con_mas_de_7_dias",
  "nunca_activos", "sin_actividad_en_7_dias", "activos_en_7_dias",
  "activos_7d", "activos_28d", "altas_7d", "altas_28d", "altas_dia", "altas_confirmadas",
  "suscriptores", "suscriptores_activos", "suscriptores_mensual", "suscriptores_anual",
  "cuentas_de_prueba_excluidas", "mrr_eur",
  "activados_7d", "retenidos_7d", "retenidos_30d", "premium_30d",
];
const RE_CLAVE = new RegExp(`"(${CLAVES_RECUENTO.join("|")})"\\s*:\\s*[-\\d{]`);
// «perfiles»: { "total": N } de la agregación de patrones de uso.
const RE_PERFILES = /"perfiles"\s*:\s*\{\s*"total"\s*:/;
// En texto (ROBOT.md y lo que escriben los robots): «12 usuarios activos».
const RE_TEXTO = /\b\d+ (perfiles( totales| con más de)?|usuarios (activos|registrados|reales|de pago)|altas (confirmadas|nuevas)|suscriptores( de pago| activos| anuales| mensuales)?)\b/i;

// Sin excepciones: el embudo horario de reels-serie.yml ya no lleva altas ni
// usuarios_total (van a comun, privado, desde 2027-01-01). Una excepción
// nueva necesita motivo y el sí de Mikel.
const EXCEPCIONES = [];

function ficherosPublicados() {
  const salida = execFileSync("git", ["ls-files", "-z"], { cwd: RAIZ, encoding: "utf8" });
  return salida.split("\0").filter(Boolean);
}

test("ningún fichero de datos del repo publica recuentos de usuarios", () => {
  const datos = ficherosPublicados().filter((f) =>
    /\.(json|jsonl|csv|md|txt|tsv)$/.test(f) &&
    (f.startsWith("datos-robots/") || f.startsWith("aprendizaje/") || f.startsWith("datos/") || f === "ROBOT.md" || f === "SEO_ESTADO.md") &&
    !EXCEPCIONES.some((e) => f.startsWith(e.prefijo)));
  assert.ok(datos.length > 10, "no se encontraron ficheros de datos (¿git ls-files falló?)");
  const malos = [];
  for (const f of datos) {
    if (!existsSync(join(RAIZ, f))) continue;
    const texto = leer(f);
    const m = texto.match(RE_CLAVE) || texto.match(RE_PERFILES) || (/\.(md|txt)$/.test(f) ? texto.match(RE_TEXTO) : null);
    if (m) malos.push(`${f}: «${m[0]}»`);
  }
  assert.deepEqual(malos, [], `Recuentos de usuarios en el repo público (van a comun, privado):\n${malos.join("\n")}`);
});

test("los patrones de uso ya no se guardan en datos-robots/", () => {
  assert.ok(!existsSync(join(RAIZ, "datos-robots/patrones-uso")), "ha vuelto datos-robots/patrones-uso/");
  const wf = leer(".github/workflows/robot-patrones-uso.yml");
  // Fuera de los comentarios, ninguna mención a la ruta pública.
  const codigo = wf.split("\n").filter((l) => !l.trim().startsWith("#")).join("\n");
  assert.ok(!codigo.includes("datos-robots/patrones-uso"), "el workflow vuelve a escribir en datos-robots/patrones-uso");
  assert.match(codigo, /agregar\.mjs "\$RUNNER_TEMP\//, "agregar.mjs debe escribir fuera del repo ($RUNNER_TEMP)");
  assert.match(codigo, /repository: Mikel1972\/comun/, "la copia privada va a comun");
  // El único git add es el de comun.
  const pasosConAdd = codigo.split(/\n\s*- name: /).filter((p) => /git add/.test(p));
  for (const p of pasosConAdd) {
    if (/Ejecutar el robot de patrones de uso/.test(p)) continue; // respaldo manual: solo ROBOT.md, dentro del prompt
    assert.match(p, /working-directory: comun/, `git add fuera de comun:\n${p.slice(0, 200)}`);
  }
  // El artefacto, cifrado: los de un repo público los descarga cualquiera.
  assert.match(codigo, /gpg --batch[\s\S]*--symmetric/);
  assert.match(codigo, /path: \$\{\{ runner\.temp \}\}\/patrones-uso\.json\.gpg/);
  // Ninguna rutina ni configuración vuelve a leer la ruta pública.
  for (const f of ["scripts/saldo/rutina-patrones-uso.txt", "scripts/saldo/rutina-investigador-semanal.txt", "aprendizaje/config.json"]) {
    assert.ok(!leer(f).includes("datos-robots/patrones-uso/ultima.json") || /ya NO están en datos-robots/.test(leer(f)), `${f} sigue leyendo datos-robots/patrones-uso`);
  }
});

test("captación y zonas de tarjeta no van al Issue ni al log del informe diario", () => {
  const wf = leer(".github/workflows/daily-report.yml");
  assert.ok(!wf.includes("steps.captacion.outputs"), "la captación vuelve al Issue público");
  assert.ok(!wf.includes("steps.zonas_tarjeta.outputs"), "las zonas de tarjeta vuelven al Issue público");
  assert.ok(!/FIN_CAPTACION|FIN_ZONAS_TARJETA/.test(wf), "captación/zonas vuelven a GITHUB_OUTPUT");
  assert.match(wf, /informe-captacion\.mjs > "\$RUNNER_TEMP\/informe-privado\//);
  assert.match(wf, /informe-zonas-tarjeta\.mjs > "\$RUNNER_TEMP\/informe-privado\//);
  assert.match(wf, /path: \$\{\{ runner\.temp \}\}\/informe-privado\.tar\.gz\.gpg/);
});

test("los robots no imprimen recuentos de usuarios en los logs públicos", () => {
  for (const f of ["scripts/patrones-uso/agregar.mjs", "scripts/kpis/recoger.mjs", "scripts/kpis/informe.mjs"]) {
    const lineas = leer(f).split("\n").filter((l) => /console\.(log|info|warn|error)\(/.test(l) && l.includes("${"));
    for (const l of lineas) {
      assert.ok(!/\$\{[^}]*(perfiles|suscriptores|activos|usuarios|altas|mrr)/i.test(l), `${f} imprime un recuento en el log: ${l.trim()}`);
    }
  }
});

test("las rutinas que escriben en público tienen la regla de no copiar recuentos", () => {
  for (const f of ["scripts/saldo/rutina-patrones-uso.txt", "scripts/saldo/rutina-sintesis-informe.txt"]) {
    assert.match(leer(f), /PRIVACIDAD \(Mikel, 2027-01-01\)/, `${f} sin la regla de privacidad`);
  }
  assert.match(leer(".github/workflows/daily-report.yml"), /PRIVACIDAD \(Mikel, 2027-01-01\)/);
  assert.match(leer(".github/workflows/robot-patrones-uso.yml"), /PRIVACIDAD \(Mikel, 2027-01-01\)/);
});

test("el patrón detecta lo que publicaba el fichero antiguo", () => {
  const antiguo = '{"perfiles": {"total": 49, "aprobados": 49}, "usuarios_activos": {"7d": 8}, "abandono": {"nunca_activos": 8}}';
  assert.match(antiguo, RE_CLAVE);
  assert.match(antiguo, RE_PERFILES);
  assert.match("Muestra muy pequeña: 6 perfiles, 4 usuarios activos en 7 días", RE_TEXTO);
  assert.doesNotMatch('{"motivo": "menos de 5 usuarios distintos", "personas": 3}', RE_CLAVE);
  assert.doesNotMatch("la capa de batimetría es de las menos usadas", RE_TEXTO);
});

test("el embudo horario de los reels no guarda recuentos de personas en el repo", () => {
  const src = leer("scripts/marketing/reels-datos/serie.mjs");
  // La línea pública (lineaEmbudo) no lleva altas ni total de usuarios.
  const publica = src.slice(src.indexOf("export function lineaEmbudo"), src.indexOf("export function lineaAltas"));
  assert.ok(publica.length > 50, "no se encontró lineaEmbudo/lineaAltas en serie.mjs");
  assert.ok(!/altas_dia|usuarios_total/.test(publica), "lineaEmbudo vuelve a llevar recuentos de personas");
  // Las altas solo al fichero privado, y nunca al log.
  assert.match(src, /process\.env\.EMBUDO_PRIVADO/);
  for (const l of src.split("\n").filter((x) => /console\.log\(/.test(x))) {
    assert.ok(!/altas_dia|usuarios_total/.test(l), `serie.mjs imprime un recuento: ${l.trim()}`);
  }
  const wf = leer(".github/workflows/reels-serie.yml");
  const codigo = wf.split("\n").filter((l) => !l.trim().startsWith("#")).join("\n");
  assert.match(codigo, /repository: Mikel1972\/comun/);
  assert.match(codigo, /D=kpis\/costaviva\/embudo-horario/);
});
