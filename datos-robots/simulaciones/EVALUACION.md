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
## España y Portugal — evaluación del 2026-12-27

### Temperatura del agua (°C) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1680 | 16 | 0.1704 | 0.2705 | 0.6223 | 0.37 | 6.27 | sí | prospectiva |
| 1 | 1575 | 15 | 0.1917 | 0.3799 | 0.6312 | 0.495 | 8.94 | sí | prospectiva |
| 2 | 1470 | 14 | 0.2138 | 0.4712 | 0.6288 | 0.546 | 8.77 | sí | prospectiva |
| 3 | 1365 | 13 | 0.2378 | 0.5583 | 0.6174 | 0.574 | 7.85 | sí | prospectiva |
| 4 | 1260 | 12 | 0.247 | 0.6138 | 0.6058 | 0.598 | 6.96 | sí | prospectiva |
| 5 | 1155 | 11 | 0.2686 | 0.664 | 0.586 | 0.595 | 6.14 | sí | prospectiva |
| 6 | 1050 | 10 | 0.2884 | 0.7104 | 0.5832 | 0.594 | 6.65 | sí | prospectiva |
| 7 | 945 | 9 | 0.3126 | 0.7298 | 0.6063 | 0.572 | 6.46 | no | prospectiva |
| 8 | 840 | 8 | 0.3313 | 0.7702 | 0.6143 | 0.57 | 7.23 | no | prospectiva |
| 9 | 420 | 4 | 0.3317 | 0.7736 | 0.6803 | 0.571 | 7.93 | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1680 | 16 | 0.1704 | 0.259 | 0.6223 | 0.342 | 5.64 | sí | prospectiva |
| 1 | 1575 | 15 | 0.1917 | 0.3519 | 0.6312 | 0.455 | 8.69 | sí | prospectiva |
| 2 | 1470 | 14 | 0.2137 | 0.4212 | 0.6288 | 0.493 | 8.76 | sí | prospectiva |
| 3 | 1365 | 13 | 0.2378 | 0.4806 | 0.6174 | 0.505 | 7.65 | sí | prospectiva |
| 4 | 1260 | 12 | 0.247 | 0.5135 | 0.6059 | 0.519 | 7.08 | sí | prospectiva |
| 5 | 1155 | 11 | 0.2686 | 0.5366 | 0.586 | 0.499 | 5.79 | sí | prospectiva |
| 6 | 1050 | 10 | 0.2884 | 0.5582 | 0.5832 | 0.483 | 6.32 | sí | prospectiva |
| 7 | 945 | 9 | 0.3126 | 0.573 | 0.6063 | 0.454 | 6.64 | no | prospectiva |
| 8 | 840 | 8 | 0.3314 | 0.5937 | 0.6144 | 0.442 | 8.46 | no | prospectiva |
| 9 | 420 | 4 | 0.3317 | 0.6009 | 0.6802 | 0.448 | 14.32 | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1680 | 16 | 0.0244 | 0.0369 | 0.0411 | 0.339 | 2.59 | sí | prospectiva |
| 1 | 1575 | 15 | 0.0305 | 0.0552 | 0.0457 | 0.448 | 3.74 | sí | prospectiva |
| 2 | 1470 | 14 | 0.0374 | 0.0687 | 0.049 | 0.455 | 4.1 | sí | prospectiva |
| 3 | 1365 | 13 | 0.0381 | 0.074 | 0.0447 | 0.485 | 4.65 | sí | prospectiva |
| 4 | 1260 | 12 | 0.0397 | 0.069 | 0.0437 | 0.425 | 3.07 | sí | prospectiva |
| 5 | 1155 | 11 | 0.0381 | 0.0632 | 0.0416 | 0.397 | 2.48 | sí | prospectiva |
| 6 | 1050 | 10 | 0.0476 | 0.059 | 0.0352 | 0.194 | 1.45 | no | prospectiva |
| 7 | 945 | 9 | 0.0582 | 0.0646 | 0.0328 | 0.098 | 0.51 | no | prospectiva |
| 8 | 840 | 8 | 0.0595 | 0.0655 | 0.0286 | 0.091 | 0.33 | no | prospectiva |
| 9 | 420 | 4 | 0.0548 | 0.0571 | 0.0333 | 0.042 | 0.09 | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 976 | 16 | 0.1479 | 0.1432 | 0.2737 | -0.033 | -1.06 | no | prospectiva |
| 1 | 915 | 15 | 0.2097 | 0.213 | 0.2801 | 0.015 | 0.49 | no | prospectiva |
| 2 | 854 | 14 | 0.2393 | 0.2527 | 0.2824 | 0.053 | 1.56 | no | prospectiva |
| 3 | 793 | 13 | 0.2665 | 0.296 | 0.2868 | 0.099 | 2.25 | sí | prospectiva |
| 4 | 732 | 12 | 0.28 | 0.3332 | 0.2773 | 0.16 | 4.39 | no | prospectiva |
| 5 | 671 | 11 | 0.2859 | 0.3454 | 0.2772 | 0.172 | 3.99 | no | prospectiva |
| 6 | 610 | 10 | 0.2818 | 0.3476 | 0.2737 | 0.189 | 4.09 | no | prospectiva |
| 7 | 732 | 12 | 0.2902 | 0.3491 | 0.2737 | 0.169 | 5.1 | no | retrospectiva |

