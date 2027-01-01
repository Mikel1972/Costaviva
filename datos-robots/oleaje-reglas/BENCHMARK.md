# Benchmark de la ola en la orilla (2027-01-01)

Robot aprender-ola-rompiente.yml, sin IA. «Costaviva física» se mide fuera de muestra (validación cruzada por días).

> Sin las etiquetas de Mikel ni de los usuarios (falta SUPABASE_SERVICE_ROLE_KEY): solo etiquetas de Claude y lecturas de cámara.

## Contra las etiquetas (personas y Claude mirando la foto)



Cada celda: error medio absoluto · sesgo · % con error ≤ 0,5 m.

| Mar | Modelo tal cual (apps) | Boya costera | Costaviva hasta hoy | Costaviva física (nuevo) | Física sin su cámara |
|---|---|---|---|---|---|
| Todo (860) | 1,2 m · +1,14 · 31 % | 1,56 m · +1,5 · 22 % | 0,33 m · -0,15 · 78 % | 0,29 m · +0,12 · 82 % | 0,45 m · +0,05 · 66 % |
| Pequeño (< 1,5 m fuera) | 0,47 m · +0,36 · 59 % | 0,6 m · +0,43 · 50 % | 0,19 m · -0,12 · 88 % | 0,19 m · +0,01 · 93 % | 0,33 m · +0,02 · 77 % |
| Mediano (1,5–3 m) | 1,35 m · +1,31 · 13 % | 1,47 m · +1,47 · 12 % | 0,38 m · -0,26 · 70 % | 0,36 m · +0,17 · 75 % | 0,49 m · +0,02 · 63 % |
| Grande (≥ 3 m) | 2,76 m · +2,75 · 0 % | 2,87 m · +2,87 · 5 % | 0,56 m · 0 · 71 % | 0,39 m · +0,26 · 72 % | 0,64 m · +0,2 · 42 % |

| Cámara | n | Modelo tal cual (apps) | Boya costera | Costaviva hasta hoy | Costaviva física (nuevo) | Física sin su cámara |
|---|---|---|---|---|---|---|
| bakio | 33 | 1,09 m · +0,95 · 39 % | 0,88 m · +0,6 · 54 % | 0,69 m · -0,51 · 29 % | 0,47 m · +0,21 · 55 % | 0,63 m · -0,44 · 47 % |
| berria | 84 | 0,93 m · +0,91 · 39 % | 1,27 m · +1,25 · 23 % | 0,87 m · -0,87 · 18 % | 0,56 m · +0,26 · 54 % | 0,64 m · -0,06 · 38 % |
| castrourdiales | 82 | 1,62 m · +1,62 · 13 % | 1,86 m · +1,86 · 9 % | 0,21 m · -0,07 · 97 % | 0,34 m · +0,13 · 77 % | 1,08 m · +1,08 · 20 % |
| deba | 33 | 0,95 m · +0,93 · 30 % | 1,79 m · +1,79 · 4 % | 0,28 m · -0,07 · 93 % | 0,23 m · +0,04 · 87 % | 0,24 m · -0,03 · 89 % |
| donostia | 10 | 2,14 m · +2,14 · 20 % | 2,06 m · +2,06 · 20 % | 1,96 m · +1,85 · 33 % | 0,35 m · +0,27 · 73 % | 0,46 m · +0,46 · 60 % |
| hondarribia | 98 | 2,1 m · +2,1 · 7 % | 2,16 m · +2,16 · 7 % | 0,16 m · +0,13 · 99 % | 0,13 m · +0,02 · 98 % | 0,34 m · +0,31 · 65 % |
| mundaka | 12 | 0,74 m · +0,72 · 28 % | 0,95 m · +0,9 · 28 % | 0,38 m · -0,29 · 83 % | 0,37 m · -0,01 · 72 % | 0,32 m · -0,09 · 78 % |
| nz-aramoana | 76 | 0,74 m · +0,74 · 29 % | — | 0,19 m · +0,11 · 92 % | 0,13 m · +0,04 · 94 % | 0,15 m · -0,1 · 99 % |
| nz-napier | 114 | 0,15 m · +0,03 · 99 % | — | 0,13 m · -0,06 · 98 % | 0,16 m · -0,1 · 98 % | 0,33 m · +0,23 · 78 % |
| nz-riverton | 147 | 1,61 m · +1,61 · 4 % | — | 0,07 m · +0,03 · 100 % | 0,18 m · +0,17 · 95 % | 0,12 m · -0,11 · 100 % |
| orio | 3 | 0,37 m · +0,37 · 100 % | 0,63 m · +0,63 · 33 % | 0,12 m · -0,04 · 100 % | 0,36 m · +0,36 · 67 % | 0,48 m · +0,48 · 67 % |
| sopelana | 57 | 0,79 m · +0,53 · 51 % | 0,77 m · +0,48 · 45 % | 0,7 m · -0,65 · 34 % | 0,53 m · +0,19 · 57 % | 0,82 m · -0,61 · 27 % |
| zarautz | 92 | 0,72 m · +0,5 · 52 % | 1,28 m · +1,24 · 35 % | 0,51 m · -0,5 · 56 % | 0,45 m · +0,21 · 67 % | 0,62 m · -0,33 · 45 % |
| zumaia | 19 | 1,34 m · +1,16 · 25 % | 1,75 m · +1,74 · 21 % | 0,67 m · -0,67 · 29 % | 0,49 m · +0,22 · 54 % | 0,8 m · -0,44 · 46 % |

