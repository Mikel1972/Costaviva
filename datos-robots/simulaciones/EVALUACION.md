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
## España y Portugal — evaluación del 2026-12-24

### Temperatura del agua (°C) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1365 | 13 | 0.2081 | 0.2981 | 0.6627 | 0.302 | 4.96 | sí | prospectiva |
| 1 | 1260 | 12 | 0.2184 | 0.392 | 0.6772 | 0.443 | 7.3 | sí | prospectiva |
| 2 | 1155 | 11 | 0.2297 | 0.4679 | 0.6784 | 0.509 | 6.73 | sí | prospectiva |
| 3 | 1050 | 10 | 0.2457 | 0.5305 | 0.6685 | 0.537 | 6.16 | sí | prospectiva |
| 4 | 945 | 9 | 0.2592 | 0.5586 | 0.6588 | 0.536 | 5.94 | no | prospectiva |
| 5 | 840 | 8 | 0.2863 | 0.598 | 0.638 | 0.521 | 4.87 | no | prospectiva |
| 6 | 735 | 7 | 0.3056 | 0.6584 | 0.6415 | 0.536 | 4.72 | no | prospectiva |
| 7 | 630 | 6 | 0.3256 | 0.6751 | 0.6859 | 0.518 | 4.12 | no | prospectiva |
| 8 | 525 | 5 | 0.3474 | 0.6973 | 0.7147 | 0.502 | 5.05 | no | prospectiva |
| 9 | 315 | 3 | 0.3275 | 0.7236 | 0.7578 | 0.547 | 8.8 | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1365 | 13 | 0.2081 | 0.2858 | 0.6627 | 0.272 | 4.34 | sí | prospectiva |
| 1 | 1260 | 12 | 0.2184 | 0.3662 | 0.6772 | 0.404 | 7.16 | sí | prospectiva |
| 2 | 1155 | 11 | 0.2297 | 0.4253 | 0.6784 | 0.46 | 6.84 | sí | prospectiva |
| 3 | 1050 | 10 | 0.2457 | 0.4704 | 0.6685 | 0.478 | 5.77 | sí | prospectiva |
| 4 | 945 | 9 | 0.2592 | 0.4865 | 0.6588 | 0.467 | 5.65 | no | prospectiva |
| 5 | 840 | 8 | 0.2863 | 0.5069 | 0.638 | 0.435 | 4.22 | no | prospectiva |
| 6 | 735 | 7 | 0.3056 | 0.5462 | 0.6415 | 0.441 | 4.19 | no | prospectiva |
| 7 | 630 | 6 | 0.3256 | 0.5693 | 0.6859 | 0.428 | 4.29 | no | prospectiva |
| 8 | 525 | 5 | 0.3474 | 0.5763 | 0.7147 | 0.397 | 5.64 | no | prospectiva |
| 9 | 315 | 3 | 0.3275 | 0.5895 | 0.7577 | 0.444 | 10.66 | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1365 | 13 | 0.03 | 0.0425 | 0.0454 | 0.293 | 2.17 | sí | prospectiva |
| 1 | 1260 | 12 | 0.0349 | 0.0611 | 0.0516 | 0.429 | 3.19 | sí | prospectiva |
| 2 | 1155 | 11 | 0.0416 | 0.0727 | 0.0563 | 0.429 | 3.21 | sí | prospectiva |
| 3 | 1050 | 10 | 0.0429 | 0.0771 | 0.0514 | 0.444 | 3.41 | sí | prospectiva |
| 4 | 945 | 9 | 0.0466 | 0.072 | 0.0508 | 0.353 | 2.05 | no | prospectiva |
| 5 | 840 | 8 | 0.0429 | 0.069 | 0.0488 | 0.379 | 2.06 | no | prospectiva |
| 6 | 735 | 7 | 0.0544 | 0.0667 | 0.0408 | 0.184 | 1.12 | no | prospectiva |
| 7 | 630 | 6 | 0.0667 | 0.0683 | 0.0381 | 0.023 | 0.1 | no | prospectiva |
| 8 | 525 | 5 | 0.0762 | 0.0571 | 0.0324 | -0.333 | -0.99 | no | prospectiva |
| 9 | 315 | 3 | 0.0667 | 0.0444 | 0.0381 | -0.5 | -1.26 | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 793 | 13 | 0.1403 | 0.1379 | 0.2572 | -0.017 | -0.49 | no | prospectiva |
| 1 | 732 | 12 | 0.1959 | 0.2027 | 0.2621 | 0.034 | 0.92 | no | prospectiva |
| 2 | 671 | 11 | 0.2147 | 0.2265 | 0.2621 | 0.052 | 1.12 | no | prospectiva |
| 3 | 610 | 10 | 0.2397 | 0.2644 | 0.2659 | 0.093 | 1.59 | no | prospectiva |
| 4 | 915 | 15 | 0.2713 | 0.2886 | 0.2828 | 0.06 | 1.06 | no | retrospectiva |
| 5 | 854 | 14 | 0.2793 | 0.2998 | 0.284 | 0.068 | 1 | no | retrospectiva |
| 6 | 793 | 13 | 0.2832 | 0.3153 | 0.2793 | 0.102 | 1.53 | no | retrospectiva |
| 7 | 732 | 12 | 0.2798 | 0.3176 | 0.2761 | 0.119 | 1.77 | no | retrospectiva |

