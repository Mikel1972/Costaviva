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
## España y Portugal — evaluación del 2026-12-26

### Temperatura del agua (°C) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1575 | 15 | 0.1813 | 0.2812 | 0.6341 | 0.355 | 5.86 | sí | prospectiva |
| 1 | 1470 | 14 | 0.2038 | 0.3906 | 0.6445 | 0.478 | 8.29 | sí | prospectiva |
| 2 | 1365 | 13 | 0.2276 | 0.4797 | 0.643 | 0.525 | 8.09 | sí | prospectiva |
| 3 | 1260 | 12 | 0.2396 | 0.5567 | 0.6318 | 0.57 | 7.17 | sí | prospectiva |
| 4 | 1155 | 11 | 0.2498 | 0.6089 | 0.6205 | 0.59 | 6.29 | sí | prospectiva |
| 5 | 1050 | 10 | 0.2724 | 0.6448 | 0.6001 | 0.577 | 5.6 | sí | prospectiva |
| 6 | 945 | 9 | 0.2901 | 0.6846 | 0.5986 | 0.576 | 6.17 | no | prospectiva |
| 7 | 840 | 8 | 0.3143 | 0.7185 | 0.6265 | 0.562 | 5.64 | no | prospectiva |
| 8 | 735 | 7 | 0.3419 | 0.7678 | 0.6386 | 0.555 | 6.22 | no | prospectiva |
| 9 | 420 | 4 | 0.3317 | 0.7736 | 0.6803 | 0.571 | 7.93 | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1575 | 15 | 0.1812 | 0.2685 | 0.6341 | 0.325 | 5.21 | sí | prospectiva |
| 1 | 1470 | 14 | 0.2038 | 0.361 | 0.6445 | 0.436 | 8.05 | sí | prospectiva |
| 2 | 1365 | 13 | 0.2276 | 0.4277 | 0.643 | 0.468 | 8.23 | sí | prospectiva |
| 3 | 1260 | 12 | 0.2396 | 0.4818 | 0.6318 | 0.503 | 7.02 | sí | prospectiva |
| 4 | 1155 | 11 | 0.2498 | 0.5145 | 0.6205 | 0.515 | 6.43 | sí | prospectiva |
| 5 | 1050 | 10 | 0.2725 | 0.5269 | 0.6001 | 0.483 | 5.2 | sí | prospectiva |
| 6 | 945 | 9 | 0.2901 | 0.5461 | 0.5986 | 0.469 | 5.67 | no | prospectiva |
| 7 | 840 | 8 | 0.3143 | 0.5792 | 0.6265 | 0.457 | 6 | no | prospectiva |
| 8 | 735 | 7 | 0.3419 | 0.6052 | 0.6386 | 0.435 | 7.36 | no | prospectiva |
| 9 | 420 | 4 | 0.3317 | 0.6009 | 0.6802 | 0.448 | 14.32 | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1575 | 15 | 0.026 | 0.0387 | 0.0419 | 0.328 | 2.47 | sí | prospectiva |
| 1 | 1470 | 14 | 0.0327 | 0.0585 | 0.0469 | 0.442 | 3.68 | sí | prospectiva |
| 2 | 1365 | 13 | 0.0403 | 0.0711 | 0.0505 | 0.433 | 3.74 | sí | prospectiva |
| 3 | 1260 | 12 | 0.0397 | 0.0746 | 0.046 | 0.468 | 4.2 | sí | prospectiva |
| 4 | 1155 | 11 | 0.0416 | 0.0684 | 0.045 | 0.392 | 2.66 | sí | prospectiva |
| 5 | 1050 | 10 | 0.041 | 0.0629 | 0.0429 | 0.348 | 2.06 | sí | prospectiva |
| 6 | 945 | 9 | 0.0508 | 0.0614 | 0.036 | 0.172 | 1.21 | no | prospectiva |
| 7 | 840 | 8 | 0.0607 | 0.0702 | 0.0333 | 0.136 | 0.69 | no | prospectiva |
| 8 | 735 | 7 | 0.0626 | 0.068 | 0.0286 | 0.08 | 0.26 | no | prospectiva |
| 9 | 420 | 4 | 0.0548 | 0.0571 | 0.0333 | 0.042 | 0.09 | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 915 | 15 | 0.1478 | 0.1452 | 0.2667 | -0.018 | -0.62 | no | prospectiva |
| 1 | 854 | 14 | 0.2082 | 0.2147 | 0.2725 | 0.03 | 1.02 | no | prospectiva |
| 2 | 793 | 13 | 0.231 | 0.2457 | 0.2739 | 0.06 | 1.6 | no | prospectiva |
| 3 | 732 | 12 | 0.2588 | 0.291 | 0.2776 | 0.111 | 2.31 | sí | prospectiva |
| 4 | 671 | 11 | 0.2669 | 0.3174 | 0.2661 | 0.159 | 3.9 | no | prospectiva |
| 5 | 610 | 10 | 0.2725 | 0.3286 | 0.2656 | 0.171 | 3.49 | no | prospectiva |
| 6 | 793 | 13 | 0.2804 | 0.3246 | 0.2677 | 0.136 | 2.48 | no | retrospectiva |
| 7 | 732 | 12 | 0.2782 | 0.3244 | 0.266 | 0.142 | 2.11 | no | retrospectiva |

