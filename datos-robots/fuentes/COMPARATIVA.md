# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-12-16T17:31Z.
Ventana: últimos 14 días, 14 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 2441 | -0.15 | 0.24 | 0.32 |
| Copernicus IBI | 2441 | -0.02 | 0.26 | 0.35 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 8430 | +0.7 | 1.8 | 3.2 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 2445 | +0.24 | 0.64 | 0.84 |
| Copernicus IBI | 2445 | +0.03 | 0.62 | 0.84 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 1406 | -1.23 | 2.11 | 2.66 |
| MET Norway | 1406 | +0.99 | 1.63 | 2.02 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 1452 | +1 | 40 | 59 |
| MET Norway | 1452 | +6 | 36 | 54 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 1315 | +0.2 | 0.4 | 0.5 |
| MET Norway | 1315 | +0.3 | 0.4 | 0.5 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 1456 | -1.97 | 2.34 | 3.60 |
| MET Norway | 1456 | -1.76 | 2.09 | 3.84 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | Open-Meteo | MET Norway | Copernicus IBI |
|---|---:|---:|---:|
| 1101 Pasaia II | 0.54 (96) | — | 0.17 (96) |
| 1103 AP Bilbao | 0.34 (95) | — | 0.19 (95) |
| 1117 Gijón | 0.11 (83) | — | 0.24 (83) |
| 1239 Langosteira (A Coruña) | 0.49 (96) | — | 0.23 (96) |
| 1414 Las Palmas Este | 0.14 (96) | — | 0.19 (96) |
| 1421 Sta. Cruz de Tenerife | 0.15 (96) | — | 0.26 (96) |
| 1500 Tarifa | 0.21 (95) | — | 0.24 (95) |
| 1504 Algeciras-Pta. Carnero | 0.14 (96) | — | 0.23 (96) |
| 1512 Ceuta | 0.26 (96) | — | 0.23 (96) |
| 1514 Málaga | 0.07 (91) | — | 0.24 (91) |
| 1712 Tarragona | 0.06 (96) | — | 0.10 (96) |
| 1731 Barcelona II | 0.10 (95) | — | 0.11 (95) |
| 2136 Bilbao-Vizcaya | 0.29 (96) | — | 0.23 (96) |
| 2242 Cabo Peñas | 0.45 (96) | — | 0.26 (96) |
| 2244 Estaca de Bares | 0.38 (95) | — | 0.36 (95) |
| 2246 Villano-Sisargas | 0.46 (96) | — | 0.38 (96) |
| 2248 Cabo Silleiro | 0.34 (63) | — | 0.31 (63) |
| 2342 Golfo de Cádiz | 0.10 (96) | — | 0.19 (96) |
| 2442 Gran Canaria | 0.26 (96) | — | 0.26 (96) |
| 2446 Tenerife Sur | 0.25 (96) | — | 0.09 (96) |
| 2548 Cabo de Gata | 0.11 (96) | — | 0.42 (96) |
| 2610 Cabo de Palos | 0.15 (96) | — | 0.22 (96) |
| 2720 Tarragona (exterior) | 0.19 (96) | — | 0.25 (96) |
| 2798 Cabo de Begur | 0.31 (96) | — | 0.38 (96) |
| 2820 Dragonera (Mallorca) | 0.18 (96) | — | 0.44 (96) |
| 2838 Mahón (Menorca) | 0.11 (96) | — | 0.51 (96) |

## Avisos de esta pasada

- 2026-12-06 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-07 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-08 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-09 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-10 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-11 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-12 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-13 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-15 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-16 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)

Fuentes: boyas de Puertos del Estado (uso interno de validación); Open-Meteo.com (CC BY 4.0); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