### Distancia al frente térmico más cercano (km) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1785 | 17 | 0 | 0 | 7.2127 | — | 0 | no | prospectiva |
| 1 | 1575 | 15 | 1.0719 | 4.6297 | 7.6746 | 0.768 | 6.46 | sí | prospectiva |
| 2 | 1365 | 13 | 2.2272 | 6.5664 | 8.2399 | 0.661 | 9.78 | sí | prospectiva |
| 3 | 1260 | 12 | 2.9543 | 7.337 | 8.7541 | 0.597 | 9.29 | sí | prospectiva |
| 4 | 1155 | 11 | 3.4902 | 8.6565 | 8.9659 | 0.597 | 7.52 | sí | prospectiva |
| 5 | 1155 | 11 | 3.4355 | 9.0703 | 8.9457 | 0.621 | 7.05 | sí | prospectiva |
| 6 | 1155 | 11 | 4.0932 | 8.6765 | 8.7808 | 0.528 | 5.15 | sí | prospectiva |
| 7 | 1050 | 10 | 4.4503 | 8.7581 | 8.6314 | 0.492 | 5.7 | sí | prospectiva |
| 8 | 945 | 9 | 6.0568 | 8.9968 | 8.6629 | 0.327 | 7.33 | no | prospectiva |
| 9 | 630 | 6 | 6.3297 | 9.1384 | 8.5877 | 0.307 | 2.07 | no | prospectiva |

### Claridad del agua en la cámara (clases; error en clases) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1930 | 52 | 0.644 | 0.6409 | 0.6839 | -0.005 | -0.17 | no | retrospectiva |
| 1 | 582 | 15 | 0.6873 | 0.7062 | 0.6684 | 0.027 | 0.46 | no | prospectiva |
| 2 | 542 | 14 | 0.7103 | 0.7694 | 0.6827 | 0.077 | 1.15 | no | prospectiva |
| 3 | 1813 | 49 | 0.6839 | 0.6851 | 0.6823 | 0.002 | 0.14 | no | retrospectiva |

<!-- /evaluacion:es -->

<!-- evaluacion:nz -->
## Nueva Zelanda — evaluación del 2026-12-27

