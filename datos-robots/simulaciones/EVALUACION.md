# Evaluación de las simulaciones por variable

Pedido de Mikel (2026-12-09): «tenemos que hacer simulaciones. Aprende a
hacerlas por variable». Cada variable tiene su método, y solo se enseña en la
app lo que **gana a la persistencia** (repetir lo último observado) y no
pierde con lo normal, en el pasado y por días de antelación. Sin IA, sin API
de pago y sin Open-Meteo. Robot: `.github/workflows/simulaciones.yml`; código:
`scripts/simulaciones/`; ficheros: `fuentes-gratuitas/simulaciones/<es|nz>/`.

**Criterio de «se publica»** (por variable y por días de antelación): 100
pares o más, 10 días de emisión distintos o más, error menor que el de la
persistencia con una mejora clara (la mejora media por día de emisión dividida
por su error típico, t ≥ 1,645) y error no mayor que el de lo normal. Si no,
`publicable: false` y la app no lo enseña. A todos los días simulados se les
llama «predicción» (Mikel: no «poco fiable»).

**Evaluación prospectiva** = con lo que el robot previó de verdad cada noche
(el archivo `simulaciones/<region>/<fecha>.json` guarda lo previsto y lo
observado). **Retrospectiva** = origen rodante con datos pasados, mientras no
haya pares prospectivos suficientes; se dice en cada tabla cuál es.

Las tablas de abajo, entre las marcas `evaluacion:es` y `evaluacion:nz`, las
reescribe el robot cada noche. Lo de este primer bloque es el estudio con que
se eligieron los métodos (2026-12-09).

## Estudio inicial (2026-12-09): qué método por variable y por qué

### Agua, «más cálida o más fría de lo normal» y racha de Hobday

- **Método:** la temperatura de superficie que **ya prevé Copernicus** para
  los próximos 9-10 días (IBI_ANALYSISFORECAST_PHY_005_001 en España y
  Portugal, hasta el 18-12 en la pasada del 9-12; GLOBAL_ANALYSISFORECAST_PHY_001_024
  en NZ, igual), media de cada día en la celda del spot (columna `sst` de
  `mar/spots.json`, sin bajar nada nuevo), menos la media de esa fecha de
  `climatologia-agua/` (reanálisis 2016-2025). La racha de Hobday se cuenta
  con los días observados (`agua-diaria/` y los 10 días de análisis de la
  instantánea) seguidos de los previstos: si hoy van 3 días por encima del
  p90 y se prevén 2 más, el segundo día previsto ya sale «ola de calor».
- **Por qué no hay backtest todavía:** Copernicus **no guarda las previsiones
  pasadas**, solo la última pasada (comprobado en los ficheros nativos de
  IBI el 2026-12-09: `..._R20261209_FC01..FC10`, y para los días anteriores
  solo el análisis `HC01`/`AN07`). Sin previsiones pasadas no se puede medir
  hoy cuánto acierta a 3 días. Se empieza a medir desde la primera noche: el
  día 1 de antelación puede publicarse a partir del ~12.º día de robot, el 9
  a partir del ~20.º, y solo si gana. Verdad = el análisis de Copernicus del
  día (lo mismo que enseña la app como «hoy»): favorece un poco al modelo
  frente a una boya, y se dice.

### Clorofila

- **Probado y descartado: el modelo biogeoquímico** de Copernicus
  (IBI_ANALYSISFORECAST_BGC_005_004, DOI 10.48670/moi-00026, `chl` de
  superficie, previsión hasta solo 3 días). Con su **análisis** (una cota
  optimista: la previsión acierta menos) frente al satélite que enseña la app,
  en 105 spots de España y Portugal del 10-11 al 7-12
  (`scripts/simulaciones/estudio-clorofila-bgc.py`), error medio en log10:

  | días | pares | modelo calibrado (sesgo del spot) | modelo crudo | persistencia | lo normal | persistencia amortiguada |
  |---|---|---|---|---|---|---|
  | 1 | 1098 | 0,304 | 0,360 | 0,264 | 0,260 | **0,244** |
  | 2 | 1037 | 0,314 | 0,363 | 0,281 | 0,267 | **0,256** |
  | 3 | 976 | 0,323 | 0,365 | 0,289 | 0,273 | **0,265** |

  El modelo, ni calibrado, gana a repetir el último dato del satélite.
