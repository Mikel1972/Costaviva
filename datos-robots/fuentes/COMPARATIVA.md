# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-12-21T16:02Z.
Ventana: últimos 14 días, 13 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7430 | -0.23 | 0.36 | 0.58 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7430 | +0.5 | 1.8 | 3.1 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7434 | -0.11 | 0.54 | 0.75 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4344 | +1.24 | 2.09 | 2.68 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4606 | +1 | 28 | 43 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4315 | +0.2 | 0.6 | 1.5 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4586 | -1.71 | 2.09 | 3.57 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | MET Norway | Copernicus IBI |
|---|---:|---:|
| 1101 Pasaia II | — | 0.21 (286) |
| 1103 AP Bilbao | — | 0.23 (285) |
| 1117 Gijón | — | 0.26 (259) |
| 1239 Langosteira (A Coruña) | — | 0.22 (287) |
| 1414 Las Palmas Este | — | 0.28 (288) |
| 1421 Sta. Cruz de Tenerife | — | 0.36 (288) |
| 1500 Tarifa | — | 0.31 (286) |
| 1504 Algeciras-Pta. Carnero | — | 0.21 (287) |
| 1512 Ceuta | — | 0.20 (288) |
| 1514 Málaga | — | 0.14 (272) |
| 1712 Tarragona | — | 0.15 (286) |
| 1731 Barcelona II | — | 0.31 (288) |
| 2136 Bilbao-Vizcaya | — | 0.34 (288) |
| 2242 Cabo Peñas | — | 0.27 (287) |
| 2244 Estaca de Bares | — | 0.67 (288) |
| 2246 Villano-Sisargas | — | 0.49 (287) |
| 2248 Cabo Silleiro | — | 0.42 (288) |
| 2342 Golfo de Cádiz | — | 0.11 (288) |
| 2442 Gran Canaria | — | 0.56 (288) |
| 2446 Tenerife Sur | — | 0.12 (288) |
| 2548 Cabo de Gata | — | 0.46 (288) |
| 2610 Cabo de Palos | — | 0.73 (288) |
| 2720 Tarragona (exterior) | — | 0.27 (288) |
| 2798 Cabo de Begur | — | 0.98 (288) |
| 2820 Dragonera (Mallorca) | — | 0.27 (288) |
| 2838 Mahón (Menorca) | — | 0.65 (288) |

Fuentes: boyas de Puertos del Estado (uso interno de validación); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