### Distancia al frente térmico más cercano (km) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1470 | 14 | 0 | 0 | 7.0762 | — | 0 | no | prospectiva |
| 1 | 1260 | 12 | 1.2558 | 4.3599 | 7.61 | 0.712 | 6.23 | sí | prospectiva |
| 2 | 1050 | 10 | 2.1915 | 6.4044 | 8.3244 | 0.658 | 7.91 | sí | prospectiva |
| 3 | 945 | 9 | 2.6369 | 7.1431 | 9.0206 | 0.631 | 9.02 | no | prospectiva |
| 4 | 840 | 8 | 2.5643 | 8.4021 | 9.3154 | 0.695 | 10.5 | no | prospectiva |
| 5 | 840 | 8 | 2.5457 | 8.8411 | 9.244 | 0.712 | 8.31 | no | prospectiva |
| 6 | 840 | 8 | 3.3387 | 8.3881 | 8.7742 | 0.602 | 4.54 | no | prospectiva |
| 7 | 735 | 7 | 3.9676 | 8.519 | 8.0868 | 0.534 | 4.18 | no | prospectiva |
| 8 | 630 | 6 | 5.4563 | 8.7371 | 7.2354 | 0.375 | 6.42 | no | prospectiva |
| 9 | 420 | 4 | 4.9293 | 8.9145 | — | 0.447 | 3.29 | no | prospectiva |

### Claridad del agua en la cámara (clases; error en clases) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1930 | 52 | 0.644 | 0.6409 | 0.6839 | -0.005 | -0.17 | no | retrospectiva |
| 1 | 466 | 12 | 0.6717 | 0.6845 | 0.6588 | 0.019 | 0.25 | no | prospectiva |
| 2 | 426 | 11 | 0.7042 | 0.77 | 0.6761 | 0.085 | 1.01 | no | prospectiva |
| 3 | 1813 | 49 | 0.6839 | 0.6851 | 0.6823 | 0.002 | 0.14 | no | retrospectiva |

<!-- /evaluacion:es -->

<!-- evaluacion:nz -->
## Nueva Zelanda — evaluación del 2026-12-24

