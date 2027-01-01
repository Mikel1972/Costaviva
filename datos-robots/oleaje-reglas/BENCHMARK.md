# Benchmark de la ola en la orilla (2027-01-01)

Robot aprender-ola-rompiente.yml, sin IA. «Costaviva física» se mide fuera de muestra (validación cruzada por días).

> Sin las etiquetas de Mikel ni de los usuarios (falta SUPABASE_SERVICE_ROLE_KEY): solo etiquetas de Claude y lecturas de cámara.

## Contra las etiquetas (personas y Claude mirando la foto)



Cada celda: error medio absoluto · sesgo · % con error ≤ 0,5 m.

| Mar | Modelo tal cual (apps) | Boya costera | Costaviva hasta hoy | Costaviva física (nuevo) | Física sin su cámara |
|---|---|---|---|---|---|
| Todo (860) | 1,2 m · +1,14 · 31 % | 1,56 m · +1,5 · 22 % | 0,33 m · -0,15 · 78 % | 0,31 m · +0,13 · 83 % | 0,37 m · +0,15 · 75 % |
| Pequeño (< 1,5 m fuera) | 0,47 m · +0,36 · 59 % | 0,6 m · +0,43 · 50 % | 0,19 m · -0,12 · 88 % | 0,2 m · +0,01 · 96 % | 0,26 m · +0,03 · 88 % |
| Mediano (1,5–3 m) | 1,35 m · +1,31 · 13 % | 1,47 m · +1,47 · 12 % | 0,38 m · -0,26 · 70 % | 0,37 m · +0,19 · 79 % | 0,42 m · +0,18 · 69 % |
| Grande (≥ 3 m) | 2,76 m · +2,75 · 0 % | 2,87 m · +2,87 · 5 % | 0,56 m · 0 · 71 % | 0,47 m · +0,3 · 59 % | 0,53 m · +0,4 · 55 % |

| Cámara | n | Modelo tal cual (apps) | Boya costera | Costaviva hasta hoy | Costaviva física (nuevo) | Física sin su cámara |
|---|---|---|---|---|---|---|
| bakio | 33 | 1,09 m · +0,95 · 39 % | 0,88 m · +0,6 · 54 % | 0,69 m · -0,51 · 29 % | 0,37 m · 0 · 80 % | 0,37 m · -0,05 · 80 % |
| berria | 84 | 0,93 m · +0,91 · 39 % | 1,27 m · +1,25 · 23 % | 0,87 m · -0,87 · 18 % | 0,51 m · +0,18 · 63 % | 0,54 m · +0,26 · 52 % |
| castrourdiales | 82 | 1,62 m · +1,62 · 13 % | 1,86 m · +1,86 · 9 % | 0,21 m · -0,07 · 97 % | 0,35 m · +0,17 · 74 % | 1,03 m · +1,03 · 17 % |
| deba | 33 | 0,95 m · +0,93 · 30 % | 1,79 m · +1,79 · 4 % | 0,28 m · -0,07 · 93 % | 0,21 m · -0,07 · 98 % | 0,21 m · -0,12 · 98 % |
| donostia | 10 | 2,14 m · +2,14 · 20 % | 2,06 m · +2,06 · 20 % | 1,96 m · +1,85 · 33 % | 0,61 m · +0,58 · 33 % | 0,72 m · +0,72 · 13 % |
| hondarribia | 98 | 2,1 m · +2,1 · 7 % | 2,16 m · +2,16 · 7 % | 0,16 m · +0,13 · 99 % | 0,15 m · +0,08 · 98 % | 0,29 m · +0,28 · 75 % |
| mundaka | 12 | 0,74 m · +0,72 · 28 % | 0,95 m · +0,9 · 28 % | 0,38 m · -0,29 · 83 % | 0,33 m · -0,13 · 72 % | 0,33 m · -0,13 · 72 % |
| nz-aramoana | 76 | 0,74 m · +0,74 · 29 % | — | 0,19 m · +0,11 · 92 % | 0,16 m · -0,12 · 99 % | 0,16 m · -0,13 · 99 % |
| nz-napier | 114 | 0,15 m · +0,03 · 99 % | — | 0,13 m · -0,06 · 98 % | 0,22 m · +0,06 · 98 % | 0,24 m · +0,09 · 95 % |
| nz-riverton | 147 | 1,61 m · +1,61 · 4 % | — | 0,07 m · +0,03 · 100 % | 0,31 m · +0,31 · 86 % | 0,12 m · -0,11 · 100 % |
| orio | 3 | 0,37 m · +0,37 · 100 % | 0,63 m · +0,63 · 33 % | 0,12 m · -0,04 · 100 % | 0,42 m · +0,42 · 67 % | 0,42 m · +0,42 · 67 % |
| sopelana | 57 | 0,79 m · +0,53 · 51 % | 0,77 m · +0,48 · 45 % | 0,7 m · -0,65 · 34 % | 0,49 m · +0,08 · 62 % | 0,54 m · -0,25 · 55 % |
| zarautz | 92 | 0,72 m · +0,5 · 52 % | 1,28 m · +1,24 · 35 % | 0,51 m · -0,5 · 56 % | 0,4 m · +0,21 · 73 % | 0,41 m · +0,24 · 71 % |
| zumaia | 19 | 1,34 m · +1,16 · 25 % | 1,75 m · +1,74 · 21 % | 0,67 m · -0,67 · 29 % | 0,44 m · +0,12 · 54 % | 0,44 m · +0,12 · 54 % |

## Contra las lecturas de las cámaras calibradas

