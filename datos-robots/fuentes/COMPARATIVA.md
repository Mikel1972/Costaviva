# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-12-06T15:55Z.
Ventana: últimos 14 días, 14 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 7815 | -0.20 | 0.31 | 0.42 |
| Copernicus IBI | 7815 | -0.16 | 0.29 | 0.40 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7841 | +0.5 | 1.5 | 2.7 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 7823 | +0.39 | 0.76 | 1.06 |
| Copernicus IBI | 7823 | +0.24 | 0.68 | 0.88 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4440 | -1.34 | 2.32 | 2.95 |
| MET Norway | 4440 | +1.00 | 1.77 | 2.21 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4476 | -3 | 34 | 50 |
| MET Norway | 4476 | +2 | 32 | 48 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4123 | +0.3 | 0.5 | 0.7 |
| MET Norway | 4123 | +0.4 | 0.5 | 0.7 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4696 | -1.73 | 2.19 | 3.49 |
| MET Norway | 4696 | -1.60 | 1.96 | 3.63 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | Open-Meteo | MET Norway | Copernicus IBI |
|---|---:|---:|---:|
| 1101 Pasaia II | 0.52 (312) | — | 0.20 (312) |
| 1103 AP Bilbao | 0.39 (311) | — | 0.20 (311) |
| 1117 Gijón | 0.17 (285) | — | 0.31 (285) |
| 1239 Langosteira (A Coruña) | 0.71 (312) | — | 0.23 (312) |
| 1414 Las Palmas Este | 0.16 (311) | — | 0.21 (311) |
| 1421 Sta. Cruz de Tenerife | 0.15 (311) | — | 0.40 (311) |
| 1500 Tarifa | 0.31 (311) | — | 0.20 (311) |
| 1504 Algeciras-Pta. Carnero | 0.17 (312) | — | 0.19 (312) |
| 1512 Ceuta | 0.17 (310) | — | 0.17 (310) |
| 1514 Málaga | 0.07 (304) | — | 0.13 (304) |
| 1712 Tarragona | 0.09 (312) | — | 0.12 (312) |
| 1731 Barcelona II | 0.14 (307) | — | 0.18 (307) |
| 2136 Bilbao-Vizcaya | 0.29 (312) | — | 0.25 (312) |
| 2242 Cabo Peñas | 0.56 (312) | — | 0.31 (312) |
| 2244 Estaca de Bares | 0.42 (311) | — | 0.47 (311) |
| 2246 Villano-Sisargas | 0.47 (312) | — | 0.37 (312) |
| 2248 Cabo Silleiro | 0.34 (63) | — | 0.31 (63) |
| 2342 Golfo de Cádiz | 0.13 (312) | — | 0.16 (312) |
| 2442 Gran Canaria | 0.46 (312) | — | 0.43 (312) |
| 2446 Tenerife Sur | 0.31 (312) | — | 0.13 (312) |
| 2548 Cabo de Gata | 0.21 (312) | — | 0.37 (312) |
| 2610 Cabo de Palos | 0.31 (312) | — | 0.40 (312) |
| 2720 Tarragona (exterior) | 0.27 (311) | — | 0.30 (311) |
| 2798 Cabo de Begur | 0.59 (312) | — | 0.64 (312) |
| 2820 Dragonera (Mallorca) | 0.29 (312) | — | 0.34 (312) |
| 2838 Mahón (Menorca) | 0.35 (312) | — | 0.49 (312) |

## Avisos de esta pasada

- 2026-12-06 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)

Fuentes: boyas de Puertos del Estado (uso interno de validación); Open-Meteo.com (CC BY 4.0); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
