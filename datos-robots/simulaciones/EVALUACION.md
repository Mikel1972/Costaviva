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
## España y Portugal — evaluación del 2026-12-31

### Temperatura del agua (°C) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 2100 | 20 | 0.1946 | 0.2742 | 0.5893 | 0.29 | 6.19 | sí | prospectiva |
| 1 | 1995 | 19 | 0.2084 | 0.3661 | 0.5945 | 0.431 | 9.19 | sí | prospectiva |
| 2 | 1890 | 18 | 0.2218 | 0.4384 | 0.5907 | 0.494 | 8.99 | sí | prospectiva |
| 3 | 1785 | 17 | 0.2375 | 0.5046 | 0.5797 | 0.529 | 8.04 | sí | prospectiva |
| 4 | 1680 | 16 | 0.256 | 0.5573 | 0.5687 | 0.541 | 7.29 | sí | prospectiva |
| 5 | 1575 | 15 | 0.2835 | 0.6152 | 0.5516 | 0.539 | 6.72 | sí | prospectiva |
| 6 | 1470 | 14 | 0.3011 | 0.6869 | 0.5472 | 0.562 | 7.97 | sí | prospectiva |
| 7 | 1365 | 13 | 0.3203 | 0.7444 | 0.5604 | 0.57 | 9.03 | sí | prospectiva |
| 8 | 1260 | 12 | 0.3286 | 0.7965 | 0.562 | 0.587 | 10.63 | sí | prospectiva |
| 9 | 840 | 8 | 0.3403 | 0.828 | 0.5829 | 0.589 | 11.52 | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 2100 | 20 | 0.1946 | 0.2635 | 0.5892 | 0.261 | 5.33 | sí | prospectiva |
| 1 | 1995 | 19 | 0.2084 | 0.3435 | 0.5945 | 0.393 | 8.44 | sí | prospectiva |
| 2 | 1890 | 18 | 0.2218 | 0.4007 | 0.5907 | 0.447 | 9.05 | sí | prospectiva |
| 3 | 1785 | 17 | 0.2375 | 0.447 | 0.5797 | 0.469 | 8.37 | sí | prospectiva |
| 4 | 1680 | 16 | 0.2561 | 0.4762 | 0.5687 | 0.462 | 7.95 | sí | prospectiva |
| 5 | 1575 | 15 | 0.2835 | 0.4976 | 0.5516 | 0.43 | 6.27 | sí | prospectiva |
| 6 | 1470 | 14 | 0.3011 | 0.5283 | 0.5472 | 0.43 | 6.64 | sí | prospectiva |
| 7 | 1365 | 13 | 0.3204 | 0.5556 | 0.5604 | 0.423 | 7.46 | sí | prospectiva |
| 8 | 1260 | 12 | 0.3286 | 0.576 | 0.562 | 0.43 | 9.38 | sí | prospectiva |
| 9 | 840 | 8 | 0.3404 | 0.5729 | 0.5828 | 0.406 | 7.83 | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 2100 | 20 | 0.0243 | 0.0343 | 0.0343 | 0.292 | 2.4 | sí | prospectiva |
| 1 | 1995 | 19 | 0.0286 | 0.0476 | 0.0376 | 0.4 | 3.35 | sí | prospectiva |
| 2 | 1890 | 18 | 0.0328 | 0.0582 | 0.0397 | 0.436 | 4.06 | sí | prospectiva |
| 3 | 1785 | 17 | 0.0336 | 0.0627 | 0.0359 | 0.464 | 4.59 | sí | prospectiva |
| 4 | 1680 | 16 | 0.0381 | 0.0601 | 0.0345 | 0.366 | 3.12 | no | prospectiva |
| 5 | 1575 | 15 | 0.0381 | 0.0584 | 0.0324 | 0.348 | 2.98 | no | prospectiva |
| 6 | 1470 | 14 | 0.0463 | 0.0592 | 0.0272 | 0.218 | 1.9 | no | prospectiva |
| 7 | 1365 | 13 | 0.0564 | 0.0615 | 0.0249 | 0.083 | 0.56 | no | prospectiva |
| 8 | 1260 | 12 | 0.0579 | 0.0579 | 0.0214 | 0 | 0 | no | prospectiva |
| 9 | 840 | 8 | 0.0571 | 0.0476 | 0.0238 | -0.2 | -0.82 | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1220 | 20 | 0.1434 | 0.1372 | 0.2712 | -0.045 | -1.22 | no | prospectiva |
| 1 | 1159 | 19 | 0.2041 | 0.2098 | 0.2773 | 0.027 | 0.59 | no | prospectiva |
| 2 | 1098 | 18 | 0.2289 | 0.2442 | 0.2805 | 0.063 | 1.3 | no | prospectiva |
| 3 | 1037 | 17 | 0.2551 | 0.2863 | 0.2855 | 0.109 | 2.44 | sí | prospectiva |
| 4 | 976 | 16 | 0.2703 | 0.322 | 0.2801 | 0.16 | 4.81 | sí | prospectiva |
| 5 | 915 | 15 | 0.2819 | 0.3389 | 0.2816 | 0.168 | 4.92 | no | prospectiva |
| 6 | 854 | 14 | 0.2849 | 0.353 | 0.2797 | 0.193 | 5.4 | no | prospectiva |
| 7 | 793 | 13 | 0.2825 | 0.3653 | 0.275 | 0.227 | 5.33 | no | prospectiva |

