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
## España y Portugal — evaluación del 2026-12-30

### Temperatura del agua (°C) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1995 | 19 | 0.1444 | 0.2521 | 0.616 | 0.427 | 7.33 | sí | prospectiva |
| 1 | 1890 | 18 | 0.1633 | 0.3597 | 0.623 | 0.546 | 10.44 | sí | prospectiva |
| 2 | 1785 | 17 | 0.182 | 0.4407 | 0.6206 | 0.587 | 10.65 | sí | prospectiva |
| 3 | 1680 | 16 | 0.2044 | 0.5101 | 0.6108 | 0.599 | 9.02 | sí | prospectiva |
| 4 | 1575 | 15 | 0.2308 | 0.5618 | 0.6012 | 0.589 | 7.05 | sí | prospectiva |
| 5 | 1470 | 14 | 0.2615 | 0.6206 | 0.5852 | 0.579 | 6.42 | sí | prospectiva |
| 6 | 1365 | 13 | 0.2796 | 0.6901 | 0.583 | 0.595 | 8.01 | sí | prospectiva |
| 7 | 1260 | 12 | 0.3001 | 0.7313 | 0.6003 | 0.59 | 8.43 | sí | prospectiva |
| 8 | 1155 | 11 | 0.3073 | 0.7769 | 0.6057 | 0.604 | 10 | sí | prospectiva |
| 9 | 735 | 7 | 0.3166 | 0.7851 | 0.6384 | 0.597 | 10.68 | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1995 | 19 | 0.1444 | 0.2438 | 0.616 | 0.408 | 6.58 | sí | prospectiva |
| 1 | 1890 | 18 | 0.1633 | 0.3396 | 0.6231 | 0.519 | 9.51 | sí | prospectiva |
| 2 | 1785 | 17 | 0.182 | 0.4052 | 0.6207 | 0.551 | 10.27 | sí | prospectiva |
| 3 | 1680 | 16 | 0.2044 | 0.4524 | 0.6109 | 0.548 | 9.45 | sí | prospectiva |
| 4 | 1575 | 15 | 0.2308 | 0.4783 | 0.6012 | 0.517 | 7.73 | sí | prospectiva |
| 5 | 1470 | 14 | 0.2615 | 0.4989 | 0.5852 | 0.476 | 5.95 | sí | prospectiva |
| 6 | 1365 | 13 | 0.2796 | 0.5254 | 0.583 | 0.468 | 6.67 | sí | prospectiva |
| 7 | 1260 | 12 | 0.3 | 0.5473 | 0.6004 | 0.452 | 7.72 | sí | prospectiva |
| 8 | 1155 | 11 | 0.3073 | 0.5631 | 0.6057 | 0.454 | 10.86 | sí | prospectiva |
| 9 | 735 | 7 | 0.3166 | 0.5502 | 0.6384 | 0.425 | 8.6 | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1995 | 19 | 0.0206 | 0.0326 | 0.0396 | 0.369 | 2.93 | sí | prospectiva |
| 1 | 1890 | 18 | 0.0254 | 0.0481 | 0.0434 | 0.473 | 4.05 | sí | prospectiva |
| 2 | 1785 | 17 | 0.0308 | 0.0594 | 0.0459 | 0.481 | 4.41 | sí | prospectiva |
| 3 | 1680 | 16 | 0.031 | 0.0643 | 0.0423 | 0.519 | 5.12 | sí | prospectiva |
| 4 | 1575 | 15 | 0.0343 | 0.0635 | 0.0413 | 0.46 | 3.83 | sí | prospectiva |
| 5 | 1470 | 14 | 0.0354 | 0.0633 | 0.0395 | 0.441 | 3.45 | sí | prospectiva |
| 6 | 1365 | 13 | 0.0462 | 0.0623 | 0.0344 | 0.259 | 2.41 | no | prospectiva |
| 7 | 1260 | 12 | 0.054 | 0.0659 | 0.0325 | 0.181 | 1.22 | no | prospectiva |
| 8 | 1155 | 11 | 0.0537 | 0.0632 | 0.0294 | 0.151 | 0.72 | no | prospectiva |
| 9 | 735 | 7 | 0.0531 | 0.0517 | 0.0327 | -0.026 | -0.09 | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1159 | 19 | 0.1472 | 0.1419 | 0.2754 | -0.037 | -1.01 | no | prospectiva |
| 1 | 1098 | 18 | 0.2034 | 0.2052 | 0.282 | 0.009 | 0.2 | no | prospectiva |
| 2 | 1037 | 17 | 0.2325 | 0.2429 | 0.2855 | 0.043 | 0.92 | no | prospectiva |
| 3 | 976 | 16 | 0.2616 | 0.2882 | 0.2908 | 0.092 | 2.09 | sí | prospectiva |
| 4 | 915 | 15 | 0.2787 | 0.3277 | 0.2847 | 0.149 | 4.41 | sí | prospectiva |
| 5 | 854 | 14 | 0.2913 | 0.3495 | 0.2861 | 0.167 | 4.71 | no | prospectiva |
| 6 | 793 | 13 | 0.2919 | 0.3642 | 0.2839 | 0.198 | 5.61 | no | prospectiva |
| 7 | 732 | 12 | 0.2887 | 0.3754 | 0.2788 | 0.231 | 5.31 | no | prospectiva |

