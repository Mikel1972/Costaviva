// La hora de cada captura compartida en Grupos (2026-12-04, Mikel: «debería aparecer la hora»).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Grupos enseña la hora de la captura (HH:MM) si la tiene", () => {
  const html = readFileSync(new URL("../grupos.html", import.meta.url), "utf8");
  assert.match(html, /\$\{c\.hora \? `🕐 \$\{esc\(String\(c\.hora\)\.slice\(0, 5\)\)\} · ` : ""\}/);
});

test("Grupos enseña el día de la captura (fecha de la salida) y la RPC la devuelve", () => {
  const html = readFileSync(new URL("../grupos.html", import.meta.url), "utf8");
  assert.match(html, /\$\{c\.fecha \? `\$\{esc\(fechaGrupo\(c\.fecha\)\)\} · ` : ""\}/);
  const sql = readFileSync(new URL("../supabase/migrations/20261204190000_grupos_fecha_y_nombres.sql", import.meta.url), "utf8");
  assert.match(sql, /'fecha', s\.fecha\)/);
  assert.match(sql, /where es_miembro_de\(p_grupo_id\)/);
});