- **Método elegido: persistencia amortiguada del satélite** (AR(1) en log10):
  el último dato del satélite (llega con ~2 días de retraso) se acerca a lo
  normal del spot (media de 30 días) con `rho^h`, un solo `rho` ajustado cada
  noche con los días anteriores. Satélite: OCEANCOLOUR_ATL_BGC_L4_NRT_009_116
  (DOI 10.48670/moi-00288) y, en NZ, OCEANCOLOUR_GLO_BGC_L4_NRT_009_102 (DOI
  10.48670/moi-00279), en el punto más cercano a 5 km o más de la costa (8 en
  NZ), la franja donde la capa ya no se fía del satélite. **Sin satélite en el
  Mediterráneo** (el producto atlántico no lo cubre, igual que la capa 🌿):
  44 de los 105 spots de España no tienen clorofila.
- Retrospectiva del 9-12 con los 25 días que guarda el satélite NRT (error en
  log10):

  | región | días | pares | días de emisión | método | persistencia | lo normal | habilidad | t | ¿se publica? |
  |---|---|---|---|---|---|---|---|---|---|
  | ES | 0 | 793 | 13 | 0,2178 | 0,2233 | 0,2662 | 0,025 | 0,94 | no (t) |
  | ES | 1 | 732 | 12 | 0,2578 | 0,2681 | 0,2857 | 0,038 | 1,25 | no (t) |
  | ES | 2 | 671 | 11 | 0,2841 | 0,2915 | 0,3032 | 0,025 | 0,97 | no (t) |
  | ES | 5 | 488 | 8 | 0,3175 | 0,3412 | 0,3192 | 0,069 | 1,35 | no (días) |
  | NZ | 0 | 804 | 12 | 0,1369 | 0,1558 | 0,1496 | 0,122 | 5,53 | **sí** |
  | NZ | 1 | 737 | 11 | 0,1428 | 0,1703 | 0,1498 | 0,162 | 7,03 | **sí** |
  | NZ | 2 | 670 | 10 | 0,1458 | 0,1706 | 0,1526 | 0,145 | 6,2 | **sí** |

  En España gana a la persistencia en todos los días pero aún no con
  claridad; en NZ sí (días 0-2). Con más noches la ventana crece (el robot
  guarda lo observado) y se reevalúa sola.

### Frente térmico

- **Método:** el mismo cálculo de la capa 〰 Frentes (mediana 3x3, Sobel en
  °C/km, umbral 0,08 en España y 0,053 en NZ, fuera los de menos de 3 celdas;
  `descargar-capas.py`, importado, no copiado) sobre la temperatura
  **prevista** de cada día (a las 12 UTC en España, 00 UTC en NZ), y la
  distancia del spot a la celda de frente más cercana (`null` = ninguna a
  menos de 50 km). Medido el 9-12: el 2,0-2,3 % del mar con frente en España
  y el 1,5-1,8 % en NZ cada día previsto, como la capa.
- **Evaluación:** solo prospectiva, por lo mismo que el agua. Persistencia =
  la distancia de hoy (lo que enseña la capa); verdad = la del día cuando
  llega.

### Claridad del agua en las cámaras

