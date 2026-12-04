# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-12-04T15:17Z.
Ventana: últimos 14 días, 14 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 7787 | -0.20 | 0.33 | 0.45 |
| Copernicus IBI | 7787 | -0.20 | 0.30 | 0.41 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7787 | +0.4 | 1.5 | 2.6 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 7795 | +0.41 | 0.78 | 1.10 |
| Copernicus IBI | 7795 | +0.30 | 0.71 | 0.89 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4400 | -1.40 | 2.37 | 3.02 |
| MET Norway | 4400 | +1.05 | 1.81 | 2.24 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4396 | -2 | 32 | 49 |
| MET Norway | 4396 | +1 | 32 | 49 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4084 | +0.4 | 0.5 | 0.7 |
| MET Norway | 4084 | +0.4 | 0.5 | 0.8 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4708 | -1.57 | 2.05 | 3.30 |
| MET Norway | 4708 | -1.47 | 1.84 | 3.43 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | Open-Meteo | MET Norway | Copernicus IBI |
|---|---:|---:|---:|
| 1101 Pasaia II | 0.58 (312) | — | 0.22 (312) |
| 1103 AP Bilbao | 0.45 (312) | — | 0.23 (312) |
| 1117 Gijón | 0.20 (289) | — | 0.33 (289) |
| 1239 Langosteira (A Coruña) | 0.75 (312) | — | 0.23 (312) |
| 1414 Las Palmas Este | 0.18 (311) | — | 0.24 (311) |
| 1421 Sta. Cruz de Tenerife | 0.14 (311) | — | 0.42 (311) |
| 1500 Tarifa | 0.38 (311) | — | 0.20 (311) |
| 1504 Algeciras-Pta. Carnero | 0.21 (312) | — | 0.20 (312) |
| 1512 Ceuta | 0.17 (310) | — | 0.15 (310) |
| 1514 Málaga | 0.07 (304) | — | 0.10 (304) |
| 1712 Tarragona | 0.09 (312) | — | 0.12 (312) |
| 1731 Barcelona II | 0.13 (307) | — | 0.18 (307) |
| 2136 Bilbao-Vizcaya | 0.31 (313) | — | 0.27 (313) |
| 2242 Cabo Peñas | 0.60 (313) | — | 0.32 (313) |
| 2244 Estaca de Bares | 0.44 (313) | — | 0.54 (313) |
| 2246 Villano-Sisargas | 0.48 (313) | — | 0.38 (313) |
| 2248 Cabo Silleiro | 0.47 (16) | — | 0.51 (16) |
| 2342 Golfo de Cádiz | 0.17 (313) | — | 0.17 (313) |
| 2442 Gran Canaria | 0.52 (313) | — | 0.46 (313) |
| 2446 Tenerife Sur | 0.35 (313) | — | 0.13 (313) |
| 2548 Cabo de Gata | 0.23 (313) | — | 0.36 (313) |
| 2610 Cabo de Palos | 0.34 (313) | — | 0.45 (313) |
| 2720 Tarragona (exterior) | 0.26 (312) | — | 0.28 (312) |
| 2798 Cabo de Begur | 0.60 (313) | — | 0.67 (313) |
| 2820 Dragonera (Mallorca) | 0.30 (313) | — | 0.30 (313) |
| 2838 Mahón (Menorca) | 0.37 (313) | — | 0.49 (313) |

Fuentes: boyas de Puertos del Estado (uso interno de validación); Open-Meteo.com (CC BY 4.0); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
