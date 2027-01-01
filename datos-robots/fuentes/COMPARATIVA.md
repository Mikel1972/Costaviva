# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2027-01-01T15:18Z.
Ventana: últimos 14 días, 15 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 8372 | -0.28 | 0.42 | 0.62 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 8372 | +0.2 | 1.6 | 2.8 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 8382 | +0.07 | 0.50 | 0.68 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4758 | +1.56 | 2.30 | 2.84 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 5086 | -1 | 26 | 41 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4748 | +0.5 | 0.6 | 0.9 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 5080 | -1.49 | 1.99 | 3.60 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | MET Norway | Copernicus IBI |
|---|---:|---:|
| 1101 Pasaia II | — | 0.27 (334) |
| 1103 AP Bilbao | — | 0.30 (331) |
| 1117 Gijón | — | 0.31 (298) |
| 1239 Langosteira (A Coruña) | — | 0.27 (334) |
| 1414 Las Palmas Este | — | 0.40 (334) |
| 1421 Sta. Cruz de Tenerife | — | 0.44 (335) |
| 1500 Tarifa | — | 0.34 (335) |
| 1504 Algeciras-Pta. Carnero | — | 0.24 (333) |
| 1512 Ceuta | — | 0.28 (335) |
| 1514 Málaga | — | 0.13 (320) |
| 1712 Tarragona | — | 0.16 (335) |
| 1731 Barcelona II | — | 0.25 (336) |
| 2136 Bilbao-Vizcaya | — | 0.41 (335) |
| 2242 Cabo Peñas | — | 0.34 (332) |
| 2244 Estaca de Bares | — | 0.82 (337) |
| 2246 Villano-Sisargas | — | 0.77 (39) |
| 2248 Cabo Silleiro | — | 0.61 (337) |
| 2342 Golfo de Cádiz | — | 0.18 (337) |
| 2442 Gran Canaria | — | 0.61 (337) |
| 2446 Tenerife Sur | — | 0.17 (337) |
| 2548 Cabo de Gata | — | 0.51 (337) |
| 2610 Cabo de Palos | — | 0.86 (337) |
| 2720 Tarragona (exterior) | — | 0.27 (337) |
| 2798 Cabo de Begur | — | 1.14 (337) |
| 2820 Dragonera (Mallorca) | — | 0.34 (337) |
| 2838 Mahón (Menorca) | — | 0.86 (336) |

Fuentes: boyas de Puertos del Estado (uso interno de validación); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
