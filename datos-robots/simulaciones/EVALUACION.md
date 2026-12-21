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
## España y Portugal — evaluación del 2026-12-21

### Temperatura del agua (°C) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1050 | 10 | 0.1779 | 0.273 | 0.675 | 0.348 | 3.3 | sí | prospectiva |
| 1 | 945 | 9 | 0.2001 | 0.3565 | 0.6956 | 0.439 | 4.13 | no | prospectiva |
| 2 | 840 | 8 | 0.2265 | 0.4235 | 0.7076 | 0.465 | 4.61 | no | prospectiva |
| 3 | 735 | 7 | 0.2553 | 0.4859 | 0.7074 | 0.475 | 4.61 | no | prospectiva |
| 4 | 630 | 6 | 0.2587 | 0.5118 | 0.699 | 0.495 | 3.76 | no | prospectiva |
| 5 | 525 | 5 | 0.2835 | 0.5101 | 0.654 | 0.444 | 3.26 | no | prospectiva |
| 6 | 420 | 4 | 0.3115 | 0.5095 | 0.6354 | 0.389 | 5.69 | no | prospectiva |
| 7 | 420 | 4 | 0.3225 | 0.5547 | 0.7122 | 0.419 | 5.54 | no | prospectiva |
| 8 | 420 | 4 | 0.3307 | 0.6262 | 0.758 | 0.472 | 9.81 | no | prospectiva |
| 9 | 210 | 2 | 0.339 | 0.6909 | 0.8529 | 0.509 | 26.3 | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1050 | 10 | 0.1779 | 0.2675 | 0.675 | 0.335 | 3 | sí | prospectiva |
| 1 | 945 | 9 | 0.2001 | 0.3473 | 0.6957 | 0.424 | 3.59 | no | prospectiva |
| 2 | 840 | 8 | 0.2266 | 0.4049 | 0.7076 | 0.441 | 3.96 | no | prospectiva |
| 3 | 735 | 7 | 0.2553 | 0.4557 | 0.7074 | 0.44 | 3.75 | no | prospectiva |
| 4 | 630 | 6 | 0.2587 | 0.4695 | 0.699 | 0.449 | 3 | no | prospectiva |
| 5 | 525 | 5 | 0.2836 | 0.4389 | 0.654 | 0.354 | 2.13 | no | prospectiva |
| 6 | 420 | 4 | 0.3116 | 0.4226 | 0.6355 | 0.263 | 5.6 | no | prospectiva |
| 7 | 420 | 4 | 0.3226 | 0.4768 | 0.7122 | 0.323 | 21.01 | no | prospectiva |
| 8 | 420 | 4 | 0.3308 | 0.53 | 0.758 | 0.376 | 10.09 | no | prospectiva |
| 9 | 210 | 2 | 0.339 | 0.6405 | 0.8528 | 0.471 | 109.14 | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1050 | 10 | 0.0257 | 0.041 | 0.0419 | 0.372 | 1.92 | sí | prospectiva |
| 1 | 945 | 9 | 0.0328 | 0.0582 | 0.0497 | 0.436 | 2.41 | no | prospectiva |
| 2 | 840 | 8 | 0.0405 | 0.0714 | 0.056 | 0.433 | 2.44 | no | prospectiva |
| 3 | 735 | 7 | 0.0503 | 0.0803 | 0.049 | 0.373 | 2.86 | no | prospectiva |
| 4 | 630 | 6 | 0.0587 | 0.0746 | 0.0476 | 0.213 | 1.33 | no | prospectiva |
| 5 | 525 | 5 | 0.0552 | 0.0705 | 0.0419 | 0.216 | 0.86 | no | prospectiva |
| 6 | 420 | 4 | 0.0619 | 0.0571 | 0.0286 | -0.083 | -0.38 | no | prospectiva |
| 7 | 420 | 4 | 0.0762 | 0.0619 | 0.0286 | -0.231 | -0.77 | no | prospectiva |
| 8 | 420 | 4 | 0.0833 | 0.0619 | 0.0286 | -0.346 | -1.17 | no | prospectiva |
| 9 | 210 | 2 | 0.0762 | 0.0429 | 0.0333 | -0.778 | -7 | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 610 | 10 | 0.1502 | 0.1467 | 0.2752 | -0.024 | -0.62 | no | prospectiva |
| 1 | 1098 | 18 | 0.2032 | 0.2036 | 0.2763 | 0.002 | 0.05 | no | retrospectiva |
| 2 | 1037 | 17 | 0.2373 | 0.242 | 0.2882 | 0.019 | 0.44 | no | retrospectiva |
| 3 | 976 | 16 | 0.2629 | 0.2705 | 0.3 | 0.028 | 0.54 | no | retrospectiva |
| 4 | 915 | 15 | 0.2868 | 0.3001 | 0.3111 | 0.044 | 0.84 | no | retrospectiva |
| 5 | 854 | 14 | 0.2959 | 0.3094 | 0.3137 | 0.044 | 0.71 | no | retrospectiva |
| 6 | 793 | 13 | 0.3083 | 0.3292 | 0.3198 | 0.063 | 1.07 | no | retrospectiva |
| 7 | 732 | 12 | 0.308 | 0.3316 | 0.3198 | 0.071 | 1.26 | no | retrospectiva |

