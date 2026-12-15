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
## España y Portugal — evaluación del 2026-12-15

### Temperatura del agua (°C) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 420 | 4 | 0.0861 | 0.2444 | 0.637 | 0.648 | 4 | no | prospectiva |
| 1 | 420 | 4 | 0.0951 | 0.3235 | 0.6659 | 0.706 | 5.32 | no | prospectiva |
| 2 | 420 | 4 | 0.095 | 0.377 | 0.6877 | 0.748 | 16.81 | no | prospectiva |
| 3 | 315 | 3 | 0.1188 | 0.4345 | 0.6979 | 0.727 | 16.49 | no | prospectiva |
| 4 | 210 | 2 | 0.1788 | 0.5035 | 0.702 | 0.645 | 18.09 | no | prospectiva |
| 5 | 105 | 1 | 0.2283 | 0.547 | 0.7087 | 0.583 | — | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 420 | 4 | 0.0862 | 0.2332 | 0.637 | 0.631 | 3.44 | no | prospectiva |
| 1 | 420 | 4 | 0.0951 | 0.3023 | 0.6659 | 0.685 | 4.11 | no | prospectiva |
| 2 | 420 | 4 | 0.0951 | 0.3407 | 0.6877 | 0.721 | 9.44 | no | prospectiva |
| 3 | 315 | 3 | 0.1188 | 0.3792 | 0.6979 | 0.687 | 8 | no | prospectiva |
| 4 | 210 | 2 | 0.1789 | 0.4103 | 0.702 | 0.564 | 5.56 | no | prospectiva |
| 5 | 105 | 1 | 0.2282 | 0.398 | 0.7088 | 0.427 | — | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 420 | 4 | 0.0167 | 0.0333 | 0.0619 | 0.5 | 1 | no | prospectiva |
| 1 | 420 | 4 | 0.0143 | 0.0524 | 0.081 | 0.727 | 2.31 | no | prospectiva |
| 2 | 420 | 4 | 0.0119 | 0.0667 | 0.0952 | 0.821 | 6.73 | no | prospectiva |
| 3 | 315 | 3 | 0.0063 | 0.0762 | 0.0952 | 0.917 | 22 | no | prospectiva |
| 4 | 210 | 2 | 0.019 | 0.081 | 0.0952 | 0.765 | 13 | no | prospectiva |
| 5 | 105 | 1 | 0.0381 | 0.0857 | 0.0857 | 0.556 | — | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (ES) — retrospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1037 | 17 | 0.2339 | 0.231 | 0.3091 | -0.012 | -0.39 | no | retrospectiva |
| 1 | 976 | 16 | 0.2695 | 0.2619 | 0.3246 | -0.029 | -0.76 | no | retrospectiva |
| 2 | 915 | 15 | 0.2994 | 0.2825 | 0.3348 | -0.06 | -1.44 | no | retrospectiva |
| 3 | 854 | 14 | 0.3192 | 0.3052 | 0.3409 | -0.046 | -1.1 | no | retrospectiva |
| 4 | 793 | 13 | 0.3379 | 0.329 | 0.3501 | -0.027 | -0.5 | no | retrospectiva |
| 5 | 732 | 12 | 0.355 | 0.3679 | 0.3598 | 0.035 | 0.71 | no | retrospectiva |
| 6 | 671 | 11 | 0.3655 | 0.4016 | 0.3655 | 0.09 | 2.03 | no | retrospectiva |
| 7 | 610 | 10 | 0.3698 | 0.4043 | 0.3692 | 0.085 | 1.7 | no | retrospectiva |

### Distancia al frente térmico más cercano (km) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 525 | 5 | 0 | 0 | — | — | 0 | no | prospectiva |
| 1 | 315 | 3 | 1.38 | 3.8968 | — | 0.646 | 4.01 | no | prospectiva |
| 2 | 210 | 2 | 2.7038 | 6.3114 | — | 0.572 | 3.67 | no | prospectiva |
| 3 | 210 | 2 | 1.9967 | 5.6086 | — | 0.644 | 1.75 | no | prospectiva |
| 4 | 105 | 1 | 1.4543 | 7.2162 | — | 0.798 | — | no | prospectiva |
| 5 | 105 | 1 | 2.179 | 6.779 | — | 0.679 | — | no | prospectiva |
| 6 | 105 | 1 | 4.8352 | 6.0571 | — | 0.202 | — | no | prospectiva |

