// Histórico previsto/real de las condiciones (2026-11-08).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { muestrasCondiciones, sesgoCondiciones, publicarCondiciones, candidatosCorreccion } from "../scripts/aprendizaje/sesgo-condiciones.mjs";

const salida = (u, viento, vientoReal, antes = 12) => ({
  user_id: u, concluida: true, fecha: "2026-11-08", lat: 43.43, lon: -2.95, viento_kmh: viento, oleaje_altura_max: 1.2, presion_valor: null, temp_agua: 15,
  indice_factores: { real: { horas_antes: antes, viento_kmh: vientoReal, oleaje_altura_max: 1.0, temp_agua: 15.4 } },
});

test("histórico: error = previsto − real, solo con la previsión apuntada antes de pescar", () => {
  const m = muestrasCondiciones({ salidas: [salida("a", 20, 15), salida("b", 20, 15, 0)] });
  const viento = m.filter((x) => x.variable === "viento_kmh");
  assert.equal(viento.length, 1);
  assert.equal(viento[0].error, 5);
  assert.ok(m.some((x) => x.variable === "ola_m" && Math.abs(x.error - 0.2) < 1e-9));
  assert.ok(!m.some((x) => x.variable === "presion_hpa"), "sin dato no hay muestra");
});

test("histórico: se publica solo con 5 personas y se propone solo con sesgo claro", () => {
  const salidas = [];
  for (let i = 0; i < 25; i++) salidas.push(salida(`u${i % 6}`, 20 + (i % 3), 15));
  const g = sesgoCondiciones(muestrasCondiciones({ salidas }));
  const viento = g.find((x) => x.variable === "viento_kmh");
  assert.equal(viento.personas, 6);
  assert.ok(viento.sesgo > 5);
  assert.ok(candidatosCorreccion(publicarCondiciones(g)).some((x) => x.variable === "viento_kmh"));
  const pocos = sesgoCondiciones(muestrasCondiciones({ salidas: salidas.filter((s) => s.user_id === "u0") }));
  assert.equal(publicarCondiciones(pocos).length, 0);
});

test("histórico: el diario guarda lo real al concluir la jornada", () => {
  const html = readFileSync(new URL("../diario.html", import.meta.url), "utf8");
  assert.match(html, /\.\.\.\(salida\.indice_factores \|\| \{\}\), \.\.\.\(ajustePicadas\?\.indice_factores \|\| \{\}\), \.\.\.\(real \? \{ real \} : \{\}\)/);
  assert.match(html, /RealSalida\.registroReal\(\{ salida, post, boyas, zona/);
});

test("histórico: registro v2 (toda la salida y boya): se compara la hora de inicio y se separa boya de modelo", () => {
  const v2 = (u, olaReal, fuenteOla) => ({
    user_id: u, concluida: true, fecha: "2026-12-13", lat: 43.433, lon: -2.898, viento_kmh: 10, oleaje_altura_max: 1.2, presion_valor: 1020, temp_agua: 15.07,
    indice_factores: { real: {
      v: 2, horas_antes: 5, viento_kmh: 12, oleaje_altura_max: olaReal, presion_valor: 1019, temp_agua: 14.6,
      fuentes: { viento_kmh: "modelo:metno", oleaje_altura_max: fuenteOla, presion_valor: "modelo:metno", temp_agua: "boya:Bilbao II (costera)" },
      ventana: { viento_kmh_media: 30, oleaje_altura_max: 3 },
    } },
  });
  const m = muestrasCondiciones({ salidas: [v2("a", 1.0, "boya:Bilbao II (costera)"), v2("b", 1.1, "modelo:copernicus")] });
  const viento = m.filter((x) => x.variable === "viento_kmh");
  assert.deepEqual(viento.map((x) => x.error), [-2, -2], "hora de inicio, no la media de la ventana");
  assert.deepEqual(m.filter((x) => x.variable === "ola_m").map((x) => x.fuente_real), ["boya", "modelo"]);
  assert.equal(m.find((x) => x.variable === "temp_agua_c").fuente_real, "boya");
  const g = sesgoCondiciones(m);
  assert.equal(g.filter((x) => x.variable === "ola_m").length, 2, "boya y modelo en grupos distintos");
  // v1 sin `fuentes`: la boya solo si `fuente` la nombra.
  const v1 = { ...salida("c", 20, 15), indice_factores: { real: { horas_antes: 12, viento_kmh: 15, oleaje_altura_max: 1.0, fuente: "analisis_modelo+boya", boya_usada: "AP Bilbao" } } };
  const m1 = muestrasCondiciones({ salidas: [v1] });
  assert.equal(m1.find((x) => x.variable === "ola_m").fuente_real, "boya");
  assert.equal(m1.find((x) => x.variable === "viento_kmh").fuente_real, "modelo");
});