### Distancia al frente térmico más cercano (km) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1155 | 11 | 0 | 0 | 7.0568 | — | 0 | no | prospectiva |
| 1 | 945 | 9 | 1.1495 | 4.3449 | 7.6633 | 0.735 | 5.17 | no | prospectiva |
| 2 | 735 | 7 | 2.468 | 6.057 | 8.7247 | 0.593 | 5.9 | no | prospectiva |
| 3 | 630 | 6 | 3.007 | 7.2298 | 9.8836 | 0.584 | 5.7 | no | prospectiva |
| 4 | 525 | 5 | 2.84 | 8.7876 | 10.6039 | 0.677 | 9.33 | no | prospectiva |
| 5 | 525 | 5 | 2.3013 | 9.081 | 10.9147 | 0.747 | 8.1 | no | prospectiva |
| 6 | 525 | 5 | 2.7918 | 7.8025 | — | 0.642 | 3.24 | no | prospectiva |
| 7 | 420 | 4 | 3.2793 | 7.1693 | — | 0.543 | 8.9 | no | prospectiva |
| 8 | 420 | 4 | 4.9326 | 7.8267 | — | 0.37 | 4.28 | no | prospectiva |
| 9 | 420 | 4 | 4.9293 | 8.9145 | — | 0.447 | 3.29 | no | prospectiva |

### Claridad del agua en la cámara (clases; error en clases) (ES) — retrospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1930 | 52 | 0.644 | 0.6409 | 0.6839 | -0.005 | -0.17 | no | retrospectiva |
| 1 | 1890 | 51 | 0.6751 | 0.6884 | 0.6815 | 0.019 | 0.52 | no | retrospectiva |
| 2 | 1850 | 50 | 0.6827 | 0.7049 | 0.6822 | 0.031 | 0.94 | no | retrospectiva |
| 3 | 1813 | 49 | 0.6839 | 0.6851 | 0.6823 | 0.002 | 0.14 | no | retrospectiva |

<!-- /evaluacion:es -->

<!-- evaluacion:nz -->
## Nueva Zelanda — evaluación del 2026-12-20