- **Método:** regresión logística ordinal escrita a mano (sin librerías) sobre
  la clase de la cámara del día (muy turbia / turbia / no turbia, la de
  `clasificarTurbidez`, relativa a los 90 días del spot) con 8 números: la
  última clase conocida, la ola máxima de 36 y 72 h (relativa a la mediana del
  spot), el periodo, la lluvia de 24 y 72 h, el viento hacia tierra (rumbo de
  la costa calculado con `assets/datos/tierra/es.geojson`) y las nubes del
  mediodía (la cámara ve el color con la luz que haya). Entrenada con las
  3.047 lecturas de 43 cámaras (14-9 a 8-12), el oleaje analizado de IBI y la
  lluvia, el viento y las nubes de ERA5 y MET Norway. Caudal de los ríos: no
  entra (no hay histórico).
- **Retrospectiva** (origen rodante semanal, entrenando solo con lo anterior;
  con oleaje y lluvia analizados, cota optimista). Error en clases:

  | días | pares | días de emisión | modelo | persistencia | «turbia» siempre | habilidad | t | acierto modelo / persistencia | RPS modelo / persistencia / lo normal |
  |---|---|---|---|---|---|---|---|---|---|
  | 0 | 1395 | 38 | 0,648 | 0,642 | 0,693 | −0,010 | −0,27 | 38,5 % / 49,9 % | 0,208 / 0,321 / 0,225 |
  | 1 | 1357 | 37 | 0,673 | 0,674 | 0,690 | 0,001 | 0,07 | 34,6 % / 46,9 % | 0,216 / 0,337 / 0,225 |
  | 2 | 1319 | 36 | 0,689 | 0,698 | 0,690 | 0,012 | 0,35 | 32,8 % / 46,1 % | 0,219 / 0,349 / 0,225 |
  | 3 | 1283 | 35 | 0,698 | 0,675 | 0,691 | −0,033 | −0,64 | 31,5 % / 47,8 % | 0,220 / 0,338 / 0,225 |

  **No se publica**: como clase no gana a la persistencia (la turbidez de
  ayer ya dice casi todo lo que se puede decir hoy). Como probabilidad sí
  es mejor que la persistencia y algo mejor que lo normal (RPS), pero la app
  enseña clases. Se reentrena cada domingo con las lecturas nuevas.

### Río crecido

- **Omitido.** No hay histórico de caudales con que validar nada: los aforos
  solo llegan en vivo a `/prevision`, `series/rios/` nunca se ha escrito (lo
  hace `series-spots.yml`, que sin plan de Open-Meteo no corre) y los ríos
  vascos no tienen caudal. Desde hoy el robot guarda cada noche los caudales
  en `simulaciones/rios/<region>/<AAAA-MM>.json`; con unos meses se podrá
  entrenar (lluvia prevista de MET Norway → caudal) y validar igual.

<!-- evaluacion:es -->
## España y Portugal — evaluación del 2026-12-18

