# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-12-24T14:17Z.
Ventana: últimos 14 días, 13 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7329 | -0.27 | 0.40 | 0.61 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7329 | +0.4 | 1.8 | 3.1 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7339 | -0.03 | 0.53 | 0.72 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4247 | +1.31 | 2.09 | 2.64 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4512 | +2 | 28 | 43 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4224 | +0.3 | 0.6 | 0.8 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4510 | -1.58 | 1.98 | 3.44 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | MET Norway | Copernicus IBI |
|---|---:|---:|
| 1101 Pasaia II | — | 0.24 (286) |
| 1103 AP Bilbao | — | 0.26 (285) |
| 1117 Gijón | — | 0.30 (257) |
| 1239 Langosteira (A Coruña) | — | 0.24 (286) |
| 1414 Las Palmas Este | — | 0.37 (286) |
| 1421 Sta. Cruz de Tenerife | — | 0.38 (288) |
| 1500 Tarifa | — | 0.36 (286) |
| 1504 Algeciras-Pta. Carnero | — | 0.25 (286) |
| 1512 Ceuta | — | 0.24 (287) |
| 1514 Málaga | — | 0.13 (268) |
| 1712 Tarragona | — | 0.17 (288) |
| 1731 Barcelona II | — | 0.33 (288) |
| 2136 Bilbao-Vizcaya | — | 0.37 (289) |
| 2242 Cabo Peñas | — | 0.32 (287) |
| 2244 Estaca de Bares | — | 0.72 (289) |
| 2246 Villano-Sisargas | — | 0.33 (183) |
| 2248 Cabo Silleiro | — | 0.50 (289) |
| 2342 Golfo de Cádiz | — | 0.17 (289) |
| 2442 Gran Canaria | — | 0.53 (289) |
| 2446 Tenerife Sur | — | 0.11 (289) |
| 2548 Cabo de Gata | — | 0.52 (289) |
| 2610 Cabo de Palos | — | 0.90 (289) |
| 2720 Tarragona (exterior) | — | 0.30 (289) |
| 2798 Cabo de Begur | — | 1.07 (289) |
| 2820 Dragonera (Mallorca) | — | 0.37 (289) |
| 2838 Mahón (Menorca) | — | 0.85 (289) |

Fuentes: boyas de Puertos del Estado (uso interno de validación); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
