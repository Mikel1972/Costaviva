// La hora de cada captura compartida en Grupos (2026-12-04, Mikel: «debería aparecer la hora»).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Grupos enseña la hora de la captura (HH:MM) si la tiene", () => {
  const html = readFileSync(new URL("../grupos.html", import.meta.url), "utf8");
  assert.match(html, /\$\{c\.hora \? `🕐 \$\{esc\(String\(c\.hora\)\.slice\(0, 5\)\)\} · ` : ""\}/);
});