### Distancia al frente térmico más cercano (km) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 2205 | 21 | 0 | 0 | 7.1398 | — | 0 | no | prospectiva |
| 1 | 1995 | 19 | 1.0166 | 4.1646 | 7.5535 | 0.756 | 6.34 | sí | prospectiva |
| 2 | 1785 | 17 | 2.0454 | 6.1301 | 8.0051 | 0.666 | 8.23 | sí | prospectiva |
| 3 | 1680 | 16 | 2.4901 | 7.1168 | 8.3814 | 0.65 | 7.49 | sí | prospectiva |
| 4 | 1575 | 15 | 3.3707 | 8.4445 | 8.5158 | 0.601 | 7.37 | sí | prospectiva |
| 5 | 1575 | 15 | 3.5496 | 8.7971 | 8.5022 | 0.597 | 6.94 | sí | prospectiva |
| 6 | 1575 | 15 | 4.3066 | 8.1843 | 8.4492 | 0.474 | 4.62 | sí | prospectiva |
| 7 | 1470 | 14 | 4.6596 | 7.9553 | 8.4823 | 0.414 | 3.97 | sí | prospectiva |
| 8 | 1365 | 13 | 5.4699 | 8.0193 | 8.6918 | 0.318 | 5.64 | sí | prospectiva |
| 9 | 1050 | 10 | 5.6088 | 8.0832 | 8.9573 | 0.306 | 2.69 | sí | prospectiva |

### Claridad del agua en la cámara (clases; error en clases) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 2200 | 59 | 0.6555 | 0.6582 | 0.6836 | 0.004 | 0.1 | no | retrospectiva |
| 1 | 731 | 19 | 0.6717 | 0.7305 | 0.6512 | 0.081 | 1.52 | no | prospectiva |
| 2 | 691 | 18 | 0.6903 | 0.7829 | 0.6614 | 0.118 | 2.06 | no | prospectiva |
| 3 | 2083 | 56 | 0.6942 | 0.7086 | 0.6822 | 0.02 | 0.64 | no | retrospectiva |

<!-- /evaluacion:es -->

<!-- evaluacion:nz -->
## Nueva Zelanda — evaluación del 2026-12-31

