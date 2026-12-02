# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-12-02T03:26Z.
Ventana: últimos 14 días, 14 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 7205 | -0.20 | 0.36 | 0.48 |
| Copernicus IBI | 7205 | -0.23 | 0.32 | 0.45 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7813 | +0.2 | 1.5 | 2.6 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 7210 | +0.39 | 0.80 | 1.12 |
| Copernicus IBI | 7210 | +0.30 | 0.72 | 0.91 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4089 | -1.42 | 2.51 | 3.17 |
| MET Norway | 4089 | +1.24 | 1.98 | 2.50 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4068 | -2 | 30 | 45 |
| MET Norway | 4068 | +1 | 30 | 46 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 3780 | +0.4 | 0.6 | 0.8 |
| MET Norway | 3780 | +0.5 | 0.6 | 0.9 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4357 | -1.40 | 1.95 | 3.19 |
| MET Norway | 4357 | -1.37 | 1.77 | 3.32 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | Open-Meteo | MET Norway | Copernicus IBI |
|---|---:|---:|---:|
| 1101 Pasaia II | 0.63 (288) | — | 0.23 (288) |
| 1103 AP Bilbao | 0.42 (288) | — | 0.26 (288) |
| 1117 Gijón | 0.22 (269) | — | 0.37 (269) |
| 1239 Langosteira (A Coruña) | 0.80 (288) | — | 0.26 (288) |
| 1414 Las Palmas Este | 0.20 (287) | — | 0.24 (287) |
| 1421 Sta. Cruz de Tenerife | 0.13 (287) | — | 0.42 (287) |
| 1500 Tarifa | 0.45 (288) | — | 0.23 (288) |
| 1504 Algeciras-Pta. Carnero | 0.25 (288) | — | 0.19 (288) |
| 1512 Ceuta | 0.16 (286) | — | 0.16 (286) |
| 1514 Málaga | 0.08 (285) | — | 0.10 (285) |
| 1712 Tarragona | 0.12 (288) | — | 0.13 (288) |
| 1731 Barcelona II | 0.16 (283) | — | 0.20 (283) |
| 2136 Bilbao-Vizcaya | 0.34 (289) | — | 0.29 (289) |
| 2242 Cabo Peñas | 0.62 (289) | — | 0.36 (289) |
| 2244 Estaca de Bares | 0.48 (289) | — | 0.63 (289) |
| 2246 Villano-Sisargas | 0.48 (289) | — | 0.38 (289) |
| 2248 Cabo Silleiro | 1.01 (24) | — | 0.81 (24) |
| 2342 Golfo de Cádiz | 0.20 (289) | — | 0.14 (289) |
| 2442 Gran Canaria | 0.52 (289) | — | 0.46 (289) |
| 2446 Tenerife Sur | 0.37 (289) | — | 0.13 (289) |
| 2548 Cabo de Gata | 0.26 (289) | — | 0.34 (289) |
| 2610 Cabo de Palos | 0.39 (289) | — | 0.59 (289) |
| 2720 Tarragona (exterior) | 0.29 (288) | — | 0.30 (288) |
| 2798 Cabo de Begur | 0.67 (289) | — | 0.75 (289) |
| 2820 Dragonera (Mallorca) | 0.33 (289) | — | 0.30 (289) |
| 2838 Mahón (Menorca) | 0.39 (289) | — | 0.54 (289) |

## Avisos de esta pasada

- 2026-11-19 Open-Meteo: Open-Meteo (forecast) sin respuesta: fetch failed

Fuentes: boyas de Puertos del Estado (uso interno de validación); Open-Meteo.com (CC BY 4.0); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
