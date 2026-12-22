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
## España y Portugal — evaluación del 2026-12-22

### Temperatura del agua (°C) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1155 | 11 | 0.1621 | 0.268 | 0.677 | 0.395 | 3.75 | sí | prospectiva |
| 1 | 1050 | 10 | 0.1824 | 0.3572 | 0.6958 | 0.489 | 4.54 | sí | prospectiva |
| 2 | 945 | 9 | 0.2049 | 0.4207 | 0.7065 | 0.513 | 5.12 | no | prospectiva |
| 3 | 840 | 8 | 0.2288 | 0.4884 | 0.7061 | 0.532 | 4.98 | no | prospectiva |
| 4 | 735 | 7 | 0.2443 | 0.5313 | 0.6988 | 0.54 | 4.33 | no | prospectiva |
| 5 | 630 | 6 | 0.2627 | 0.5467 | 0.6612 | 0.52 | 3.51 | no | prospectiva |
| 6 | 525 | 5 | 0.2862 | 0.556 | 0.6478 | 0.485 | 3.52 | no | prospectiva |
| 7 | 420 | 4 | 0.3225 | 0.5547 | 0.7122 | 0.419 | 5.54 | no | prospectiva |
| 8 | 420 | 4 | 0.3307 | 0.6262 | 0.758 | 0.472 | 9.81 | no | prospectiva |
| 9 | 315 | 3 | 0.3096 | 0.713 | 0.8011 | 0.566 | 7.74 | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1155 | 11 | 0.1622 | 0.2597 | 0.677 | 0.376 | 3.47 | sí | prospectiva |
| 1 | 1050 | 10 | 0.1824 | 0.3422 | 0.6958 | 0.467 | 4.12 | sí | prospectiva |
| 2 | 945 | 9 | 0.2049 | 0.397 | 0.7065 | 0.484 | 4.57 | no | prospectiva |
| 3 | 840 | 8 | 0.2288 | 0.4535 | 0.7062 | 0.496 | 4.3 | no | prospectiva |
| 4 | 735 | 7 | 0.2443 | 0.4794 | 0.6988 | 0.49 | 3.66 | no | prospectiva |
| 5 | 630 | 6 | 0.2627 | 0.4722 | 0.6612 | 0.444 | 2.6 | no | prospectiva |
| 6 | 525 | 5 | 0.2863 | 0.4615 | 0.6479 | 0.38 | 2.65 | no | prospectiva |
| 7 | 420 | 4 | 0.3226 | 0.4768 | 0.7122 | 0.323 | 21.01 | no | prospectiva |
| 8 | 420 | 4 | 0.3308 | 0.53 | 0.758 | 0.376 | 10.09 | no | prospectiva |
| 9 | 315 | 3 | 0.3096 | 0.5982 | 0.801 | 0.482 | 22.27 | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1155 | 11 | 0.0234 | 0.0398 | 0.0424 | 0.413 | 2.26 | sí | prospectiva |
| 1 | 1050 | 10 | 0.0295 | 0.0581 | 0.0495 | 0.492 | 2.87 | sí | prospectiva |
| 2 | 945 | 9 | 0.036 | 0.0698 | 0.055 | 0.485 | 2.93 | no | prospectiva |
| 3 | 840 | 8 | 0.044 | 0.081 | 0.0488 | 0.456 | 3.22 | no | prospectiva |
| 4 | 735 | 7 | 0.0558 | 0.0735 | 0.0476 | 0.241 | 1.72 | no | prospectiva |
| 5 | 630 | 6 | 0.0524 | 0.0698 | 0.0429 | 0.25 | 1.19 | no | prospectiva |
| 6 | 525 | 5 | 0.061 | 0.061 | 0.0324 | 0 | 0 | no | prospectiva |
| 7 | 420 | 4 | 0.0762 | 0.0619 | 0.0286 | -0.231 | -0.77 | no | prospectiva |
| 8 | 420 | 4 | 0.0833 | 0.0619 | 0.0286 | -0.346 | -1.17 | no | prospectiva |
| 9 | 315 | 3 | 0.0667 | 0.0508 | 0.0381 | -0.313 | -0.9 | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 671 | 11 | 0.1408 | 0.1365 | 0.2679 | -0.032 | -0.84 | no | prospectiva |
| 1 | 610 | 10 | 0.1993 | 0.202 | 0.2747 | 0.014 | 0.33 | no | prospectiva |
| 2 | 1037 | 17 | 0.2397 | 0.2478 | 0.282 | 0.033 | 0.83 | no | retrospectiva |
| 3 | 976 | 16 | 0.2612 | 0.2715 | 0.2918 | 0.038 | 0.77 | no | retrospectiva |
| 4 | 915 | 15 | 0.2769 | 0.2961 | 0.2948 | 0.065 | 1.26 | no | retrospectiva |
| 5 | 854 | 14 | 0.2877 | 0.3091 | 0.3003 | 0.069 | 1.15 | no | retrospectiva |
| 6 | 793 | 13 | 0.2958 | 0.3271 | 0.3008 | 0.096 | 1.66 | sí | retrospectiva |
| 7 | 732 | 12 | 0.2971 | 0.3311 | 0.3026 | 0.102 | 1.85 | sí | retrospectiva |

