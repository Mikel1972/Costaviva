# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-12-13T22:10Z.
Ventana: últimos 14 días, 14 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 3633 | -0.17 | 0.27 | 0.36 |
| Copernicus IBI | 3633 | -0.06 | 0.25 | 0.34 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7987 | +0.6 | 1.6 | 2.9 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 3639 | +0.31 | 0.66 | 0.90 |
| Copernicus IBI | 3639 | +0.10 | 0.62 | 0.81 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 2078 | -1.24 | 2.09 | 2.65 |
| MET Norway | 2078 | +0.94 | 1.59 | 1.96 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 2124 | -1 | 38 | 56 |
| MET Norway | 2124 | +4 | 34 | 51 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 1939 | +0.2 | 0.4 | 0.5 |
| MET Norway | 1939 | +0.3 | 0.4 | 0.6 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 2176 | -2.00 | 2.39 | 3.69 |
| MET Norway | 2176 | -1.71 | 2.06 | 3.80 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | Open-Meteo | MET Norway | Copernicus IBI |
|---|---:|---:|---:|
| 1101 Pasaia II | 0.53 (144) | — | 0.17 (144) |
| 1103 AP Bilbao | 0.38 (143) | — | 0.19 (143) |
| 1117 Gijón | 0.13 (127) | — | 0.29 (127) |
| 1239 Langosteira (A Coruña) | 0.65 (144) | — | 0.23 (144) |
| 1414 Las Palmas Este | 0.17 (144) | — | 0.23 (144) |
| 1421 Sta. Cruz de Tenerife | 0.16 (144) | — | 0.35 (144) |
| 1500 Tarifa | 0.24 (143) | — | 0.24 (143) |
| 1504 Algeciras-Pta. Carnero | 0.14 (144) | — | 0.19 (144) |
| 1512 Ceuta | 0.22 (144) | — | 0.20 (144) |
| 1514 Málaga | 0.08 (137) | — | 0.18 (137) |
| 1712 Tarragona | 0.05 (144) | — | 0.08 (144) |
| 1731 Barcelona II | 0.09 (142) | — | 0.10 (142) |
| 2136 Bilbao-Vizcaya | 0.29 (144) | — | 0.23 (144) |
| 2242 Cabo Peñas | 0.53 (144) | — | 0.30 (144) |
| 2244 Estaca de Bares | 0.44 (143) | — | 0.43 (143) |
| 2246 Villano-Sisargas | 0.54 (144) | — | 0.42 (144) |
| 2248 Cabo Silleiro | 0.34 (63) | — | 0.31 (63) |
| 2342 Golfo de Cádiz | 0.11 (144) | — | 0.18 (144) |
| 2442 Gran Canaria | 0.38 (144) | — | 0.28 (144) |
| 2446 Tenerife Sur | 0.30 (144) | — | 0.10 (144) |
| 2548 Cabo de Gata | 0.12 (144) | — | 0.34 (144) |
| 2610 Cabo de Palos | 0.19 (144) | — | 0.20 (144) |
| 2720 Tarragona (exterior) | 0.19 (143) | — | 0.22 (143) |
| 2798 Cabo de Begur | 0.32 (144) | — | 0.34 (144) |
| 2820 Dragonera (Mallorca) | 0.19 (144) | — | 0.33 (144) |
| 2838 Mahón (Menorca) | 0.18 (144) | — | 0.39 (144) |

## Avisos de esta pasada

- 2026-12-06 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-07 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-08 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-09 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-10 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-11 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-12 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-13 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)

Fuentes: boyas de Puertos del Estado (uso interno de validación); Open-Meteo.com (CC BY 4.0); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
