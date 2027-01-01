# Módulo de la temperatura del agua: benchmark

Generado sin IA por `scripts/agua/benchmark.mjs` el 2027-01-01T17:21Z.
Verdad: termómetros de 26 boyas de Puertos del Estado (marca 1; uso interno, aquí solo errores agregados).
Previsión: lo que Copernicus IBI dio cada mañana para las 24 h siguientes (archivo de la comparativa de fuentes).
Corrección: sesgo por boya (últimos 10 días → todo el archivo → global, encogidos). **Acierto** = error ≤ 0.5 °C. Celdas: fiabilidad · MAE (°C) · sesgo (previsto − medido).

## Fuera de muestra hacia delante (20664 horas-boya, 35 días; cada día con lo aprendido hasta 2 días antes)

| Método | Fiabilidad · MAE · sesgo |
|---|---|
| **Costaviva** (sesgo de su boya) | 72 % · 0.40 · -0.05 |
| Costaviva sin su boya (lo que tiene un punto de costa) | 56 % · 0.58 · -0.12 |
| Copernicus IBI tal cual (tradicional) | 59 % · 0.56 · +0.05 |

## Por boya (hacia delante)

| Boya | n | Costaviva | IBI tal cual |
|---|---:|---|---|
| 1101 Pasaia II | 817 | 57 % · 0.47 · -0.10 | 57 % · 0.47 · -0.11 |
| 1103 AP Bilbao | 810 | 92 % · 0.24 · -0.08 | 82 % · 0.30 · +0.26 |
| 1117 Gijón | 740 | 65 % · 0.42 · +0.05 | 36 % · 0.71 · -0.69 |
| 1239 Langosteira (A Coruña) | 816 | 72 % · 0.35 · -0.03 | 24 % · 0.77 · +0.77 |
| 1414 Las Palmas Este | 816 | 90 % · 0.19 · +0.17 | 100 % · 0.15 · +0.10 |
| 1421 Sta. Cruz de Tenerife | 814 | 95 % · 0.16 · +0.10 | 98 % · 0.27 · -0.16 |
| 1500 Tarifa | 817 | 61 % · 0.48 · -0.19 | 15 % · 1.10 · +1.08 |
| 1504 Algeciras-Pta. Carnero | 816 | 71 % · 0.37 · -0.05 | 61 % · 0.48 · +0.41 |
| 1512 Ceuta | 817 | 51 % · 0.55 · -0.20 | 48 % · 0.60 · +0.15 |
| 1514 Málaga | 796 | 57 % · 0.56 · -0.44 | 10 % · 1.16 · +0.94 |
| 1712 Tarragona | 815 | 40 % · 0.72 · -0.12 | 31 % · 0.80 · +0.49 |
| 1731 Barcelona II | 813 | 81 % · 0.32 · -0.10 | 76 % · 0.35 · +0.27 |
| 2136 Bilbao-Vizcaya | 819 | 97 % · 0.22 · -0.12 | 77 % · 0.26 · +0.19 |
| 2242 Cabo Peñas | 814 | 91 % · 0.22 · +0.10 | 91 % · 0.22 · -0.08 |
| 2244 Estaca de Bares | 818 | 90 % · 0.23 · -0.04 | 63 % · 0.45 · -0.45 |
| 2246 Villano-Sisargas | 519 | 97 % · 0.19 · -0.01 | 61 % · 0.47 · -0.46 |
| 2248 Cabo Silleiro | 637 | 35 % · 0.93 · +0.10 | 21 % · 1.52 · -1.52 |
| 2342 Golfo de Cádiz | 819 | 89 % · 0.26 · +0.11 | 82 % · 0.29 · -0.06 |
| 2442 Gran Canaria | 819 | 89 % · 0.26 · +0.11 | 99 % · 0.23 · +0.05 |
| 2446 Tenerife Sur | 819 | 84 % · 0.31 · -0.02 | 87 % · 0.27 · -0.10 |
| 2548 Cabo de Gata | 819 | 30 % · 0.89 · +0.03 | 33 % · 0.82 · -0.22 |
| 2610 Cabo de Palos | 819 | 60 % · 0.50 · -0.31 | 18 % · 1.23 · -1.22 |
| 2720 Tarragona (exterior) | 819 | 74 % · 0.37 · -0.01 | 68 % · 0.42 · +0.27 |
| 2798 Cabo de Begur | 819 | 50 % · 0.54 · -0.08 | 50 % · 0.61 · +0.52 |
| 2820 Dragonera (Mallorca) | 819 | 82 % · 0.30 · -0.03 | 68 % · 0.38 · +0.25 |
| 2838 Mahón (Menorca) | 818 | 63 % · 0.46 · +0.00 | 64 % · 0.43 · -0.07 |

## Campeón y aspirante

Últimos 7 días: aspirante MAE 0.4 °C (74 %), campeón —. Decisión: **cambia** (primer campeón).

La app aún no usa la corrección (`parametros.json`).

Fuentes: boyas de Puertos del Estado (uso interno de validación); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00027).
