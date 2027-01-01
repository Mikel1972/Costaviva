# Benchmark de la ola en la orilla (2027-01-01)

Robot aprender-ola-rompiente.yml, sin IA. «Costaviva física» se mide fuera de muestra (validación cruzada por días).

> Sin las etiquetas de Mikel ni de los usuarios (falta SUPABASE_SERVICE_ROLE_KEY): solo etiquetas de Claude y lecturas de cámara.

## Contra las etiquetas (personas y Claude mirando la foto)



Cada celda: error medio absoluto · sesgo · % con error ≤ 0,5 m · % con error ≤ 0,3 m.

| Mar | Modelo tal cual (apps) | Boya costera | Costaviva hasta hoy | Costaviva física (nuevo) | Física sin su cámara | Lo que ves en Windy/Windguru (modelo GFS Wave / WW3 de NOAA) |
|---|---|---|---|---|---|---|
| Todo (868) | 1,22 m · +1,16 · 31 % · 18 % | 1,58 m · +1,52 · 22 % · 14 % | 0,31 m · -0,18 · 78 % · 67 % | 0,31 m · +0,13 · 83 % · 64 % | 0,37 m · +0,15 · 75 % · 60 % | 1,4 m · +1,36 · 28 % · 15 % |
| Pequeño (< 1,5 m fuera) | 0,47 m · +0,36 · 59 % · 37 % | 0,6 m · +0,43 · 50 % · 34 % | 0,19 m · -0,12 · 88 % · 78 % | 0,2 m · +0,01 · 96 % · 81 % | 0,27 m · +0,02 · 87 % · 72 % | 0,64 m · +0,57 · 51 % · 28 % |
| Mediano (1,5–3 m) | 1,35 m · +1,31 · 13 % · 6 % | 1,47 m · +1,47 · 12 % · 7 % | 0,38 m · -0,26 · 70 % · 59 % | 0,37 m · +0,2 · 79 % · 50 % | 0,42 m · +0,17 · 69 % · 57 % | 1,49 m · +1,45 · 13 % · 7 % |
| Grande (≥ 3 m) | 2,76 m · +2,76 · 0 % · 0 % | 2,88 m · +2,88 · 5 % · 1 % | 0,47 m · -0,15 · 70 % · 54 % | 0,45 m · +0,29 · 60 % · 51 % | 0,53 m · +0,39 · 55 % · 39 % | 3,06 m · +3,06 · 0 % · 0 % |

