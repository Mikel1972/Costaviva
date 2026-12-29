# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-12-29T15:23Z.
Ventana: últimos 14 días, 14 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7788 | -0.27 | 0.42 | 0.62 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7788 | +0.4 | 1.7 | 3.1 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7798 | +0.04 | 0.52 | 0.71 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4456 | +1.51 | 2.24 | 2.80 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4757 | -1 | 27 | 41 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4445 | +0.4 | 0.6 | 0.8 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4751 | -1.51 | 1.99 | 3.58 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | MET Norway | Copernicus IBI |
|---|---:|---:|
| 1101 Pasaia II | — | 0.26 (308) |
| 1103 AP Bilbao | — | 0.31 (306) |
| 1117 Gijón | — | 0.31 (275) |
| 1239 Langosteira (A Coruña) | — | 0.28 (308) |
| 1414 Las Palmas Este | — | 0.38 (308) |
| 1421 Sta. Cruz de Tenerife | — | 0.48 (310) |
| 1500 Tarifa | — | 0.39 (309) |
| 1504 Algeciras-Pta. Carnero | — | 0.23 (307) |
| 1512 Ceuta | — | 0.28 (309) |
| 1514 Málaga | — | 0.12 (293) |
| 1712 Tarragona | — | 0.16 (310) |
| 1731 Barcelona II | — | 0.26 (310) |
| 2136 Bilbao-Vizcaya | — | 0.42 (310) |
| 2242 Cabo Peñas | — | 0.36 (307) |
| 2244 Estaca de Bares | — | 0.82 (312) |
| 2246 Villano-Sisargas | — | 0.56 (87) |
| 2248 Cabo Silleiro | — | 0.59 (312) |
| 2342 Golfo de Cádiz | — | 0.18 (312) |
| 2442 Gran Canaria | — | 0.58 (312) |
| 2446 Tenerife Sur | — | 0.16 (312) |
| 2548 Cabo de Gata | — | 0.50 (312) |
| 2610 Cabo de Palos | — | 0.81 (312) |
| 2720 Tarragona (exterior) | — | 0.27 (312) |
| 2798 Cabo de Begur | — | 1.10 (312) |
| 2820 Dragonera (Mallorca) | — | 0.32 (312) |
| 2838 Mahón (Menorca) | — | 0.83 (311) |

Fuentes: boyas de Puertos del Estado (uso interno de validación); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
