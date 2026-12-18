# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-12-18T09:37Z.
Ventana: últimos 14 días, 13 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7464 | -0.14 | 0.25 | 0.37 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7464 | +0.7 | 1.8 | 3.2 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7465 | -0.14 | 0.57 | 0.81 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4355 | +1.01 | 1.84 | 2.34 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4621 | +3 | 31 | 46 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4291 | +0.3 | 0.4 | 0.6 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4544 | -1.82 | 2.16 | 3.67 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | MET Norway | Copernicus IBI |
|---|---:|---:|
| 1101 Pasaia II | — | 0.13 (289) |
| 1103 AP Bilbao | — | 0.13 (286) |
| 1117 Gijón | — | 0.19 (262) |
| 1239 Langosteira (A Coruña) | — | 0.18 (289) |
| 1414 Las Palmas Este | — | 0.12 (289) |
| 1421 Sta. Cruz de Tenerife | — | 0.33 (289) |
| 1500 Tarifa | — | 0.23 (288) |
| 1504 Algeciras-Pta. Carnero | — | 0.16 (289) |
| 1512 Ceuta | — | 0.19 (289) |
| 1514 Málaga | — | 0.15 (275) |
| 1712 Tarragona | — | 0.15 (287) |
| 1731 Barcelona II | — | 0.28 (287) |
| 2136 Bilbao-Vizcaya | — | 0.17 (289) |
| 2242 Cabo Peñas | — | 0.18 (289) |
| 2244 Estaca de Bares | — | 0.34 (288) |
| 2246 Villano-Sisargas | — | 0.24 (289) |
| 2248 Cabo Silleiro | — | 0.25 (289) |
| 2342 Golfo de Cádiz | — | 0.10 (289) |
| 2442 Gran Canaria | — | 0.57 (289) |
| 2446 Tenerife Sur | — | 0.13 (289) |
| 2548 Cabo de Gata | — | 0.39 (289) |
| 2610 Cabo de Palos | — | 0.28 (289) |
| 2720 Tarragona (exterior) | — | 0.24 (289) |
| 2798 Cabo de Begur | — | 0.77 (289) |
| 2820 Dragonera (Mallorca) | — | 0.30 (289) |
| 2838 Mahón (Menorca) | — | 0.41 (289) |

Fuentes: boyas de Puertos del Estado (uso interno de validación); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