| Cámara | n | Modelo tal cual (apps) | Boya costera | Costaviva hasta hoy | Costaviva física (nuevo) | Física sin su cámara | Lo que ves en Windy/Windguru (modelo GFS Wave / WW3 de NOAA) |
|---|---|---|---|---|---|---|---|
| bakio | 34 | 1,15 m · +1 · 38 % · 36 % | 0,93 m · +0,65 · 53 % · 41 % | 0,69 m · -0,5 · 30 % · 24 % | 0,37 m · +0,01 · 78 % · 50 % | 0,38 m · -0,04 · 74 % · 46 % | 1,37 m · +1,27 · 28 % · 26 % |
| berria | 85 | 0,94 m · +0,92 · 38 % · 15 % | 1,29 m · +1,28 · 22 % · 12 % | 0,87 m · -0,87 · 19 % · 13 % | 0,51 m · +0,18 · 63 % · 47 % | 0,54 m · +0,27 · 51 % · 36 % | 1,91 m · +1,87 · 8 % · 4 % |
| castrourdiales | 83 | 1,63 m · +1,63 · 13 % · 5 % | 1,87 m · +1,87 · 9 % · 5 % | 0,21 m · -0,08 · 96 % · 79 % | 0,35 m · +0,17 · 75 % · 52 % | 1,03 m · +1,03 · 18 % · 7 % | 2,33 m · +2,31 · 5 % · 1 % |
| deba | 33 | 0,95 m · +0,93 · 30 % · 17 % | 1,79 m · +1,79 · 4 % · 4 % | 0,28 m · -0,07 · 93 % · 63 % | 0,21 m · -0,07 · 98 % · 74 % | 0,21 m · -0,12 · 98 % · 72 % | 1,91 m · +1,91 · 4 % · 4 % |
| donostia | 11 | 2,24 m · +2,24 · 18 % · 0 % | 2,15 m · +2,15 · 18 % · 0 % | 0,42 m · -0,42 · 29 % · 18 % | 0,6 m · +0,6 · 35 % · 18 % | 0,67 m · +0,67 · 24 % · 0 % | 2,04 m · +2,04 · 18 % · 0 % |
| hondarribia | 99 | 2,13 m · +2,13 · 7 % · 0 % | 2,18 m · +2,18 · 7 % · 3 % | 0,16 m · +0,14 · 99 % · 90 % | 0,14 m · +0,07 · 98 % · 97 % | 0,3 m · +0,28 · 74 % · 49 % | 2,12 m · +2,1 · 9 % · 3 % |
| mundaka | 12 | 0,74 m · +0,72 · 28 % · 17 % | 0,95 m · +0,9 · 28 % · 22 % | 0,38 m · -0,29 · 83 % · 28 % | 0,33 m · -0,13 · 72 % · 67 % | 0,32 m · -0,14 · 72 % · 67 % | 0,91 m · +0,74 · 22 % · 0 % |
| mutriku | 0 | — | — | — | — | — | — |
| nz-aramoana | 76 | 0,74 m · +0,74 · 29 % · 3 % | — | 0,19 m · +0,12 · 92 % · 88 % | 0,16 m · -0,12 · 99 % · 94 % | 0,17 m · -0,14 · 99 % · 94 % | 1,01 m · +1,01 · 18 % · 2 % |
| nz-napier | 114 | 0,15 m · +0,03 · 99 % · 88 % | — | 0,13 m · -0,06 · 98 % · 85 % | 0,22 m · +0,06 · 98 % · 77 % | 0,24 m · +0,09 · 95 % · 77 % | 0,42 m · +0,35 · 71 % · 50 % |
| nz-riverton | 147 | 1,61 m · +1,61 · 4 % · 0 % | — | 0,07 m · +0,03 · 100 % · 96 % | 0,31 m · +0,31 · 86 % · 52 % | 0,12 m · -0,11 · 100 % · 100 % | 0,84 m · +0,84 · 42 % · 20 % |
| orio | 4 | 0,77 m · +0,77 · 75 % · 25 % | 1,16 m · +1,16 · 25 % · 0 % | 0,2 m · -0,14 · 100 % · 75 % | 0,38 m · +0,38 · 75 % · 25 % | 0,38 m · +0,38 · 75 % · 25 % | 1,22 m · +1,22 · 25 % · 0 % |
| sopelana | 58 | 0,81 m · +0,55 · 50 % · 26 % | 0,78 m · +0,49 · 45 % · 31 % | 0,7 m · -0,65 · 35 % · 19 % | 0,48 m · +0,08 · 63 % · 36 % | 0,55 m · -0,31 · 51 % · 31 % | 1,06 m · +0,9 · 40 % · 27 % |
| zarautz | 93 | 0,73 m · +0,52 · 51 % · 32 % | 1,31 m · +1,26 · 34 % · 23 % | 0,51 m · -0,51 · 55 % · 31 % | 0,4 m · +0,21 · 73 % · 55 % | 0,41 m · +0,24 · 72 % · 49 % | 1,42 m · +1,29 · 29 % · 19 % |
| zumaia | 19 | 1,34 m · +1,16 · 25 % · 21 % | 1,75 m · +1,74 · 21 % · 8 % | 0,67 m · -0,67 · 29 % · 25 % | 0,44 m · +0,12 · 54 % · 50 % | 0,44 m · +0,12 · 54 % · 50 % | 2,1 m · +2,07 · 25 % · 17 % |