### Distancia al frente térmico más cercano (km) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1680 | 16 | 0 | 0 | 7.2674 | — | 0 | no | prospectiva |
| 1 | 1470 | 14 | 1.1114 | 4.3127 | 7.789 | 0.742 | 7.1 | sí | prospectiva |
| 2 | 1260 | 12 | 2.1896 | 6.5427 | 8.4206 | 0.665 | 9.03 | sí | prospectiva |
| 3 | 1155 | 11 | 3.0492 | 7.4671 | 9.0019 | 0.592 | 8.57 | sí | prospectiva |
| 4 | 1050 | 10 | 3.1524 | 8.853 | 9.2489 | 0.644 | 11.94 | sí | prospectiva |
| 5 | 1050 | 10 | 3.0869 | 9.3051 | 9.2264 | 0.668 | 10.28 | sí | prospectiva |
| 6 | 1050 | 10 | 3.8303 | 8.8144 | 8.9911 | 0.565 | 5.67 | sí | prospectiva |
| 7 | 945 | 9 | 4.3689 | 8.7504 | 8.7778 | 0.501 | 5.21 | no | prospectiva |
| 8 | 840 | 8 | 6.0631 | 9.1142 | 8.765 | 0.335 | 6.98 | no | prospectiva |
| 9 | 525 | 5 | 5.5566 | 9.4827 | 8.5524 | 0.414 | 4.17 | no | prospectiva |

### Claridad del agua en la cámara (clases; error en clases) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1930 | 52 | 0.644 | 0.6409 | 0.6839 | -0.005 | -0.17 | no | retrospectiva |
| 1 | 544 | 14 | 0.6838 | 0.6985 | 0.6654 | 0.021 | 0.34 | no | prospectiva |
| 2 | 504 | 13 | 0.7103 | 0.7679 | 0.6806 | 0.075 | 1.04 | no | prospectiva |
| 3 | 1813 | 49 | 0.6839 | 0.6851 | 0.6823 | 0.002 | 0.14 | no | retrospectiva |

<!-- /evaluacion:es -->

<!-- evaluacion:nz -->
## Nueva Zelanda — evaluación del 2026-12-25

