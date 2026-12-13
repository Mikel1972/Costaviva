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
## España y Portugal — evaluación del 2026-12-12

### Temperatura del agua (°C) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 315 | 3 | 0.1123 | 0.2738 | 0.6195 | 0.59 | 2.9 | no | prospectiva |
| 1 | 210 | 2 | 0.1523 | 0.3723 | 0.6393 | 0.591 | 2.42 | no | prospectiva |
| 2 | 105 | 1 | 0.2192 | 0.4643 | 0.6572 | 0.528 | — | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 315 | 3 | 0.1124 | 0.2595 | 0.6195 | 0.567 | 2.43 | no | prospectiva |
| 1 | 210 | 2 | 0.1523 | 0.3364 | 0.6393 | 0.547 | 1.83 | no | prospectiva |
| 2 | 105 | 1 | 0.2192 | 0.403 | 0.6572 | 0.456 | — | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 315 | 3 | 0.0222 | 0.0444 | 0.0508 | 0.5 | 1 | no | prospectiva |
| 1 | 210 | 2 | 0.0286 | 0.0667 | 0.0619 | 0.571 | 1.33 | no | prospectiva |
| 2 | 105 | 1 | 0.0381 | 0.0762 | 0.0952 | 0.5 | — | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (ES) — retrospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1098 | 18 | 0.1623 | 0.1577 | 0.2688 | -0.03 | -1.14 | no | retrospectiva |
| 1 | 1037 | 17 | 0.2154 | 0.2117 | 0.287 | -0.017 | -0.57 | no | retrospectiva |
| 2 | 976 | 16 | 0.2597 | 0.2579 | 0.3057 | -0.007 | -0.21 | no | retrospectiva |
| 3 | 915 | 15 | 0.2939 | 0.2869 | 0.3225 | -0.024 | -0.72 | no | retrospectiva |
| 4 | 854 | 14 | 0.3197 | 0.3185 | 0.3347 | -0.004 | -0.12 | no | retrospectiva |
| 5 | 793 | 13 | 0.3359 | 0.3428 | 0.3414 | 0.02 | 0.61 | no | retrospectiva |
| 6 | 732 | 12 | 0.3431 | 0.3694 | 0.3419 | 0.071 | 1.96 | no | retrospectiva |
| 7 | 671 | 11 | 0.3456 | 0.3857 | 0.3445 | 0.104 | 2.28 | no | retrospectiva |

### Distancia al frente térmico más cercano (km) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 420 | 4 | 0 | 0 | — | — | 0 | no | prospectiva |
| 1 | 315 | 3 | 1.38 | 3.8968 | — | 0.646 | 4.01 | no | prospectiva |
| 2 | 210 | 2 | 2.7038 | 6.3114 | — | 0.572 | 3.67 | no | prospectiva |
| 3 | 105 | 1 | 3.8676 | 5.4181 | — | 0.286 | — | no | prospectiva |

### Claridad del agua en la cámara (clases; error en clases) (ES) — retrospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1395 | 38 | 0.648 | 0.6416 | 0.6925 | -0.01 | -0.27 | no | retrospectiva |
| 1 | 1357 | 37 | 0.6728 | 0.6735 | 0.6898 | 0.001 | 0.07 | no | retrospectiva |
| 2 | 1319 | 36 | 0.6892 | 0.6975 | 0.6899 | 0.012 | 0.35 | no | retrospectiva |
| 3 | 1283 | 35 | 0.6976 | 0.675 | 0.6906 | -0.033 | -0.64 | no | retrospectiva |

<!-- /evaluacion:es -->

<!-- evaluacion:nz -->
## Nueva Zelanda — evaluación del 2026-12-13

### Temperatura del agua (°C) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 268 | 4 | 0.0454 | 0.1648 | 0.737 | 0.724 | 5.76 | no | prospectiva |
| 1 | 201 | 3 | 0.0736 | 0.2565 | 0.7753 | 0.713 | 4.53 | no | prospectiva |
| 2 | 134 | 2 | 0.0973 | 0.3588 | 0.8187 | 0.729 | 4.21 | no | prospectiva |
| 3 | 67 | 1 | 0.1112 | 0.4025 | 0.8632 | 0.724 | — | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 264 | 4 | 0.0455 | 0.1801 | 0.737 | 0.748 | 3.85 | no | prospectiva |
| 1 | 198 | 3 | 0.0737 | 0.3072 | 0.7752 | 0.76 | 5.09 | no | prospectiva |
| 2 | 132 | 2 | 0.0983 | 0.4408 | 0.8187 | 0.777 | 4.2 | no | prospectiva |
| 3 | 66 | 1 | 0.1123 | 0.5082 | 0.8632 | 0.779 | — | no | prospectiva |

### Ola de calor marina / agua más fría de lo normal (Hobday) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 264 | 4 | 0 | 0.0038 | 0.0189 | 1 | 1 | no | prospectiva |
| 1 | 198 | 3 | 0 | 0.0051 | 0.0202 | 1 | 1 | no | prospectiva |
| 2 | 132 | 2 | 0 | 0.0076 | 0.0227 | 1 | 1 | no | prospectiva |
| 3 | 66 | 1 | 0 | 0.0152 | 0.0303 | 1 | — | no | prospectiva |

### Clorofila del satélite (mg/m³; error en log10) (NZ) — retrospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1072 | 16 | 0.1336 | 0.1509 | 0.1486 | 0.114 | 5.22 | sí | retrospectiva |
| 1 | 1005 | 15 | 0.1418 | 0.1674 | 0.1495 | 0.153 | 7.09 | sí | retrospectiva |
| 2 | 938 | 14 | 0.1465 | 0.1726 | 0.152 | 0.151 | 5.37 | sí | retrospectiva |
| 3 | 871 | 13 | 0.1492 | 0.1752 | 0.1535 | 0.148 | 6.21 | sí | retrospectiva |
| 4 | 804 | 12 | 0.1538 | 0.1843 | 0.1556 | 0.165 | 6.44 | sí | retrospectiva |
| 5 | 737 | 11 | 0.1567 | 0.1911 | 0.157 | 0.18 | 5.27 | sí | retrospectiva |
| 6 | 670 | 10 | 0.1585 | 0.1944 | 0.1581 | 0.185 | 4.32 | no | retrospectiva |
| 7 | 603 | 9 | 0.1588 | 0.1896 | 0.1591 | 0.163 | 3.4 | no | retrospectiva |

### Distancia al frente térmico más cercano (km) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 340 | 5 | 0 | 0 | — | — | 0 | no | prospectiva |
| 1 | 272 | 4 | 1.4548 | 5.707 | — | 0.745 | 4.92 | no | prospectiva |
| 2 | 204 | 3 | 2.3951 | 7.8897 | — | 0.696 | 7.06 | no | prospectiva |
| 3 | 136 | 2 | 5.0904 | 7.911 | — | 0.357 | 3.69 | no | prospectiva |
| 4 | 68 | 1 | 3.0588 | 6.2544 | — | 0.511 | — | no | prospectiva |

<!-- /evaluacion:nz -->
