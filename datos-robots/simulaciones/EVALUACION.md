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
## España y Portugal — evaluación del 2026-12-28

### Temperatura del agua (°C) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1785 | 17 | 0.1607 | 0.2674 | 0.6172 | 0.399 | 6.5 | sí | prospectiva |
| 1 | 1680 | 16 | 0.181 | 0.3728 | 0.6252 | 0.514 | 9.59 | sí | prospectiva |
| 2 | 1575 | 15 | 0.2013 | 0.4566 | 0.6226 | 0.559 | 9.32 | sí | prospectiva |
| 3 | 1470 | 14 | 0.2244 | 0.5389 | 0.6115 | 0.584 | 8.22 | sí | prospectiva |
| 4 | 1365 | 13 | 0.2434 | 0.6044 | 0.6004 | 0.597 | 7.39 | sí | prospectiva |
| 5 | 1260 | 12 | 0.2632 | 0.6561 | 0.5818 | 0.599 | 6.68 | sí | prospectiva |
| 6 | 1155 | 11 | 0.2821 | 0.7145 | 0.5789 | 0.605 | 7.42 | sí | prospectiva |
| 7 | 1050 | 10 | 0.3044 | 0.7412 | 0.5992 | 0.589 | 7.16 | sí | prospectiva |
| 8 | 945 | 9 | 0.3236 | 0.7668 | 0.6056 | 0.578 | 8.25 | no | prospectiva |
| 9 | 525 | 5 | 0.3434 | 0.7695 | 0.6513 | 0.554 | 9.28 | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1785 | 17 | 0.1607 | 0.2571 | 0.6172 | 0.375 | 5.76 | sí | prospectiva |
| 1 | 1680 | 16 | 0.181 | 0.3481 | 0.6252 | 0.48 | 9.01 | sí | prospectiva |
| 2 | 1575 | 15 | 0.2013 | 0.4107 | 0.6226 | 0.51 | 9.46 | sí | prospectiva |
| 3 | 1470 | 14 | 0.2244 | 0.4655 | 0.6115 | 0.518 | 8.19 | sí | prospectiva |
| 4 | 1365 | 13 | 0.2433 | 0.5017 | 0.6004 | 0.515 | 7.26 | sí | prospectiva |
| 5 | 1260 | 12 | 0.2632 | 0.5245 | 0.5818 | 0.498 | 6.11 | sí | prospectiva |
| 6 | 1155 | 11 | 0.2821 | 0.5529 | 0.5788 | 0.49 | 7.02 | sí | prospectiva |
| 7 | 1050 | 10 | 0.3044 | 0.5699 | 0.5992 | 0.466 | 7.49 | sí | prospectiva |
| 8 | 945 | 9 | 0.3237 | 0.5763 | 0.6056 | 0.438 | 8.71 | no | prospectiva |
| 9 | 525 | 5 | 0.3434 | 0.5798 | 0.6513 | 0.408 | 6.58 | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1785 | 17 | 0.023 | 0.0359 | 0.0403 | 0.359 | 2.84 | sí | prospectiva |
| 1 | 1680 | 16 | 0.0286 | 0.0524 | 0.0446 | 0.455 | 3.8 | sí | prospectiva |
| 2 | 1575 | 15 | 0.0349 | 0.0648 | 0.0476 | 0.461 | 4.12 | sí | prospectiva |
| 3 | 1470 | 14 | 0.0354 | 0.0714 | 0.0435 | 0.505 | 5.05 | sí | prospectiva |
| 4 | 1365 | 13 | 0.0388 | 0.0689 | 0.0425 | 0.436 | 3.41 | sí | prospectiva |
| 5 | 1260 | 12 | 0.0373 | 0.0643 | 0.0405 | 0.42 | 2.86 | sí | prospectiva |
| 6 | 1155 | 11 | 0.045 | 0.0597 | 0.0346 | 0.246 | 1.88 | no | prospectiva |
| 7 | 1050 | 10 | 0.0543 | 0.0638 | 0.0324 | 0.149 | 0.82 | no | prospectiva |
| 8 | 945 | 9 | 0.0571 | 0.0624 | 0.0286 | 0.085 | 0.33 | no | prospectiva |
| 9 | 525 | 5 | 0.0552 | 0.0552 | 0.0324 | 0 | 0 | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1037 | 17 | 0.1441 | 0.1364 | 0.2797 | -0.057 | -1.5 | no | prospectiva |
| 1 | 976 | 16 | 0.2091 | 0.2072 | 0.2869 | -0.009 | -0.23 | no | prospectiva |
| 2 | 915 | 15 | 0.2405 | 0.2481 | 0.2901 | 0.031 | 0.77 | no | prospectiva |
| 3 | 854 | 14 | 0.273 | 0.2995 | 0.2951 | 0.088 | 2.12 | sí | prospectiva |
| 4 | 793 | 13 | 0.287 | 0.3355 | 0.2873 | 0.145 | 4.02 | sí | prospectiva |
| 5 | 732 | 12 | 0.2973 | 0.3593 | 0.2882 | 0.173 | 4.48 | no | prospectiva |
| 6 | 671 | 11 | 0.2945 | 0.3634 | 0.2853 | 0.19 | 4.63 | no | prospectiva |
| 7 | 610 | 10 | 0.2881 | 0.3698 | 0.2797 | 0.221 | 4.23 | no | prospectiva |

