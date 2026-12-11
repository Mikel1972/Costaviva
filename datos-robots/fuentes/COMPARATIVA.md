# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-12-11T23:52Z.
Ventana: últimos 14 días, 14 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4829 | -0.18 | 0.28 | 0.38 |
| Copernicus IBI | 4829 | -0.08 | 0.24 | 0.33 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7952 | +0.6 | 1.6 | 2.9 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 4835 | +0.37 | 0.68 | 0.96 |
| Copernicus IBI | 4835 | +0.15 | 0.61 | 0.80 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 2750 | -1.11 | 1.99 | 2.52 |
| MET Norway | 2750 | +1.01 | 1.61 | 1.99 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 2796 | -3 | 38 | 55 |
| MET Norway | 2796 | +4 | 35 | 51 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 2563 | +0.3 | 0.4 | 0.6 |
| MET Norway | 2563 | +0.4 | 0.5 | 0.6 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Open-Meteo | 2896 | -1.98 | 2.39 | 3.76 |
| MET Norway | 2896 | -1.69 | 2.05 | 3.84 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | Open-Meteo | MET Norway | Copernicus IBI |
|---|---:|---:|---:|
| 1101 Pasaia II | 0.52 (192) | — | 0.19 (192) |
| 1103 AP Bilbao | 0.37 (191) | — | 0.20 (191) |
| 1117 Gijón | 0.17 (173) | — | 0.27 (173) |
| 1239 Langosteira (A Coruña) | 0.77 (192) | — | 0.26 (192) |
| 1414 Las Palmas Este | 0.18 (192) | — | 0.25 (192) |
| 1421 Sta. Cruz de Tenerife | 0.16 (191) | — | 0.37 (191) |
| 1500 Tarifa | 0.24 (191) | — | 0.22 (191) |
| 1504 Algeciras-Pta. Carnero | 0.14 (192) | — | 0.17 (192) |
| 1512 Ceuta | 0.19 (192) | — | 0.17 (192) |
| 1514 Málaga | 0.07 (185) | — | 0.15 (185) |
| 1712 Tarragona | 0.06 (192) | — | 0.09 (192) |
| 1731 Barcelona II | 0.11 (189) | — | 0.12 (189) |
| 2136 Bilbao-Vizcaya | 0.28 (192) | — | 0.23 (192) |
| 2242 Cabo Peñas | 0.55 (192) | — | 0.29 (192) |
| 2244 Estaca de Bares | 0.40 (191) | — | 0.39 (191) |
| 2246 Villano-Sisargas | 0.54 (192) | — | 0.40 (192) |
| 2248 Cabo Silleiro | 0.34 (63) | — | 0.31 (63) |
| 2342 Golfo de Cádiz | 0.11 (192) | — | 0.16 (192) |
| 2442 Gran Canaria | 0.41 (192) | — | 0.30 (192) |
| 2446 Tenerife Sur | 0.30 (192) | — | 0.09 (192) |
| 2548 Cabo de Gata | 0.12 (192) | — | 0.30 (192) |
| 2610 Cabo de Palos | 0.20 (192) | — | 0.21 (192) |
| 2720 Tarragona (exterior) | 0.21 (191) | — | 0.22 (191) |
| 2798 Cabo de Begur | 0.35 (192) | — | 0.37 (192) |
| 2820 Dragonera (Mallorca) | 0.19 (192) | — | 0.28 (192) |
| 2838 Mahón (Menorca) | 0.26 (192) | — | 0.38 (192) |

## Avisos de esta pasada

- 2026-12-06 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-07 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-08 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-09 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-10 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)
- 2026-12-11 Open-Meteo: Open-Meteo (forecast) sin OPEN_METEO_API_KEY: no se llama al host gratuito (uso no comercial)

Fuentes: boyas de Puertos del Estado (uso interno de validación); Open-Meteo.com (CC BY 4.0); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