### Distancia al frente térmico más cercano (km) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 2100 | 20 | 0 | 0 | 7.1705 | — | 0 | no | prospectiva |
| 1 | 1890 | 18 | 0.9127 | 4.2469 | 7.597 | 0.785 | 6.85 | sí | prospectiva |
| 2 | 1680 | 16 | 1.9929 | 6.3404 | 8.0652 | 0.686 | 9.7 | sí | prospectiva |
| 3 | 1575 | 15 | 2.4644 | 7.4432 | 8.4481 | 0.669 | 9.18 | sí | prospectiva |
| 4 | 1470 | 14 | 3.4023 | 8.7146 | 8.5782 | 0.61 | 7.65 | sí | prospectiva |
| 5 | 1470 | 14 | 3.5914 | 8.7724 | 8.566 | 0.591 | 6.4 | sí | prospectiva |
| 6 | 1470 | 14 | 4.3652 | 8.105 | 8.5142 | 0.461 | 4.21 | sí | prospectiva |
| 7 | 1365 | 13 | 4.6967 | 7.9547 | 8.5487 | 0.41 | 3.64 | sí | prospectiva |
| 8 | 1260 | 12 | 5.5271 | 8.2387 | 8.74 | 0.329 | 5.91 | sí | prospectiva |
| 9 | 945 | 9 | 5.6078 | 8.5028 | 8.9714 | 0.34 | 3.16 | no | prospectiva |

### Claridad del agua en la cámara (clases; error en clases) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 2200 | 59 | 0.6555 | 0.6582 | 0.6836 | 0.004 | 0.1 | no | retrospectiva |
| 1 | 694 | 18 | 0.6729 | 0.7291 | 0.6484 | 0.077 | 1.38 | no | prospectiva |
| 2 | 654 | 17 | 0.6881 | 0.7813 | 0.659 | 0.119 | 1.96 | no | prospectiva |
| 3 | 2083 | 56 | 0.6942 | 0.7086 | 0.6822 | 0.02 | 0.64 | no | retrospectiva |

<!-- /evaluacion:es -->

<!-- evaluacion:nz -->
## Nueva Zelanda — evaluación del 2026-12-30