## Contra las lecturas de las cámaras calibradas

Las lecturas de cámara se calibran en parte con la boya: sirven de control, no de verdad principal.

Cada celda: error medio absoluto · sesgo · % con error ≤ 0,5 m · % con error ≤ 0,3 m.

| Mar | Modelo tal cual (apps) | Boya costera | Costaviva hasta hoy | Costaviva física (nuevo) | Física sin su cámara | Lo que ves en Windy/Windguru (modelo GFS Wave / WW3 de NOAA) |
|---|---|---|---|---|---|---|
| Todo (243) | 0,44 m · +0,25 · 74 % · 58 % | 1,7 m · +1,16 · 18 % · 9 % | 1,34 m · -1,27 · 5 % · 3 % | 1,05 m · -1,02 · 7 % · 4 % | 1,42 m · -1,38 · 6 % · 4 % | 0,76 m · -0,44 · 40 % · 21 % |
| Pequeño (< 1,5 m fuera) | 0,27 m · -0,13 · 94 % · 88 % | 0,76 m · +0,6 · 25 % · 0 % | 1,05 m · -1,01 · 17 % · 6 % | 0,97 m · -0,94 · 13 % · 6 % | 1,23 m · -1,2 · 10 % · 6 % | 0,78 m · -0,59 · 27 % · 10 % |
| Mediano (1,5–3 m) | 0,38 m · +0,25 · 72 % · 53 % | 0,91 m · -0,22 · 30 % · 20 % | 1,42 m · -1,42 · 2 % · 1 % | 1,1 m · -1,09 · 3 % · 3 % | 1,51 m · -1,5 · 3 % · 3 % | 0,65 m · -0,55 · 44 % · 25 % |
| Grande (≥ 3 m) | 2,67 m · +2,67 · 0 % · 0 % | 3,16 m · +3,16 · 0 % · 0 % | 1,36 m · +0,59 · 25 % · 25 % | 0,42 m · +0,25 · 63 % · 25 % | 0,42 m · +0,25 · 63 % · 25 % | 3,15 m · +3,15 · 0 % · 0 % |