### Distancia al frente térmico más cercano (km) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1260 | 12 | 0 | 0 | 7.2462 | — | 0 | no | prospectiva |
| 1 | 1050 | 10 | 1.063 | 4.1326 | 7.8966 | 0.743 | 5.41 | sí | prospectiva |
| 2 | 840 | 8 | 2.2077 | 6.1245 | 8.8735 | 0.64 | 6.31 | no | prospectiva |
| 3 | 735 | 7 | 2.7233 | 7.0839 | 9.924 | 0.616 | 6.8 | no | prospectiva |
| 4 | 630 | 6 | 2.5089 | 8.8087 | 10.4995 | 0.715 | 10.02 | no | prospectiva |
| 5 | 630 | 6 | 2.3663 | 9.3779 | 10.6342 | 0.748 | 9.72 | no | prospectiva |
| 6 | 630 | 6 | 2.7751 | 8.3865 | 10.3518 | 0.669 | 4.02 | no | prospectiva |
| 7 | 525 | 5 | 3.171 | 8.4232 | — | 0.624 | 3.74 | no | prospectiva |
| 8 | 420 | 4 | 4.9326 | 7.8267 | — | 0.37 | 4.28 | no | prospectiva |
| 9 | 420 | 4 | 4.9293 | 8.9145 | — | 0.447 | 3.29 | no | prospectiva |

### Claridad del agua en la cámara (clases; error en clases) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1930 | 52 | 0.644 | 0.6409 | 0.6839 | -0.005 | -0.17 | no | retrospectiva |
| 1 | 388 | 10 | 0.6624 | 0.6598 | 0.6727 | -0.004 | -0.04 | no | prospectiva |
| 2 | 1850 | 50 | 0.6827 | 0.7049 | 0.6822 | 0.031 | 0.94 | no | retrospectiva |
| 3 | 1813 | 49 | 0.6839 | 0.6851 | 0.6823 | 0.002 | 0.14 | no | retrospectiva |

<!-- /evaluacion:es -->

<!-- evaluacion:nz -->
## Nueva Zelanda — evaluación del 2026-12-22

