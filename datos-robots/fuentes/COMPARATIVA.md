# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-12-31T14:51Z.
Ventana: últimos 14 días, 14 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7787 | -0.28 | 0.42 | 0.63 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7787 | +0.2 | 1.6 | 2.8 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7798 | +0.08 | 0.50 | 0.69 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4425 | +1.55 | 2.29 | 2.85 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4728 | -1 | 26 | 41 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4413 | +0.5 | 0.6 | 0.8 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4722 | -1.46 | 1.97 | 3.59 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | MET Norway | Copernicus IBI |
|---|---:|---:|
| 1101 Pasaia II | — | 0.25 (311) |
| 1103 AP Bilbao | — | 0.30 (308) |
| 1117 Gijón | — | 0.31 (278) |
| 1239 Langosteira (A Coruña) | — | 0.26 (311) |
| 1414 Las Palmas Este | — | 0.41 (311) |
| 1421 Sta. Cruz de Tenerife | — | 0.46 (312) |
| 1500 Tarifa | — | 0.36 (312) |
| 1504 Algeciras-Pta. Carnero | — | 0.24 (310) |
| 1512 Ceuta | — | 0.28 (312) |
| 1514 Málaga | — | 0.13 (297) |
| 1712 Tarragona | — | 0.17 (312) |
| 1731 Barcelona II | — | 0.26 (313) |
| 2136 Bilbao-Vizcaya | — | 0.41 (311) |
| 2242 Cabo Peñas | — | 0.34 (308) |
| 2244 Estaca de Bares | — | 0.79 (313) |
| 2246 Villano-Sisargas | — | 0.77 (39) |
| 2248 Cabo Silleiro | — | 0.59 (313) |
| 2342 Golfo de Cádiz | — | 0.18 (313) |
| 2442 Gran Canaria | — | 0.61 (313) |
| 2446 Tenerife Sur | — | 0.16 (313) |
| 2548 Cabo de Gata | — | 0.52 (313) |
| 2610 Cabo de Palos | — | 0.86 (313) |
| 2720 Tarragona (exterior) | — | 0.26 (313) |
| 2798 Cabo de Begur | — | 1.14 (313) |
| 2820 Dragonera (Mallorca) | — | 0.34 (313) |
| 2838 Mahón (Menorca) | — | 0.89 (312) |

Fuentes: boyas de Puertos del Estado (uso interno de validación); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