Las lecturas de cámara se calibran en parte con la boya: sirven de control, no de verdad principal.

Cada celda: error medio absoluto · sesgo · % con error ≤ 0,5 m.

| Mar | Modelo tal cual (apps) | Boya costera | Costaviva hasta hoy | Costaviva física (nuevo) | Física sin su cámara |
|---|---|---|---|---|---|
| Todo (235) | 0,36 m · +0,17 · 76 % | 0,87 m · +0,01 · 29 % | 1,34 m · -1,33 · 5 % | 1,07 m · -1,06 · 5 % | 1,45 m · -1,44 · 5 % |
| Pequeño (< 1,5 m fuera) | 0,27 m · -0,13 · 94 % | 0,76 m · +0,6 · 25 % | 1,05 m · -1,01 · 17 % | 0,97 m · -0,95 · 13 % | 1,23 m · -1,19 · 13 % |
| Mediano (1,5–3 m) | 0,38 m · +0,25 · 72 % | 0,91 m · -0,22 · 30 % | 1,42 m · -1,42 · 2 % | 1,1 m · -1,09 · 3 % | 1,51 m · -1,5 · 3 % |
| Grande (≥ 3 m) | — | — | — | — | — |

| Cámara | n | Modelo tal cual (apps) | Boya costera | Costaviva hasta hoy | Costaviva física (nuevo) | Física sin su cámara |
|---|---|---|---|---|---|---|
| bakio | 0 | — | — | — | — | — |
| berria | 0 | — | — | — | — | — |
| castrourdiales | 0 | — | — | — | — | — |
| deba | 6 | 1,96 m · -1,96 · 0 % | 1,06 m · -0,88 · 17 % | 2,98 m · -2,98 · 0 % | 2,92 m · -2,92 · 0 % | 2,95 m · -2,95 · 0 % |
| donostia | 0 | — | — | — | — | — |
| hondarribia | 2 | 1,13 m · +1,13 · 0 % | 1,22 m · +1,22 · 0 % | 0,12 m · +0,12 · 100 % | 0,14 m · +0,14 · 100 % | 0,29 m · +0,29 · 100 % |
| mundaka | 0 | — | — | — | — | — |
| nz-aramoana | 5 | 0,24 m · -0,01 · 100 % | — | 0,65 m · -0,65 · 60 % | 0,72 m · -0,72 · 20 % | 0,72 m · -0,72 · 20 % |
| nz-napier | 2 | 0,26 m · +0,07 · 100 % | — | 0,26 m · -0,01 · 100 % | 0,25 m · +0,24 · 100 % | 0,25 m · +0,24 · 100 % |
| nz-riverton | 214 | 0,31 m · +0,22 · 79 % | — | 1,36 m · -1,36 · 0 % | 1,07 m · -1,07 · 0 % | 1,49 m · -1,49 · 0 % |
| orio | 5 | 0,31 m · +0,22 · 80 % | 0,53 m · +0,45 · 60 % | 0,52 m · -0,37 · 60 % | 0,16 m · -0,03 · 100 % | 0,16 m · +0,04 · 100 % |
| sopelana | 0 | — | — | — | — | — |
| zarautz | 1 | 0,68 m · +0,68 · 0 % | 0,73 m · +0,73 · 0 % | 0,39 m · +0,39 · 100 % | 0,12 m · +0,12 · 100 % | 0,12 m · +0,12 · 100 % |
| zumaia | 0 | — | — | — | — | — |

## Parámetros aprendidos

Global: K 0.935, hb 2.65 m, sigma 0.66 (n=1095).

| Tramo | K | hb (m) | sigma | n | días | fiabilidad (peq/med/gra) | se usa |
|---|---|---|---|---|---|---|---|
| bakio | 0.935 | 3 | 0.36 | 33 | 19 | 83 / 71 / 82 % | física |
| berria | 0.696 | 3 | 0.42 | 84 | 44 | 85 / 61 / 29 % | física |
| castrourdiales | 0.287 | 2.33 | 0.4 | 82 | 46 | 98 / 71 / 35 % | coeficiente de costa |
| deba | 0.935 | 3 | 0.47 | 39 | 32 | 95 / 100 / 55 % | física |
| donostia | 0.935 | 1.81 | 0.27 | 10 | 5 | 88 / 69 / 55 % | física |
| hondarribia | 0.768 | 2.65 | 0.47 | 100 | 48 | 100 / 100 / 96 % | física |
| mundaka | 0.935 | 2.65 | 0.31 | 12 | 9 | 88 / 69 / 55 % | física |
| nz-aramoana | 0.935 | 2.65 | 1 | 81 | 47 | 99 / 69 / 55 % | física |
| nz-napier | 0.847 | 2.65 | 0.58 | 116 | 59 | 98 / 69 / 55 % | coeficiente de costa |
| nz-riverton | 2.5 | 2.65 | 1.12 | 361 | 73 | 100 / 92 / 7 % | coeficiente de costa |
| orio | 0.935 | 2.65 | 0.43 | 8 | 5 | 88 / 69 / 55 % | física |
| sopelana | 0.935 | 3.4 | 0.38 | 57 | 37 | 86 / 53 / 38 % | física |
| zarautz | 0.935 | 2.65 | 0.35 | 93 | 49 | 95 / 57 / 47 % | física |
| zumaia | 0.935 | 2.65 | 0.36 | 19 | 13 | 88 / 69 / 55 % | física |

Fiabilidad global (puntos sin cámara): 88 / 69 / 55 %.
