# Módulo del viento: benchmark

Generado sin IA por `scripts/viento/benchmark.mjs` el 2027-01-01T17:16Z.
Verdad: anemómetros de 16 boyas de Puertos del Estado (marca 1; uso interno, aquí solo errores agregados).
Previsión: lo que MET Norway dijo cada mañana para las 24 h siguientes (archivo de la comparativa de fuentes).
Todo a 10 m: la medida de la boya (~3 m) se sube a 10 m con el perfil logarítmico (mar abierto, z0 = 0,0002 m), la altura a la que dan el viento todas las previsiones.
**Acierto** = error ≤ 2 m/s (≈ 4 nudos). Celdas: fiabilidad · MAE (m/s) · sesgo (previsto − medido).

## Fuera de muestra hacia delante (11816 horas-boya, 35 días; cada día con lo aprendido hasta 2 días antes)

| Método | Fiabilidad · MAE · sesgo | Con viento ≥ 10 m/s |
|---|---|---|
| **Costaviva** (por boya y sector) | 76 % · 1.43 · +0.09 | 66 % (2000) |
| Costaviva sin su boya (lo que tiene un punto de costa) | 68 % · 1.70 · +0.05 | 54 % (2000) |
| MET Norway tal cual (tradicional: lo que enseñan las apps) | 64 % · 1.81 · +0.54 | 51 % (2000) |

Validación cruzada por días (todo el archivo): 76 % · 1.43 · +0.03. Sin su boya (cada boya aprendida solo con las demás, recta global): 67 % · 1.74 · +0.00.

## Por fuerza del viento medido (hacia delante)

| Medido | n | Costaviva | MET tal cual |
|---|---:|---|---|
| < 5 m/s | 5242 | 74 % · 1.47 · +1.10 | 65 % · 1.77 · +1.40 |
| 5-10 m/s | 4574 | 82 % · 1.22 · -0.43 | 69 % · 1.61 · +0.01 |
| ≥ 10 m/s | 2000 | 66 % · 1.81 · -1.39 | 51 % · 2.38 · -0.51 |

## Por boya (hacia delante)

| Boya | n | Costaviva | MET tal cual |
|---|---:|---|---|
| 1239 Langosteira (A Coruña) | 816 | 75 % · 1.45 · +0.38 | 61 % · 1.93 · +1.31 |
| 1504 Algeciras-Pta. Carnero | 816 | 75 % · 1.42 · -0.43 | 74 % · 1.44 · -0.26 |
| 2136 Bilbao-Vizcaya | 818 | 84 % · 1.16 · +0.42 | 68 % · 1.65 · +1.37 |
| 2242 Cabo Peñas | 816 | 84 % · 1.18 · -0.12 | 74 % · 1.46 · +1.18 |
| 2244 Estaca de Bares | 817 | 77 % · 1.33 · +0.56 | 67 % · 1.65 · +1.05 |
| 2246 Villano-Sisargas | 519 | 72 % · 1.50 · -0.30 | 75 % · 1.37 · -0.07 |
| 2248 Cabo Silleiro | 641 | 76 % · 1.38 · -0.25 | 70 % · 1.48 · -0.04 |
| 2342 Golfo de Cádiz | 818 | 87 % · 1.06 · +0.11 | 85 % · 1.14 · +0.67 |
| 2442 Gran Canaria | 818 | 73 % · 1.54 · -0.07 | 38 % · 2.55 · -2.07 |
| 2446 Tenerife Sur | 818 | 78 % · 1.33 · +0.02 | 68 % · 1.63 · +1.22 |
| 2548 Cabo de Gata | 818 | 76 % · 1.40 · +0.10 | 64 % · 1.76 · +1.24 |
| 2610 Cabo de Palos | 32 | 22 % · 3.77 · +0.99 | 47 % · 3.63 · +2.57 |
| 2720 Tarragona (exterior) | 818 | 66 % · 1.69 · +0.64 | 39 % · 2.61 · +2.43 |
| 2798 Cabo de Begur | 816 | 57 % · 2.17 · -0.64 | 43 % · 2.93 · -2.41 |
| 2820 Dragonera (Mallorca) | 818 | 80 % · 1.28 · +0.36 | 69 % · 1.75 · +1.43 |
| 2838 Mahón (Menorca) | 817 | 75 % · 1.46 · +0.29 | 73 % · 1.54 · +0.58 |

## Campeón y aspirante

Últimos 7 días: aspirante MAE 1.49 m/s (75 %), campeón —. Decisión: **cambia** (primer campeón).

Parámetros: recta por boya encogida hacia la global con n/(n+300) y factor por sector de 45° encogido hacia 1 con n/(n+60) (`parametros.json`). /prevision los usa desde `functions/_lib/viento-datos.js` (España y Portugal): recta global en la costa, la de la boya a ≤ 10 km.

Fuentes: boyas de Puertos del Estado (uso interno de validación); MET Norway (CC BY 4.0).