### Temperatura del agua (°C) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1139 | 17 | 0.1088 | 0.242 | 0.7492 | 0.551 | 7.76 | sí | prospectiva |
| 1 | 1072 | 16 | 0.1315 | 0.3837 | 0.7607 | 0.657 | 8.91 | sí | prospectiva |
| 2 | 1005 | 15 | 0.1538 | 0.4759 | 0.7765 | 0.677 | 8.25 | sí | prospectiva |
| 3 | 938 | 14 | 0.1887 | 0.5172 | 0.7845 | 0.635 | 7.48 | sí | prospectiva |
| 4 | 871 | 13 | 0.2352 | 0.4918 | 0.7779 | 0.522 | 4.6 | sí | prospectiva |
| 5 | 804 | 12 | 0.2822 | 0.4534 | 0.7869 | 0.378 | 2.8 | sí | prospectiva |
| 6 | 804 | 12 | 0.3253 | 0.4685 | 0.7744 | 0.306 | 2.01 | sí | prospectiva |
| 7 | 737 | 11 | 0.329 | 0.4772 | 0.7777 | 0.311 | 2.2 | sí | prospectiva |
| 8 | 670 | 10 | 0.3631 | 0.5127 | 0.7823 | 0.292 | 2.17 | sí | prospectiva |
| 9 | 469 | 7 | 0.3913 | 0.5116 | 0.8217 | 0.235 | 3.27 | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1122 | 17 | 0.1097 | 0.2367 | 0.7493 | 0.537 | 7.38 | sí | prospectiva |
| 1 | 1056 | 16 | 0.1325 | 0.3733 | 0.7607 | 0.645 | 8.11 | sí | prospectiva |
| 2 | 990 | 15 | 0.1545 | 0.463 | 0.7765 | 0.666 | 7.63 | sí | prospectiva |
| 3 | 924 | 14 | 0.1895 | 0.4972 | 0.7845 | 0.619 | 6.89 | sí | prospectiva |
| 4 | 858 | 13 | 0.2366 | 0.4669 | 0.778 | 0.493 | 5.09 | sí | prospectiva |
| 5 | 792 | 12 | 0.2839 | 0.4298 | 0.787 | 0.339 | 2.87 | sí | prospectiva |
| 6 | 792 | 12 | 0.3262 | 0.4316 | 0.7744 | 0.244 | 1.65 | sí | prospectiva |
| 7 | 726 | 11 | 0.3299 | 0.4144 | 0.7776 | 0.204 | 1.38 | no | prospectiva |
| 8 | 660 | 10 | 0.3638 | 0.4086 | 0.7823 | 0.11 | 0.71 | no | prospectiva |
| 9 | 462 | 7 | 0.3944 | 0.426 | 0.8218 | 0.074 | 0.47 | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1122 | 17 | 0.0116 | 0.0178 | 0.0312 | 0.35 | 2.13 | sí | prospectiva |
| 1 | 1056 | 16 | 0.0161 | 0.0246 | 0.0313 | 0.346 | 1.29 | no | prospectiva |
| 2 | 990 | 15 | 0.0152 | 0.0313 | 0.0323 | 0.516 | 2.36 | sí | prospectiva |
| 3 | 924 | 14 | 0.0141 | 0.039 | 0.0346 | 0.639 | 3.85 | sí | prospectiva |
| 4 | 858 | 13 | 0.0315 | 0.0443 | 0.035 | 0.289 | 0.98 | no | prospectiva |
| 5 | 792 | 12 | 0.0417 | 0.0467 | 0.0354 | 0.108 | 0.26 | no | prospectiva |
| 6 | 792 | 12 | 0.0505 | 0.0442 | 0.0328 | -0.143 | -0.29 | no | prospectiva |
| 7 | 726 | 11 | 0.0482 | 0.0468 | 0.0303 | -0.029 | -0.08 | no | prospectiva |
| 8 | 660 | 10 | 0.053 | 0.047 | 0.0273 | -0.129 | -0.53 | no | prospectiva |
| 9 | 462 | 7 | 0.0693 | 0.0563 | 0.0325 | -0.231 | -0.74 | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1139 | 17 | 0.1361 | 0.1548 | 0.152 | 0.121 | 3.74 | sí | prospectiva |
| 1 | 1072 | 16 | 0.1483 | 0.1753 | 0.1557 | 0.154 | 5.33 | sí | prospectiva |
| 2 | 1005 | 15 | 0.1532 | 0.1823 | 0.1577 | 0.16 | 5.39 | sí | prospectiva |
| 3 | 938 | 14 | 0.1534 | 0.1873 | 0.1551 | 0.181 | 4.06 | sí | prospectiva |
| 4 | 871 | 13 | 0.1635 | 0.2008 | 0.165 | 0.186 | 4.1 | sí | prospectiva |
| 5 | 804 | 12 | 0.1608 | 0.1893 | 0.164 | 0.15 | 3.15 | sí | prospectiva |
| 6 | 804 | 12 | 0.1607 | 0.185 | 0.1623 | 0.132 | 2.88 | sí | prospectiva |
| 7 | 737 | 11 | 0.1664 | 0.1872 | 0.1673 | 0.111 | 2.56 | sí | prospectiva |

### Distancia al frente térmico más cercano (km) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1224 | 18 | 0 | 0 | 5.9243 | — | 0 | no | prospectiva |
| 1 | 1088 | 16 | 1.0941 | 4.9449 | 5.9435 | 0.779 | 8.03 | sí | prospectiva |
| 2 | 1020 | 15 | 1.9289 | 6.6867 | 6.3157 | 0.712 | 10.89 | sí | prospectiva |
| 3 | 952 | 14 | 2.6184 | 6.8581 | 6.4108 | 0.618 | 5.67 | sí | prospectiva |
| 4 | 884 | 13 | 3.2474 | 6.8335 | 6.804 | 0.525 | 4.15 | sí | prospectiva |
| 5 | 816 | 12 | 3.636 | 6.7009 | 6.8524 | 0.457 | 4.34 | sí | prospectiva |
| 6 | 748 | 11 | 3.6016 | 5.7336 | 7.2336 | 0.372 | 3.62 | sí | prospectiva |
| 7 | 748 | 11 | 4.0473 | 7.067 | 7.5321 | 0.427 | 3.35 | sí | prospectiva |
| 8 | 680 | 10 | 4.1435 | 8.1801 | 7.4313 | 0.493 | 6.55 | sí | prospectiva |
| 9 | 612 | 9 | 4.8364 | 6.9472 | 7.0035 | 0.304 | 3.17 | no | prospectiva |

<!-- /evaluacion:nz -->
