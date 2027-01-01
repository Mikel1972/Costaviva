# Módulos del algoritmo del mar: inventario

Escrito por el CAD el 2027-01-01. Se actualiza a mano cuando un módulo cambia de estado.
Marco común: `functions/_lib/algoritmo/modulos.js` (contrato `predecir` / `invertir` /
`verdad` / `benchmark` / `aprendizaje`). **Fiabilidad** = % de estimaciones dentro del margen
que se indica, **fuera de muestra**, frente al modelo tradicional tal cual (lo que enseñan
las demás apps). Los números llevan su fecha; los que dicen «sin medir» no tienen benchmark.

| Módulo | Estado | Verdad de referencia | Fiabilidad (nuestra / tradicional) | Siguiente paso |
|---|---|---|---|---|
| **Ola en la orilla** | Módulo en el marco, física + cierre A↔B, robot semanal (`aprender-ola-rompiente.yml`) | Cámaras calibradas, etiquetas de Mikel, «Ola real que veo», etiquetas de Claude | ±0,5 m: ver `oleaje-reglas/fiabilidad-diaria.json` (en revisión por su dueño: 82 % frente a 16 % según qué etiquetas) | Ya mide también ±0,3 m (`fiabilidad_03`) y el ruido de la propia verdad; WW3 («lo que ves en Windy») como indicio. Lo lleva su dueño |
| **Ola de fuera** (Hs, periodo, dirección) | Copernicus IBI tal cual; comparativa diaria contra boyas (`fuentes/COMPARATIVA.md`); periodo de la mar de fondo calibrado con boyas (`periodo-boyas.mjs`) | 26 boyas de Puertos del Estado (Hm0, Tp) | Sin corregir: ±0,3 m 62 %, ±0,5 m 80 % (IBI, MAE 0,34 m; 25.469 horas-boya, 45 días al 1/1). Sin versión propia | Lo lleva el dueño de la ola; una corrección por boya como la del viento debería ganar (Estaca de Bares, Begur y Palos fallan más) |
| **Viento** | **En la app** desde el 2/1 (`algoritmo/viento.js` + `viento-datos.js`): recta por boya + factor por sector, campeón/aspirante semanal (job `comparativa`, domingos). España y Portugal; rachas sin tocar | Anemómetros de 16 boyas de Puertos del Estado, subidos a 10 m (perfil logarítmico) | A 10 m, ±2 m/s: **76 % frente a 64 %** de MET Norway junto a una boya (MAE 1,43 frente a 1,81 m/s); **sin su boya (lo que tiene un spot de costa) 67-68 %**. La primera cifra (80 % frente a 59 %) comparaba a 3 m y regalaba la corrección de altura | Recta global mejor (dirección, costa abierta/abrigada); añadir estaciones de costa (AEMET, Euskalmet) como verdad |
| **Rachas** | ECMWF Open Data tal cual, con suelo «racha ≥ viento medio» | Racha máxima de estaciones AEMET | Sin medir de forma continua (una comprobación el 6/12: MAE 1,3 m/s en calma). | Archivar la racha prevista en la comparativa y medirla contra las boyas (si Portus da la racha; comprobarlo) o AEMET |
| **Corrientes** | IBI previsto; radar HF medido en 8 redes (solo se enseña, no se compara) | Radar HF (Copernicus In Situ) | Sin medir | Benchmark IBI contra radar HF en las celdas con dato (misma forma que el viento): es la verdad más limpia que tenemos sin usar |
| **Marea** | IBI nivel del mar + nivel medio de 33 mareógrafos (referencias de Puertos); NZ LINZ; Florida NOAA; Waikato mide | Mareógrafos (REDMAR: no automatizable sin el servicio POEM; Waikato sí) | Sin medir | Medir en Waikato (KiWIS) ya; en España, cuando llegue el servicio de predicciones de Puertos (escribirles a mediados de enero) |
| **Temperatura del agua** | **Módulo nuevo** (`algoritmo/agua.js`): sesgo por boya (reciente → archivo → global), campeón/aspirante semanal (job `comparativa`, domingos). La app aún no lo usa. Simulación a 0-9 días aparte (contra el análisis de IBI) | Termómetros de 26 boyas de Puertos del Estado | ±0,5 °C: **72 % frente a 59 %** de IBI tal cual junto a una boya (MAE 0,40 frente a 0,56 °C; 20.664 horas-boya, 35 días). **Sin su boya: 56 %, peor que IBI**: el sesgo es local | Usarlo solo junto a una boya y donde gane en su boya (como `usar` de la ola); verdad de costa con las sondas del diario |
| **Turbidez / pluma de los ríos** | Color del agua de ~39 cámaras, relativo al histórico del spot; caudal frente a su normal; aviso de agua dulce | Las propias cámaras (no hay medida física) | Claridad a 1-3 días: no gana con claridad a la persistencia (EVALUACION.md: «no se publica») | Módulo río→turbidez: predecir la clase de claridad con caudal + oleaje + viento; verdad = cámaras |
| **Visibilidad para pesca submarina** | No hay estimación propia: solo «no turbia» relativa | Ninguna (faltan metros medidos) | Sin medir | Pedir «visibilidad en metros» en el diario de submarinistas como verdad |
| **Índice de pesca** | Motor v2 + aprendizaje semanal; verificador de aciertos listo | Capturas, picadas y salidas del diario; GBIF | Sin medir: la migración `20261205100000_predicciones_guardadas.sql` sigue SIN aplicar | Aplicar la migración (sí de Mikel) para empezar a contar aciertos |
| **«Hoy voy a por…»** | Ordena los 6 spots por la nota de `/hoy-especie` (el índice) | La misma del índice | Sin medir (hereda el índice) | Medirlo con el verificador: ¿la especie salió en el spot n.º 1? |

## Lo que más falta (de más a menos hueco)

1. **Viento** (hecho: benchmark, fiabilidad y en la app). En la costa gana poco (67 % frente a ~64 %): falta verdad de costa.
2. **Temperatura del agua** (benchmark hecho: 72 % frente a 59 % junto a una boya; lejos de ellas no se sabe corregir).
3. **Corrientes**: radar HF descargado a diario y sin usar como verdad.
4. **Índice de pesca**: el verificador existe pero no cuenta nada hasta aplicar la migración.
