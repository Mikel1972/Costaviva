// test/geocodificar-busqueda.test.js — /geocodificar?q= (2026-12-22): la
// búsqueda por nombre de «¿Dónde pescas?» cuando lo escrito no es un spot ni
// un pueblo de costa nuestro. Sin red: fetch y la caché de Cloudflare, falsos.
// Protege: solo se manda el texto escrito, solo ES/PT/NZ, un resultado, con
// User-Agent propio, y la segunda vez sale de la caché.
import { test } from "node:test";
import assert from "node:assert/strict";

const G = await import("../functions/geocodificar.js");

test("textoBusqueda y claveBusqueda", () => {
  assert.equal(G.textoBusqueda("  Górliz \n "), "Górliz");
  assert.equal(G.textoBusqueda("ab"), null);
  assert.equal(G.textoBusqueda("12345"), null);
  assert.equal(G.textoBusqueda("x".repeat(81)), null);
  assert.equal(G.claveBusqueda("Górliz"), "gorliz");
  const u = new URL(G.urlNominatimBusqueda("Gorliz"));
  assert.equal(u.hostname, "nominatim.openstreetmap.org");
  assert.equal(u.searchParams.get("countrycodes"), "es,pt,nz");
  assert.equal(u.searchParams.get("limit"), "1");
  assert.equal(u.searchParams.get("q"), "Gorliz");
});

test("?q=: solo el texto a Nominatim, con UA propio, y luego desde la caché", async () => {
  const guardado = new Map();
  globalThis.caches = { default: { match: async (r) => guardado.get(r.url)?.clone(), put: async (r, resp) => { guardado.set(r.url, resp); } } };
  const pedidas = [];
  const fetchAntes = globalThis.fetch;
  globalThis.fetch = async (url, o) => {
    pedidas.push({ url: String(url), headers: o?.headers || {} });
    return new Response(JSON.stringify([{ lat: "43.42", lon: "-2.94", name: "Gorliz", display_name: "Gorliz, Bizkaia, España" }]), { status: 200 });
  };
  try {
    const pedir = () => G.onRequestGet({ request: new Request("https://costaviva.org/geocodificar?q=G%C3%B3rliz", { headers: { cookie: "sb=secreto" } }), waitUntil: () => {} });
    const r1 = await pedir();
    assert.equal(r1.status, 200);
    assert.deepEqual(await r1.json(), { lat: 43.42, lon: -2.94, nombre: "Gorliz" });
    assert.equal(pedidas.length, 1);
    const u = new URL(pedidas[0].url);
    assert.deepEqual([...u.searchParams.keys()].sort(), ["addressdetails", "countrycodes", "format", "limit", "q"]);
    assert.match(pedidas[0].headers["User-Agent"], /CostaVivaApp/);
    assert.equal(Object.keys(pedidas[0].headers).some((h) => /cookie|authorization|forwarded/i.test(h)), false);
    const r2 = await pedir();
    assert.equal(r2.status, 200);
    assert.equal(pedidas.length, 1, "la segunda vez, de la caché");
    // Nada encontrado: 404; texto no válido: 400 sin llamar a nadie.
    globalThis.fetch = async () => new Response("[]", { status: 200 });
    const r3 = await G.onRequestGet({ request: new Request("https://costaviva.org/geocodificar?q=Zzzzqq"), waitUntil: () => {} });
    assert.equal(r3.status, 404);
    const r4 = await G.onRequestGet({ request: new Request("https://costaviva.org/geocodificar?q=1"), waitUntil: () => {} });
    assert.equal(r4.status, 400);
  } finally {
    globalThis.fetch = fetchAntes;
    delete globalThis.caches;
  }
});