## Contra las lecturas de las cámaras calibradas

Las lecturas de cámara se calibran en parte con la boya: sirven de control, no de verdad principal.

Cada celda: error medio absoluto · sesgo · % con error ≤ 0,5 m.

| Mar | Modelo tal cual (apps) | Boya costera | Costaviva hasta hoy | Costaviva física (nuevo) | Física sin su cámara |
|---|---|---|---|---|---|
| Todo (235) | 0,36 m · +0,17 · 76 % | 0,87 m · +0,01 · 29 % | 1,34 m · -1,33 · 5 % | 1,19 m · -1,18 · 6 % | 1,45 m · -1,43 · 5 % |
| Pequeño (< 1,5 m fuera) | 0,27 m · -0,13 · 94 % | 0,76 m · +0,6 · 25 % | 1,05 m · -1,01 · 17 % | 1,03 m · -1,02 · 17 % | 1,23 m · -1,19 · 13 % |
| Mediano (1,5–3 m) | 0,38 m · +0,25 · 72 % | 0,91 m · -0,22 · 30 % | 1,42 m · -1,42 · 2 % | 1,23 m · -1,22 · 3 % | 1,51 m · -1,49 · 3 % |
| Grande (≥ 3 m) | — | — | — | — | — |

| Cámara | n | Modelo tal cual (apps) | Boya costera | Costaviva hasta hoy | Costaviva física (nuevo) | Física sin su cámara |
|---|---|---|---|---|---|---|
| bakio | 0 | — | — | — | — | — |
| berria | 0 | — | — | — | — | — |
| castrourdiales | 0 | — | — | — | — | — |
| deba | 6 | 1,96 m · -1,96 · 0 % | 1,06 m · -0,88 · 17 % | 2,98 m · -2,98 · 0 % | 2,83 m · -2,83 · 0 % | 2,9 m · -2,9 · 0 % |
| donostia | 0 | — | — | — | — | — |
| hondarribia | 2 | 1,13 m · +1,13 · 0 % | 1,22 m · +1,22 · 0 % | 0,12 m · +0,12 · 100 % | 0,08 m · +0,08 · 100 % | 0,27 m · +0,27 · 100 % |
| mundaka | 0 | — | — | — | — | — |
| nz-aramoana | 5 | 0,24 m · -0,01 · 100 % | — | 0,65 m · -0,65 · 60 % | 0,53 m · -0,53 · 60 % | 0,7 m · -0,7 · 40 % |
| nz-napier | 2 | 0,26 m · +0,07 · 100 % | — | 0,26 m · -0,01 · 100 % | 0,14 m · +0,08 · 100 % | 0,44 m · +0,44 · 50 % |
| nz-riverton | 214 | 0,31 m · +0,22 · 79 % | — | 1,36 m · -1,36 · 0 % | 1,2 m · -1,2 · 0 % | 1,48 m · -1,48 · 0 % |
| orio | 5 | 0,31 m · +0,22 · 80 % | 0,53 m · +0,45 · 60 % | 0,52 m · -0,37 · 60 % | 0,21 m · +0,02 · 100 % | 0,21 m · +0,02 · 100 % |
| sopelana | 0 | — | — | — | — | — |
| zarautz | 1 | 0,68 m · +0,68 · 0 % | 0,73 m · +0,73 · 0 % | 0,39 m · +0,39 · 100 % | 0,12 m · +0,12 · 100 % | 0,07 m · -0,07 · 100 % |
| zumaia | 0 | — | — | — | — | — |

## Parámetros aprendidos

Global: K 1.256, hb 2.06 m, sigma 0.69 (n=1095).

| Tramo | K | hb (m) | sigma | n | días | fiabilidad (peq/med/gra) | se usa |
|---|---|---|---|---|---|---|---|
| bakio | 1.256 | 3 | 0.4 | 33 | 19 | 44 / 50 / 71 % | física |
| berria | 0.696 | 3 | 0.42 | 84 | 44 | 79 / 34 / 71 % | física |
| castrourdiales | 0.317 | 2.06 | 0.42 | 82 | 46 | 98 / 71 / 52 % | coeficiente de costa |
| deba | 1.256 | 2.65 | 0.58 | 39 | 32 | 95 / 75 / 100 % | física |
| donostia | 1.256 | 1.81 | 0.25 | 10 | 5 | — / — / 60 % | física |
| hondarribia | 0.696 | 2.65 | 0.44 | 100 | 48 | 100 / 100 / 96 % | física |
| mundaka | 1.256 | 2.06 | 0.25 | 12 | 9 | — / 85 / — % | física |
| nz-aramoana | 1.861 | 2.06 | 0.38 | 81 | 47 | 94 / 100 / — % | física |
| nz-napier | 1.386 | 0.4 | 0.15 | 116 | 59 | 98 / — / — % | coeficiente de costa |
| nz-riverton | 1.861 | 2.06 | 1.11 | 361 | 73 | 100 / 100 / 55 % | coeficiente de costa |
| orio | 1.256 | 2.06 | 0.2 | 8 | 5 | 80 / — / — % | física |
| sopelana | 1.256 | 3 | 0.4 | 57 | 37 | 82 / 47 / 31 % | física |
| zarautz | 0.847 | 2.65 | 0.34 | 93 | 49 | 92 / 43 / 65 % | física |
| zumaia | 1.256 | 2.65 | 0.31 | 19 | 13 | — / 58 / 40 % | física |

Fiabilidad global (puntos sin cámara): 77 / 63 / 42 %.
