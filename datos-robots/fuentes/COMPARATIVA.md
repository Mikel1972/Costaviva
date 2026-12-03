# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-12-03T08:08Z.
Ventana: últimos 14 días, 14 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 7175 | -0.21 | 0.34 | 0.46 |
| Copernicus IBI | 7175 | -0.22 | 0.30 | 0.41 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7783 | +0.3 | 1.5 | 2.7 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 7180 | +0.42 | 0.80 | 1.12 |
| Copernicus IBI | 7180 | +0.32 | 0.71 | 0.89 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4050 | -1.41 | 2.40 | 3.06 |
| MET Norway | 4050 | +1.08 | 1.83 | 2.28 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4044 | -2 | 31 | 47 |
| MET Norway | 4044 | +1 | 31 | 47 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 3756 | +0.4 | 0.5 | 0.8 |
| MET Norway | 3756 | +0.5 | 0.6 | 0.8 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4333 | -1.53 | 2.01 | 3.29 |
| MET Norway | 4333 | -1.43 | 1.82 | 3.40 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | Open-Meteo | MET Norway | Copernicus IBI |
|---|---:|---:|---:|
| 1101 Pasaia II | 0.59 (288) | — | 0.22 (288) |
| 1103 AP Bilbao | 0.46 (288) | — | 0.22 (288) |
| 1117 Gijón | 0.21 (266) | — | 0.34 (266) |
| 1239 Langosteira (A Coruña) | 0.76 (288) | — | 0.24 (288) |
| 1414 Las Palmas Este | 0.18 (287) | — | 0.23 (287) |
| 1421 Sta. Cruz de Tenerife | 0.14 (287) | — | 0.44 (287) |
| 1500 Tarifa | 0.39 (287) | — | 0.21 (287) |
| 1504 Algeciras-Pta. Carnero | 0.21 (288) | — | 0.18 (288) |
| 1512 Ceuta | 0.15 (286) | — | 0.15 (286) |
| 1514 Málaga | 0.07 (283) | — | 0.09 (283) |
| 1712 Tarragona | 0.10 (288) | — | 0.13 (288) |
| 1731 Barcelona II | 0.13 (283) | — | 0.19 (283) |
| 2136 Bilbao-Vizcaya | 0.32 (289) | — | 0.28 (289) |
| 2242 Cabo Peñas | 0.61 (289) | — | 0.33 (289) |
| 2244 Estaca de Bares | 0.46 (289) | — | 0.56 (289) |
| 2246 Villano-Sisargas | 0.48 (289) | — | 0.38 (289) |
| 2342 Golfo de Cádiz | 0.18 (289) | — | 0.17 (289) |
| 2442 Gran Canaria | 0.54 (289) | — | 0.48 (289) |
| 2446 Tenerife Sur | 0.35 (289) | — | 0.13 (289) |
| 2548 Cabo de Gata | 0.24 (289) | — | 0.34 (289) |
| 2610 Cabo de Palos | 0.35 (289) | — | 0.47 (289) |
| 2720 Tarragona (exterior) | 0.28 (288) | — | 0.28 (288) |
| 2798 Cabo de Begur | 0.63 (289) | — | 0.68 (289) |
| 2820 Dragonera (Mallorca) | 0.31 (289) | — | 0.28 (289) |
| 2838 Mahón (Menorca) | 0.40 (289) | — | 0.46 (289) |

## Avisos de esta pasada

- 2026-11-19 Open-Meteo: Open-Meteo (forecast) sin respuesta: fetch failed

Fuentes: boyas de Puertos del Estado (uso interno de validación); Open-Meteo.com (CC BY 4.0); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