| Cámara | n | Modelo tal cual (apps) | Boya costera | Costaviva hasta hoy | Costaviva física (nuevo) | Física sin su cámara | Lo que ves en Windy/Windguru (modelo GFS Wave / WW3 de NOAA) |
|---|---|---|---|---|---|---|---|
| bakio | 0 | — | — | — | — | — | — |
| berria | 0 | — | — | — | — | — | — |
| castrourdiales | 0 | — | — | — | — | — | — |
| deba | 6 | 1,96 m · -1,96 · 0 % · 0 % | 1,06 m · -0,88 · 17 % · 0 % | 2,98 m · -2,98 · 0 % · 0 % | 2,92 m · -2,92 · 0 % · 0 % | 2,95 m · -2,95 · 0 % · 0 % | 2 m · -2 · 17 % · 0 % |
| donostia | 4 | 3,12 m · +3,12 · 0 % · 0 % | 2,96 m · +2,96 · 0 % · 0 % | 0,51 m · -0,44 · 50 % · 50 % | 0,28 m · +0,19 · 75 % · 50 % | 0,28 m · +0,19 · 75 % · 50 % | 2,88 m · +2,88 · 0 % · 0 % |
| hondarribia | 2 | 1,13 m · +1,13 · 0 % · 0 % | 1,22 m · +1,22 · 0 % · 0 % | 0,12 m · +0,12 · 100 % · 100 % | 0,14 m · +0,14 · 100 % · 100 % | 0,29 m · +0,29 · 100 % · 100 % | 1,2 m · +1,2 · 0 % · 0 % |
| mundaka | 0 | — | — | — | — | — | — |
| mutriku | 3 | 2,54 m · +2,54 · 0 % · 0 % | 3,81 m · +3,81 · 0 % · 0 % | 2,54 m · +2,54 · 0 % · 0 % | 0,59 m · +0,59 · 33 % · 0 % | 0,59 m · +0,59 · 33 % · 0 % | 3,88 m · +3,88 · 0 % · 0 % |
| nz-aramoana | 5 | 0,24 m · -0,01 · 100 % · 80 % | — | 0,65 m · -0,65 · 60 % · 0 % | 0,72 m · -0,72 · 20 % · 0 % | 0,74 m · -0,74 · 0 % · 0 % | 0,31 m · +0,21 · 100 % · 40 % |
| nz-napier | 2 | 0,26 m · +0,07 · 100 % · 50 % | — | 0,26 m · -0,01 · 100 % · 100 % | 0,25 m · +0,24 · 100 % · 50 % | 0,25 m · +0,24 · 100 % · 50 % | 0,24 m · +0,21 · 100 % · 50 % |
| nz-riverton | 214 | 0,31 m · +0,22 · 79 % · 62 % | — | 1,36 m · -1,36 · 0 % · 0 % | 1,07 m · -1,07 · 0 % · 0 % | 1,49 m · -1,49 · 0 % · 0 % | 0,65 m · -0,6 · 40 % · 22 % |
| orio | 6 | 0,46 m · +0,39 · 67 % · 67 % | 0,78 m · +0,71 · 50 % · 33 % | 0,63 m · -0,51 · 50 % · 17 % | 0,22 m · -0,05 · 100 % · 67 % | 0,22 m · -0,05 · 100 % · 67 % | 0,85 m · +0,85 · 33 % · 17 % |
| sopelana | 0 | — | — | — | — | — | — |
| zarautz | 1 | 0,68 m · +0,68 · 0 % · 0 % | 0,73 m · +0,73 · 0 % · 0 % | 0,39 m · +0,39 · 100 % · 0 % | 0,12 m · +0,12 · 100 % · 100 % | 0,12 m · +0,12 · 100 % · 100 % | 1,1 m · +1,1 · 0 % · 0 % |
| zumaia | 0 | — | — | — | — | — | — |

## Parámetros aprendidos

Global: K 0.935, hb 2.65 m, sigma 0.66 (n=1111).

| Tramo | K | hb (m) | sigma | n | días | fiabilidad (peq/med/gra) | se usa |
|---|---|---|---|---|---|---|---|
| bakio | 0.935 | 3 | 0.36 | 34 | 20 | 83 / 71 / 83 % | física |
| berria | 0.696 | 3 | 0.42 | 85 | 45 | 91 / 71 / 17 % | física |
| castrourdiales | 0.287 | 2.33 | 0.4 | 83 | 47 | 98 / 80 / 58 % | coeficiente de costa |
| deba | 0.935 | 3 | 0.47 | 39 | 32 | 95 / 100 / 55 % | física |
| donostia | 0.935 | 2.06 | 0.27 | 15 | 5 | 87 / 69 / 55 % | física |
| hondarribia | 0.768 | 2.65 | 0.47 | 101 | 49 | 100 / 100 / 96 % | física |
| mundaka | 0.935 | 2.65 | 0.31 | 12 | 9 | 87 / 69 / 55 % | física |
| nz-aramoana | 0.935 | 2.65 | 1 | 81 | 47 | 99 / 69 / 55 % | física |
| nz-napier | 0.847 | 2.65 | 0.58 | 116 | 59 | 98 / 69 / 55 % | coeficiente de costa |
| nz-riverton | 2.5 | 2.65 | 1.12 | 361 | 73 | 100 / 100 / 100 % | coeficiente de costa |
| orio | 0.935 | 2.65 | 0.35 | 10 | 6 | 87 / 69 / 55 % | física |
| sopelana | 0.935 | 3.4 | 0.37 | 58 | 38 | 71 / 56 / 71 % | física |
| zarautz | 0.935 | 2.65 | 0.35 | 94 | 50 | 90 / 71 / 63 % | física |
| zumaia | 0.935 | 2.65 | 0.36 | 19 | 13 | 87 / 69 / 55 % | física |

