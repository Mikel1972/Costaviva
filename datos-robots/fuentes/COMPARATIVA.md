# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-11-29T15:50Z.
Ventana: últimos 14 días, 15 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 7880 | -0.19 | 0.36 | 0.48 |
| Copernicus IBI | 7880 | -0.26 | 0.34 | 0.48 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 8488 | +0.3 | 1.6 | 2.7 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 7885 | +0.31 | 0.78 | 1.10 |
| Copernicus IBI | 7885 | +0.26 | 0.75 | 0.96 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4579 | -1.52 | 2.64 | 3.29 |
| MET Norway | 4579 | +1.49 | 2.17 | 2.74 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4478 | -1 | 27 | 42 |
| MET Norway | 4478 | +1 | 29 | 44 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4165 | +0.5 | 0.7 | 1.0 |
| MET Norway | 4165 | +0.6 | 0.7 | 1.0 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4791 | -1.16 | 1.76 | 2.94 |
| MET Norway | 4791 | -1.30 | 1.67 | 3.22 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | Open-Meteo | MET Norway | Copernicus IBI |
|---|---:|---:|---:|
| 1101 Pasaia II | 0.61 (313) | — | 0.24 (313) |
| 1103 AP Bilbao | 0.38 (312) | — | 0.27 (312) |
| 1117 Gijón | 0.27 (289) | — | 0.35 (289) |
| 1239 Langosteira (A Coruña) | 0.72 (313) | — | 0.27 (313) |
| 1414 Las Palmas Este | 0.17 (312) | — | 0.20 (312) |
| 1421 Sta. Cruz de Tenerife | 0.11 (312) | — | 0.38 (312) |
| 1500 Tarifa | 0.45 (313) | — | 0.22 (313) |
| 1504 Algeciras-Pta. Carnero | 0.26 (313) | — | 0.22 (313) |
| 1512 Ceuta | 0.17 (309) | — | 0.17 (309) |
| 1514 Málaga | 0.09 (310) | — | 0.13 (310) |
| 1712 Tarragona | 0.13 (313) | — | 0.15 (313) |
| 1731 Barcelona II | 0.16 (306) | — | 0.23 (306) |
| 2136 Bilbao-Vizcaya | 0.33 (313) | — | 0.27 (313) |
| 2242 Cabo Peñas | 0.58 (313) | — | 0.34 (313) |
| 2244 Estaca de Bares | 0.47 (313) | — | 0.70 (313) |
| 2246 Villano-Sisargas | 0.48 (313) | — | 0.41 (313) |
| 2248 Cabo Silleiro | 0.67 (96) | — | 0.49 (96) |
| 2342 Golfo de Cádiz | 0.20 (313) | — | 0.14 (313) |
| 2442 Gran Canaria | 0.42 (313) | — | 0.44 (313) |
| 2446 Tenerife Sur | 0.35 (313) | — | 0.12 (313) |
| 2548 Cabo de Gata | 0.24 (313) | — | 0.32 (313) |
| 2610 Cabo de Palos | 0.43 (313) | — | 0.77 (313) |
| 2720 Tarragona (exterior) | 0.31 (313) | — | 0.34 (313) |
| 2798 Cabo de Begur | 0.71 (313) | — | 0.85 (313) |
| 2820 Dragonera (Mallorca) | 0.34 (313) | — | 0.34 (313) |
| 2838 Mahón (Menorca) | 0.38 (313) | — | 0.69 (313) |

## Avisos de esta pasada

- 2026-11-19 Open-Meteo: Open-Meteo (forecast) sin respuesta: fetch failed

Fuentes: boyas de Puertos del Estado (uso interno de validación); Open-Meteo.com (CC BY 4.0); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