### Distancia al frente térmico más cercano (km) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1890 | 18 | 0 | 0 | 7.2323 | — | 0 | no | prospectiva |
| 1 | 1680 | 16 | 1.0087 | 4.5839 | 7.6798 | 0.78 | 6.93 | sí | prospectiva |
| 2 | 1470 | 14 | 2.2152 | 6.778 | 8.1899 | 0.673 | 9.75 | sí | prospectiva |
| 3 | 1365 | 13 | 2.7427 | 7.4441 | 8.6494 | 0.632 | 8.73 | sí | prospectiva |
| 4 | 1260 | 12 | 3.7104 | 8.5573 | 8.8413 | 0.566 | 6.89 | sí | prospectiva |
| 5 | 1260 | 12 | 3.63 | 8.832 | 8.8512 | 0.589 | 6.13 | sí | prospectiva |
| 6 | 1260 | 12 | 4.3275 | 8.2785 | 8.7753 | 0.477 | 3.84 | sí | prospectiva |
| 7 | 1155 | 11 | 4.4648 | 8.4235 | 8.7419 | 0.47 | 5.16 | sí | prospectiva |
| 8 | 1050 | 10 | 5.7409 | 8.8949 | 8.869 | 0.355 | 7.55 | sí | prospectiva |
| 9 | 735 | 7 | 6.1414 | 8.9181 | 9.1188 | 0.311 | 2.42 | no | prospectiva |

### Claridad del agua en la cámara (clases; error en clases) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 2200 | 59 | 0.6555 | 0.6582 | 0.6836 | 0.004 | 0.1 | no | retrospectiva |
| 1 | 620 | 16 | 0.6952 | 0.7194 | 0.671 | 0.034 | 0.63 | no | prospectiva |
| 2 | 580 | 15 | 0.7121 | 0.7724 | 0.6845 | 0.078 | 1.26 | no | prospectiva |
| 3 | 2083 | 56 | 0.6942 | 0.7086 | 0.6822 | 0.02 | 0.64 | no | retrospectiva |

<!-- /evaluacion:es -->

<!-- evaluacion:nz -->
## Nueva Zelanda — evaluación del 2026-12-29