### Temperatura del agua (°C) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 735 | 7 | 0.2511 | 0.3007 | 0.6186 | 0.165 | 1.98 | no | prospectiva |
| 1 | 630 | 6 | 0.2482 | 0.3613 | 0.6403 | 0.313 | 3.8 | no | prospectiva |
| 2 | 525 | 5 | 0.2617 | 0.403 | 0.6484 | 0.351 | 3.39 | no | prospectiva |
| 3 | 420 | 4 | 0.2916 | 0.4521 | 0.6331 | 0.355 | 2.97 | no | prospectiva |
| 4 | 420 | 4 | 0.2936 | 0.4549 | 0.6221 | 0.354 | 3.35 | no | prospectiva |
| 5 | 420 | 4 | 0.3097 | 0.4713 | 0.6111 | 0.343 | 5.03 | no | prospectiva |
| 6 | 315 | 3 | 0.3137 | 0.5278 | 0.6094 | 0.406 | 4.92 | no | prospectiva |
| 7 | 210 | 2 | 0.2721 | 0.5705 | 0.6273 | 0.523 | 7.1 | no | prospectiva |
| 8 | 105 | 1 | 0.3004 | 0.6537 | 0.6129 | 0.541 | — | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 735 | 7 | 0.2511 | 0.2942 | 0.6186 | 0.147 | 1.68 | no | prospectiva |
| 1 | 630 | 6 | 0.2483 | 0.3477 | 0.6403 | 0.286 | 3.46 | no | prospectiva |
| 2 | 525 | 5 | 0.2618 | 0.376 | 0.6484 | 0.304 | 2.78 | no | prospectiva |
| 3 | 420 | 4 | 0.2916 | 0.4077 | 0.6331 | 0.285 | 2.49 | no | prospectiva |
| 4 | 420 | 4 | 0.2936 | 0.3978 | 0.6221 | 0.262 | 4.05 | no | prospectiva |
| 5 | 420 | 4 | 0.3098 | 0.3948 | 0.6112 | 0.215 | 3.47 | no | prospectiva |
| 6 | 315 | 3 | 0.3137 | 0.435 | 0.6093 | 0.279 | 5.05 | no | prospectiva |
| 7 | 210 | 2 | 0.2722 | 0.4387 | 0.6273 | 0.38 | 36.42 | no | prospectiva |
| 8 | 105 | 1 | 0.3006 | 0.4457 | 0.6129 | 0.326 | — | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 735 | 7 | 0.0367 | 0.0449 | 0.049 | 0.182 | 0.83 | no | prospectiva |
| 1 | 630 | 6 | 0.0365 | 0.0603 | 0.0619 | 0.395 | 1.72 | no | prospectiva |
| 2 | 525 | 5 | 0.0343 | 0.0686 | 0.0743 | 0.5 | 2.21 | no | prospectiva |
| 3 | 420 | 4 | 0.0286 | 0.0762 | 0.0667 | 0.625 | 4.08 | no | prospectiva |
| 4 | 420 | 4 | 0.0452 | 0.0643 | 0.0548 | 0.296 | 1.02 | no | prospectiva |
| 5 | 420 | 4 | 0.0476 | 0.0619 | 0.0429 | 0.231 | 0.63 | no | prospectiva |
| 6 | 315 | 3 | 0.0571 | 0.0476 | 0.0349 | -0.2 | -0.58 | no | prospectiva |
| 7 | 210 | 2 | 0.0762 | 0.0619 | 0.0381 | -0.231 | -1 | no | prospectiva |
| 8 | 105 | 1 | 0.1143 | 0.0952 | 0.0381 | -0.2 | — | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (ES) — retrospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1159 | 19 | 0.168 | 0.1612 | 0.2861 | -0.043 | -1.3 | no | retrospectiva |
| 1 | 1098 | 18 | 0.2113 | 0.2083 | 0.2968 | -0.014 | -0.34 | no | retrospectiva |
| 2 | 1037 | 17 | 0.2497 | 0.2426 | 0.3102 | -0.029 | -0.58 | no | retrospectiva |
| 3 | 976 | 16 | 0.2811 | 0.2642 | 0.3245 | -0.064 | -1.17 | no | retrospectiva |
| 4 | 915 | 15 | 0.3054 | 0.292 | 0.3368 | -0.046 | -0.86 | no | retrospectiva |
| 5 | 854 | 14 | 0.3264 | 0.3093 | 0.3484 | -0.055 | -0.92 | no | retrospectiva |
| 6 | 793 | 13 | 0.3449 | 0.3366 | 0.3602 | -0.025 | -0.46 | no | retrospectiva |
| 7 | 732 | 12 | 0.3651 | 0.3612 | 0.3738 | -0.011 | -0.21 | no | retrospectiva |

