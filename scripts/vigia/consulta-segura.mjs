// scripts/vigia/consulta-segura.mjs — filtros de consultar-bd.yml
// (2027-01-01). El repo es PÚBLICO y los registros de Actions también: una
// consulta de solo lectura no debe poder sacar un email, un id, un nombre o
// una coordenada aunque alguien se equivoque al escribirla. Dos barreras:
//   1. comprobarConsulta(): solo un SELECT/WITH, sin `;` intermedios, sin
//      meta-comandos de psql ni cambios de transacción (además el workflow
//      abre la sesión en solo lectura).
//   2. limpiarCelda(): de la salida solo pasan números, booleanos, fechas y
//      textos cortos sin @, sin uuid, sin tokens ni rutas largas; el resto
//      sale «(oculto)». Nunca se imprime lo oculto.
// Test: test/consulta-segura.test.js.

const PROHIBIDO = /\b(insert|update|delete|merge|alter|drop|create|grant|revoke|truncate|copy|call|do|vacuum|reindex|cluster|security|lock|listen|notify|prepare|execute|refresh|reset|set|begin|commit|rollback|abort|savepoint|release|discard|set_config|pg_read_file|pg_ls_dir|lo_import|lo_export|dblink|pg_sleep)\b/i;

export function comprobarConsulta(sql) {
  const sinComentarios = String(sql).replace(/--[^\n]*/g, " ").replace(/\/\*[\s\S]*?\*\//g, " ");
  const t = sinComentarios.trim().replace(/;\s*$/, "");
  if (!t) return "consulta vacía";
  if (!/^(select|with)\b/i.test(t)) return "solo se admite SELECT o WITH";
  if (t.includes(";")) return "una sola sentencia (sin `;` en medio)";
  if (/\\/.test(t)) return "sin meta-comandos de psql ni barras invertidas";
  // Palabras prohibidas fuera de cadenas entre comillas simples.
  const sinCadenas = t.replace(/'(?:[^']|'')*'/g, "''");
  const m = sinCadenas.match(PROHIBIDO);
  if (m) return `palabra no admitida en una consulta de solo lectura: ${m[0].toLowerCase()}`;
  return null;
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const FECHA = /^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?([+-]\d{2}(:?\d{2})?|Z)?)?$/;

export function limpiarCelda(v) {
  const s = String(v ?? "").trim();
  if (s === "") return "";
  // Enteros de hasta 8 cifras (recuentos); uno más largo puede ser un teléfono.
  if (/^-?\d{1,8}$/.test(s)) return s;
  // Decimales con pocas cifras: una coordenada exacta (6 decimales) no pasa.
  if (/^-?\d+\.\d{1,3}$/.test(s)) return s;
  if (/^(t|f|true|false)$/i.test(s)) return s;
  if (FECHA.test(s)) return s;
  if (s.length > 60 || s.includes("@") || UUID.test(s) || /eyJ|sb_|sk_|re_|gh[pousr]_|https?:/i.test(s) || /\d{6,}/.test(s)) return "(oculto)";
  // Textos cortos de catálogo (nombres de tabla, estados, tipos…).
  if (/^[\p{L}\p{N} _.:·,()/+\-–>=<%]+$/u.test(s)) return s;
  return "(oculto)";
}

// CSV de psql (--csv) → tabla Markdown con las celdas limpias.
export function csvATabla(csv, max = 200) {
  const filas = parsearCsv(csv);
  if (!filas.length) return "(sin filas)";
  const [cab, ...datos] = filas;
  const l = [`| ${cab.map(limpiarCelda).join(" | ")} |`, `|${cab.map(() => "---").join("|")}|`];
  for (const f of datos.slice(0, max)) l.push(`| ${f.map(limpiarCelda).join(" | ")} |`);
  if (datos.length > max) l.push(`\n(${datos.length - max} filas más sin enseñar)`);
  return l.join("\n");
}

export function parsearCsv(texto) {
  const filas = [];
  let fila = [], celda = "", comillas = false;
  const t = String(texto || "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (comillas) {
      if (c === '"' && t[i + 1] === '"') { celda += '"'; i++; }
      else if (c === '"') comillas = false;
      else celda += c;
    } else if (c === '"') comillas = true;
    else if (c === ",") { fila.push(celda); celda = ""; }
    else if (c === "\n") { fila.push(celda); filas.push(fila); fila = []; celda = ""; }
    else if (c !== "\r") celda += c;
  }
  if (celda !== "" || fila.length) { fila.push(celda); filas.push(fila); }
  return filas;
}
