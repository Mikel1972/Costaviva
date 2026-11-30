# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-11-30T19:41Z.
Ventana: últimos 14 días, 15 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 7856 | -0.20 | 0.36 | 0.49 |
| Copernicus IBI | 7856 | -0.25 | 0.34 | 0.48 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 8464 | +0.3 | 1.6 | 2.8 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 7862 | +0.34 | 0.79 | 1.11 |
| Copernicus IBI | 7862 | +0.27 | 0.74 | 0.94 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4527 | -1.49 | 2.61 | 3.27 |
| MET Norway | 4527 | +1.41 | 2.13 | 2.70 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4454 | -1 | 28 | 43 |
| MET Norway | 4454 | +1 | 29 | 44 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4141 | +0.5 | 0.7 | 1.0 |
| MET Norway | 4141 | +0.6 | 0.7 | 0.9 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4767 | -1.24 | 1.83 | 3.03 |
| MET Norway | 4767 | -1.33 | 1.71 | 3.26 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | Open-Meteo | MET Norway | Copernicus IBI |
|---|---:|---:|---:|
| 1101 Pasaia II | 0.60 (313) | — | 0.24 (313) |
| 1103 AP Bilbao | 0.38 (313) | — | 0.26 (313) |
| 1117 Gijón | 0.25 (288) | — | 0.34 (288) |
| 1239 Langosteira (A Coruña) | 0.76 (313) | — | 0.27 (313) |
| 1414 Las Palmas Este | 0.18 (312) | — | 0.22 (312) |
| 1421 Sta. Cruz de Tenerife | 0.12 (312) | — | 0.40 (312) |
| 1500 Tarifa | 0.46 (313) | — | 0.23 (313) |
| 1504 Algeciras-Pta. Carnero | 0.26 (313) | — | 0.21 (313) |
| 1512 Ceuta | 0.17 (309) | — | 0.16 (309) |
| 1514 Málaga | 0.09 (312) | — | 0.12 (312) |
| 1712 Tarragona | 0.13 (312) | — | 0.14 (312) |
| 1731 Barcelona II | 0.15 (306) | — | 0.21 (306) |
| 2136 Bilbao-Vizcaya | 0.33 (313) | — | 0.28 (313) |
| 2242 Cabo Peñas | 0.61 (313) | — | 0.35 (313) |
| 2244 Estaca de Bares | 0.48 (313) | — | 0.68 (313) |
| 2246 Villano-Sisargas | 0.49 (313) | — | 0.41 (313) |
| 2248 Cabo Silleiro | 0.79 (72) | — | 0.60 (72) |
| 2342 Golfo de Cádiz | 0.20 (313) | — | 0.14 (313) |
| 2442 Gran Canaria | 0.46 (313) | — | 0.44 (313) |
| 2446 Tenerife Sur | 0.36 (313) | — | 0.12 (313) |
| 2548 Cabo de Gata | 0.25 (313) | — | 0.33 (313) |
| 2610 Cabo de Palos | 0.44 (313) | — | 0.74 (313) |
| 2720 Tarragona (exterior) | 0.31 (312) | — | 0.33 (312) |
| 2798 Cabo de Begur | 0.71 (313) | — | 0.83 (313) |
| 2820 Dragonera (Mallorca) | 0.35 (313) | — | 0.33 (313) |
| 2838 Mahón (Menorca) | 0.39 (313) | — | 0.66 (313) |

## Avisos de esta pasada

- 2026-11-19 Open-Meteo: Open-Meteo (forecast) sin respuesta: fetch failed

Fuentes: boyas de Puertos del Estado (uso interno de validación); Open-Meteo.com (CC BY 4.0); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
