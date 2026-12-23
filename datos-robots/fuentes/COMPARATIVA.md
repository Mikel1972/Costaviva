# Comparativa de fuentes contra boyas de Puertos del Estado

Generado sin IA por `scripts/fuentes/comparar-boyas.mjs` el 2026-12-23T14:15Z.
Ventana: últimos 14 días, 13 pronóstico(s) archivado(s) (cada uno, las 24 h siguientes a su hora).

Cómo leerlo: **sesgo** = previsión − boya (negativo = la fuente se queda corta); **MAE** = error medio absoluto;
**RMSE** penaliza los errores grandes; **n** = horas-boya comparadas, las MISMAS para todas las fuentes de cada tabla. Mejor fuente = MAE y RMSE más bajos.
La altura de ola es la del modelo en bruto (sin el factor ×1,38 que /prevision aplica en Gipuzkoa).
El viento de las boyas se mide a pocos metros sobre el mar y los modelos lo dan a 10 m: el sesgo absoluto del viento dice poco; compara las fuentes entre sí.

## Altura de ola (m)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7352 | -0.27 | 0.39 | 0.60 |

## Periodo de pico (s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7352 | +0.4 | 1.8 | 3.1 |

## Temperatura del agua (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| Copernicus IBI | 7360 | -0.06 | 0.53 | 0.73 |

## Viento (m/s)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4277 | +1.30 | 2.13 | 2.71 |

## Dirección del viento (°)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4536 | +2 | 28 | 43 |

## Presión (hPa)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4249 | +0.3 | 0.6 | 0.8 |

## Temperatura del aire (°C)

| Fuente | n | Sesgo | MAE | RMSE |
|---|---:|---:|---:|---:|
| MET Norway | 4535 | -1.60 | 2.01 | 3.48 |

## Altura de ola por boya (MAE en m, n entre paréntesis)

| Boya | MET Norway | Copernicus IBI |
|---|---:|---:|
| 1101 Pasaia II | — | 0.23 (286) |
| 1103 AP Bilbao | — | 0.25 (286) |
| 1117 Gijón | — | 0.29 (257) |
| 1239 Langosteira (A Coruña) | — | 0.23 (286) |
| 1414 Las Palmas Este | — | 0.36 (286) |
| 1421 Sta. Cruz de Tenerife | — | 0.38 (288) |
| 1500 Tarifa | — | 0.35 (286) |
| 1504 Algeciras-Pta. Carnero | — | 0.23 (286) |
| 1512 Ceuta | — | 0.20 (287) |
| 1514 Málaga | — | 0.11 (267) |
| 1712 Tarragona | — | 0.16 (286) |
| 1731 Barcelona II | — | 0.33 (288) |
| 2136 Bilbao-Vizcaya | — | 0.36 (289) |
| 2242 Cabo Peñas | — | 0.30 (288) |
| 2244 Estaca de Bares | — | 0.72 (289) |
| 2246 Villano-Sisargas | — | 0.34 (207) |
| 2248 Cabo Silleiro | — | 0.48 (289) |
| 2342 Golfo de Cádiz | — | 0.14 (289) |
| 2442 Gran Canaria | — | 0.55 (289) |
| 2446 Tenerife Sur | — | 0.11 (289) |
| 2548 Cabo de Gata | — | 0.48 (289) |
| 2610 Cabo de Palos | — | 0.91 (289) |
| 2720 Tarragona (exterior) | — | 0.29 (289) |
| 2798 Cabo de Begur | — | 1.09 (289) |
| 2820 Dragonera (Mallorca) | — | 0.36 (289) |
| 2838 Mahón (Menorca) | — | 0.80 (289) |

Fuentes: boyas de Puertos del Estado (uso interno de validación); MET Norway (CC BY 4.0); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00025, 10.48670/moi-00027).