### Temperatura del agua (°C) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1273 | 19 | 0.1019 | 0.2466 | 0.7333 | 0.587 | 8.33 | sí | prospectiva |
| 1 | 1206 | 18 | 0.1246 | 0.3925 | 0.7439 | 0.683 | 9.8 | sí | prospectiva |
| 2 | 1206 | 18 | 0.1446 | 0.4944 | 0.7495 | 0.708 | 9.77 | sí | prospectiva |
| 3 | 1139 | 17 | 0.1805 | 0.5587 | 0.7546 | 0.677 | 8.42 | sí | prospectiva |
| 4 | 1072 | 16 | 0.2228 | 0.5844 | 0.7473 | 0.619 | 4.95 | sí | prospectiva |
| 5 | 1005 | 15 | 0.2695 | 0.6004 | 0.7525 | 0.551 | 3.36 | sí | prospectiva |
| 6 | 938 | 14 | 0.3095 | 0.6 | 0.7546 | 0.484 | 2.48 | sí | prospectiva |
| 7 | 871 | 13 | 0.3739 | 0.5629 | 0.75 | 0.336 | 1.72 | sí | prospectiva |
| 8 | 804 | 12 | 0.4361 | 0.5298 | 0.7535 | 0.177 | 1.37 | no | prospectiva |
| 9 | 670 | 10 | 0.5539 | 0.5727 | 0.7596 | 0.033 | 0.3 | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1254 | 19 | 0.1027 | 0.2406 | 0.7333 | 0.573 | 8.04 | sí | prospectiva |
| 1 | 1188 | 18 | 0.1255 | 0.3774 | 0.744 | 0.667 | 9.19 | sí | prospectiva |
| 2 | 1188 | 18 | 0.1452 | 0.4686 | 0.7495 | 0.69 | 9.37 | sí | prospectiva |
| 3 | 1122 | 17 | 0.1811 | 0.5194 | 0.7546 | 0.651 | 8.43 | sí | prospectiva |
| 4 | 1056 | 16 | 0.2239 | 0.532 | 0.7473 | 0.579 | 5.44 | sí | prospectiva |
| 5 | 990 | 15 | 0.2706 | 0.5396 | 0.7525 | 0.498 | 3.46 | sí | prospectiva |
| 6 | 924 | 14 | 0.3105 | 0.534 | 0.7547 | 0.419 | 2.3 | sí | prospectiva |
| 7 | 858 | 13 | 0.3748 | 0.4759 | 0.75 | 0.212 | 1.03 | no | prospectiva |
| 8 | 792 | 12 | 0.4368 | 0.408 | 0.7535 | -0.071 | -0.4 | no | prospectiva |
| 9 | 660 | 10 | 0.5544 | 0.4221 | 0.7597 | -0.313 | -1.34 | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1254 | 19 | 0.0104 | 0.0175 | 0.0311 | 0.409 | 2.45 | sí | prospectiva |
| 1 | 1188 | 18 | 0.0143 | 0.0227 | 0.0295 | 0.37 | 1.43 | no | prospectiva |
| 2 | 1188 | 18 | 0.0126 | 0.0295 | 0.0311 | 0.571 | 2.94 | sí | prospectiva |
| 3 | 1122 | 17 | 0.0116 | 0.0374 | 0.033 | 0.69 | 4.72 | sí | prospectiva |
| 4 | 1056 | 16 | 0.0256 | 0.0417 | 0.0331 | 0.386 | 1.5 | no | prospectiva |
| 5 | 990 | 15 | 0.0343 | 0.0424 | 0.0333 | 0.19 | 0.52 | no | prospectiva |
| 6 | 924 | 14 | 0.0455 | 0.0411 | 0.0325 | -0.105 | -0.23 | no | prospectiva |
| 7 | 858 | 13 | 0.0559 | 0.042 | 0.0303 | -0.333 | -0.74 | no | prospectiva |
| 8 | 792 | 12 | 0.0669 | 0.0391 | 0.0253 | -0.71 | -1.59 | no | prospectiva |
| 9 | 660 | 10 | 0.0879 | 0.0455 | 0.0303 | -0.933 | -2.14 | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1273 | 19 | 0.1362 | 0.1523 | 0.1551 | 0.105 | 3.22 | sí | prospectiva |
| 1 | 1206 | 18 | 0.1517 | 0.1776 | 0.1587 | 0.146 | 5.7 | sí | prospectiva |
| 2 | 1206 | 18 | 0.1584 | 0.1889 | 0.1618 | 0.161 | 6.38 | sí | prospectiva |
| 3 | 1139 | 17 | 0.1583 | 0.1929 | 0.1601 | 0.179 | 4.28 | sí | prospectiva |
| 4 | 1072 | 16 | 0.1676 | 0.2087 | 0.1686 | 0.197 | 4.48 | sí | prospectiva |
| 5 | 1005 | 15 | 0.1654 | 0.1956 | 0.1682 | 0.154 | 4.07 | sí | prospectiva |
| 6 | 938 | 14 | 0.1629 | 0.1878 | 0.1647 | 0.133 | 3.45 | sí | prospectiva |
| 7 | 871 | 13 | 0.1698 | 0.1884 | 0.1714 | 0.099 | 2.62 | sí | prospectiva |

### Distancia al frente térmico más cercano (km) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1360 | 20 | 0 | 0 | 6.121 | — | 0 | no | prospectiva |
| 1 | 1156 | 17 | 1.1294 | 4.8576 | 6.0849 | 0.767 | 7.99 | sí | prospectiva |
| 2 | 1088 | 16 | 1.8938 | 6.5739 | 6.436 | 0.712 | 11.25 | sí | prospectiva |
| 3 | 1088 | 16 | 2.4835 | 6.6473 | 6.6734 | 0.626 | 6.35 | sí | prospectiva |
| 4 | 1020 | 15 | 3.105 | 6.8959 | 7.0262 | 0.55 | 4.85 | sí | prospectiva |
| 5 | 952 | 14 | 3.4017 | 7.203 | 7.0654 | 0.528 | 4.79 | sí | prospectiva |
| 6 | 884 | 13 | 3.5611 | 6.2606 | 7.3751 | 0.431 | 4.17 | sí | prospectiva |
| 7 | 884 | 13 | 3.9511 | 7.3977 | 7.5892 | 0.466 | 4.21 | sí | prospectiva |
| 8 | 748 | 11 | 4.1267 | 8.471 | 7.4686 | 0.513 | 6.82 | sí | prospectiva |
| 9 | 680 | 10 | 5.1384 | 6.9434 | 7.1091 | 0.26 | 2.69 | sí | prospectiva |

<!-- /evaluacion:nz -->