### Temperatura del agua (°C) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1340 | 20 | 0.1189 | 0.2612 | 0.7284 | 0.545 | 8.88 | sí | prospectiva |
| 1 | 1273 | 19 | 0.1383 | 0.4094 | 0.7379 | 0.662 | 10.34 | sí | prospectiva |
| 2 | 1206 | 18 | 0.1613 | 0.5134 | 0.746 | 0.686 | 9.65 | sí | prospectiva |
| 3 | 1206 | 18 | 0.1938 | 0.5907 | 0.7491 | 0.672 | 8.38 | sí | prospectiva |
| 4 | 1139 | 17 | 0.2328 | 0.6241 | 0.7419 | 0.627 | 5.04 | sí | prospectiva |
| 5 | 1072 | 16 | 0.2709 | 0.6485 | 0.7467 | 0.582 | 3.5 | sí | prospectiva |
| 6 | 1005 | 15 | 0.3189 | 0.6638 | 0.7474 | 0.52 | 2.72 | sí | prospectiva |
| 7 | 938 | 14 | 0.3855 | 0.6595 | 0.7415 | 0.415 | 2 | sí | prospectiva |
| 8 | 871 | 13 | 0.4483 | 0.641 | 0.7431 | 0.301 | 1.57 | no | prospectiva |
| 9 | 670 | 10 | 0.5878 | 0.5991 | 0.7541 | 0.019 | 0.18 | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1320 | 20 | 0.1193 | 0.2525 | 0.7285 | 0.528 | 8.53 | sí | prospectiva |
| 1 | 1254 | 19 | 0.1388 | 0.3921 | 0.7379 | 0.646 | 9.75 | sí | prospectiva |
| 2 | 1188 | 18 | 0.1615 | 0.4861 | 0.746 | 0.668 | 9.43 | sí | prospectiva |
| 3 | 1188 | 18 | 0.1939 | 0.5459 | 0.7491 | 0.645 | 8.65 | sí | prospectiva |
| 4 | 1122 | 17 | 0.2333 | 0.5637 | 0.7419 | 0.586 | 5.47 | sí | prospectiva |
| 5 | 1056 | 16 | 0.2718 | 0.5766 | 0.7467 | 0.529 | 3.52 | sí | prospectiva |
| 6 | 990 | 15 | 0.3197 | 0.5818 | 0.7474 | 0.451 | 2.48 | sí | prospectiva |
| 7 | 924 | 14 | 0.3864 | 0.5546 | 0.7415 | 0.303 | 1.4 | no | prospectiva |
| 8 | 858 | 13 | 0.4487 | 0.4994 | 0.7431 | 0.101 | 0.45 | no | prospectiva |
| 9 | 660 | 10 | 0.5872 | 0.4452 | 0.7541 | -0.319 | -1.44 | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1320 | 20 | 0.0106 | 0.0174 | 0.0311 | 0.391 | 2.44 | sí | prospectiva |
| 1 | 1254 | 19 | 0.0144 | 0.0239 | 0.0295 | 0.4 | 1.68 | sí | prospectiva |
| 2 | 1188 | 18 | 0.0135 | 0.0303 | 0.0303 | 0.556 | 2.94 | sí | prospectiva |
| 3 | 1188 | 18 | 0.0118 | 0.0362 | 0.0328 | 0.674 | 3.83 | sí | prospectiva |
| 4 | 1122 | 17 | 0.0241 | 0.0419 | 0.0339 | 0.426 | 1.74 | sí | prospectiva |
| 5 | 1056 | 16 | 0.0331 | 0.0417 | 0.0331 | 0.205 | 0.53 | no | prospectiva |
| 6 | 990 | 15 | 0.0444 | 0.0414 | 0.0323 | -0.073 | -0.16 | no | prospectiva |
| 7 | 924 | 14 | 0.0541 | 0.0411 | 0.0303 | -0.316 | -0.72 | no | prospectiva |
| 8 | 858 | 13 | 0.0653 | 0.0396 | 0.0256 | -0.647 | -1.58 | no | prospectiva |
| 9 | 660 | 10 | 0.0894 | 0.047 | 0.0288 | -0.903 | -2.14 | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1340 | 20 | 0.1346 | 0.1491 | 0.1559 | 0.098 | 2.94 | sí | prospectiva |
| 1 | 1273 | 19 | 0.1514 | 0.175 | 0.1595 | 0.134 | 4.77 | sí | prospectiva |
| 2 | 1206 | 18 | 0.1584 | 0.1889 | 0.1618 | 0.161 | 6.38 | sí | prospectiva |
| 3 | 1206 | 18 | 0.1591 | 0.1928 | 0.1612 | 0.174 | 4.37 | sí | prospectiva |
| 4 | 1139 | 17 | 0.1681 | 0.2079 | 0.1692 | 0.191 | 4.56 | sí | prospectiva |
| 5 | 1072 | 16 | 0.1664 | 0.2032 | 0.1688 | 0.181 | 3.84 | sí | prospectiva |
| 6 | 1005 | 15 | 0.1639 | 0.1921 | 0.1654 | 0.147 | 3.77 | sí | prospectiva |
| 7 | 938 | 14 | 0.1702 | 0.1915 | 0.1717 | 0.112 | 3 | sí | prospectiva |

### Distancia al frente térmico más cercano (km) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1428 | 21 | 0 | 0 | 6.285 | — | 0 | no | prospectiva |
| 1 | 1224 | 18 | 1.2948 | 4.8217 | 6.3098 | 0.731 | 7.29 | sí | prospectiva |
| 2 | 1156 | 17 | 1.9856 | 6.365 | 6.6803 | 0.688 | 8.88 | sí | prospectiva |
| 3 | 1088 | 16 | 2.4835 | 6.6473 | 6.6734 | 0.626 | 6.35 | sí | prospectiva |
| 4 | 1088 | 16 | 3.05 | 6.9113 | 7.2586 | 0.559 | 5.25 | sí | prospectiva |
| 5 | 1020 | 15 | 3.5634 | 7.2559 | 7.3304 | 0.509 | 4.94 | sí | prospectiva |
| 6 | 952 | 14 | 3.4951 | 6.6024 | 7.6276 | 0.471 | 4.28 | sí | prospectiva |
| 7 | 952 | 14 | 3.8887 | 7.8241 | 7.7994 | 0.503 | 4.37 | sí | prospectiva |
| 8 | 816 | 12 | 4.2612 | 8.5413 | 7.7276 | 0.501 | 7.32 | sí | prospectiva |
| 9 | 748 | 11 | 5.2508 | 7.3503 | 7.4541 | 0.286 | 3.12 | sí | prospectiva |

<!-- /evaluacion:nz -->
