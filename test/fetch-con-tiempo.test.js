// functions/_lib/fetch-con-tiempo.js (comun, web-y-despliegue.md W16): toda
// llamada HTTP saliente del servidor y de los robots lleva tiempo máximo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fetchConTiempo, TIEMPO } from "../functions/_lib/fetch-con-tiempo.js";

// Servidor local: /lento no contesta nunca; /rapido contesta al momento.
async function servidor() {
  const s = createServer((req, res) => {
    if (req.url === "/rapido") res.end("ok");
  });
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  return { base: `http://127.0.0.1:${s.address().port}`, cerrar: () => { s.closeAllConnections(); s.close(); } };
}

test("se agota con TimeoutError y sin la URL en el mensaje", async () => {
  const s = await servidor();
  try {
    const t0 = Date.now();
    await assert.rejects(fetchConTiempo(`${s.base}/lento?key=secreto`, {}, 150), (e) => {
      assert.equal(e.name, "TimeoutError");
      assert.doesNotMatch(e.message, /secreto|127\.0\.0\.1/);
      return true;
    });
    assert.ok(Date.now() - t0 < 3000);
  } finally { s.cerrar(); }
});

test("contesta normal si llega a tiempo, también sin opciones", async () => {
  const s = await servidor();
  try {
    const r = await fetchConTiempo(`${s.base}/rapido`);
    assert.equal(await r.text(), "ok");
    const r2 = await fetchConTiempo(`${s.base}/rapido`, null, 1000);
    assert.equal(r2.status, 200);
  } finally { s.cerrar(); }
});

test("respeta la signal de quien llama (AbortError, no TimeoutError)", async () => {
  const s = await servidor();
  try {
    const c = new AbortController();
    setTimeout(() => c.abort(), 50);
    await assert.rejects(fetchConTiempo(`${s.base}/lento`, { signal: c.signal }, 5000), (e) => e.name === "AbortError");
  } finally { s.cerrar(); }
});

test("tiempos por defecto razonables", () => {
  assert.equal(TIEMPO.usuario, 8000);
  assert.ok(TIEMPO.claude >= 60000);
  assert.ok(Object.isFrozen(TIEMPO));
});

// Ningún fetch( a pelo: todo pasa por el helper, o lleva `signal` en sus
// argumentos, o un comentario `sin-timeout: motivo` (la comprobación W16 de
// comun hace lo mismo con más cuidado).
test("ningún fetch( sin tiempo máximo en el código de servidor", () => {
  const malos = [];
  const pila = ["functions", "scripts"].filter((d) => existsSync(d));
  while (pila.length) {
    const d = pila.pop();
    for (const e of readdirSync(d)) {
      if (e === "node_modules") continue;
      const p = join(d, e);
      if (statSync(p).isDirectory()) { pila.push(p); continue; }
      if (!/\.(js|mjs)$/.test(e) || /\.test\./.test(e) || p.endsWith("fetch-con-tiempo.js")) continue;
      const ls = readFileSync(p, "utf8").split("\n");
      ls.forEach((l, i) => {
        if (!/(^|[^\w.$])fetch\s*\(/.test(l) || /^\s*(\/\/|\*)/.test(l)) return;
        if (/\b(function|async)\s+fetch\s*\(|^\s*(async\s+)?fetch\s*\([^)]*\)\s*\{/.test(l)) return;
        const ventana = ls.slice(Math.max(0, i - 1), i + 12).join("\n");
        if (/\bsignal\b|sin-timeout:\s*\S/.test(ventana)) return;
        malos.push(`${p}:${i + 1}`);
      });
    }
  }
  assert.deepEqual(malos, [], "usa fetchConTiempo de functions/_lib/fetch-con-tiempo.js");
});

test("ningún fetch inyectado por defecto sin tiempo (fetchImpl = fetch)", () => {
  const malos = [];
  const pila = ["functions", "scripts"].filter((d) => existsSync(d));
  while (pila.length) {
    const d = pila.pop();
    for (const e of readdirSync(d)) {
      if (e === "node_modules") continue;
      const p = join(d, e);
      if (statSync(p).isDirectory()) { pila.push(p); continue; }
      if (!/\.(js|mjs)$/.test(e) || /\.test\./.test(e)) continue;
      if (/\b\w+\s*=\s*(globalThis\.)?fetch\s*[,)}]/.test(readFileSync(p, "utf8"))) malos.push(p);
    }
  }
  assert.deepEqual(malos, []);
});