### Temperatura del agua (°C) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 804 | 12 | 0.0756 | 0.2133 | 0.7559 | 0.646 | 5.44 | sí | prospectiva |
| 1 | 804 | 12 | 0.0886 | 0.336 | 0.7928 | 0.736 | 5.51 | sí | prospectiva |
| 2 | 737 | 11 | 0.1138 | 0.3953 | 0.8028 | 0.712 | 5.93 | sí | prospectiva |
| 3 | 670 | 10 | 0.1419 | 0.4146 | 0.8067 | 0.658 | 8.51 | sí | prospectiva |
| 4 | 603 | 9 | 0.1632 | 0.4195 | 0.8027 | 0.611 | 5.94 | no | prospectiva |
| 5 | 536 | 8 | 0.1835 | 0.4598 | 0.8029 | 0.601 | 4.87 | no | prospectiva |
| 6 | 469 | 7 | 0.2121 | 0.4831 | 0.8126 | 0.561 | 5.35 | no | prospectiva |
| 7 | 402 | 6 | 0.2278 | 0.4864 | 0.8241 | 0.532 | 3.62 | no | prospectiva |
| 8 | 335 | 5 | 0.2436 | 0.4967 | 0.8406 | 0.51 | 3.11 | no | prospectiva |
| 9 | 201 | 3 | 0.299 | 0.4532 | 0.9067 | 0.34 | 3.46 | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 792 | 12 | 0.076 | 0.2132 | 0.756 | 0.643 | 4.84 | sí | prospectiva |
| 1 | 792 | 12 | 0.089 | 0.3371 | 0.7929 | 0.736 | 4.74 | sí | prospectiva |
| 2 | 726 | 11 | 0.1139 | 0.3876 | 0.8028 | 0.706 | 4.79 | sí | prospectiva |
| 3 | 660 | 10 | 0.1421 | 0.3861 | 0.8067 | 0.632 | 5.25 | sí | prospectiva |
| 4 | 594 | 9 | 0.1635 | 0.3772 | 0.8027 | 0.566 | 6.96 | no | prospectiva |
| 5 | 528 | 8 | 0.1838 | 0.4019 | 0.803 | 0.543 | 5.62 | no | prospectiva |
| 6 | 462 | 7 | 0.2113 | 0.4128 | 0.8126 | 0.488 | 5.52 | no | prospectiva |
| 7 | 396 | 6 | 0.2273 | 0.3914 | 0.8241 | 0.419 | 2.94 | no | prospectiva |
| 8 | 330 | 5 | 0.2435 | 0.3928 | 0.8406 | 0.38 | 6.01 | no | prospectiva |
| 9 | 198 | 3 | 0.3014 | 0.4529 | 0.9067 | 0.335 | 1.11 | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 792 | 12 | 0.0101 | 0.0164 | 0.0328 | 0.385 | 1.82 | sí | prospectiva |
| 1 | 792 | 12 | 0.0088 | 0.024 | 0.0328 | 0.632 | 2.57 | sí | prospectiva |
| 2 | 726 | 11 | 0.011 | 0.0344 | 0.0344 | 0.68 | 4.22 | sí | prospectiva |
| 3 | 660 | 10 | 0.0121 | 0.0439 | 0.0364 | 0.724 | 5.55 | sí | prospectiva |
| 4 | 594 | 9 | 0.0135 | 0.0505 | 0.037 | 0.733 | 5.5 | no | prospectiva |
| 5 | 528 | 8 | 0.0095 | 0.0511 | 0.036 | 0.815 | 11 | no | prospectiva |
| 6 | 462 | 7 | 0.0108 | 0.0498 | 0.0346 | 0.783 | 4.5 | no | prospectiva |
| 7 | 396 | 6 | 0.0152 | 0.0455 | 0.0303 | 0.667 | 2.34 | no | prospectiva |
| 8 | 330 | 5 | 0.0273 | 0.0394 | 0.0212 | 0.308 | 0.83 | no | prospectiva |
| 9 | 198 | 3 | 0.0455 | 0.0303 | 0.0152 | -0.5 | -0.58 | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 804 | 12 | 0.1331 | 0.1548 | 0.1442 | 0.14 | 3.59 | sí | prospectiva |
| 1 | 804 | 12 | 0.1382 | 0.1609 | 0.1489 | 0.141 | 4.11 | sí | prospectiva |
| 2 | 737 | 11 | 0.1446 | 0.171 | 0.1512 | 0.155 | 3.89 | sí | prospectiva |
| 3 | 670 | 10 | 0.1497 | 0.1797 | 0.1541 | 0.167 | 2.65 | sí | prospectiva |
| 4 | 1005 | 15 | 0.1525 | 0.1768 | 0.1572 | 0.138 | 3.05 | sí | retrospectiva |
| 5 | 938 | 14 | 0.1569 | 0.1878 | 0.1596 | 0.164 | 3.76 | sí | retrospectiva |
| 6 | 871 | 13 | 0.1579 | 0.1887 | 0.1608 | 0.163 | 3.63 | sí | retrospectiva |
| 7 | 804 | 12 | 0.1606 | 0.1819 | 0.1629 | 0.117 | 3.38 | sí | retrospectiva |

### Distancia al frente térmico más cercano (km) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 884 | 13 | 0 | 0 | 5.4365 | — | 0 | no | prospectiva |
| 1 | 748 | 11 | 1.2055 | 4.7099 | 5.1693 | 0.744 | 5.92 | sí | prospectiva |
| 2 | 748 | 11 | 1.948 | 6.2491 | 5.8577 | 0.688 | 9.19 | sí | prospectiva |
| 3 | 680 | 10 | 2.8053 | 6.6057 | 6.0844 | 0.575 | 4.41 | sí | prospectiva |
| 4 | 612 | 9 | 3.1127 | 6.3279 | 6.3715 | 0.508 | 2.64 | no | prospectiva |
| 5 | 544 | 8 | 2.8265 | 5.6563 | 6.7921 | 0.5 | 2.95 | no | prospectiva |
| 6 | 476 | 7 | 3.4242 | 5.7718 | 8.1125 | 0.407 | 3.38 | no | prospectiva |
| 7 | 408 | 6 | 3.5615 | 7.0336 | 9.9081 | 0.494 | 2.54 | no | prospectiva |
| 8 | 340 | 5 | 3.3865 | 8.0906 | 9.7303 | 0.581 | 6.31 | no | prospectiva |
| 9 | 272 | 4 | 4.418 | 6.482 | — | 0.318 | 1.58 | no | prospectiva |

<!-- /evaluacion:nz -->
