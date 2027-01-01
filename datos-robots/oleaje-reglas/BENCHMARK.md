# Benchmark de la ola en la orilla (2027-01-01)

Robot aprender-ola-rompiente.yml, sin IA. «Costaviva física» se mide fuera de muestra (validación cruzada por días).

> Sin las etiquetas de Mikel ni de los usuarios (falta SUPABASE_SERVICE_ROLE_KEY): solo etiquetas de Claude y lecturas de cámara.

## Contra las etiquetas (personas y Claude mirando la foto)



Cada celda: error medio absoluto · sesgo · % con error ≤ 0,5 m.

| Mar | Modelo tal cual (apps) | Boya costera | Costaviva hasta hoy | Costaviva física (nuevo) | Física sin su cámara |
|---|---|---|---|---|---|
| Todo (868) | 1,22 m · +1,16 · 31 % | 1,58 m · +1,52 · 22 % | 0,31 m · -0,18 · 78 % | 0,31 m · +0,13 · 83 % | 0,37 m · +0,15 · 75 % |
| Pequeño (< 1,5 m fuera) | 0,47 m · +0,36 · 59 % | 0,6 m · +0,43 · 50 % | 0,19 m · -0,12 · 88 % | 0,2 m · +0,01 · 96 % | 0,27 m · +0,02 · 87 % |
| Mediano (1,5–3 m) | 1,35 m · +1,31 · 13 % | 1,47 m · +1,47 · 12 % | 0,38 m · -0,26 · 70 % | 0,37 m · +0,2 · 79 % | 0,42 m · +0,17 · 69 % |
| Grande (≥ 3 m) | 2,76 m · +2,76 · 0 % | 2,88 m · +2,88 · 5 % | 0,47 m · -0,15 · 70 % | 0,45 m · +0,29 · 60 % | 0,53 m · +0,39 · 55 % |

| Cámara | n | Modelo tal cual (apps) | Boya costera | Costaviva hasta hoy | Costaviva física (nuevo) | Física sin su cámara |
|---|---|---|---|---|---|---|
| bakio | 34 | 1,15 m · +1 · 38 % | 0,93 m · +0,65 · 53 % | 0,69 m · -0,5 · 30 % | 0,37 m · +0,01 · 78 % | 0,37 m · -0,04 · 80 % |
| berria | 85 | 0,94 m · +0,92 · 38 % | 1,29 m · +1,28 · 22 % | 0,87 m · -0,87 · 19 % | 0,51 m · +0,18 · 63 % | 0,54 m · +0,27 · 51 % |
| castrourdiales | 83 | 1,63 m · +1,63 · 13 % | 1,87 m · +1,87 · 9 % | 0,21 m · -0,08 · 96 % | 0,35 m · +0,17 · 75 % | 1,03 m · +1,03 · 18 % |
| deba | 33 | 0,95 m · +0,93 · 30 % | 1,79 m · +1,79 · 4 % | 0,28 m · -0,07 · 93 % | 0,21 m · -0,07 · 98 % | 0,21 m · -0,12 · 98 % |
| donostia | 11 | 2,24 m · +2,24 · 18 % | 2,15 m · +2,15 · 18 % | 0,42 m · -0,42 · 29 % | 0,6 m · +0,6 · 35 % | 0,67 m · +0,67 · 24 % |
| hondarribia | 99 | 2,13 m · +2,13 · 7 % | 2,18 m · +2,18 · 7 % | 0,16 m · +0,14 · 99 % | 0,14 m · +0,07 · 98 % | 0,3 m · +0,28 · 74 % |
| mundaka | 12 | 0,74 m · +0,72 · 28 % | 0,95 m · +0,9 · 28 % | 0,38 m · -0,29 · 83 % | 0,33 m · -0,13 · 72 % | 0,32 m · -0,14 · 72 % |
| mutriku | 0 | — | — | — | — | — |
| nz-aramoana | 76 | 0,74 m · +0,74 · 29 % | — | 0,19 m · +0,12 · 92 % | 0,16 m · -0,12 · 99 % | 0,17 m · -0,14 · 99 % |
| nz-napier | 114 | 0,15 m · +0,03 · 99 % | — | 0,13 m · -0,06 · 98 % | 0,22 m · +0,06 · 98 % | 0,24 m · +0,09 · 95 % |
| nz-riverton | 147 | 1,61 m · +1,61 · 4 % | — | 0,07 m · +0,03 · 100 % | 0,31 m · +0,31 · 86 % | 0,12 m · -0,11 · 100 % |
| orio | 4 | 0,77 m · +0,77 · 75 % | 1,16 m · +1,16 · 25 % | 0,2 m · -0,14 · 100 % | 0,38 m · +0,38 · 75 % | 0,38 m · +0,38 · 75 % |
| sopelana | 58 | 0,81 m · +0,55 · 50 % | 0,78 m · +0,49 · 45 % | 0,7 m · -0,65 · 35 % | 0,48 m · +0,08 · 63 % | 0,56 m · -0,31 · 51 % |
| zarautz | 93 | 0,73 m · +0,52 · 51 % | 1,31 m · +1,26 · 34 % | 0,51 m · -0,51 · 55 % | 0,4 m · +0,21 · 73 % | 0,41 m · +0,24 · 72 % |
| zumaia | 19 | 1,34 m · +1,16 · 25 % | 1,75 m · +1,74 · 21 % | 0,67 m · -0,67 · 29 % | 0,44 m · +0,12 · 54 % | 0,44 m · +0,12 · 54 % |

