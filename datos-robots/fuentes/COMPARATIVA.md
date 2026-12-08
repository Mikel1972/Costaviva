# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-12-08T18:59Z.
Ventana: últimos 14 días, 14 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 6621 | -0.19 | 0.31 | 0.42 |
| Copernicus IBI | 6621 | -0.14 | 0.28 | 0.39 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7859 | +0.5 | 1.5 | 2.7 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 6629 | +0.41 | 0.74 | 1.04 |
| Copernicus IBI | 6629 | +0.23 | 0.66 | 0.85 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 3758 | -1.29 | 2.25 | 2.86 |
| MET Norway | 3758 | +1.03 | 1.72 | 2.13 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 3804 | -3 | 35 | 50 |
| MET Norway | 3804 | +2 | 33 | 48 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 3499 | +0.3 | 0.5 | 0.6 |
| MET Norway | 3499 | +0.4 | 0.5 | 0.7 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 3976 | -1.84 | 2.27 | 3.65 |
| MET Norway | 3976 | -1.67 | 2.01 | 3.75 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | Open-Meteo | MET Norway | Copernicus IBI |
|---|---:|---:|---:|
| 1101 Pasaia II | 0.55 (264) | — | 0.20 (264) |
| 1103 AP Bilbao | 0.40 (263) | — | 0.21 (263) |
| 1117 Gijón | 0.17 (240) | — | 0.30 (240) |
| 1239 Langosteira (A Coruña) | 0.74 (264) | — | 0.25 (264) |
| 1414 Las Palmas Este | 0.17 (263) | — | 0.23 (263) |
| 1421 Sta. Cruz de Tenerife | 0.15 (263) | — | 0.40 (263) |
| 1500 Tarifa | 0.30 (263) | — | 0.22 (263) |
| 1504 Algeciras-Pta. Carnero | 0.16 (264) | — | 0.19 (264) |
| 1512 Ceuta | 0.17 (262) | — | 0.18 (262) |
| 1514 Málaga | 0.07 (257) | — | 0.14 (257) |
| 1712 Tarragona | 0.09 (264) | — | 0.10 (264) |
| 1731 Barcelona II | 0.13 (261) | — | 0.16 (261) |
| 2136 Bilbao-Vizcaya | 0.30 (264) | — | 0.26 (264) |
| 2242 Cabo Peñas | 0.55 (264) | — | 0.30 (264) |
| 2244 Estaca de Bares | 0.40 (263) | — | 0.41 (263) |
| 2246 Villano-Sisargas | 0.49 (264) | — | 0.37 (264) |
| 2248 Cabo Silleiro | 0.34 (63) | — | 0.31 (63) |
| 2342 Golfo de Cádiz | 0.12 (264) | — | 0.14 (264) |
| 2442 Gran Canaria | 0.47 (264) | — | 0.42 (264) |
| 2446 Tenerife Sur | 0.32 (264) | — | 0.13 (264) |
| 2548 Cabo de Gata | 0.21 (264) | — | 0.36 (264) |
| 2610 Cabo de Palos | 0.31 (264) | — | 0.39 (264) |
| 2720 Tarragona (exterior) | 0.25 (263) | — | 0.27 (263) |
| 2798 Cabo de Begur | 0.52 (264) | — | 0.57 (264) |
| 2820 Dragonera (Mallorca) | 0.29 (264) | — | 0.35 (264) |
| 2838 Mahón (Menorca) | 0.31 (264) | — | 0.45 (264) |

## Avisos de esta pasada

- 2026-12-06 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-07 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-08 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)

Fuentes: boyas de Puertos del Estado (uso interno de validación); Open-Meteo.com (CC BY 4.0); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