Fiabilidad global (puntos sin cámara): 87 / 69 / 55 %.

## Cierre costa ↔ boyas (etapa 2)

92 % de las 1111 observaciones cierran (la física de fuera a la orilla y la inversa de la orilla a fuera cuadran dentro de su incertidumbre). Sin cerrar: 42 explicadas, 42 abiertas.

Causas más probables de lo que no cierra: observacion 77, parametro_tramo 3, ninguna 2, fondo 1, modelo_fuera 1.

Correcciones por sector aceptadas (mejoran en las dos mitades de días): hondarribia NW ×0,893 (0,144 → 0,126 m, n=97); sopelana NW ×0,899 (0,493 → 0,448 m, n=57); bakio NW ×0,913 (0,359 → 0,346 m, n=33); zarautz NW ×0,859 (0,388 → 0,301 m, n=81); castrourdiales NW ×0,785 (0,368 → 0,275 m, n=68); berria NW ×0,798 (0,575 → 0,464 m, n=71); nz-riverton W ×0,6 (0,369 → 0,126 m, n=85); nz-napier E ×0,72 (0,199 → 0,117 m, n=43); nz-napier SE ×0,795 (0,2 → 0,136 m, n=39); nz-riverton SW ×0,604 (0,237 → 0,085 m, n=60); nz-aramoana S ×1,6 (0,138 → 0,076 m, n=29); nz-aramoana SW ×1,414 (0,176 → 0,111 m, n=10); nz-aramoana E ×1,48 (0,183 → 0,114 m, n=13); nz-aramoana SE ×1,6 (0,18 → 0,108 m, n=11); donostia NW ×0,816 (0,601 → 0,296 m, n=11).
Descartadas: 4.

Desacuerdos para el comité: 0.

## Previsión por plazo (lo dicho frente a lo visto después)

Los pronósticos archivados llevan el mar de fuera previsto desde el 2027-01-01: la tabla se llena sola con los días. Cada celda: error medio · % ≤ 0,5 m · % ≤ 0,3 m.

| Plazo | Modelo tal cual | Costaviva antes (coeficiente) | Física |
|---|---|---|---|
| +6 h | — | — | — |
| +24 h | — | — | — |
| +48 h | — | — | — |
| +72 h | — | — | — |

## Previsión por plazo del modelo WW3 (GFS Wave, lo que ves en Windy/Windguru)

Los pronósticos archivados llevan el mar de fuera previsto desde el 2027-01-01: la tabla se llena sola con los días. Cada celda: error medio · % ≤ 0,5 m · % ≤ 0,3 m.

| Plazo | WW3 tal cual | Costaviva antes (coeficiente) | Física con el mar de WW3 |
|---|---|---|---|
| +6 h | — | — | — |
| +24 h | — | — | — |
| +48 h | — | — | — |
| +72 h | — | — | — |

## Ruido de la propia verdad

Dos medidas de la misma orilla con menos de una hora entre ellas: cuánto discrepan. Ningún modelo puede coincidir con la verdad más de lo que la verdad coincide consigo misma.

| Pares | n | diferencia media | mediana | error de una medida (σ) | % ≤ 0,5 m | % ≤ 0,3 m |
|---|---|---|---|---|---|---|
| Cámara con cámara (misma cámara, ≤ 1 h) | 39 | 0,14 m | 0,03 m | 0,13 m | 90 % | 79 % |
| Cámara con etiqueta (Mikel o IA, ≤ 1 h) | 15 | 1,08 m | 1,31 m | 0,96 m | 13 % | 7 % |
| Etiqueta con etiqueta (≤ 1 h) | 0 | — | — | — | — | — |
