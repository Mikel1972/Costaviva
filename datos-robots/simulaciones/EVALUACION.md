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
| 0 | 525 | 5 | 0.0733 | 0.2249 | 0.6539 | 0.674 | 4.83 | no | prospectiva |
| 1 | 420 | 4 | 0.0951 | 0.3235 | 0.6659 | 0.706 | 5.32 | no | prospectiva |
| 2 | 420 | 4 | 0.0952 | 0.3764 | 0.688 | 0.747 | 16.65 | no | prospectiva |
| 3 | 420 | 4 | 0.1037 | 0.4295 | 0.704 | 0.758 | 19.09 | no | prospectiva |
| 4 | 315 | 3 | 0.1469 | 0.4748 | 0.7088 | 0.691 | 30.43 | no | prospectiva |
| 5 | 210 | 2 | 0.1859 | 0.5268 | 0.7155 | 0.647 | 13.96 | no | prospectiva |
| 6 | 105 | 1 | 0.2311 | 0.5818 | 0.7215 | 0.603 | — | no | prospectiva |

### Agua más cálida o más fría de lo normal (°C sobre la media de la fecha) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 525 | 5 | 0.0734 | 0.2125 | 0.6539 | 0.655 | 4.08 | no | prospectiva |
| 1 | 420 | 4 | 0.0951 | 0.3023 | 0.6659 | 0.685 | 4.11 | no | prospectiva |
| 2 | 420 | 4 | 0.0952 | 0.3404 | 0.6879 | 0.72 | 9.38 | no | prospectiva |
| 3 | 420 | 4 | 0.1038 | 0.3697 | 0.704 | 0.719 | 11.25 | no | prospectiva |
| 4 | 315 | 3 | 0.147 | 0.394 | 0.7087 | 0.627 | 8.63 | no | prospectiva |
| 5 | 210 | 2 | 0.1858 | 0.4088 | 0.7155 | 0.545 | 4.08 | no | prospectiva |
| 6 | 105 | 1 | 0.2312 | 0.3899 | 0.7214 | 0.407 | — | no | prospectiva |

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
| 0 | 1159 | 19 | 0.1803 | 0.1788 | 0.2948 | -0.008 | -0.34 | no | retrospectiva |
| 1 | 1098 | 18 | 0.2299 | 0.2314 | 0.3115 | 0.006 | 0.2 | no | retrospectiva |
| 2 | 1037 | 17 | 0.2629 | 0.2628 | 0.3233 | 0 | -0.01 | no | retrospectiva |
| 3 | 976 | 16 | 0.2868 | 0.2767 | 0.3311 | -0.037 | -0.81 | no | retrospectiva |
| 4 | 915 | 15 | 0.3096 | 0.2959 | 0.3419 | -0.046 | -1.15 | no | retrospectiva |
| 5 | 854 | 14 | 0.3344 | 0.3213 | 0.3538 | -0.041 | -0.81 | no | retrospectiva |
| 6 | 793 | 13 | 0.3526 | 0.3539 | 0.3631 | 0.004 | 0.07 | no | retrospectiva |
| 7 | 732 | 12 | 0.3651 | 0.3795 | 0.3703 | 0.038 | 0.7 | no | retrospectiva |

### Distancia al frente térmico más cercano (km) (ES) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 630 | 6 | 0 | 0 | 6.0714 | — | 0 | no | prospectiva |
| 1 | 420 | 4 | 1.5819 | 3.5924 | — | 0.56 | 2.98 | no | prospectiva |
| 2 | 210 | 2 | 2.7038 | 6.3114 | — | 0.572 | 3.67 | no | prospectiva |
| 3 | 210 | 2 | 1.9967 | 5.6086 | — | 0.644 | 1.75 | no | prospectiva |
| 4 | 210 | 2 | 1.591 | 6.6871 | — | 0.762 | 7.66 | no | prospectiva |
| 5 | 210 | 2 | 1.6419 | 7.4057 | — | 0.778 | 4.95 | no | prospectiva |
| 6 | 210 | 2 | 3.0871 | 7.0157 | — | 0.56 | 1.45 | no | prospectiva |
| 7 | 105 | 1 | 3.1705 | 7.5057 | — | 0.578 | — | no | prospectiva |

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
| 0 | 1139 | 17 | 0.135 | 0.1529 | 0.1481 | 0.117 | 3.81 | sí | retrospectiva |
| 1 | 1072 | 16 | 0.146 | 0.1686 | 0.1526 | 0.134 | 4.91 | sí | retrospectiva |
| 2 | 1005 | 15 | 0.1516 | 0.1725 | 0.1558 | 0.121 | 3.84 | sí | retrospectiva |
| 3 | 938 | 14 | 0.155 | 0.1737 | 0.1585 | 0.107 | 3.69 | sí | retrospectiva |
| 4 | 871 | 13 | 0.1581 | 0.1815 | 0.1598 | 0.129 | 5.05 | sí | retrospectiva |
| 5 | 804 | 12 | 0.1612 | 0.1883 | 0.1621 | 0.144 | 6.27 | sí | retrospectiva |
| 6 | 737 | 11 | 0.1624 | 0.1941 | 0.1626 | 0.163 | 5.09 | sí | retrospectiva |
| 7 | 670 | 10 | 0.1629 | 0.1986 | 0.1631 | 0.18 | 5.15 | sí | retrospectiva |

### Distancia al frente térmico más cercano (km) (NZ) — prospectiva

| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 612 | 9 | 0 | 0 | 4.9028 | — | 0 | no | prospectiva |
| 1 | 544 | 8 | 1.0331 | 4.4612 | 5.288 | 0.768 | 6.65 | no | prospectiva |
| 2 | 476 | 7 | 1.9036 | 6.395 | 5.5418 | 0.702 | 7.83 | no | prospectiva |
| 3 | 408 | 6 | 2.637 | 7.1694 | 5.8171 | 0.632 | 6.62 | no | prospectiva |
| 4 | 340 | 5 | 2.3047 | 7.2856 | — | 0.684 | 6.2 | no | prospectiva |
| 5 | 272 | 4 | 2.6853 | 5.8246 | — | 0.539 | 2.48 | no | prospectiva |
| 6 | 204 | 3 | 3.3078 | 5.0466 | — | 0.345 | 5.97 | no | prospectiva |
| 7 | 136 | 2 | 3.5191 | 6.7147 | — | 0.476 | 0.96 | no | prospectiva |
| 8 | 68 | 1 | 3.8809 | 8.575 | — | 0.547 | — | no | prospectiva |

<!-- /evaluacion:nz -->