### Distancia al frente térmico más cercano (km) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 840 | 8 | 0 | 0 | 5.3935 | — | 0 | no | prospectiva |
| 1 | 630 | 6 | 1.6103 | 4.0324 | 5.2678 | 0.601 | 3.37 | no | prospectiva |
| 2 | 420 | 4 | 2.58 | 5.4674 | 5.9312 | 0.528 | 4.77 | no | prospectiva |
| 3 | 315 | 3 | 2.4984 | 5.8467 | — | 0.573 | 2.75 | no | prospectiva |
| 4 | 210 | 2 | 1.591 | 6.6871 | — | 0.762 | 7.66 | no | prospectiva |
| 5 | 315 | 3 | 1.4911 | 7.0743 | — | 0.789 | 8.02 | no | prospectiva |
| 6 | 420 | 4 | 2.705 | 6.4345 | — | 0.58 | 3.34 | no | prospectiva |
| 7 | 315 | 3 | 2.8051 | 6.3854 | — | 0.561 | 8.21 | no | prospectiva |
| 8 | 210 | 2 | 4.3681 | 6.4657 | — | 0.324 | 2.47 | no | prospectiva |
| 9 | 105 | 1 | 6.221 | 7.6238 | — | 0.184 | — | no | prospectiva |

### Claridad del agua en la cámara (clases; error en clases) (ES) — retrospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1395 | 38 | 0.648 | 0.6416 | 0.6925 | -0.01 | -0.27 | no | retrospectiva |
| 1 | 1357 | 37 | 0.6728 | 0.6735 | 0.6898 | 0.001 | 0.07 | no | retrospectiva |
| 2 | 1319 | 36 | 0.6892 | 0.6975 | 0.6899 | 0.012 | 0.35 | no | retrospectiva |
| 3 | 1283 | 35 | 0.6976 | 0.675 | 0.6906 | -0.033 | -0.64 | no | retrospectiva |

<!-- /evaluacion:es -->

<!-- evaluacion:nz -->
## Nueva Zelanda — evaluación del 2026-12-18

