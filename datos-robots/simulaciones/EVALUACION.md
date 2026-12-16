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
## España y Portugal — evaluación del 2026-12-16

### Temperatura del agua (°C) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 525 | 5 | 0.0724 | 0.225 | 0.6534 | 0.678 | 4.9 | no | prospectiva |
| 1 | 420 | 4 | 0.0951 | 0.3235 | 0.6659 | 0.706 | 5.32 | no | prospectiva |
| 2 | 420 | 4 | 0.0952 | 0.3764 | 0.688 | 0.747 | 16.65 | no | prospectiva |
| 3 | 420 | 4 | 0.1042 | 0.4295 | 0.7034 | 0.757 | 19.38 | no | prospectiva |
| 4 | 315 | 3 | 0.1467 | 0.4748 | 0.708 | 0.691 | 30.27 | no | prospectiva |
| 5 | 210 | 2 | 0.185 | 0.5272 | 0.7143 | 0.649 | 13.28 | no | prospectiva |
| 6 | 105 | 1 | 0.2293 | 0.5832 | 0.7191 | 0.607 | — | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 525 | 5 | 0.0724 | 0.2122 | 0.6534 | 0.659 | 4.12 | no | prospectiva |
| 1 | 420 | 4 | 0.0951 | 0.3023 | 0.6659 | 0.685 | 4.11 | no | prospectiva |
| 2 | 420 | 4 | 0.0952 | 0.3404 | 0.6879 | 0.72 | 9.38 | no | prospectiva |
| 3 | 420 | 4 | 0.1043 | 0.3693 | 0.7033 | 0.718 | 11.3 | no | prospectiva |
| 4 | 315 | 3 | 0.1468 | 0.3937 | 0.7079 | 0.627 | 8.64 | no | prospectiva |
| 5 | 210 | 2 | 0.185 | 0.4089 | 0.7142 | 0.548 | 4.03 | no | prospectiva |
| 6 | 105 | 1 | 0.2295 | 0.3907 | 0.719 | 0.412 | — | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 525 | 5 | 0.0152 | 0.0286 | 0.0648 | 0.467 | 1 | no | prospectiva |
| 1 | 420 | 4 | 0.0143 | 0.0524 | 0.081 | 0.727 | 2.31 | no | prospectiva |
| 2 | 420 | 4 | 0.0119 | 0.0667 | 0.0952 | 0.821 | 6.73 | no | prospectiva |
| 3 | 420 | 4 | 0.0048 | 0.0667 | 0.0905 | 0.929 | 7.51 | no | prospectiva |
| 4 | 315 | 3 | 0.0127 | 0.0762 | 0.0889 | 0.833 | 20 | no | prospectiva |
| 5 | 210 | 2 | 0.0238 | 0.0762 | 0.081 | 0.688 | 11 | no | prospectiva |
| 6 | 105 | 1 | 0.0381 | 0.0762 | 0.0762 | 0.5 | — | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (ES) — retrospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1037 | 17 | 0.233 | 0.2339 | 0.3133 | 0.004 | 0.11 | no | retrospectiva |
| 1 | 976 | 16 | 0.2665 | 0.2632 | 0.3255 | -0.013 | -0.31 | no | retrospectiva |
| 2 | 915 | 15 | 0.2883 | 0.2726 | 0.3333 | -0.058 | -1.34 | no | retrospectiva |
| 3 | 854 | 14 | 0.3162 | 0.2997 | 0.3446 | -0.055 | -1.33 | no | retrospectiva |
| 4 | 793 | 13 | 0.3388 | 0.3247 | 0.3568 | -0.043 | -0.8 | no | retrospectiva |
| 5 | 732 | 12 | 0.3582 | 0.3607 | 0.3665 | 0.007 | 0.13 | no | retrospectiva |
| 6 | 671 | 11 | 0.3703 | 0.3898 | 0.3739 | 0.05 | 0.89 | no | retrospectiva |
| 7 | 610 | 10 | 0.3802 | 0.4001 | 0.381 | 0.05 | 0.88 | no | retrospectiva |

### Distancia al frente térmico más cercano (km) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 630 | 6 | 0 | 0 | 5.2263 | — | 0 | no | prospectiva |
| 1 | 420 | 4 | 1.134 | 4.0364 | — | 0.719 | 4.93 | no | prospectiva |
| 2 | 210 | 2 | 2.7038 | 6.3114 | — | 0.572 | 3.67 | no | prospectiva |
| 3 | 210 | 2 | 1.9967 | 5.6086 | — | 0.644 | 1.75 | no | prospectiva |
| 4 | 210 | 2 | 1.3438 | 6.6781 | — | 0.799 | 12.47 | no | prospectiva |
| 5 | 210 | 2 | 2.5767 | 6.3919 | — | 0.597 | 4.86 | no | prospectiva |
| 6 | 210 | 2 | 4.0905 | 6.0019 | — | 0.318 | 2.77 | no | prospectiva |
| 7 | 105 | 1 | 5.1905 | 7.4667 | — | 0.305 | — | no | prospectiva |

