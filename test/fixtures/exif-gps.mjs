// test/fixtures/exif-gps.mjs — mete un bloque APP1 «Exif» con GPS en un JPEG
// (para test/comunidad.test.js y test/navegador/comunidad.test.mjs). Todo
// inventado: coordenadas de mentira, sin cámara ni persona.
export function app1Gps(lat, lon, { le = true } = {}) {
  const b = [];
  const u16 = (v) => (le ? b.push(v & 255, v >> 8) : b.push(v >> 8, v & 255));
  const u32 = (v) => (le ? b.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, v >>> 24) : b.push(v >>> 24, (v >> 16) & 255, (v >> 8) & 255, v & 255));
  const gms = (x) => { const a = Math.abs(x); const g = Math.floor(a); const m = Math.floor((a - g) * 60); const s = Math.round(((a - g) * 60 - m) * 60 * 1000); return [[g, 1], [m, 1], [s, 1000]]; };
  // TIFF: cabecera (8) + IFD0 (2 + 12 + 4 = 18) → GPS IFD en 26 (2 + 4*12 + 4 = 54) → datos en 80.
  b.push(...(le ? [0x49, 0x49] : [0x4d, 0x4d])); u16(42); u32(8);
  u16(1); u16(0x8825); u16(4); u32(1); u32(26); u32(0);
  const datos = 80;
  u16(4);
  u16(1); u16(2); u32(2); b.push(lat < 0 ? 83 : 78, 0, 0, 0);
  u16(2); u16(5); u32(3); u32(datos);
  u16(3); u16(2); u32(2); b.push(lon < 0 ? 87 : 69, 0, 0, 0);
  u16(4); u16(5); u32(3); u32(datos + 24);
  u32(0);
  for (const [n, d] of [...gms(lat), ...gms(lon)]) { u32(n); u32(d); }
  const tiff = Uint8Array.from(b);
  const largo = 2 + 6 + tiff.length;
  return Uint8Array.from([0xff, 0xe1, largo >> 8, largo & 255, 0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff]);
}

// JPEG (bytes) con el APP1 justo después de SOI.
export function conGps(jpeg, lat, lon, opciones) {
  const j = Uint8Array.from(jpeg);
  const app1 = app1Gps(lat, lon, opciones);
  const out = new Uint8Array(j.length + app1.length);
  out.set(j.subarray(0, 2), 0);
  out.set(app1, 2);
  out.set(j.subarray(2), 2 + app1.length);
  return out;
}
