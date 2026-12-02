// Retención de datos (RGPD): comun estandares/datos-personales.md R3/R4/R7.
// La función solo puede tocar tablas técnicas de la lista de abajo, cada
// regla con su plazo; la lanza pg_cron, y las tres páginas de privacidad
// dicen los mismos plazos. Si añades una regla, añade aquí su tabla y su
// motivo, y su fila en /privacidad (es, en y pt) si es un dato personal.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
// La última migración que (re)define la función es la que vale (una aplicada
// no se edita: los cambios van en una nueva con `create or replace`).
const MIGRACION = readdirSync(new URL("../supabase/migrations/", import.meta.url))
  .filter((f) => f.endsWith(".sql") && /function public\.limpiar_datos_caducados/.test(leer(`supabase/migrations/${f}`)))
  .sort()
  .at(-1);
const SQL = leer(`supabase/migrations/${MIGRACION}`);
// Sin comentarios: el texto explicativo nombra tablas que NO se tocan.
const CODIGO = SQL.replace(/--[^\n]*/g, "");

// esquema.tabla -> por qué es un dato técnico que se puede borrar o anonimizar.
const PERMITIDAS = {
  "public.eventos_uso": "analítica de uso; nunca las aceptaciones del pago",
  "public.rayos_xweather_uso_usuario": "contador del límite diario de rayos",
  "public.stripe_eventos": "ids del webhook, solo contra reintentos",
  "public.invitaciones_grupo": "códigos ya caducados",
  "cron.job_run_details": "registro de ejecuciones de pg_cron",
  "public.uso_claude": "solo se anonimiza el user_id; la fila (gasto) se queda",
  // 2026-12-02, plazos decididos por Mikel:
  "public.alertas_sos": "ubicación de una alerta SOS ya enviada: 12 meses",
  "public.invitaciones": "email de invitados que no la canjearon, o de cuentas ya borradas",
};

const reglas = [...SQL.matchAll(/\(\s*'([^']+)',\s*'([a-z_]+)',\s*'([a-z_]+)',\s*'(borrar|anonimizar)',\s*(null::text|'[a-z_]+'),\s*\$c\$([\s\S]*?)\$c\$\s*\)/g)]
  .map((m) => ({ nombre: m[1], tabla: `${m[2]}.${m[3]}`, accion: m[4], columna: m[5], cond: m[6] }));

test("hay reglas y todas son de tablas técnicas permitidas", () => {
  assert.ok(reglas.length >= 10, `se esperaban al menos 10 reglas, hay ${reglas.length}`);
  for (const r of reglas) assert.ok(PERMITIDAS[r.tabla], `tabla no permitida en la retención: ${r.tabla}`);
});

test("cada regla tiene plazo o se limita a cuentas que ya no existen", () => {
  for (const r of reglas) {
    assert.ok(/interval '\d+ (days|months)'|current_date - \d+/.test(r.cond) || /not exists \(select 1 from auth\.users/.test(r.cond),
      `regla sin plazo: ${r.nombre}`);
  }
});

test("la prueba de que se aceptaron las condiciones del pago no se borra", () => {
  const r = reglas.find((x) => x.tabla === "public.eventos_uso");
  assert.match(r.cond, /t\.tipo is distinct from 'acepta_condiciones_pago'/);
});

test("uso_claude nunca se borra: solo se anonimiza el user_id", () => {
  for (const r of reglas.filter((x) => x.tabla === "public.uso_claude")) {
    assert.equal(r.accion, "anonimizar");
    assert.equal(r.columna, "'user_id'");
  }
});

test("no toca cuentas, diario ni ficheros, y con tope por pasada", () => {
  assert.doesNotMatch(CODIGO, /delete\s+from\s+auth\./i);
  assert.doesNotMatch(CODIGO, /\b(perfiles|suscripciones|capturas|salidas_pesca|captura_fotos|storage\.objects)\b/i);
  assert.match(SQL, /tope constant integer := 20000/);
});

test("las invitaciones canjeadas de cuentas vivas se quedan (sostienen el acceso o el descuento)", () => {
  const inv = reglas.filter((x) => x.tabla === "public.invitaciones");
  assert.equal(inv.length, 2);
  for (const r of inv) assert.match(r.cond, /t\.user_id is null/, `${r.nombre}: solo sin cuenta viva`);
});

test("alertas SOS: 12 meses", () => {
  const r = reglas.find((x) => x.tabla === "public.alertas_sos");
  assert.match(r.cond, /t\.creado_en < now\(\) - interval '12 months'/);
});

test("nadie la llama desde la API y la lanza pg_cron cada semana", () => {
  assert.match(SQL, /revoke all on function public\.limpiar_datos_caducados\(boolean\) from public, anon, authenticated/);
  assert.doesNotMatch(CODIGO, /security\s+definer/i);
  assert.match(SQL, /set search_path = public, pg_temp/);
  assert.match(SQL, /cron\.schedule\('retencion-datos', '\d+ \d+ \* \* \d', \$\$select count\(\*\) from public\.limpiar_datos_caducados\(true\)\$\$\)/);
  // Repo público: la migración no imprime recuentos en el registro de Actions.
  assert.doesNotMatch(CODIGO, /^\s*select \* from public\.limpiar_datos_caducados/m);
});

test("las tres páginas de privacidad dicen los plazos", () => {
  for (const [pagina, plazos] of [
    ["privacidad.html", ["24 meses", "90 días", "30 días después de caducar", "13 meses", "14 días", "30 días", "12 meses", "36 meses"]],
    ["en/privacidad.html", ["24 months", "90 days", "30 days after they expire", "13 months", "14 days", "30 days", "12 months", "36 months"]],
    ["pt/privacidad.html", ["24 meses", "90 dias", "30 dias depois de expirarem", "13 meses", "14 dias", "30 dias", "12 meses", "36 meses"]],
  ]) {
    const html = leer(pagina);
    const i = html.indexOf('id="plazos"');
    assert.ok(i > 0, `${pagina}: falta la sección #plazos`);
    const tabla = html.slice(i, html.indexOf("</table>", i));
    for (const p of plazos) assert.ok(tabla.includes(p), `${pagina}: falta el plazo «${p}»`);
  }
});
