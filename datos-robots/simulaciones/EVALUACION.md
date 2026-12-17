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
## España y Portugal — evaluación del 2026-12-17

### Temperatura del agua (°C) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 630 | 6 | 0.0611 | 0.226 | 0.6676 | 0.73 | 5.71 | no | prospectiva |
| 1 | 525 | 5 | 0.0846 | 0.3138 | 0.68 | 0.73 | 6.88 | no | prospectiva |
| 2 | 420 | 4 | 0.0952 | 0.3764 | 0.688 | 0.747 | 16.65 | no | prospectiva |
| 3 | 420 | 4 | 0.1037 | 0.4295 | 0.704 | 0.758 | 19.09 | no | prospectiva |
| 4 | 420 | 4 | 0.1253 | 0.4593 | 0.7157 | 0.727 | 34.28 | no | prospectiva |
| 5 | 315 | 3 | 0.1559 | 0.5113 | 0.7224 | 0.695 | 17.59 | no | prospectiva |
| 6 | 210 | 2 | 0.188 | 0.5587 | 0.7289 | 0.664 | 18.45 | no | prospectiva |
| 7 | 105 | 1 | 0.2251 | 0.5887 | 0.7363 | 0.618 | — | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 630 | 6 | 0.0611 | 0.2158 | 0.6676 | 0.717 | 4.85 | no | prospectiva |
| 1 | 525 | 5 | 0.0846 | 0.2945 | 0.6799 | 0.713 | 5.36 | no | prospectiva |
| 2 | 420 | 4 | 0.0952 | 0.3404 | 0.6879 | 0.72 | 9.38 | no | prospectiva |
| 3 | 420 | 4 | 0.1038 | 0.3697 | 0.704 | 0.719 | 11.25 | no | prospectiva |
| 4 | 420 | 4 | 0.1254 | 0.3823 | 0.7156 | 0.672 | 11.41 | no | prospectiva |
| 5 | 315 | 3 | 0.1559 | 0.4157 | 0.7224 | 0.625 | 5.36 | no | prospectiva |
| 6 | 210 | 2 | 0.188 | 0.4275 | 0.7289 | 0.56 | 2.96 | no | prospectiva |
| 7 | 105 | 1 | 0.2251 | 0.4373 | 0.7363 | 0.485 | — | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 630 | 6 | 0.0127 | 0.027 | 0.0667 | 0.529 | 1.31 | no | prospectiva |
| 1 | 525 | 5 | 0.0133 | 0.0476 | 0.08 | 0.72 | 2.57 | no | prospectiva |
| 2 | 420 | 4 | 0.0119 | 0.0667 | 0.0952 | 0.821 | 6.73 | no | prospectiva |
| 3 | 420 | 4 | 0.0048 | 0.0667 | 0.0905 | 0.929 | 7.51 | no | prospectiva |
| 4 | 420 | 4 | 0.0095 | 0.0667 | 0.0857 | 0.857 | 8.49 | no | prospectiva |
| 5 | 315 | 3 | 0.0159 | 0.073 | 0.0794 | 0.783 | 10.39 | no | prospectiva |
| 6 | 210 | 2 | 0.0286 | 0.0714 | 0.0762 | 0.6 | 9 | no | prospectiva |
| 7 | 105 | 1 | 0.0571 | 0.0762 | 0.0762 | 0.25 | — | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (ES) — retrospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1159 | 19 | 0.1778 | 0.1726 | 0.2931 | -0.03 | -1.02 | no | retrospectiva |
| 1 | 1098 | 18 | 0.2227 | 0.2221 | 0.3059 | -0.003 | -0.07 | no | retrospectiva |
| 2 | 1037 | 17 | 0.2576 | 0.2529 | 0.3155 | -0.018 | -0.39 | no | retrospectiva |
| 3 | 976 | 16 | 0.2852 | 0.2716 | 0.3273 | -0.05 | -0.95 | no | retrospectiva |
| 4 | 915 | 15 | 0.3115 | 0.2967 | 0.3406 | -0.05 | -1.05 | no | retrospectiva |
| 5 | 854 | 14 | 0.33 | 0.3113 | 0.3517 | -0.06 | -1.11 | no | retrospectiva |
| 6 | 793 | 13 | 0.3501 | 0.3446 | 0.3619 | -0.016 | -0.3 | no | retrospectiva |
| 7 | 732 | 12 | 0.364 | 0.3692 | 0.3709 | 0.014 | 0.25 | no | retrospectiva |

