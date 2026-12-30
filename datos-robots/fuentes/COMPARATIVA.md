# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-12-30T14:40Z.
Ventana: últimos 14 días, 14 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7813 | -0.27 | 0.42 | 0.62 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7813 | +0.3 | 1.6 | 2.8 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7823 | +0.06 | 0.51 | 0.70 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4450 | +1.52 | 2.25 | 2.80 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4752 | -1 | 27 | 42 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4437 | +0.4 | 0.6 | 0.8 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4746 | -1.48 | 1.98 | 3.59 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | MET Norway | Copernicus IBI |
|---|---:|---:|
| 1101 Pasaia II | — | 0.25 (311) |
| 1103 AP Bilbao | — | 0.30 (309) |
| 1117 Gijón | — | 0.30 (278) |
| 1239 Langosteira (A Coruña) | — | 0.27 (311) |
| 1414 Las Palmas Este | — | 0.40 (311) |
| 1421 Sta. Cruz de Tenerife | — | 0.46 (313) |
| 1500 Tarifa | — | 0.38 (312) |
| 1504 Algeciras-Pta. Carnero | — | 0.23 (310) |
| 1512 Ceuta | — | 0.28 (312) |
| 1514 Málaga | — | 0.12 (296) |
| 1712 Tarragona | — | 0.16 (313) |
| 1731 Barcelona II | — | 0.26 (313) |
| 2136 Bilbao-Vizcaya | — | 0.41 (311) |
| 2242 Cabo Peñas | — | 0.35 (308) |
| 2244 Estaca de Bares | — | 0.79 (313) |
| 2246 Villano-Sisargas | — | 0.59 (63) |
| 2248 Cabo Silleiro | — | 0.58 (313) |
| 2342 Golfo de Cádiz | — | 0.17 (313) |
| 2442 Gran Canaria | — | 0.60 (313) |
| 2446 Tenerife Sur | — | 0.16 (313) |
| 2548 Cabo de Gata | — | 0.51 (313) |
| 2610 Cabo de Palos | — | 0.81 (313) |
| 2720 Tarragona (exterior) | — | 0.26 (313) |
| 2798 Cabo de Begur | — | 1.12 (313) |
| 2820 Dragonera (Mallorca) | — | 0.33 (313) |
| 2838 Mahón (Menorca) | — | 0.85 (312) |

Fuentes: boyas de Puertos del Estado (uso interno de validación); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