### Temperatura del agua (°C) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1005 | 15 | 0.1175 | 0.2401 | 0.7625 | 0.511 | 6.93 | sí | prospectiva |
| 1 | 938 | 14 | 0.1405 | 0.3775 | 0.7767 | 0.628 | 7.87 | sí | prospectiva |
| 2 | 871 | 13 | 0.1565 | 0.4458 | 0.7961 | 0.649 | 7.81 | sí | prospectiva |
| 3 | 804 | 12 | 0.1867 | 0.4639 | 0.8071 | 0.598 | 9.23 | sí | prospectiva |
| 4 | 804 | 12 | 0.2373 | 0.4537 | 0.7941 | 0.477 | 5.15 | sí | prospectiva |
| 5 | 737 | 11 | 0.2555 | 0.4655 | 0.7935 | 0.451 | 4.05 | sí | prospectiva |
| 6 | 670 | 10 | 0.2565 | 0.4909 | 0.7994 | 0.477 | 5.35 | sí | prospectiva |
| 7 | 603 | 9 | 0.2723 | 0.4986 | 0.8062 | 0.454 | 4.88 | no | prospectiva |
| 8 | 536 | 8 | 0.2997 | 0.5055 | 0.8155 | 0.407 | 3.45 | no | prospectiva |
| 9 | 402 | 6 | 0.3772 | 0.4929 | 0.8396 | 0.235 | 2.68 | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 990 | 15 | 0.1185 | 0.2363 | 0.7626 | 0.498 | 6.47 | sí | prospectiva |
| 1 | 924 | 14 | 0.1415 | 0.3718 | 0.7767 | 0.619 | 6.99 | sí | prospectiva |
| 2 | 858 | 13 | 0.1571 | 0.4421 | 0.7961 | 0.645 | 6.63 | sí | prospectiva |
| 3 | 792 | 12 | 0.1872 | 0.4592 | 0.8071 | 0.592 | 6.29 | sí | prospectiva |
| 4 | 792 | 12 | 0.2385 | 0.4402 | 0.7941 | 0.458 | 5.3 | sí | prospectiva |
| 5 | 726 | 11 | 0.2571 | 0.4412 | 0.7935 | 0.417 | 5.05 | sí | prospectiva |
| 6 | 660 | 10 | 0.2574 | 0.4496 | 0.7994 | 0.427 | 6.35 | sí | prospectiva |
| 7 | 594 | 9 | 0.2736 | 0.4374 | 0.8062 | 0.374 | 5.1 | no | prospectiva |
| 8 | 528 | 8 | 0.3013 | 0.4179 | 0.8156 | 0.279 | 3.6 | no | prospectiva |
| 9 | 396 | 6 | 0.3808 | 0.4251 | 0.8396 | 0.104 | 0.56 | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 990 | 15 | 0.0131 | 0.0192 | 0.0323 | 0.316 | 1.87 | sí | prospectiva |
| 1 | 924 | 14 | 0.0184 | 0.026 | 0.0325 | 0.292 | 1 | no | prospectiva |
| 2 | 858 | 13 | 0.0163 | 0.0338 | 0.0338 | 0.517 | 2.35 | sí | prospectiva |
| 3 | 792 | 12 | 0.0126 | 0.0429 | 0.0366 | 0.706 | 5.42 | sí | prospectiva |
| 4 | 792 | 12 | 0.0341 | 0.048 | 0.0366 | 0.289 | 0.98 | no | prospectiva |
| 5 | 726 | 11 | 0.0317 | 0.0496 | 0.0358 | 0.361 | 1.14 | no | prospectiva |
| 6 | 660 | 10 | 0.0288 | 0.0515 | 0.0348 | 0.441 | 1.93 | sí | prospectiva |
| 7 | 594 | 9 | 0.0354 | 0.0522 | 0.032 | 0.323 | 1.55 | no | prospectiva |
| 8 | 528 | 8 | 0.0436 | 0.0473 | 0.0284 | 0.08 | 0.33 | no | prospectiva |
| 9 | 396 | 6 | 0.0657 | 0.0581 | 0.0328 | -0.13 | -0.38 | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1005 | 15 | 0.1366 | 0.155 | 0.1534 | 0.119 | 3.45 | sí | prospectiva |
| 1 | 938 | 14 | 0.1486 | 0.1716 | 0.1572 | 0.134 | 4.8 | sí | prospectiva |
| 2 | 871 | 13 | 0.1553 | 0.1827 | 0.1592 | 0.15 | 4.48 | sí | prospectiva |
| 3 | 804 | 12 | 0.1542 | 0.1862 | 0.1562 | 0.172 | 3.34 | sí | prospectiva |
| 4 | 804 | 12 | 0.1636 | 0.1977 | 0.166 | 0.172 | 3.68 | sí | prospectiva |
| 5 | 737 | 11 | 0.1619 | 0.1897 | 0.1654 | 0.147 | 2.81 | sí | prospectiva |
| 6 | 670 | 10 | 0.1621 | 0.1837 | 0.1644 | 0.117 | 2.17 | sí | prospectiva |
| 7 | 804 | 12 | 0.1726 | 0.1915 | 0.173 | 0.099 | 2.02 | sí | retrospectiva |

### Distancia al frente térmico más cercano (km) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1088 | 16 | 0 | 0 | 5.7135 | — | 0 | no | prospectiva |
| 1 | 952 | 14 | 1.1586 | 5.0382 | 5.6456 | 0.77 | 7.14 | sí | prospectiva |
| 2 | 884 | 13 | 2.0337 | 6.5966 | 6.0591 | 0.692 | 9.45 | sí | prospectiva |
| 3 | 816 | 12 | 2.643 | 6.8424 | 6.1214 | 0.614 | 4.94 | sí | prospectiva |
| 4 | 748 | 11 | 3.3786 | 6.6033 | 6.596 | 0.488 | 3.27 | sí | prospectiva |
| 5 | 748 | 11 | 3.4261 | 6.3336 | 6.6823 | 0.459 | 3.86 | sí | prospectiva |
| 6 | 680 | 10 | 3.5669 | 5.6019 | 7.3111 | 0.363 | 3.17 | sí | prospectiva |
| 7 | 612 | 9 | 3.5338 | 6.8781 | 7.6319 | 0.486 | 3.11 | no | prospectiva |
| 8 | 544 | 8 | 3.6914 | 8.3708 | 7.4587 | 0.559 | 8.43 | no | prospectiva |
| 9 | 476 | 7 | 4.6668 | 7.0555 | 6.6307 | 0.339 | 2.85 | no | prospectiva |

<!-- /evaluacion:nz -->
