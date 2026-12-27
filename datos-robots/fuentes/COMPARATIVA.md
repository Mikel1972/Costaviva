# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-12-27T13:52Z.
Ventana: últimos 14 días, 13 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7270 | -0.27 | 0.41 | 0.62 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7270 | +0.4 | 1.7 | 3.1 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7279 | +0.02 | 0.53 | 0.72 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4161 | +1.44 | 2.17 | 2.73 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4440 | -0 | 27 | 41 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4150 | +0.4 | 0.6 | 0.8 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4436 | -1.56 | 2.01 | 3.56 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | MET Norway | Copernicus IBI |
|---|---:|---:|
| 1101 Pasaia II | — | 0.26 (287) |
| 1103 AP Bilbao | — | 0.30 (287) |
| 1117 Gijón | — | 0.32 (258) |
| 1239 Langosteira (A Coruña) | — | 0.26 (287) |
| 1414 Las Palmas Este | — | 0.39 (287) |
| 1421 Sta. Cruz de Tenerife | — | 0.47 (289) |
| 1500 Tarifa | — | 0.38 (288) |
| 1504 Algeciras-Pta. Carnero | — | 0.23 (287) |
| 1512 Ceuta | — | 0.27 (288) |
| 1514 Málaga | — | 0.12 (273) |
| 1712 Tarragona | — | 0.16 (289) |
| 1731 Barcelona II | — | 0.27 (289) |
| 2136 Bilbao-Vizcaya | — | 0.42 (287) |
| 2242 Cabo Peñas | — | 0.37 (285) |
| 2244 Estaca de Bares | — | 0.85 (289) |
| 2246 Villano-Sisargas | — | 0.45 (111) |
| 2248 Cabo Silleiro | — | 0.52 (289) |
| 2342 Golfo de Cádiz | — | 0.19 (289) |
| 2442 Gran Canaria | — | 0.55 (289) |
| 2446 Tenerife Sur | — | 0.15 (289) |
| 2548 Cabo de Gata | — | 0.51 (289) |
| 2610 Cabo de Palos | — | 0.87 (289) |
| 2720 Tarragona (exterior) | — | 0.29 (289) |
| 2798 Cabo de Begur | — | 1.01 (289) |
| 2820 Dragonera (Mallorca) | — | 0.33 (289) |
| 2838 Mahón (Menorca) | — | 0.79 (288) |

Fuentes: boyas de Puertos del Estado (uso interno de validación); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
