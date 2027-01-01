# Módulo del viento: benchmark

Generado sin IA por `scripts/viento/benchmark.mjs` el 2027-01-01T16:48Z.
Verdad: anemómetros de 16 boyas de Puertos del Estado (marca 1; uso interno, aquí solo errores agregados).
Previsión: lo que MET Norway dijo cada mañana para las 24 h siguientes (archivo de la comparativa de fuentes).
**Acierto** = error ≤ 2 m/s (≈ 4 nudos). Celdas: fiabilidad · MAE (m/s) · sesgo (previsto − medido).

## Fuera de muestra hacia delante (11816 horas-boya, 35 días; cada día con lo aprendido hasta 2 días antes)

| Método | Fiabilidad · MAE · sesgo | Con viento ≥ 10 m/s |
|---|---|---|
| **Costaviva** (por boya y sector) | 80 % · 1.27 · +0.08 | 67 % (1259) |
| Costaviva sin su boya (lo que tiene un punto de costa) | 73 % · 1.51 · +0.04 | 56 % (1259) |
| MET Norway ajustado por altura (ley logarítmica 10 → 3 m) | 69 % · 1.61 · +0.48 | 53 % (1259) |
| MET Norway tal cual (tradicional: lo que enseñan las apps) | 59 % · 1.98 · +1.21 | 36 % (1259) |

Validación cruzada por días (todo el archivo): 80 % · 1.27 · +0.02. Sin su boya (cada boya aprendida solo con las demás, recta global): 72 % · 1.55 · +0.00.

## Por fuerza del viento medido (hacia delante)

| Medido | n | Costaviva | Ajuste por altura | MET tal cual |
|---|---:|---|---|---|
| < 5 m/s | 6230 | 81 % · 1.24 · +0.81 | 72 % · 1.53 · +1.09 | 62 % · 1.88 · +1.57 |
| 5-10 m/s | 4327 | 84 % · 1.16 · -0.55 | 71 % · 1.53 · -0.12 | 62 % · 1.87 · +0.77 |
| ≥ 10 m/s | 1259 | 67 % · 1.76 · -1.42 | 53 % · 2.28 · -0.47 | 36 % · 2.86 · +0.99 |

## Por boya (hacia delante)

| Boya | n | Costaviva | MET tal cual |
|---|---:|---|---|
| 1239 Langosteira (A Coruña) | 816 | 79 % · 1.29 · +0.34 | 54 % · 2.26 · +1.93 |
| 1504 Algeciras-Pta. Carnero | 816 | 80 % · 1.26 · -0.38 | 76 % · 1.45 · +0.50 |
| 2136 Bilbao-Vizcaya | 818 | 89 % · 1.03 · +0.37 | 54 % · 2.12 · +2.02 |
| 2242 Cabo Peñas | 816 | 88 % · 1.05 · -0.10 | 60 % · 1.89 · +1.80 |
| 2244 Estaca de Bares | 817 | 82 % · 1.18 · +0.49 | 56 % · 2.05 · +1.74 |
| 2246 Villano-Sisargas | 519 | 77 % · 1.33 · -0.27 | 76 % · 1.31 · +0.70 |
| 2248 Cabo Silleiro | 641 | 80 % · 1.23 · -0.22 | 68 % · 1.59 · +0.60 |
| 2342 Golfo de Cádiz | 818 | 91 % · 0.94 · +0.10 | 74 % · 1.47 · +1.33 |
| 2442 Gran Canaria | 818 | 77 % · 1.37 · -0.06 | 62 % · 1.88 · -1.29 |
| 2446 Tenerife Sur | 818 | 83 % · 1.18 · +0.01 | 51 % · 2.11 · +1.97 |
| 2548 Cabo de Gata | 818 | 82 % · 1.24 · +0.09 | 55 % · 2.05 · +1.75 |
| 2610 Cabo de Palos | 32 | 28 % · 3.35 · +0.88 | 47 % · 3.57 · +3.08 |
| 2720 Tarragona (exterior) | 818 | 72 % · 1.50 · +0.57 | 29 % · 3.03 · +2.98 |
| 2798 Cabo de Begur | 816 | 61 % · 1.92 · -0.57 | 57 % · 2.25 · -1.48 |
| 2820 Dragonera (Mallorca) | 818 | 84 % · 1.13 · +0.32 | 57 % · 2.11 · +1.97 |
| 2838 Mahón (Menorca) | 817 | 81 % · 1.30 · +0.25 | 70 % · 1.70 · +1.29 |

## Campeón y aspirante

Últimos 7 días: aspirante MAE 1.32 m/s (79 %), campeón —. Decisión: **cambia** (primer campeón).

Parámetros: recta por boya encogida hacia la global con n/(n+300) y factor por sector de 45° encogido hacia 1 con n/(n+60) (`parametros.json`). La app aún no los usa: enchufarlos en /prevision es el siguiente paso (ver datos-robots/algoritmo/MODULOS.md).

Fuentes: boyas de Puertos del Estado (uso interno de validación); MET Norway (CC BY 4.0).
