# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-12-19T12:42Z.
Ventana: últimos 14 días, 13 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7465 | -0.18 | 0.27 | 0.40 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7465 | +0.6 | 1.8 | 3.2 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7466 | -0.13 | 0.56 | 0.79 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4361 | +1.06 | 1.91 | 2.47 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4622 | +2 | 29 | 43 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4316 | +0.3 | 0.5 | 0.7 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4565 | -1.81 | 2.14 | 3.66 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | MET Norway | Copernicus IBI |
|---|---:|---:|
| 1101 Pasaia II | — | 0.14 (289) |
| 1103 AP Bilbao | — | 0.14 (286) |
| 1117 Gijón | — | 0.20 (264) |
| 1239 Langosteira (A Coruña) | — | 0.18 (287) |
| 1414 Las Palmas Este | — | 0.15 (289) |
| 1421 Sta. Cruz de Tenerife | — | 0.35 (289) |
| 1500 Tarifa | — | 0.23 (288) |
| 1504 Algeciras-Pta. Carnero | — | 0.18 (289) |
| 1512 Ceuta | — | 0.15 (289) |
| 1514 Málaga | — | 0.13 (274) |
| 1712 Tarragona | — | 0.15 (287) |
| 1731 Barcelona II | — | 0.29 (288) |
| 2136 Bilbao-Vizcaya | — | 0.19 (289) |
| 2242 Cabo Peñas | — | 0.18 (289) |
| 2244 Estaca de Bares | — | 0.43 (289) |
| 2246 Villano-Sisargas | — | 0.25 (289) |
| 2248 Cabo Silleiro | — | 0.24 (289) |
| 2342 Golfo de Cádiz | — | 0.10 (289) |
| 2442 Gran Canaria | — | 0.58 (289) |
| 2446 Tenerife Sur | — | 0.13 (289) |
| 2548 Cabo de Gata | — | 0.39 (289) |
| 2610 Cabo de Palos | — | 0.43 (289) |
| 2720 Tarragona (exterior) | — | 0.23 (289) |
| 2798 Cabo de Begur | — | 0.82 (289) |
| 2820 Dragonera (Mallorca) | — | 0.25 (289) |
| 2838 Mahón (Menorca) | — | 0.42 (289) |

Fuentes: boyas de Puertos del Estado (uso interno de validación); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