### Temperatura del agua (°C) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 938 | 14 | 0.1237 | 0.2393 | 0.768 | 0.483 | 6.63 | sí | prospectiva |
| 1 | 871 | 13 | 0.1363 | 0.3604 | 0.7836 | 0.622 | 7.62 | sí | prospectiva |
| 2 | 804 | 12 | 0.1525 | 0.4281 | 0.8052 | 0.644 | 7.36 | sí | prospectiva |
| 3 | 804 | 12 | 0.1867 | 0.4639 | 0.8071 | 0.598 | 9.23 | sí | prospectiva |
| 4 | 737 | 11 | 0.2194 | 0.461 | 0.8038 | 0.524 | 6.57 | sí | prospectiva |
| 5 | 670 | 10 | 0.2348 | 0.4743 | 0.8041 | 0.505 | 5.08 | sí | prospectiva |
| 6 | 603 | 9 | 0.2581 | 0.508 | 0.8119 | 0.492 | 5.45 | no | prospectiva |
| 7 | 536 | 8 | 0.2675 | 0.5019 | 0.8211 | 0.467 | 4.53 | no | prospectiva |
| 8 | 469 | 7 | 0.2981 | 0.5154 | 0.8339 | 0.422 | 3.21 | no | prospectiva |
| 9 | 335 | 5 | 0.3488 | 0.4924 | 0.8701 | 0.292 | 3.55 | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 924 | 14 | 0.1248 | 0.2361 | 0.768 | 0.472 | 6.08 | sí | prospectiva |
| 1 | 858 | 13 | 0.1372 | 0.3584 | 0.7836 | 0.617 | 6.47 | sí | prospectiva |
| 2 | 792 | 12 | 0.1528 | 0.4316 | 0.8052 | 0.646 | 6.03 | sí | prospectiva |
| 3 | 792 | 12 | 0.1872 | 0.4592 | 0.8071 | 0.592 | 6.29 | sí | prospectiva |
| 4 | 726 | 11 | 0.2203 | 0.4444 | 0.8039 | 0.504 | 6.67 | sí | prospectiva |
| 5 | 660 | 10 | 0.236 | 0.4437 | 0.8042 | 0.468 | 6.76 | sí | prospectiva |
| 6 | 594 | 9 | 0.2589 | 0.4644 | 0.8119 | 0.443 | 6.76 | no | prospectiva |
| 7 | 528 | 8 | 0.2685 | 0.4468 | 0.8211 | 0.399 | 5.49 | no | prospectiva |
| 8 | 462 | 7 | 0.2996 | 0.4312 | 0.834 | 0.305 | 3.98 | no | prospectiva |
| 9 | 330 | 5 | 0.3525 | 0.4481 | 0.8702 | 0.213 | 1.31 | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 924 | 14 | 0.0141 | 0.0195 | 0.0325 | 0.278 | 1.59 | no | prospectiva |
| 1 | 858 | 13 | 0.014 | 0.028 | 0.0326 | 0.5 | 3.21 | sí | prospectiva |
| 2 | 792 | 12 | 0.0126 | 0.0354 | 0.0341 | 0.643 | 3.95 | sí | prospectiva |
| 3 | 792 | 12 | 0.0126 | 0.0429 | 0.0366 | 0.706 | 5.42 | sí | prospectiva |
| 4 | 726 | 11 | 0.0248 | 0.051 | 0.0372 | 0.514 | 3.41 | sí | prospectiva |
| 5 | 660 | 10 | 0.0212 | 0.053 | 0.0364 | 0.6 | 3.99 | sí | prospectiva |
| 6 | 594 | 9 | 0.0236 | 0.0522 | 0.0354 | 0.548 | 2.51 | no | prospectiva |
| 7 | 528 | 8 | 0.0284 | 0.0511 | 0.0322 | 0.444 | 2.2 | no | prospectiva |
| 8 | 462 | 7 | 0.0368 | 0.0476 | 0.0281 | 0.227 | 1.05 | no | prospectiva |
| 9 | 330 | 5 | 0.0455 | 0.0545 | 0.0333 | 0.167 | 0.69 | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 938 | 14 | 0.135 | 0.1557 | 0.1472 | 0.133 | 3.97 | sí | prospectiva |
| 1 | 871 | 13 | 0.1426 | 0.1662 | 0.1506 | 0.142 | 4.57 | sí | prospectiva |
| 2 | 804 | 12 | 0.1462 | 0.1716 | 0.1523 | 0.148 | 4.04 | sí | prospectiva |
| 3 | 804 | 12 | 0.1542 | 0.1862 | 0.1562 | 0.172 | 3.34 | sí | prospectiva |
| 4 | 737 | 11 | 0.1559 | 0.1892 | 0.1594 | 0.176 | 3.29 | sí | prospectiva |
| 5 | 670 | 10 | 0.155 | 0.1847 | 0.1581 | 0.161 | 2.77 | sí | prospectiva |
| 6 | 871 | 13 | 0.1617 | 0.1909 | 0.1623 | 0.153 | 3.16 | sí | retrospectiva |
| 7 | 804 | 12 | 0.1643 | 0.1868 | 0.1649 | 0.121 | 2.25 | sí | retrospectiva |

### Distancia al frente térmico más cercano (km) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1020 | 15 | 0 | 0 | 5.7192 | — | 0 | no | prospectiva |
| 1 | 884 | 13 | 1.1714 | 5.1109 | 5.6115 | 0.771 | 6.75 | sí | prospectiva |
| 2 | 816 | 12 | 1.9063 | 6.5089 | 6.0884 | 0.707 | 8.8 | sí | prospectiva |
| 3 | 748 | 11 | 2.7719 | 6.5086 | 6.1777 | 0.574 | 4.78 | sí | prospectiva |
| 4 | 748 | 11 | 3.3786 | 6.6033 | 6.596 | 0.488 | 3.27 | sí | prospectiva |
| 5 | 680 | 10 | 3.3587 | 6.134 | 6.8692 | 0.452 | 3.38 | sí | prospectiva |
| 6 | 612 | 9 | 3.2609 | 5.6716 | 7.6817 | 0.425 | 4.14 | no | prospectiva |
| 7 | 544 | 8 | 3.3908 | 7.1414 | 8.1893 | 0.525 | 3.33 | no | prospectiva |
| 8 | 476 | 7 | 3.5754 | 8.3053 | 8.0512 | 0.569 | 7.41 | no | prospectiva |
| 9 | 408 | 6 | 4.8328 | 6.8336 | 7.2527 | 0.293 | 2.28 | no | prospectiva |

<!-- /evaluacion:nz -->
