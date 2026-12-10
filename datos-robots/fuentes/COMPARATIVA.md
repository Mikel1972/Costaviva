# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-12-10T23:27Z.
Ventana: últimos 14 días, 14 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 5428 | -0.18 | 0.28 | 0.38 |
| Copernicus IBI | 5428 | -0.09 | 0.25 | 0.34 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7921 | +0.6 | 1.6 | 2.8 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 5434 | +0.40 | 0.70 | 0.98 |
| Copernicus IBI | 5434 | +0.17 | 0.62 | 0.81 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 3086 | -1.15 | 2.03 | 2.60 |
| MET Norway | 3086 | +1.00 | 1.64 | 2.02 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 3132 | -3 | 37 | 54 |
| MET Norway | 3132 | +3 | 35 | 50 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 2875 | +0.3 | 0.4 | 0.6 |
| MET Norway | 2875 | +0.4 | 0.5 | 0.6 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 3256 | -1.92 | 2.36 | 3.74 |
| MET Norway | 3256 | -1.67 | 2.03 | 3.82 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | Open-Meteo | MET Norway | Copernicus IBI |
|---|---:|---:|---:|
| 1101 Pasaia II | 0.49 (216) | — | 0.19 (216) |
| 1103 AP Bilbao | 0.34 (215) | — | 0.19 (215) |
| 1117 Gijón | 0.17 (197) | — | 0.25 (197) |
| 1239 Langosteira (A Coruña) | 0.74 (216) | — | 0.25 (216) |
| 1414 Las Palmas Este | 0.18 (215) | — | 0.25 (215) |
| 1421 Sta. Cruz de Tenerife | 0.15 (215) | — | 0.38 (215) |
| 1500 Tarifa | 0.25 (215) | — | 0.21 (215) |
| 1504 Algeciras-Pta. Carnero | 0.14 (216) | — | 0.18 (216) |
| 1512 Ceuta | 0.18 (216) | — | 0.17 (216) |
| 1514 Málaga | 0.08 (209) | — | 0.15 (209) |
| 1712 Tarragona | 0.07 (216) | — | 0.09 (216) |
| 1731 Barcelona II | 0.11 (213) | — | 0.13 (213) |
| 2136 Bilbao-Vizcaya | 0.26 (216) | — | 0.22 (216) |
| 2242 Cabo Peñas | 0.51 (216) | — | 0.28 (216) |
| 2244 Estaca de Bares | 0.38 (215) | — | 0.37 (215) |
| 2246 Villano-Sisargas | 0.51 (216) | — | 0.38 (216) |
| 2248 Cabo Silleiro | 0.34 (63) | — | 0.31 (63) |
| 2342 Golfo de Cádiz | 0.11 (216) | — | 0.15 (216) |
| 2442 Gran Canaria | 0.43 (216) | — | 0.33 (216) |
| 2446 Tenerife Sur | 0.31 (216) | — | 0.09 (216) |
| 2548 Cabo de Gata | 0.14 (216) | — | 0.29 (216) |
| 2610 Cabo de Palos | 0.24 (216) | — | 0.27 (216) |
| 2720 Tarragona (exterior) | 0.22 (215) | — | 0.24 (215) |
| 2798 Cabo de Begur | 0.43 (216) | — | 0.47 (216) |
| 2820 Dragonera (Mallorca) | 0.21 (216) | — | 0.28 (216) |
| 2838 Mahón (Menorca) | 0.31 (216) | — | 0.38 (216) |

## Avisos de esta pasada

- 2026-12-06 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-07 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-08 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-09 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-10 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)

Fuentes: boyas de Puertos del Estado (uso interno de validación); Open-Meteo.com (CC BY 4.0); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