### Temperatura del agua (°C) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1206 | 18 | 0.1044 | 0.2454 | 0.7393 | 0.575 | 7.86 | sí | prospectiva |
| 1 | 1206 | 18 | 0.1236 | 0.3929 | 0.7434 | 0.685 | 9.72 | sí | prospectiva |
| 2 | 1139 | 17 | 0.1465 | 0.4913 | 0.7563 | 0.702 | 9.15 | sí | prospectiva |
| 3 | 1072 | 16 | 0.1815 | 0.5482 | 0.7621 | 0.669 | 7.92 | sí | prospectiva |
| 4 | 1005 | 15 | 0.2284 | 0.5657 | 0.7549 | 0.596 | 4.58 | sí | prospectiva |
| 5 | 938 | 14 | 0.2749 | 0.568 | 0.761 | 0.516 | 2.99 | sí | prospectiva |
| 6 | 871 | 13 | 0.3163 | 0.5365 | 0.764 | 0.41 | 2.18 | sí | prospectiva |
| 7 | 804 | 12 | 0.3821 | 0.4862 | 0.7605 | 0.214 | 1.38 | no | prospectiva |
| 8 | 804 | 12 | 0.4366 | 0.5303 | 0.7528 | 0.177 | 1.37 | no | prospectiva |
| 9 | 603 | 9 | 0.5041 | 0.5457 | 0.7736 | 0.076 | 0.64 | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1188 | 18 | 0.1053 | 0.2393 | 0.7394 | 0.56 | 7.58 | sí | prospectiva |
| 1 | 1188 | 18 | 0.1245 | 0.3778 | 0.7435 | 0.67 | 9.16 | sí | prospectiva |
| 2 | 1122 | 17 | 0.1471 | 0.4685 | 0.7563 | 0.686 | 8.78 | sí | prospectiva |
| 3 | 1056 | 16 | 0.1823 | 0.5144 | 0.7621 | 0.646 | 7.84 | sí | prospectiva |
| 4 | 990 | 15 | 0.2297 | 0.5218 | 0.7549 | 0.56 | 5.03 | sí | prospectiva |
| 5 | 924 | 14 | 0.2763 | 0.5179 | 0.761 | 0.466 | 3.08 | sí | prospectiva |
| 6 | 858 | 13 | 0.3172 | 0.4841 | 0.764 | 0.345 | 1.96 | sí | prospectiva |
| 7 | 792 | 12 | 0.3829 | 0.4157 | 0.7604 | 0.079 | 0.43 | no | prospectiva |
| 8 | 792 | 12 | 0.4373 | 0.4088 | 0.7528 | -0.07 | -0.39 | no | prospectiva |
| 9 | 594 | 9 | 0.5048 | 0.4118 | 0.7736 | -0.226 | -0.92 | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1188 | 18 | 0.0109 | 0.0168 | 0.0303 | 0.35 | 2.12 | sí | prospectiva |
| 1 | 1188 | 18 | 0.0143 | 0.0227 | 0.0295 | 0.37 | 1.43 | no | prospectiva |
| 2 | 1122 | 17 | 0.0134 | 0.0294 | 0.0303 | 0.545 | 2.66 | sí | prospectiva |
| 3 | 1056 | 16 | 0.0123 | 0.0369 | 0.0322 | 0.667 | 4.33 | sí | prospectiva |
| 4 | 990 | 15 | 0.0273 | 0.0414 | 0.0323 | 0.341 | 1.25 | no | prospectiva |
| 5 | 924 | 14 | 0.0357 | 0.0411 | 0.0325 | 0.132 | 0.33 | no | prospectiva |
| 6 | 858 | 13 | 0.0466 | 0.0408 | 0.0315 | -0.143 | -0.29 | no | prospectiva |
| 7 | 792 | 12 | 0.0581 | 0.0429 | 0.029 | -0.353 | -0.74 | no | prospectiva |
| 8 | 792 | 12 | 0.0669 | 0.0391 | 0.0253 | -0.71 | -1.59 | no | prospectiva |
| 9 | 594 | 9 | 0.0808 | 0.0471 | 0.0286 | -0.714 | -1.7 | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1206 | 18 | 0.138 | 0.1563 | 0.154 | 0.117 | 3.86 | sí | prospectiva |
| 1 | 1139 | 17 | 0.1505 | 0.1769 | 0.1577 | 0.149 | 5.49 | sí | prospectiva |
| 2 | 1072 | 16 | 0.1559 | 0.1869 | 0.1598 | 0.166 | 5.76 | sí | prospectiva |
| 3 | 1005 | 15 | 0.1551 | 0.1873 | 0.1577 | 0.172 | 4.03 | sí | prospectiva |
| 4 | 938 | 14 | 0.1652 | 0.2007 | 0.1672 | 0.177 | 4.11 | sí | prospectiva |
| 5 | 871 | 13 | 0.1633 | 0.1918 | 0.1667 | 0.148 | 3.42 | sí | prospectiva |
| 6 | 804 | 12 | 0.1607 | 0.185 | 0.1623 | 0.132 | 2.88 | sí | prospectiva |
| 7 | 804 | 12 | 0.1694 | 0.188 | 0.1706 | 0.099 | 2.41 | sí | prospectiva |

### Distancia al frente térmico más cercano (km) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1292 | 19 | 0 | 0 | 6.0784 | — | 0 | no | prospectiva |
| 1 | 1088 | 16 | 1.0941 | 4.9449 | 5.9435 | 0.779 | 8.03 | sí | prospectiva |
| 2 | 1088 | 16 | 1.8918 | 6.64 | 6.4909 | 0.715 | 11.61 | sí | prospectiva |
| 3 | 1020 | 15 | 2.5269 | 6.8314 | 6.606 | 0.63 | 6.16 | sí | prospectiva |
| 4 | 952 | 14 | 3.1214 | 7.0423 | 6.9698 | 0.557 | 4.52 | sí | prospectiva |
| 5 | 884 | 13 | 3.5097 | 7.0674 | 7.0088 | 0.503 | 4.37 | sí | prospectiva |
| 6 | 816 | 12 | 3.5268 | 5.9288 | 7.3615 | 0.405 | 3.99 | sí | prospectiva |
| 7 | 816 | 12 | 3.9896 | 7.373 | 7.6071 | 0.459 | 3.76 | sí | prospectiva |
| 8 | 680 | 10 | 4.1435 | 8.1801 | 7.4313 | 0.493 | 6.55 | sí | prospectiva |
| 9 | 680 | 10 | 5.2191 | 7.0215 | 7.1876 | 0.257 | 2.68 | sí | prospectiva |

<!-- /evaluacion:nz -->