### Distancia al frente térmico más cercano (km) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 735 | 7 | 0 | 0 | 5.4409 | — | 0 | no | prospectiva |
| 1 | 525 | 5 | 1.2655 | 3.9223 | 4.9312 | 0.677 | 3.2 | no | prospectiva |
| 2 | 315 | 3 | 2.3286 | 5.6029 | — | 0.584 | 4.98 | no | prospectiva |
| 3 | 210 | 2 | 1.9967 | 5.6086 | — | 0.644 | 1.75 | no | prospectiva |
| 4 | 210 | 2 | 1.591 | 6.6871 | — | 0.762 | 7.66 | no | prospectiva |
| 5 | 315 | 3 | 1.4911 | 7.0743 | — | 0.789 | 8.02 | no | prospectiva |
| 6 | 315 | 3 | 2.454 | 6.1679 | — | 0.602 | 2.35 | no | prospectiva |
| 7 | 210 | 2 | 2.3833 | 6.3419 | — | 0.624 | 10.51 | no | prospectiva |
| 8 | 105 | 1 | 3.881 | 6.8276 | — | 0.432 | — | no | prospectiva |

### Claridad del agua en la cámara (clases; error en clases) (ES) — retrospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1395 | 38 | 0.648 | 0.6416 | 0.6925 | -0.01 | -0.27 | no | retrospectiva |
| 1 | 1357 | 37 | 0.6728 | 0.6735 | 0.6898 | 0.001 | 0.07 | no | retrospectiva |
| 2 | 1319 | 36 | 0.6892 | 0.6975 | 0.6899 | 0.012 | 0.35 | no | retrospectiva |
| 3 | 1283 | 35 | 0.6976 | 0.675 | 0.6906 | -0.033 | -0.64 | no | retrospectiva |

<!-- /evaluacion:es -->

<!-- evaluacion:nz -->
## Nueva Zelanda — evaluación del 2026-12-17