### Temperatura del agua (°C) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 737 | 11 | 0.0811 | 0.1995 | 0.7462 | 0.594 | 6.61 | sí | prospectiva |
| 1 | 670 | 10 | 0.0992 | 0.2919 | 0.7585 | 0.66 | 7.61 | sí | prospectiva |
| 2 | 603 | 9 | 0.1208 | 0.3691 | 0.7669 | 0.673 | 8.39 | no | prospectiva |
| 3 | 536 | 8 | 0.1414 | 0.4123 | 0.7673 | 0.657 | 8.82 | no | prospectiva |
| 4 | 469 | 7 | 0.1626 | 0.4455 | 0.7566 | 0.635 | 5.49 | no | prospectiva |
| 5 | 402 | 6 | 0.181 | 0.4917 | 0.7492 | 0.632 | 4.47 | no | prospectiva |
| 6 | 335 | 5 | 0.2286 | 0.5323 | 0.7518 | 0.571 | 4.56 | no | prospectiva |
| 7 | 268 | 4 | 0.2179 | 0.5505 | 0.7539 | 0.604 | 3.95 | no | prospectiva |
| 8 | 201 | 3 | 0.247 | 0.5951 | 0.7581 | 0.585 | 4.86 | no | prospectiva |
| 9 | 67 | 1 | 0.4907 | 0.5766 | 0.7915 | 0.149 | — | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 726 | 11 | 0.0816 | 0.1959 | 0.7462 | 0.583 | 6.21 | sí | prospectiva |
| 1 | 660 | 10 | 0.0998 | 0.2803 | 0.7585 | 0.644 | 7.33 | sí | prospectiva |
| 2 | 594 | 9 | 0.1215 | 0.3419 | 0.7669 | 0.645 | 6.61 | no | prospectiva |
| 3 | 528 | 8 | 0.1423 | 0.364 | 0.7673 | 0.609 | 5.71 | no | prospectiva |
| 4 | 462 | 7 | 0.1637 | 0.3696 | 0.7566 | 0.557 | 5.44 | no | prospectiva |
| 5 | 396 | 6 | 0.1821 | 0.3913 | 0.7492 | 0.535 | 6.03 | no | prospectiva |
| 6 | 330 | 5 | 0.229 | 0.4188 | 0.7518 | 0.453 | 11.57 | no | prospectiva |
| 7 | 264 | 4 | 0.2189 | 0.4084 | 0.7539 | 0.464 | 8.81 | no | prospectiva |
| 8 | 198 | 3 | 0.2475 | 0.4009 | 0.7581 | 0.383 | 3.41 | no | prospectiva |
| 9 | 66 | 1 | 0.4974 | 0.4036 | 0.7914 | -0.232 | — | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 726 | 11 | 0.011 | 0.0179 | 0.0344 | 0.385 | 1.84 | sí | prospectiva |
| 1 | 660 | 10 | 0.0106 | 0.0288 | 0.0364 | 0.632 | 2.71 | sí | prospectiva |
| 2 | 594 | 9 | 0.0135 | 0.0387 | 0.0387 | 0.652 | 4.08 | no | prospectiva |
| 3 | 528 | 8 | 0.0133 | 0.0417 | 0.0417 | 0.682 | 4.71 | no | prospectiva |
| 4 | 462 | 7 | 0.013 | 0.0455 | 0.0433 | 0.714 | 4.21 | no | prospectiva |
| 5 | 396 | 6 | 0.0101 | 0.048 | 0.0429 | 0.789 | 11.18 | no | prospectiva |
| 6 | 330 | 5 | 0.0152 | 0.0485 | 0.0424 | 0.688 | 2.99 | no | prospectiva |
| 7 | 264 | 4 | 0.0189 | 0.0455 | 0.0379 | 0.583 | 1.33 | no | prospectiva |
| 8 | 198 | 3 | 0.0404 | 0.0404 | 0.0253 | 0 | 0 | no | prospectiva |
| 9 | 66 | 1 | 0.0455 | 0.0303 | 0.0152 | -0.5 | — | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 737 | 11 | 0.1335 | 0.1562 | 0.1448 | 0.145 | 3.49 | sí | prospectiva |
| 1 | 670 | 10 | 0.1348 | 0.159 | 0.1479 | 0.152 | 3.94 | sí | prospectiva |
| 2 | 1139 | 17 | 0.1421 | 0.164 | 0.1536 | 0.134 | 5.07 | sí | retrospectiva |
| 3 | 1072 | 16 | 0.1481 | 0.1721 | 0.1567 | 0.14 | 4.96 | sí | retrospectiva |
| 4 | 1005 | 15 | 0.1517 | 0.1764 | 0.1584 | 0.14 | 3.4 | sí | retrospectiva |
| 5 | 938 | 14 | 0.1557 | 0.1798 | 0.161 | 0.134 | 5.06 | sí | retrospectiva |
| 6 | 871 | 13 | 0.1598 | 0.1817 | 0.1639 | 0.121 | 7.23 | sí | retrospectiva |
| 7 | 804 | 12 | 0.1632 | 0.1875 | 0.1658 | 0.129 | 4.69 | sí | retrospectiva |

### Distancia al frente térmico más cercano (km) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 816 | 12 | 0 | 0 | 4.9563 | — | 0 | no | prospectiva |
| 1 | 748 | 11 | 1.2055 | 4.7099 | 5.1693 | 0.744 | 5.92 | sí | prospectiva |
| 2 | 680 | 10 | 1.9291 | 6.411 | 5.187 | 0.699 | 9.4 | sí | prospectiva |
| 3 | 612 | 9 | 2.8926 | 6.2137 | 5.3146 | 0.534 | 4.15 | no | prospectiva |
| 4 | 544 | 8 | 3.0778 | 5.7298 | 5.5043 | 0.463 | 2.17 | no | prospectiva |
| 5 | 476 | 7 | 2.7584 | 5.5147 | 5.4945 | 0.5 | 2.5 | no | prospectiva |
| 6 | 408 | 6 | 3.4059 | 5.6243 | 6.4032 | 0.394 | 2.75 | no | prospectiva |
| 7 | 340 | 5 | 3.7338 | 6.5 | — | 0.426 | 1.93 | no | prospectiva |
| 8 | 272 | 4 | 3.2812 | 7.3676 | — | 0.555 | 7.57 | no | prospectiva |
| 9 | 204 | 3 | 4.7029 | 5.5853 | — | 0.158 | 1.1 | no | prospectiva |

<!-- /evaluacion:nz -->
