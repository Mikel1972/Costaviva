# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-12-20T12:47Z.
Ventana: últimos 14 días, 13 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7466 | -0.22 | 0.32 | 0.51 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7466 | +0.6 | 1.8 | 3.2 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7468 | -0.12 | 0.55 | 0.77 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4366 | +1.21 | 2.04 | 2.63 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4624 | +1 | 28 | 42 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4335 | +0.3 | 0.5 | 0.8 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4591 | -1.74 | 2.10 | 3.59 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | MET Norway | Copernicus IBI |
|---|---:|---:|
| 1101 Pasaia II | — | 0.19 (289) |
| 1103 AP Bilbao | — | 0.19 (286) |
| 1117 Gijón | — | 0.23 (264) |
| 1239 Langosteira (A Coruña) | — | 0.21 (289) |
| 1414 Las Palmas Este | — | 0.18 (289) |
| 1421 Sta. Cruz de Tenerife | — | 0.36 (289) |
| 1500 Tarifa | — | 0.28 (288) |
| 1504 Algeciras-Pta. Carnero | — | 0.20 (289) |
| 1512 Ceuta | — | 0.18 (289) |
| 1514 Málaga | — | 0.14 (273) |
| 1712 Tarragona | — | 0.16 (287) |
| 1731 Barcelona II | — | 0.31 (288) |
| 2136 Bilbao-Vizcaya | — | 0.30 (289) |
| 2242 Cabo Peñas | — | 0.26 (289) |
| 2244 Estaca de Bares | — | 0.59 (289) |
| 2246 Villano-Sisargas | — | 0.33 (289) |
| 2248 Cabo Silleiro | — | 0.31 (289) |
| 2342 Golfo de Cádiz | — | 0.11 (289) |
| 2442 Gran Canaria | — | 0.58 (289) |
| 2446 Tenerife Sur | — | 0.13 (289) |
| 2548 Cabo de Gata | — | 0.45 (289) |
| 2610 Cabo de Palos | — | 0.62 (289) |
| 2720 Tarragona (exterior) | — | 0.24 (289) |
| 2798 Cabo de Begur | — | 0.85 (289) |
| 2820 Dragonera (Mallorca) | — | 0.27 (289) |
| 2838 Mahón (Menorca) | — | 0.55 (289) |

Fuentes: boyas de Puertos del Estado (uso interno de validación); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
