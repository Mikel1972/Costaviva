# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-12-09T21:37Z.
Ventana: últimos 14 días, 14 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 6025 | -0.18 | 0.30 | 0.40 |
| Copernicus IBI | 6025 | -0.12 | 0.27 | 0.37 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7909 | +0.5 | 1.5 | 2.7 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 6031 | +0.40 | 0.72 | 1.01 |
| Copernicus IBI | 6031 | +0.20 | 0.64 | 0.83 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 3422 | -1.21 | 2.13 | 2.72 |
| MET Norway | 3422 | +0.99 | 1.67 | 2.06 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 3468 | -4 | 36 | 52 |
| MET Norway | 3468 | +2 | 34 | 49 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 3187 | +0.3 | 0.4 | 0.6 |
| MET Norway | 3187 | +0.4 | 0.5 | 0.6 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 3616 | -1.90 | 2.33 | 3.73 |
| MET Norway | 3616 | -1.68 | 2.02 | 3.79 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | Open-Meteo | MET Norway | Copernicus IBI |
|---|---:|---:|---:|
| 1101 Pasaia II | 0.54 (240) | — | 0.20 (240) |
| 1103 AP Bilbao | 0.36 (239) | — | 0.20 (239) |
| 1117 Gijón | 0.16 (218) | — | 0.28 (218) |
| 1239 Langosteira (A Coruña) | 0.72 (240) | — | 0.24 (240) |
| 1414 Las Palmas Este | 0.17 (239) | — | 0.24 (239) |
| 1421 Sta. Cruz de Tenerife | 0.15 (239) | — | 0.40 (239) |
| 1500 Tarifa | 0.28 (239) | — | 0.22 (239) |
| 1504 Algeciras-Pta. Carnero | 0.16 (240) | — | 0.19 (240) |
| 1512 Ceuta | 0.18 (240) | — | 0.18 (240) |
| 1514 Málaga | 0.07 (233) | — | 0.14 (233) |
| 1712 Tarragona | 0.08 (240) | — | 0.09 (240) |
| 1731 Barcelona II | 0.11 (237) | — | 0.13 (237) |
| 2136 Bilbao-Vizcaya | 0.29 (240) | — | 0.25 (240) |
| 2242 Cabo Peñas | 0.52 (240) | — | 0.29 (240) |
| 2244 Estaca de Bares | 0.38 (239) | — | 0.38 (239) |
| 2246 Villano-Sisargas | 0.50 (240) | — | 0.37 (240) |
| 2248 Cabo Silleiro | 0.34 (63) | — | 0.31 (63) |
| 2342 Golfo de Cádiz | 0.12 (240) | — | 0.14 (240) |
| 2442 Gran Canaria | 0.46 (240) | — | 0.39 (240) |
| 2446 Tenerife Sur | 0.34 (240) | — | 0.10 (240) |
| 2548 Cabo de Gata | 0.17 (240) | — | 0.32 (240) |
| 2610 Cabo de Palos | 0.30 (240) | — | 0.37 (240) |
| 2720 Tarragona (exterior) | 0.24 (239) | — | 0.26 (239) |
| 2798 Cabo de Begur | 0.50 (240) | — | 0.54 (240) |
| 2820 Dragonera (Mallorca) | 0.26 (240) | — | 0.33 (240) |
| 2838 Mahón (Menorca) | 0.31 (240) | — | 0.43 (240) |

## Avisos de esta pasada

- 2026-12-06 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-07 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-08 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-09 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)

Fuentes: boyas de Puertos del Estado (uso interno de validación); Open-Meteo.com (CC BY 4.0); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