### Temperatura del agua (°C) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 603 | 9 | 0.0914 | 0.201 | 0.7374 | 0.545 | 5.68 | no | prospectiva |
| 1 | 536 | 8 | 0.0996 | 0.2711 | 0.7516 | 0.633 | 8.41 | no | prospectiva |
| 2 | 469 | 7 | 0.1209 | 0.3308 | 0.7614 | 0.635 | 10.57 | no | prospectiva |
| 3 | 402 | 6 | 0.1366 | 0.3726 | 0.7611 | 0.633 | 8.59 | no | prospectiva |
| 4 | 335 | 5 | 0.1372 | 0.381 | 0.7448 | 0.64 | 4.14 | no | prospectiva |
| 5 | 268 | 4 | 0.153 | 0.386 | 0.7307 | 0.604 | 3.59 | no | prospectiva |
| 6 | 201 | 3 | 0.1974 | 0.4067 | 0.729 | 0.515 | 3.59 | no | prospectiva |
| 7 | 134 | 2 | 0.2086 | 0.4003 | 0.7218 | 0.479 | 3.75 | no | prospectiva |
| 8 | 67 | 1 | 0.2364 | 0.516 | 0.7023 | 0.542 | — | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 594 | 9 | 0.092 | 0.198 | 0.7374 | 0.535 | 5.16 | no | prospectiva |
| 1 | 528 | 8 | 0.1004 | 0.2662 | 0.7517 | 0.623 | 7.04 | no | prospectiva |
| 2 | 462 | 7 | 0.1218 | 0.315 | 0.7614 | 0.613 | 5.26 | no | prospectiva |
| 3 | 396 | 6 | 0.1379 | 0.3406 | 0.761 | 0.595 | 4.09 | no | prospectiva |
| 4 | 330 | 5 | 0.1385 | 0.3337 | 0.7448 | 0.585 | 3.91 | no | prospectiva |
| 5 | 264 | 4 | 0.1542 | 0.3353 | 0.7307 | 0.54 | 6.18 | no | prospectiva |
| 6 | 198 | 3 | 0.1984 | 0.3712 | 0.729 | 0.465 | 8.55 | no | prospectiva |
| 7 | 132 | 2 | 0.2108 | 0.3635 | 0.7218 | 0.42 | 26.53 | no | prospectiva |
| 8 | 66 | 1 | 0.2371 | 0.3748 | 0.7023 | 0.367 | — | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 594 | 9 | 0.0118 | 0.0185 | 0.0387 | 0.364 | 1.51 | no | prospectiva |
| 1 | 528 | 8 | 0.0095 | 0.0227 | 0.0417 | 0.583 | 1.82 | no | prospectiva |
| 2 | 462 | 7 | 0.0108 | 0.0303 | 0.0455 | 0.643 | 3.58 | no | prospectiva |
| 3 | 396 | 6 | 0.0152 | 0.0354 | 0.0505 | 0.571 | 6.32 | no | prospectiva |
| 4 | 330 | 5 | 0.0182 | 0.0424 | 0.0545 | 0.571 | 3.14 | no | prospectiva |
| 5 | 264 | 4 | 0.0114 | 0.0492 | 0.0568 | 0.769 | 8.66 | no | prospectiva |
| 6 | 198 | 3 | 0.0152 | 0.0556 | 0.0606 | 0.727 | 3.02 | no | prospectiva |
| 7 | 132 | 2 | 0.0076 | 0.0606 | 0.0606 | 0.875 | 7 | no | prospectiva |
| 8 | 66 | 1 | 0.0152 | 0.0606 | 0.0455 | 0.75 | — | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (NZ) — retrospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1273 | 19 | 0.1187 | 0.1256 | 0.144 | 0.055 | 2.49 | sí | retrospectiva |
| 1 | 1206 | 18 | 0.1363 | 0.1546 | 0.1493 | 0.119 | 3.54 | sí | retrospectiva |
| 2 | 1139 | 17 | 0.1441 | 0.1684 | 0.1536 | 0.145 | 5.39 | sí | retrospectiva |
| 3 | 1072 | 16 | 0.1509 | 0.1725 | 0.1567 | 0.126 | 4.22 | sí | retrospectiva |
| 4 | 1005 | 15 | 0.1538 | 0.1712 | 0.1583 | 0.102 | 3.68 | sí | retrospectiva |
| 5 | 938 | 14 | 0.1582 | 0.1799 | 0.1611 | 0.12 | 4.85 | sí | retrospectiva |
| 6 | 871 | 13 | 0.1608 | 0.1859 | 0.1623 | 0.135 | 6.65 | sí | retrospectiva |
| 7 | 804 | 12 | 0.1633 | 0.1901 | 0.1641 | 0.141 | 4.02 | sí | retrospectiva |

### Distancia al frente térmico más cercano (km) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 680 | 10 | 0 | 0 | 4.991 | — | 0 | no | prospectiva |
| 1 | 612 | 9 | 1.0556 | 4.7234 | 5.2673 | 0.777 | 6.84 | no | prospectiva |
| 2 | 544 | 8 | 1.7142 | 6.38 | 5.3912 | 0.731 | 9.51 | no | prospectiva |
| 3 | 476 | 7 | 2.9363 | 6.605 | 5.6357 | 0.555 | 3.66 | no | prospectiva |
| 4 | 408 | 6 | 2.75 | 6.5728 | 5.8435 | 0.582 | 3.04 | no | prospectiva |
| 5 | 340 | 5 | 2.2824 | 5.7018 | — | 0.6 | 3.35 | no | prospectiva |
| 6 | 272 | 4 | 3.4901 | 5.3717 | — | 0.35 | 3.61 | no | prospectiva |
| 7 | 204 | 3 | 3.2289 | 7.1127 | — | 0.546 | 1.75 | no | prospectiva |
| 8 | 136 | 2 | 4.0118 | 7.8449 | — | 0.489 | 3.4 | no | prospectiva |
| 9 | 68 | 1 | 2.6088 | 5.0868 | — | 0.487 | — | no | prospectiva |

<!-- /evaluacion:nz -->