### Claridad del agua en la cámara (clases; error en clases) (ES) — retrospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1395 | 38 | 0.648 | 0.6416 | 0.6925 | -0.01 | -0.27 | no | retrospectiva |
| 1 | 1357 | 37 | 0.6728 | 0.6735 | 0.6898 | 0.001 | 0.07 | no | retrospectiva |
| 2 | 1319 | 36 | 0.6892 | 0.6975 | 0.6899 | 0.012 | 0.35 | no | retrospectiva |
| 3 | 1283 | 35 | 0.6976 | 0.675 | 0.6906 | -0.033 | -0.64 | no | retrospectiva |

<!-- /evaluacion:es -->

<!-- evaluacion:nz -->
## Nueva Zelanda — evaluación del 2026-12-15

### Temperatura del agua (°C) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 402 | 6 | 0.0359 | 0.1607 | 0.7595 | 0.776 | 8.61 | no | prospectiva |
| 1 | 335 | 5 | 0.0609 | 0.2469 | 0.7869 | 0.753 | 6.68 | no | prospectiva |
| 2 | 268 | 4 | 0.0797 | 0.3075 | 0.8116 | 0.741 | 7.07 | no | prospectiva |
| 3 | 201 | 3 | 0.0909 | 0.341 | 0.8241 | 0.733 | 8.81 | no | prospectiva |
| 4 | 134 | 2 | 0.1044 | 0.3265 | 0.8045 | 0.68 | 7.15 | no | prospectiva |
| 5 | 67 | 1 | 0.1319 | 0.3449 | 0.7776 | 0.617 | — | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 396 | 6 | 0.0359 | 0.1634 | 0.7595 | 0.78 | 5.61 | no | prospectiva |
| 1 | 330 | 5 | 0.0611 | 0.2676 | 0.7869 | 0.772 | 6.71 | no | prospectiva |
| 2 | 264 | 4 | 0.0798 | 0.3465 | 0.8116 | 0.77 | 4.56 | no | prospectiva |
| 3 | 198 | 3 | 0.0916 | 0.4071 | 0.824 | 0.775 | 4.36 | no | prospectiva |
| 4 | 132 | 2 | 0.1052 | 0.4063 | 0.8045 | 0.741 | 7.61 | no | prospectiva |
| 5 | 66 | 1 | 0.1327 | 0.3952 | 0.7774 | 0.664 | — | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 396 | 6 | 0 | 0.0051 | 0.0253 | 1 | 1.58 | no | prospectiva |
| 1 | 330 | 5 | 0.003 | 0.0091 | 0.0273 | 0.667 | 1.63 | no | prospectiva |
| 2 | 264 | 4 | 0.0038 | 0.0152 | 0.0303 | 0.75 | 3 | no | prospectiva |
| 3 | 198 | 3 | 0.0051 | 0.0202 | 0.0354 | 0.75 | 99 | no | prospectiva |
| 4 | 132 | 2 | 0.0303 | 0.0227 | 0.0379 | -0.333 | -0.33 | no | prospectiva |
| 5 | 66 | 1 | 0.0303 | 0.0303 | 0.0455 | 0 | — | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (NZ) — retrospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1139 | 17 | 0.1308 | 0.1466 | 0.1461 | 0.108 | 4.56 | sí | retrospectiva |
| 1 | 1072 | 16 | 0.1407 | 0.1635 | 0.1496 | 0.14 | 5.63 | sí | retrospectiva |
| 2 | 1005 | 15 | 0.1467 | 0.1704 | 0.1521 | 0.139 | 4.43 | sí | retrospectiva |
| 3 | 938 | 14 | 0.1513 | 0.1751 | 0.155 | 0.136 | 5.61 | sí | retrospectiva |
| 4 | 871 | 13 | 0.1561 | 0.1844 | 0.1576 | 0.154 | 6.35 | sí | retrospectiva |
| 5 | 804 | 12 | 0.1594 | 0.1916 | 0.1597 | 0.168 | 6.01 | sí | retrospectiva |
| 6 | 737 | 11 | 0.161 | 0.1976 | 0.1606 | 0.185 | 5.36 | no | retrospectiva |
| 7 | 670 | 10 | 0.1621 | 0.1901 | 0.1624 | 0.147 | 4.18 | sí | retrospectiva |

### Distancia al frente térmico más cercano (km) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 476 | 7 | 0 | 0 | 4.5502 | — | 0 | no | prospectiva |
| 1 | 408 | 6 | 1.0743 | 4.6733 | 4.7706 | 0.77 | 5.25 | no | prospectiva |
| 2 | 340 | 5 | 1.8076 | 6.4491 | — | 0.72 | 6.07 | no | prospectiva |
| 3 | 272 | 4 | 3.3989 | 7.0316 | — | 0.517 | 6.04 | no | prospectiva |
| 4 | 204 | 3 | 1.8667 | 7.2529 | — | 0.743 | 4.67 | no | prospectiva |
| 5 | 136 | 2 | 2.0132 | 5.8346 | — | 0.655 | 2.49 | no | prospectiva |
| 6 | 68 | 1 | 4.2985 | 5.9985 | — | 0.283 | — | no | prospectiva |

<!-- /evaluacion:nz -->
