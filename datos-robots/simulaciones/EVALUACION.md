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
## España y Portugal — evaluación del 2027-01-01

### Temperatura del agua (°C) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 2205 | 21 | 0.1856 | 0.2693 | 0.5874 | 0.311 | 6.49 | sí | prospectiva |
| 1 | 2100 | 20 | 0.2066 | 0.3604 | 0.5923 | 0.427 | 9.2 | sí | prospectiva |
| 2 | 1995 | 19 | 0.219 | 0.4281 | 0.5886 | 0.488 | 8.7 | sí | prospectiva |
| 3 | 1890 | 18 | 0.2336 | 0.4895 | 0.578 | 0.523 | 7.71 | sí | prospectiva |
| 4 | 1785 | 17 | 0.2507 | 0.5455 | 0.5676 | 0.54 | 7.49 | sí | prospectiva |
| 5 | 1680 | 16 | 0.2762 | 0.5988 | 0.5515 | 0.539 | 6.85 | sí | prospectiva |
| 6 | 1575 | 15 | 0.293 | 0.6626 | 0.5474 | 0.558 | 7.72 | sí | prospectiva |
| 7 | 1470 | 14 | 0.312 | 0.7175 | 0.5597 | 0.565 | 8.58 | sí | prospectiva |
| 8 | 1365 | 13 | 0.3199 | 0.7821 | 0.5611 | 0.591 | 11.3 | sí | prospectiva |
| 9 | 945 | 9 | 0.3301 | 0.8124 | 0.5792 | 0.594 | 12.78 | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 2205 | 21 | 0.1856 | 0.2591 | 0.5874 | 0.284 | 5.6 | sí | prospectiva |
| 1 | 2100 | 20 | 0.2066 | 0.3383 | 0.5923 | 0.389 | 8.46 | sí | prospectiva |
| 2 | 1995 | 19 | 0.219 | 0.3911 | 0.5886 | 0.44 | 8.63 | sí | prospectiva |
| 3 | 1890 | 18 | 0.2336 | 0.4349 | 0.5781 | 0.463 | 8.08 | sí | prospectiva |
| 4 | 1785 | 17 | 0.2507 | 0.4703 | 0.5676 | 0.467 | 8.44 | sí | prospectiva |
| 5 | 1680 | 16 | 0.2763 | 0.4923 | 0.5515 | 0.439 | 6.75 | sí | prospectiva |
| 6 | 1575 | 15 | 0.293 | 0.5172 | 0.5474 | 0.433 | 7.01 | sí | prospectiva |
| 7 | 1470 | 14 | 0.3121 | 0.5404 | 0.5597 | 0.423 | 7.6 | sí | prospectiva |
| 8 | 1365 | 13 | 0.32 | 0.5607 | 0.5611 | 0.429 | 9.56 | sí | prospectiva |
| 9 | 945 | 9 | 0.3302 | 0.5527 | 0.5792 | 0.403 | 7.93 | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 2205 | 21 | 0.0231 | 0.0331 | 0.0336 | 0.301 | 2.51 | sí | prospectiva |
| 1 | 2100 | 20 | 0.029 | 0.0471 | 0.0367 | 0.384 | 3.3 | sí | prospectiva |
| 2 | 1995 | 19 | 0.0331 | 0.0566 | 0.0386 | 0.416 | 3.8 | sí | prospectiva |
| 3 | 1890 | 18 | 0.0339 | 0.0608 | 0.0349 | 0.443 | 4.24 | sí | prospectiva |
| 4 | 1785 | 17 | 0.0381 | 0.0594 | 0.0336 | 0.358 | 3.2 | no | prospectiva |
| 5 | 1680 | 16 | 0.0369 | 0.0571 | 0.0315 | 0.354 | 3.17 | no | prospectiva |
| 6 | 1575 | 15 | 0.0444 | 0.0578 | 0.0267 | 0.231 | 2.1 | no | prospectiva |
| 7 | 1470 | 14 | 0.0531 | 0.0619 | 0.0245 | 0.143 | 0.95 | no | prospectiva |
| 8 | 1365 | 13 | 0.0564 | 0.0593 | 0.0212 | 0.049 | 0.27 | no | prospectiva |
| 9 | 945 | 9 | 0.0571 | 0.0497 | 0.0233 | -0.149 | -0.71 | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1281 | 21 | 0.1463 | 0.1407 | 0.2684 | -0.04 | -1.14 | no | prospectiva |
| 1 | 1220 | 20 | 0.2051 | 0.2115 | 0.2742 | 0.03 | 0.7 | no | prospectiva |
| 2 | 1159 | 19 | 0.2327 | 0.2526 | 0.2773 | 0.079 | 1.65 | sí | prospectiva |
| 3 | 1098 | 18 | 0.2569 | 0.2944 | 0.2817 | 0.127 | 2.76 | sí | prospectiva |
| 4 | 1037 | 17 | 0.27 | 0.3283 | 0.276 | 0.178 | 4.82 | sí | prospectiva |
| 5 | 976 | 16 | 0.2787 | 0.3427 | 0.2766 | 0.187 | 4.96 | no | prospectiva |
| 6 | 915 | 15 | 0.2797 | 0.3499 | 0.2742 | 0.2 | 5.89 | no | prospectiva |
| 7 | 854 | 14 | 0.2753 | 0.3535 | 0.2692 | 0.221 | 5.18 | no | prospectiva |

