// /sos-alerta contra el abuso (auditoría 2026-11-30): 3 avisos por hora,
// como mucho 5 destinatarios, el aviso lo registra el servidor y nunca se
// devuelve el detalle del error. Con fetch falso: sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { onRequestPost, superaLimiteSos, MAX_AVISOS_HORA, MAX_DESTINATARIOS } from "../functions/sos-alerta.js";

test("superaLimiteSos: 3 por hora; si no se pudo contar, se envía", () => {
  assert.equal(MAX_AVISOS_HORA, 3);
  assert.equal(superaLimiteSos(0), false);
  assert.equal(superaLimiteSos(2), false);
  assert.equal(superaLimiteSos(3), true);
  assert.equal(superaLimiteSos(10), true);
  assert.equal(superaLimiteSos(null), false);
});

function montar({ previos = 0, contactos = 1, fallaUsuario = false } = {}) {
  const llamadas = [];
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    llamadas.push({ url: u, opts });
    const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json" } });
    if (u.includes("/auth/v1/user")) return fallaUsuario ? json({}, 401) : json({ id: "u1", email: "persona@example.com" });
    if (u.includes("/rest/v1/alertas_sos?")) return json(Array.from({ length: previos }, (_, i) => ({ id: i })));
    if (u.endsWith("/rest/v1/alertas_sos")) return new Response(null, { status: 201 });
    if (u.includes("/rest/v1/contactos_emergencia")) return json(Array.from({ length: contactos }, (_, i) => ({ nombre: `C${i}`, email: `c${i}@example.com` })));
    if (u.includes("resend.com")) return json({ id: "x" });
    throw new Error("url inesperada " + u);
  };
  const peticion = () => new Request("https://x/sos-alerta", {
    method: "POST",
    headers: { Authorization: "Bearer t", "content-type": "application/json" },
    body: JSON.stringify({ lat: 43.4, lon: -2.9, tipo: "manual" }),
  });
  return { llamadas, ejecutar: () => onRequestPost({ request: peticion(), env: { RESEND_API_KEY: "k" } }) };
}

test("con 3 avisos en la última hora responde 429 y no manda nada", async () => {
  const { llamadas, ejecutar } = montar({ previos: 3 });
  const r = await ejecutar();
  assert.equal(r.status, 429);
  assert.equal(llamadas.filter((l) => l.url.includes("resend.com")).length, 0);
  assert.equal(llamadas.filter((l) => l.opts.method === "POST").length, 0);
});

test("por debajo del límite registra el aviso y escribe a 5 como mucho", async () => {
  const { llamadas, ejecutar } = montar({ previos: 2, contactos: 8 });
  const r = await ejecutar();
  assert.equal(r.status, 200);
  const d = await r.json();
  assert.equal(d.enviados, MAX_DESTINATARIOS);
  assert.equal(llamadas.filter((l) => l.url.includes("resend.com")).length, MAX_DESTINATARIOS);
  const registro = llamadas.find((l) => l.url.endsWith("/rest/v1/alertas_sos"));
  assert.equal(JSON.parse(registro.opts.body).tipo, "manual");
  assert.ok(llamadas.some((l) => l.url.includes(`limit=${MAX_DESTINATARIOS}`)));
});

test("un error no devuelve el detalle al cliente", async () => {
  const { ejecutar } = montar({ fallaUsuario: true });
  const orig = console.error; console.error = () => {};
  try {
    const r = await ejecutar();
    assert.equal(r.status, 500);
    const d = await r.json();
    assert.doesNotMatch(d.error, /token|Error/);
  } finally { console.error = orig; }
});

test("alarma.html ya no inserta en alertas_sos; la migración limita a 5 contactos", () => {
  const html = readFileSync(new URL("../alarma.html", import.meta.url), "utf8");
  assert.doesNotMatch(html, /from\("alertas_sos"\)\.insert/);
  assert.match(html, /maximo_contactos_emergencia/);
  const sql = readFileSync(new URL("../supabase/migrations/20261130110000_contactos_emergencia_maximo.sql", import.meta.url), "utf8");
  assert.match(sql, />= 5/);
  assert.match(sql, /before insert on public\.contactos_emergencia/);
});