## Contra las lecturas de las cámaras calibradas

Las lecturas de cámara se calibran en parte con la boya: sirven de control, no de verdad principal.

Cada celda: error medio absoluto · sesgo · % con error ≤ 0,5 m.

| Mar | Modelo tal cual (apps) | Boya costera | Costaviva hasta hoy | Costaviva física (nuevo) | Física sin su cámara |
|---|---|---|---|---|---|
| Todo (240) | 0,4 m · +0,21 · 75 % | 1,37 m · +0,74 · 21 % | 1,35 m · -1,3 · 5 % | 1,06 m · -1,04 · 6 % | 1,43 m · -1,41 · 6 % |
| Pequeño (< 1,5 m fuera) | 0,27 m · -0,13 · 94 % | 0,76 m · +0,6 · 25 % | 1,05 m · -1,01 · 17 % | 0,97 m · -0,94 · 13 % | 1,23 m · -1,2 · 10 % |
| Mediano (1,5–3 m) | 0,38 m · +0,25 · 72 % | 0,91 m · -0,22 · 30 % | 1,42 m · -1,42 · 2 % | 1,1 m · -1,09 · 3 % | 1,51 m · -1,5 · 3 % |
| Grande (≥ 3 m) | 2,2 m · +2,2 · 0 % | 2,76 m · +2,76 · 0 % | 1,52 m · +0,32 · 0 % | 0,32 m · +0,05 · 80 % | 0,32 m · +0,05 · 80 % |