### Distancia al frente térmico más cercano (km) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 2310 | 22 | 0 | 0 | 7.1393 | — | 0 | no | prospectiva |
| 1 | 2100 | 20 | 0.9664 | 4.0732 | 7.5434 | 0.763 | 6.57 | sí | prospectiva |
| 2 | 1890 | 18 | 2.1223 | 5.9827 | 7.9804 | 0.645 | 7.44 | sí | prospectiva |
| 3 | 1785 | 17 | 2.5658 | 6.8985 | 8.3478 | 0.628 | 6.66 | sí | prospectiva |
| 4 | 1680 | 16 | 3.3958 | 8.0787 | 8.4969 | 0.58 | 6.21 | sí | prospectiva |
| 5 | 1680 | 16 | 3.5811 | 8.5836 | 8.5012 | 0.583 | 6.68 | sí | prospectiva |
| 6 | 1680 | 16 | 4.2854 | 8.3195 | 8.447 | 0.485 | 5.04 | sí | prospectiva |
| 7 | 1575 | 15 | 4.6301 | 8.0572 | 8.4766 | 0.425 | 4.37 | sí | prospectiva |
| 8 | 1470 | 14 | 5.4017 | 8.0172 | 8.6699 | 0.326 | 6.17 | sí | prospectiva |
| 9 | 1155 | 11 | 5.6272 | 7.9843 | 8.9253 | 0.295 | 2.8 | sí | prospectiva |

### Claridad del agua en la cámara (clases; error en clases) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 2200 | 59 | 0.6555 | 0.6582 | 0.6836 | 0.004 | 0.1 | no | retrospectiva |
| 1 | 768 | 20 | 0.6654 | 0.7253 | 0.6458 | 0.083 | 1.63 | no | prospectiva |
| 2 | 728 | 19 | 0.6813 | 0.7679 | 0.6552 | 0.113 | 2.01 | no | prospectiva |
| 3 | 2083 | 56 | 0.6942 | 0.7086 | 0.6822 | 0.02 | 0.64 | no | retrospectiva |

<!-- /evaluacion:es -->

<!-- evaluacion:nz -->
## Nueva Zelanda — evaluación del 2027-01-01

