// test/fixtures/exif-fecha.mjs — mete un APP1 «Exif» con DateTimeOriginal
// (0x9003) en un JPEG, para test/escamas.test.js y test/navegador/escamas.test.mjs.
// Fecha inventada «AAAA:MM:DD HH:MM:SS», sin cámara ni persona.
export function app1Fecha(fecha, { le = true } = {}) {
  const b = [];
  const u16 = (v) => (le ? b.push(v & 255, v >> 8) : b.push(v >> 8, v & 255));
  const u32 = (v) => (le ? b.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, v >>> 24) : b.push(v >>> 24, (v >> 16) & 255, (v >> 8) & 255, v & 255));
  // TIFF (8) + IFD0 en 8 (2 + 12 + 4 = 18) → Exif IFD en 26 (18) → texto en 44.
  b.push(...(le ? [0x49, 0x49] : [0x4d, 0x4d])); u16(42); u32(8);
  u16(1); u16(0x8769); u16(4); u32(1); u32(26); u32(0);
  u16(1); u16(0x9003); u16(2); u32(20); u32(44); u32(0);
  for (const c of `${fecha}\0`) b.push(c.charCodeAt(0));
  const tiff = Uint8Array.from(b);
  const largo = 2 + 6 + tiff.length;
  return Uint8Array.from([0xff, 0xe1, largo >> 8, largo & 255, 0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff]);
}
export function conFecha(jpeg, fecha, opciones) {
  const j = Uint8Array.from(jpeg);
  const app1 = app1Fecha(fecha, opciones);
  const out = new Uint8Array(j.length + app1.length);
  out.set(j.subarray(0, 2), 0);
  out.set(app1, 2);
  out.set(j.subarray(2), 2 + app1.length);
  return out;
}
// «AAAA:MM:DD HH:MM:SS» en hora local de un instante.
export const exifLocal = (ms) => {
  const d = new Date(ms), p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}:${p(d.getMonth() + 1)}:${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};

// Fecha y GPS en el mismo APP1 (como una foto de móvil).
export function app1FechaGps(fecha, lat, lon) {
  const b = [];
  const u16 = (v) => b.push(v & 255, v >> 8);
  const u32 = (v) => b.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, v >>> 24);
  const gms = (x) => { const a = Math.abs(x); const g = Math.floor(a); const m = Math.floor((a - g) * 60); const s = Math.round(((a - g) * 60 - m) * 60 * 1000); return [[g, 1], [m, 1], [s, 1000]]; };
  // IFD0 en 8 (2 + 2·12 + 4 = 30) → Exif IFD en 38 (18) → texto en 56 (20) → GPS IFD en 76 (54) → racionales en 130.
  b.push(0x49, 0x49); u16(42); u32(8);
  u16(2); u16(0x8769); u16(4); u32(1); u32(38); u16(0x8825); u16(4); u32(1); u32(76); u32(0);
  u16(1); u16(0x9003); u16(2); u32(20); u32(56); u32(0);
  for (const c of `${fecha}\0`) b.push(c.charCodeAt(0));
  u16(4);
  u16(1); u16(2); u32(2); b.push(lat < 0 ? 83 : 78, 0, 0, 0);
  u16(2); u16(5); u32(3); u32(130);
  u16(3); u16(2); u32(2); b.push(lon < 0 ? 87 : 69, 0, 0, 0);
  u16(4); u16(5); u32(3); u32(154);
  u32(0);
  for (const [n, d] of [...gms(lat), ...gms(lon)]) { u32(n); u32(d); }
  const tiff = Uint8Array.from(b);
  const largo = 2 + 6 + tiff.length;
  return Uint8Array.from([0xff, 0xe1, largo >> 8, largo & 255, 0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff]);
}
export function conFechaGps(jpeg, fecha, lat, lon) {
  const j = Uint8Array.from(jpeg);
  const app1 = app1FechaGps(fecha, lat, lon);
  const out = new Uint8Array(j.length + app1.length);
  out.set(j.subarray(0, 2), 0);
  out.set(app1, 2);
  out.set(j.subarray(2), 2 + app1.length);
  return out;
}