| Cámara | n | Modelo tal cual (apps) | Boya costera | Costaviva hasta hoy | Costaviva física (nuevo) | Física sin su cámara |
|---|---|---|---|---|---|---|
| bakio | 0 | — | — | — | — | — |
| berria | 0 | — | — | — | — | — |
| castrourdiales | 0 | — | — | — | — | — |
| deba | 6 | 1,96 m · -1,96 · 0 % | 1,06 m · -0,88 · 17 % | 2,98 m · -2,98 · 0 % | 2,92 m · -2,92 · 0 % | 2,95 m · -2,95 · 0 % |
| donostia | 2 | 2,6 m · +2,6 · 0 % | 2,36 m · +2,36 · 0 % | 0,9 m · -0,9 · 0 % | 0,13 m · -0,06 · 100 % | 0,13 m · -0,06 · 100 % |
| hondarribia | 2 | 1,13 m · +1,13 · 0 % | 1,22 m · +1,22 · 0 % | 0,12 m · +0,12 · 100 % | 0,14 m · +0,14 · 100 % | 0,29 m · +0,29 · 100 % |
| mundaka | 0 | — | — | — | — | — |
| mutriku | 2 | 2,3 m · +2,3 · 0 % | 3,53 m · +3,53 · 0 % | 2,3 m · +2,3 · 0 % | 0,42 m · +0,42 · 50 % | 0,42 m · +0,42 · 50 % |
| nz-aramoana | 5 | 0,24 m · -0,01 · 100 % | — | 0,65 m · -0,65 · 60 % | 0,72 m · -0,72 · 20 % | 0,74 m · -0,74 · 0 % |
| nz-napier | 2 | 0,26 m · +0,07 · 100 % | — | 0,26 m · -0,01 · 100 % | 0,25 m · +0,24 · 100 % | 0,25 m · +0,24 · 100 % |
| nz-riverton | 214 | 0,31 m · +0,22 · 79 % | — | 1,36 m · -1,36 · 0 % | 1,07 m · -1,07 · 0 % | 1,49 m · -1,49 · 0 % |
| orio | 6 | 0,46 m · +0,39 · 67 % | 0,78 m · +0,71 · 50 % | 0,63 m · -0,51 · 50 % | 0,22 m · -0,05 · 100 % | 0,22 m · -0,05 · 100 % |
| sopelana | 0 | — | — | — | — | — |
| zarautz | 1 | 0,68 m · +0,68 · 0 % | 0,73 m · +0,73 · 0 % | 0,39 m · +0,39 · 100 % | 0,12 m · +0,12 · 100 % | 0,12 m · +0,12 · 100 % |
| zumaia | 0 | — | — | — | — | — |

## Parámetros aprendidos

Global: K 0.935, hb 2.65 m, sigma 0.66 (n=1108).

| Tramo | K | hb (m) | sigma | n | días | fiabilidad (peq/med/gra) | se usa |
|---|---|---|---|---|---|---|---|
| bakio | 0.935 | 3 | 0.36 | 34 | 20 | 83 / 71 / 83 % | física |
| berria | 0.696 | 3 | 0.42 | 85 | 45 | 91 / 71 / 17 % | física |
| castrourdiales | 0.287 | 2.33 | 0.4 | 83 | 47 | 98 / 80 / 58 % | coeficiente de costa |
| deba | 0.935 | 3 | 0.47 | 39 | 32 | 95 / 100 / 55 % | física |
| donostia | 0.935 | 2.06 | 0.27 | 13 | 5 | 87 / 69 / 55 % | física |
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

93 % de las 1108 observaciones cierran (la física de fuera a la orilla y la inversa de la orilla a fuera cuadran dentro de su incertidumbre). Sin cerrar: 41 explicadas, 42 abiertas.

Causas más probables de lo que no cierra: observacion 76, parametro_tramo 3, ninguna 2, fondo 1, modelo_fuera 1.

Correcciones por sector aceptadas (mejoran en las dos mitades de días): hondarribia NW ×0,893 (0,144 → 0,126 m, n=97); sopelana NW ×0,899 (0,493 → 0,448 m, n=57); bakio NW ×0,913 (0,359 → 0,346 m, n=33); zarautz NW ×0,859 (0,388 → 0,301 m, n=81); castrourdiales NW ×0,785 (0,368 → 0,275 m, n=68); berria NW ×0,798 (0,575 → 0,464 m, n=71); nz-riverton W ×0,6 (0,369 → 0,126 m, n=85); nz-napier E ×0,72 (0,199 → 0,117 m, n=43); nz-napier SE ×0,795 (0,2 → 0,136 m, n=39); nz-riverton SW ×0,604 (0,237 → 0,085 m, n=60); nz-aramoana S ×1,6 (0,138 → 0,076 m, n=29); nz-aramoana SW ×1,414 (0,176 → 0,111 m, n=10); nz-aramoana E ×1,48 (0,183 → 0,114 m, n=13); nz-aramoana SE ×1,6 (0,18 → 0,108 m, n=11); donostia NW ×0,816 (0,601 → 0,296 m, n=11).
Descartadas: 4.

Desacuerdos para el comité: 0.