### Claridad del agua en la cámara (clases; error en clases) (ES) — retrospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1395 | 38 | 0.648 | 0.6416 | 0.6925 | -0.01 | -0.27 | no | retrospectiva |
| 1 | 1357 | 37 | 0.6728 | 0.6735 | 0.6898 | 0.001 | 0.07 | no | retrospectiva |
| 2 | 1319 | 36 | 0.6892 | 0.6975 | 0.6899 | 0.012 | 0.35 | no | retrospectiva |
| 3 | 1283 | 35 | 0.6976 | 0.675 | 0.6906 | -0.033 | -0.64 | no | retrospectiva |

<!-- /evaluacion:es -->

<!-- evaluacion:nz -->
## Nueva Zelanda — evaluación del 2026-12-14

### Temperatura del agua (°C) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 335 | 5 | 0.0418 | 0.1604 | 0.7559 | 0.74 | 7.38 | no | prospectiva |
| 1 | 268 | 4 | 0.0678 | 0.2394 | 0.7893 | 0.717 | 5.58 | no | prospectiva |
| 2 | 201 | 3 | 0.0855 | 0.3277 | 0.823 | 0.739 | 5.94 | no | prospectiva |
| 3 | 134 | 2 | 0.0887 | 0.366 | 0.8473 | 0.758 | 19.77 | no | prospectiva |
| 4 | 67 | 1 | 0.117 | 0.3701 | 0.8314 | 0.684 | — | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 330 | 5 | 0.0417 | 0.1701 | 0.7559 | 0.755 | 4.62 | no | prospectiva |
| 1 | 264 | 4 | 0.068 | 0.2794 | 0.7893 | 0.757 | 5.38 | no | prospectiva |
| 2 | 198 | 3 | 0.0861 | 0.3942 | 0.823 | 0.782 | 5.28 | no | prospectiva |
| 3 | 132 | 2 | 0.0892 | 0.4769 | 0.8473 | 0.813 | 46.94 | no | prospectiva |
| 4 | 66 | 1 | 0.1186 | 0.4592 | 0.8315 | 0.742 | — | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 330 | 5 | 0 | 0.003 | 0.0212 | 1 | 1 | no | prospectiva |
| 1 | 264 | 4 | 0 | 0.0076 | 0.0227 | 1 | 1.73 | no | prospectiva |
| 2 | 198 | 3 | 0 | 0.0101 | 0.0253 | 1 | 2 | no | prospectiva |
| 3 | 132 | 2 | 0 | 0.0152 | 0.0303 | 1 | 99 | no | prospectiva |
| 4 | 66 | 1 | 0.0455 | 0.0152 | 0.0303 | -2 | — | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (NZ) — retrospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1139 | 17 | 0.131 | 0.1472 | 0.1474 | 0.11 | 4.97 | sí | retrospectiva |
| 1 | 1072 | 16 | 0.1403 | 0.1661 | 0.1483 | 0.155 | 7.63 | sí | retrospectiva |
| 2 | 1005 | 15 | 0.1448 | 0.1703 | 0.1507 | 0.15 | 5.59 | sí | retrospectiva |
| 3 | 938 | 14 | 0.148 | 0.1737 | 0.1524 | 0.148 | 6.61 | sí | retrospectiva |
| 4 | 871 | 13 | 0.1524 | 0.1821 | 0.1545 | 0.163 | 6.73 | sí | retrospectiva |
| 5 | 804 | 12 | 0.1555 | 0.1906 | 0.1559 | 0.184 | 5.85 | sí | retrospectiva |
| 6 | 737 | 11 | 0.1573 | 0.1959 | 0.1569 | 0.197 | 4.83 | no | retrospectiva |
| 7 | 670 | 10 | 0.1572 | 0.1866 | 0.1576 | 0.157 | 3.55 | sí | retrospectiva |

### Distancia al frente térmico más cercano (km) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 408 | 6 | 0 | 0 | 4.8021 | — | 0 | no | prospectiva |
| 1 | 340 | 5 | 1.2562 | 5.1265 | — | 0.755 | 5.02 | no | prospectiva |
| 2 | 272 | 4 | 2.0004 | 7.2467 | — | 0.724 | 8.69 | no | prospectiva |
| 3 | 204 | 3 | 4.2363 | 7.7711 | — | 0.455 | 4.21 | no | prospectiva |
| 4 | 136 | 2 | 1.9625 | 7.1169 | — | 0.724 | 2.63 | no | prospectiva |
| 5 | 68 | 1 | 2.5662 | 4.8529 | — | 0.471 | — | no | prospectiva |

<!-- /evaluacion:nz -->
