# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-12-12T22:40Z.
Ventana: últimos 14 días, 14 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4232 | -0.17 | 0.27 | 0.36 |
| Copernicus IBI | 4232 | -0.06 | 0.24 | 0.33 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7975 | +0.6 | 1.6 | 2.9 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4238 | +0.33 | 0.67 | 0.93 |
| Copernicus IBI | 4238 | +0.12 | 0.61 | 0.80 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 2414 | -1.12 | 2.01 | 2.56 |
| MET Norway | 2414 | +1.01 | 1.61 | 1.99 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 2460 | -3 | 40 | 57 |
| MET Norway | 2460 | +3 | 35 | 52 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 2251 | +0.3 | 0.4 | 0.6 |
| MET Norway | 2251 | +0.4 | 0.4 | 0.6 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 2536 | -1.99 | 2.41 | 3.75 |
| MET Norway | 2536 | -1.70 | 2.06 | 3.83 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | Open-Meteo | MET Norway | Copernicus IBI |
|---|---:|---:|---:|
| 1101 Pasaia II | 0.52 (168) | — | 0.17 (168) |
| 1103 AP Bilbao | 0.38 (167) | — | 0.19 (167) |
| 1117 Gijón | 0.16 (151) | — | 0.27 (151) |
| 1239 Langosteira (A Coruña) | 0.70 (168) | — | 0.23 (168) |
| 1414 Las Palmas Este | 0.19 (168) | — | 0.26 (168) |
| 1421 Sta. Cruz de Tenerife | 0.16 (167) | — | 0.36 (167) |
| 1500 Tarifa | 0.24 (167) | — | 0.22 (167) |
| 1504 Algeciras-Pta. Carnero | 0.14 (168) | — | 0.18 (168) |
| 1512 Ceuta | 0.20 (168) | — | 0.19 (168) |
| 1514 Málaga | 0.07 (161) | — | 0.16 (161) |
| 1712 Tarragona | 0.05 (168) | — | 0.08 (168) |
| 1731 Barcelona II | 0.10 (166) | — | 0.12 (166) |
| 2136 Bilbao-Vizcaya | 0.27 (168) | — | 0.22 (168) |
| 2242 Cabo Peñas | 0.53 (168) | — | 0.28 (168) |
| 2244 Estaca de Bares | 0.42 (167) | — | 0.40 (167) |
| 2246 Villano-Sisargas | 0.52 (168) | — | 0.39 (168) |
| 2248 Cabo Silleiro | 0.34 (63) | — | 0.31 (63) |
| 2342 Golfo de Cádiz | 0.11 (168) | — | 0.16 (168) |
| 2442 Gran Canaria | 0.40 (168) | — | 0.28 (168) |
| 2446 Tenerife Sur | 0.31 (168) | — | 0.10 (168) |
| 2548 Cabo de Gata | 0.12 (168) | — | 0.32 (168) |
| 2610 Cabo de Palos | 0.19 (168) | — | 0.19 (168) |
| 2720 Tarragona (exterior) | 0.21 (167) | — | 0.22 (167) |
| 2798 Cabo de Begur | 0.30 (168) | — | 0.33 (168) |
| 2820 Dragonera (Mallorca) | 0.20 (168) | — | 0.31 (168) |
| 2838 Mahón (Menorca) | 0.23 (168) | — | 0.39 (168) |

## Avisos de esta pasada

- 2026-12-06 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-07 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-08 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-09 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-10 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-11 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-12 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)

Fuentes: boyas de Puertos del Estado (uso interno de validación); Open-Meteo.com (CC BY 4.0); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
