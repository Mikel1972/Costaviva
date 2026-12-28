# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-12-28T17:11Z.
Ventana: últimos 14 días, 13 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7229 | -0.28 | 0.43 | 0.63 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7229 | +0.4 | 1.7 | 3.2 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7239 | +0.04 | 0.52 | 0.71 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4131 | +1.51 | 2.22 | 2.77 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4414 | -1 | 26 | 41 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4125 | +0.4 | 0.6 | 0.8 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4410 | -1.51 | 1.99 | 3.58 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | MET Norway | Copernicus IBI |
|---|---:|---:|
| 1101 Pasaia II | — | 0.26 (286) |
| 1103 AP Bilbao | — | 0.32 (285) |
| 1117 Gijón | — | 0.32 (255) |
| 1239 Langosteira (A Coruña) | — | 0.28 (286) |
| 1414 Las Palmas Este | — | 0.39 (286) |
| 1421 Sta. Cruz de Tenerife | — | 0.49 (288) |
| 1500 Tarifa | — | 0.40 (287) |
| 1504 Algeciras-Pta. Carnero | — | 0.24 (285) |
| 1512 Ceuta | — | 0.29 (287) |
| 1514 Málaga | — | 0.13 (271) |
| 1712 Tarragona | — | 0.16 (288) |
| 1731 Barcelona II | — | 0.26 (288) |
| 2136 Bilbao-Vizcaya | — | 0.44 (287) |
| 2242 Cabo Peñas | — | 0.37 (285) |
| 2244 Estaca de Bares | — | 0.86 (289) |
| 2246 Villano-Sisargas | — | 0.56 (87) |
| 2248 Cabo Silleiro | — | 0.58 (289) |
| 2342 Golfo de Cádiz | — | 0.19 (289) |
| 2442 Gran Canaria | — | 0.58 (289) |
| 2446 Tenerife Sur | — | 0.16 (289) |
| 2548 Cabo de Gata | — | 0.51 (289) |
| 2610 Cabo de Palos | — | 0.87 (289) |
| 2720 Tarragona (exterior) | — | 0.28 (289) |
| 2798 Cabo de Begur | — | 1.07 (289) |
| 2820 Dragonera (Mallorca) | — | 0.33 (289) |
| 2838 Mahón (Menorca) | — | 0.86 (288) |

Fuentes: boyas de Puertos del Estado (uso interno de validación); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