### Temperatura del agua (°C) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 536 | 8 | 0.0325 | 0.1566 | 0.7707 | 0.792 | 10.45 | no | prospectiva |
| 1 | 469 | 7 | 0.0623 | 0.2401 | 0.7919 | 0.741 | 7.6 | no | prospectiva |
| 2 | 402 | 6 | 0.0767 | 0.3045 | 0.8092 | 0.748 | 8.01 | no | prospectiva |
| 3 | 335 | 5 | 0.0822 | 0.3317 | 0.8163 | 0.752 | 15.75 | no | prospectiva |
| 4 | 268 | 4 | 0.0878 | 0.3191 | 0.8044 | 0.725 | 16.6 | no | prospectiva |
| 5 | 201 | 3 | 0.1162 | 0.332 | 0.7954 | 0.65 | 15.77 | no | prospectiva |
| 6 | 134 | 2 | 0.1529 | 0.3526 | 0.8044 | 0.566 | 8.16 | no | prospectiva |
| 7 | 67 | 1 | 0.2178 | 0.3885 | 0.8088 | 0.439 | — | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 528 | 8 | 0.0324 | 0.1572 | 0.7707 | 0.794 | 6.75 | no | prospectiva |
| 1 | 462 | 7 | 0.0624 | 0.2433 | 0.7919 | 0.744 | 6.59 | no | prospectiva |
| 2 | 396 | 6 | 0.0766 | 0.2992 | 0.8092 | 0.744 | 4.45 | no | prospectiva |
| 3 | 330 | 5 | 0.0821 | 0.3275 | 0.8162 | 0.749 | 4.2 | no | prospectiva |
| 4 | 264 | 4 | 0.0877 | 0.3172 | 0.8044 | 0.723 | 5.15 | no | prospectiva |
| 5 | 198 | 3 | 0.1166 | 0.3455 | 0.7954 | 0.662 | 10.94 | no | prospectiva |
| 6 | 132 | 2 | 0.1541 | 0.4007 | 0.8043 | 0.615 | 10.02 | no | prospectiva |
| 7 | 66 | 1 | 0.2208 | 0.4171 | 0.8088 | 0.471 | — | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 528 | 8 | 0.0038 | 0.0133 | 0.0398 | 0.714 | 2.38 | no | prospectiva |
| 1 | 462 | 7 | 0.0087 | 0.0238 | 0.0433 | 0.636 | 1.87 | no | prospectiva |
| 2 | 396 | 6 | 0.0051 | 0.0278 | 0.048 | 0.818 | 3 | no | prospectiva |
| 3 | 330 | 5 | 0.003 | 0.0364 | 0.0545 | 0.917 | 2.99 | no | prospectiva |
| 4 | 264 | 4 | 0.0152 | 0.0455 | 0.0606 | 0.667 | 1.26 | no | prospectiva |
| 5 | 198 | 3 | 0.0152 | 0.0556 | 0.0707 | 0.727 | 1.84 | no | prospectiva |
| 6 | 132 | 2 | 0.0152 | 0.0682 | 0.0833 | 0.778 | 7 | no | prospectiva |
| 7 | 66 | 1 | 0.0152 | 0.0758 | 0.0909 | 0.8 | — | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (NZ) — retrospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1273 | 19 | 0.117 | 0.1243 | 0.142 | 0.059 | 2.5 | sí | retrospectiva |
| 1 | 1206 | 18 | 0.1347 | 0.1551 | 0.1465 | 0.132 | 3.98 | sí | retrospectiva |
| 2 | 1139 | 17 | 0.1434 | 0.1679 | 0.1509 | 0.146 | 5.2 | sí | retrospectiva |
| 3 | 1072 | 16 | 0.1493 | 0.1695 | 0.1541 | 0.119 | 3.93 | sí | retrospectiva |
| 4 | 1005 | 15 | 0.1527 | 0.1693 | 0.1566 | 0.098 | 3.22 | sí | retrospectiva |
| 5 | 938 | 14 | 0.1559 | 0.1767 | 0.158 | 0.118 | 4.19 | sí | retrospectiva |
| 6 | 871 | 13 | 0.1592 | 0.185 | 0.1603 | 0.139 | 6.17 | sí | retrospectiva |
| 7 | 804 | 12 | 0.1606 | 0.1897 | 0.1609 | 0.153 | 4.64 | sí | retrospectiva |

### Distancia al frente térmico más cercano (km) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 612 | 9 | 0 | 0 | 4.95 | — | 0 | no | prospectiva |
| 1 | 544 | 8 | 1.1127 | 4.507 | 5.3314 | 0.753 | 6.49 | no | prospectiva |
| 2 | 476 | 7 | 1.9071 | 6.4632 | 5.5678 | 0.705 | 8.25 | no | prospectiva |
| 3 | 408 | 6 | 2.6554 | 7.1529 | 5.8991 | 0.629 | 6.73 | no | prospectiva |
| 4 | 340 | 5 | 2.4079 | 7.2547 | — | 0.668 | 5.43 | no | prospectiva |
| 5 | 272 | 4 | 2.679 | 5.8287 | — | 0.54 | 2.48 | no | prospectiva |
| 6 | 204 | 3 | 3.4181 | 4.9206 | — | 0.305 | 2.97 | no | prospectiva |
| 7 | 136 | 2 | 3.6846 | 6.6831 | — | 0.449 | 0.85 | no | prospectiva |
| 8 | 68 | 1 | 3.6706 | 8.6324 | — | 0.575 | — | no | prospectiva |

<!-- /evaluacion:nz -->
