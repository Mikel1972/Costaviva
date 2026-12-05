# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-12-05T15:54Z.
Ventana: últimos 14 días, 14 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 7818 | -0.20 | 0.32 | 0.43 |
| Copernicus IBI | 7818 | -0.17 | 0.30 | 0.41 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7818 | +0.4 | 1.5 | 2.6 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 7826 | +0.40 | 0.77 | 1.08 |
| Copernicus IBI | 7826 | +0.27 | 0.70 | 0.89 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4432 | -1.37 | 2.36 | 3.00 |
| MET Norway | 4432 | +1.07 | 1.82 | 2.27 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4444 | -3 | 33 | 49 |
| MET Norway | 4444 | +2 | 32 | 48 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4108 | +0.4 | 0.5 | 0.7 |
| MET Norway | 4108 | +0.5 | 0.5 | 0.8 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4711 | -1.64 | 2.11 | 3.39 |
| MET Norway | 4711 | -1.53 | 1.90 | 3.54 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | Open-Meteo | MET Norway | Copernicus IBI |
|---|---:|---:|---:|
| 1101 Pasaia II | 0.53 (313) | — | 0.20 (313) |
| 1103 AP Bilbao | 0.40 (313) | — | 0.22 (313) |
| 1117 Gijón | 0.18 (286) | — | 0.31 (286) |
| 1239 Langosteira (A Coruña) | 0.71 (313) | — | 0.23 (313) |
| 1414 Las Palmas Este | 0.16 (312) | — | 0.22 (312) |
| 1421 Sta. Cruz de Tenerife | 0.14 (312) | — | 0.40 (312) |
| 1500 Tarifa | 0.34 (312) | — | 0.21 (312) |
| 1504 Algeciras-Pta. Carnero | 0.18 (313) | — | 0.20 (313) |
| 1512 Ceuta | 0.17 (311) | — | 0.18 (311) |
| 1514 Málaga | 0.07 (305) | — | 0.13 (305) |
| 1712 Tarragona | 0.09 (313) | — | 0.12 (313) |
| 1731 Barcelona II | 0.13 (308) | — | 0.19 (308) |
| 2136 Bilbao-Vizcaya | 0.28 (313) | — | 0.25 (313) |
| 2242 Cabo Peñas | 0.57 (313) | — | 0.33 (313) |
| 2244 Estaca de Bares | 0.42 (312) | — | 0.51 (312) |
| 2246 Villano-Sisargas | 0.48 (313) | — | 0.38 (313) |
| 2248 Cabo Silleiro | 0.33 (40) | — | 0.35 (40) |
| 2342 Golfo de Cádiz | 0.15 (313) | — | 0.17 (313) |
| 2442 Gran Canaria | 0.48 (313) | — | 0.44 (313) |
| 2446 Tenerife Sur | 0.32 (313) | — | 0.13 (313) |
| 2548 Cabo de Gata | 0.23 (313) | — | 0.38 (313) |
| 2610 Cabo de Palos | 0.34 (313) | — | 0.45 (313) |
| 2720 Tarragona (exterior) | 0.27 (312) | — | 0.30 (312) |
| 2798 Cabo de Begur | 0.60 (313) | — | 0.66 (313) |
| 2820 Dragonera (Mallorca) | 0.29 (313) | — | 0.35 (313) |
| 2838 Mahón (Menorca) | 0.36 (313) | — | 0.54 (313) |

Fuentes: boyas de Puertos del Estado (uso interno de validación); Open-Meteo.com (CC BY 4.0); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
