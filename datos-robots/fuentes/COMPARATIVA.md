# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-12-07T20:08Z.
Ventana: últimos 14 días, 14 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 7218 | -0.19 | 0.30 | 0.41 |
| Copernicus IBI | 7218 | -0.14 | 0.28 | 0.38 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7851 | +0.5 | 1.6 | 2.7 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 7226 | +0.40 | 0.75 | 1.05 |
| Copernicus IBI | 7226 | +0.23 | 0.67 | 0.87 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4094 | -1.31 | 2.27 | 2.89 |
| MET Norway | 4094 | +1.02 | 1.74 | 2.16 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4140 | -3 | 34 | 51 |
| MET Norway | 4140 | +2 | 33 | 49 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 3811 | +0.3 | 0.5 | 0.7 |
| MET Norway | 3811 | +0.4 | 0.5 | 0.7 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4336 | -1.78 | 2.23 | 3.56 |
| MET Norway | 4336 | -1.62 | 1.98 | 3.68 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | Open-Meteo | MET Norway | Copernicus IBI |
|---|---:|---:|---:|
| 1101 Pasaia II | 0.53 (288) | — | 0.19 (288) |
| 1103 AP Bilbao | 0.40 (287) | — | 0.20 (287) |
| 1117 Gijón | 0.17 (264) | — | 0.30 (264) |
| 1239 Langosteira (A Coruña) | 0.71 (288) | — | 0.24 (288) |
| 1414 Las Palmas Este | 0.16 (287) | — | 0.22 (287) |
| 1421 Sta. Cruz de Tenerife | 0.14 (287) | — | 0.40 (287) |
| 1500 Tarifa | 0.30 (287) | — | 0.21 (287) |
| 1504 Algeciras-Pta. Carnero | 0.16 (288) | — | 0.19 (288) |
| 1512 Ceuta | 0.17 (286) | — | 0.17 (286) |
| 1514 Málaga | 0.07 (280) | — | 0.13 (280) |
| 1712 Tarragona | 0.09 (288) | — | 0.11 (288) |
| 1731 Barcelona II | 0.14 (283) | — | 0.17 (283) |
| 2136 Bilbao-Vizcaya | 0.29 (288) | — | 0.25 (288) |
| 2242 Cabo Peñas | 0.55 (288) | — | 0.31 (288) |
| 2244 Estaca de Bares | 0.40 (287) | — | 0.43 (287) |
| 2246 Villano-Sisargas | 0.47 (288) | — | 0.37 (288) |
| 2248 Cabo Silleiro | 0.34 (63) | — | 0.31 (63) |
| 2342 Golfo de Cádiz | 0.13 (288) | — | 0.16 (288) |
| 2442 Gran Canaria | 0.47 (288) | — | 0.43 (288) |
| 2446 Tenerife Sur | 0.31 (288) | — | 0.14 (288) |
| 2548 Cabo de Gata | 0.20 (288) | — | 0.36 (288) |
| 2610 Cabo de Palos | 0.29 (288) | — | 0.37 (288) |
| 2720 Tarragona (exterior) | 0.25 (287) | — | 0.27 (287) |
| 2798 Cabo de Begur | 0.51 (288) | — | 0.55 (288) |
| 2820 Dragonera (Mallorca) | 0.27 (288) | — | 0.33 (288) |
| 2838 Mahón (Menorca) | 0.32 (288) | — | 0.44 (288) |

## Avisos de esta pasada

- 2026-12-06 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-07 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)

Fuentes: boyas de Puertos del Estado (uso interno de validación); Open-Meteo.com (CC BY 4.0); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
