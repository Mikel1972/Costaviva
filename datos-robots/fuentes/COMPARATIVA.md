# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-12-22T14:31Z.
Ventana: últimos 14 días, 13 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7359 | -0.25 | 0.37 | 0.58 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7359 | +0.5 | 1.8 | 3.1 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7366 | -0.09 | 0.54 | 0.74 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4288 | +1.29 | 2.15 | 2.76 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4545 | +2 | 28 | 43 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4260 | +0.3 | 0.6 | 0.8 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4544 | -1.68 | 2.06 | 3.54 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | MET Norway | Copernicus IBI |
|---|---:|---:|
| 1101 Pasaia II | — | 0.22 (284) |
| 1103 AP Bilbao | — | 0.25 (285) |
| 1117 Gijón | — | 0.30 (258) |
| 1239 Langosteira (A Coruña) | — | 0.23 (284) |
| 1414 Las Palmas Este | — | 0.33 (286) |
| 1421 Sta. Cruz de Tenerife | — | 0.38 (288) |
| 1500 Tarifa | — | 0.34 (286) |
| 1504 Algeciras-Pta. Carnero | — | 0.22 (286) |
| 1512 Ceuta | — | 0.20 (288) |
| 1514 Málaga | — | 0.11 (268) |
| 1712 Tarragona | — | 0.16 (286) |
| 1731 Barcelona II | — | 0.32 (286) |
| 2136 Bilbao-Vizcaya | — | 0.35 (288) |
| 2242 Cabo Peñas | — | 0.30 (287) |
| 2244 Estaca de Bares | — | 0.70 (288) |
| 2246 Villano-Sisargas | — | 0.35 (231) |
| 2248 Cabo Silleiro | — | 0.45 (288) |
| 2342 Golfo de Cádiz | — | 0.13 (288) |
| 2442 Gran Canaria | — | 0.57 (288) |
| 2446 Tenerife Sur | — | 0.12 (288) |
| 2548 Cabo de Gata | — | 0.45 (288) |
| 2610 Cabo de Palos | — | 0.81 (288) |
| 2720 Tarragona (exterior) | — | 0.28 (288) |
| 2798 Cabo de Begur | — | 1.04 (288) |
| 2820 Dragonera (Mallorca) | — | 0.29 (288) |
| 2838 Mahón (Menorca) | — | 0.71 (288) |

Fuentes: boyas de Puertos del Estado (uso interno de validación); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