### Temperatura del agua (°C) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1407 | 21 | 0.1153 | 0.263 | 0.7281 | 0.561 | 9.14 | sí | prospectiva |
| 1 | 1340 | 20 | 0.1385 | 0.4118 | 0.737 | 0.664 | 10.94 | sí | prospectiva |
| 2 | 1273 | 19 | 0.161 | 0.5108 | 0.7446 | 0.685 | 10.11 | sí | prospectiva |
| 3 | 1206 | 18 | 0.1938 | 0.5907 | 0.7491 | 0.672 | 8.38 | sí | prospectiva |
| 4 | 1206 | 18 | 0.2303 | 0.6319 | 0.7408 | 0.636 | 5.43 | sí | prospectiva |
| 5 | 1139 | 17 | 0.2716 | 0.6656 | 0.7451 | 0.592 | 3.84 | sí | prospectiva |
| 6 | 1072 | 16 | 0.3124 | 0.6918 | 0.7457 | 0.548 | 3.07 | sí | prospectiva |
| 7 | 1005 | 15 | 0.3881 | 0.7022 | 0.7402 | 0.447 | 2.35 | sí | prospectiva |
| 8 | 938 | 14 | 0.4488 | 0.7128 | 0.7415 | 0.37 | 1.97 | sí | prospectiva |
| 9 | 737 | 11 | 0.5684 | 0.699 | 0.7511 | 0.187 | 0.99 | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1386 | 21 | 0.1157 | 0.255 | 0.7281 | 0.546 | 8.69 | sí | prospectiva |
| 1 | 1320 | 20 | 0.1389 | 0.3938 | 0.737 | 0.647 | 10.32 | sí | prospectiva |
| 2 | 1254 | 19 | 0.1611 | 0.4823 | 0.7446 | 0.666 | 9.82 | sí | prospectiva |
| 3 | 1188 | 18 | 0.1939 | 0.5459 | 0.7491 | 0.645 | 8.65 | sí | prospectiva |
| 4 | 1188 | 18 | 0.2309 | 0.567 | 0.7408 | 0.593 | 5.88 | sí | prospectiva |
| 5 | 1122 | 17 | 0.2723 | 0.5858 | 0.7452 | 0.535 | 3.83 | sí | prospectiva |
| 6 | 1056 | 16 | 0.3129 | 0.6007 | 0.7457 | 0.479 | 2.82 | sí | prospectiva |
| 7 | 990 | 15 | 0.3892 | 0.5867 | 0.7401 | 0.337 | 1.71 | sí | prospectiva |
| 8 | 924 | 14 | 0.4496 | 0.5593 | 0.7415 | 0.196 | 0.92 | no | prospectiva |
| 9 | 726 | 11 | 0.5682 | 0.5268 | 0.7511 | -0.078 | -0.31 | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1386 | 21 | 0.0101 | 0.0166 | 0.0317 | 0.391 | 2.42 | sí | prospectiva |
| 1 | 1320 | 20 | 0.0136 | 0.0227 | 0.0303 | 0.4 | 1.67 | sí | prospectiva |
| 2 | 1254 | 19 | 0.0128 | 0.0303 | 0.0311 | 0.579 | 3.21 | sí | prospectiva |
| 3 | 1188 | 18 | 0.0118 | 0.0362 | 0.0328 | 0.674 | 3.83 | sí | prospectiva |
| 4 | 1188 | 18 | 0.0236 | 0.0412 | 0.0345 | 0.429 | 1.83 | sí | prospectiva |
| 5 | 1122 | 17 | 0.0312 | 0.0419 | 0.0339 | 0.255 | 0.7 | no | prospectiva |
| 6 | 1056 | 16 | 0.0417 | 0.0417 | 0.0331 | 0 | 0 | no | prospectiva |
| 7 | 990 | 15 | 0.0515 | 0.0424 | 0.0313 | -0.214 | -0.53 | no | prospectiva |
| 8 | 924 | 14 | 0.0617 | 0.04 | 0.0271 | -0.541 | -1.39 | no | prospectiva |
| 9 | 726 | 11 | 0.0854 | 0.0455 | 0.0303 | -0.879 | -2.21 | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1407 | 21 | 0.1337 | 0.1472 | 0.1575 | 0.092 | 2.79 | sí | prospectiva |
| 1 | 1340 | 20 | 0.151 | 0.1725 | 0.1612 | 0.125 | 4.23 | sí | prospectiva |
| 2 | 1273 | 19 | 0.1595 | 0.1886 | 0.1636 | 0.154 | 6.15 | sí | prospectiva |
| 3 | 1206 | 18 | 0.1591 | 0.1928 | 0.1612 | 0.174 | 4.37 | sí | prospectiva |
| 4 | 1206 | 18 | 0.1697 | 0.2082 | 0.1708 | 0.185 | 4.63 | sí | prospectiva |
| 5 | 1139 | 17 | 0.1682 | 0.2038 | 0.1705 | 0.175 | 3.92 | sí | prospectiva |
| 6 | 1072 | 16 | 0.1664 | 0.202 | 0.1675 | 0.176 | 3.5 | sí | prospectiva |
| 7 | 1005 | 15 | 0.1721 | 0.198 | 0.1733 | 0.131 | 3.22 | sí | prospectiva |

### Distancia al frente térmico más cercano (km) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1496 | 22 | 0 | 0 | 6.4077 | — | 0 | no | prospectiva |
| 1 | 1292 | 19 | 1.3282 | 4.7147 | 6.4818 | 0.718 | 7.07 | sí | prospectiva |
| 2 | 1224 | 18 | 2.0667 | 6.3107 | 6.8532 | 0.673 | 8.76 | sí | prospectiva |
| 3 | 1156 | 17 | 2.6578 | 6.4767 | 6.8887 | 0.59 | 5.41 | sí | prospectiva |
| 4 | 1088 | 16 | 3.05 | 6.9113 | 7.2586 | 0.559 | 5.25 | sí | prospectiva |
| 5 | 1088 | 16 | 3.6942 | 7.2965 | 7.5172 | 0.494 | 5.11 | sí | prospectiva |
| 6 | 1020 | 15 | 3.5859 | 6.6823 | 7.8198 | 0.463 | 4.58 | sí | prospectiva |
| 7 | 1020 | 15 | 3.8833 | 7.985 | 7.9734 | 0.514 | 4.79 | sí | prospectiva |
| 8 | 884 | 13 | 4.3851 | 8.87 | 7.911 | 0.506 | 7.79 | sí | prospectiva |
| 9 | 816 | 12 | 5.5154 | 7.4415 | 7.7107 | 0.259 | 3.01 | sí | prospectiva |

<!-- /evaluacion:nz -->
