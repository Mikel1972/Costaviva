# Aprendizaje de Costaviva — semana 2026-W53

Generado el 2026-12-28 por el aprendizaje semanal (sin IA, `aprendizaje-semanal.yml`). Contrato de comun: `estandares/aprendizaje.md`. Detalle técnico en `datos-robots/aprendizaje/`; propuestas en `aprendizaje/propuestas.json`; señales en `aprendizaje/senales.json`.

## Estado del bucle

- Aprendizaje semanal: corrió el 2026-12-28 (ok). Salidas usadas: 17.
- Banco de pruebas: 0 salidas recalculadas con el tiempo de su día y 17 con lo que guardó el diario.
- Retadores en la sombra: 3. Reglas con peso ajustado por los datos: 0.
- Propuestas abiertas: 0. Las decides en el Issue semanal de comun.

## En una frase

Hay 17 salidas con índice, pero de menos de 5 personas distintas: se aprende con ellas, pero aquí no se publican sus números (privacidad).
0 cambio(s) aplicados solos y 0 pregunta(s) para ti.

## Te pregunto (sí o no)

Nada esta semana.

## Cambios que se han aplicado solos

Ninguno: los datos todavía no piden mover nada con seguridad.

Barreras: solo el peso (confianza) de reglas expertas, como mucho ±20 % por semana y ±50 % del valor de la persona, nunca cambia el signo, 30 salidas o más donde actuó y de 5 personas o más (nunca de una sola), mejora comprobada en las salidas más recientes, el panel de referencia no se mueve más de 3 puntos de media, tests en verde y como mucho 3 cambios. Un "no" tuyo lo deshace y bloquea esa regla.

## Qué tal acierta el índice


## Vigilancia de los datos

- Salud de las cámaras: último dato hace 11 h (se espera cada 6 h)
- Observaciones abiertas GBIF (martes): último dato hace 300 h (se espera cada 168 h)
- el modelo da -30 % frente a la boya Bilbao-Vizcaya (exterior) (8 lecturas)
- el modelo da -22 % frente a la boya Pasaia II (costera) (40 lecturas)
- la distribución del índice en los spots vigía cambió mucho frente a la semana pasada (PSI 0,431): puede ser el tiempo o un dato roto

## Retadores en la sombra

- `calamar-luna-llena` (Calamar: mejor con luna llena de noche): sin resultado publicable (sin casos evaluables); movería el índice 0 puntos de media.
- `levante-confianza-05` (Levante en el Cantábrico con menos peso (0,7 → 0,5)): sin resultado publicable (menos de 5 usuarios distintos); movería el índice 0,1 puntos de media.
- `lisa-rio-crecido` (Río crecido: la lisa entra en la desembocadura): sin resultado publicable (sin casos evaluables); movería el índice 0 puntos de media.

## Frentes, clorofila y corrientes (en la sombra)

Se mira, para cada modalidad y cada especie, si pescar cerca de un borde de clorofila, de un cambio de temperatura, de una corriente que junta el agua (o con agua azul, verdosa o con floración, o con corriente fuerte) cambia lo que ya decía el índice, sin suponer de antemano si ayuda o estorba. No toca el índice en vivo.
- Salidas con la capa de su día: 17 de 17. 3 fechas de salida sin capa de frentes (la copia diaria empezó el 2026-10-09 o falló ese día): esas salidas no cuentan en la sombra de frentes.
- Ninguna combinación supera todavía las barreras (80 salidas, 15 con y 15 sin captura, 30 con y 30 sin el rasgo, 5 personas o más, efecto de 3 desviaciones y mejora en las salidas recientes). Todas siguen en la sombra, acumulando salidas.

## Temperatura del agua: sonda frente al modelo

Quien mide el agua con su sonda la apunta en el diario. Se compara con lo que decía el modelo a esa hora y en ese punto (la serie de la salida, la capa IBI de Copernicus y la boya si se usó), por zona. No cambia nada solo.
- Medidas con sonda: 7.
- Ninguna zona supera todavía las barreras (30 medidas, 5 personas o más, sesgo de 0,3 °C o más, 3 errores típicos y que se mantenga en las medidas recientes).

## Para etiquetar (lo que más enseña)

Nada pendiente.

Se etiquetan en `etiquetar-olas.html` (admin) o con la rutina de etiquetado.

## Lo que sueles aceptar

- regla: 1 sí y 0 no (peso para ordenar: 0,67).
- esquema: 1 sí y 0 no (peso para ordenar: 0,67).

## Matriz de momentos

Última exportación 2026-12-27: 39 momentos, 33 publicados (anónimos). Hipótesis en aprendizaje/hipotesis-matriz.json (rutina rutinas/matriz-semanal.md).
- breca: 5 con captura, 0 buscándola sin captura, 8 sin saber qué se buscaba (fuera de la comparación); ola mediana 0,75 m con captura y 2,01 en todas las horas.
- cabrilla: 5 con captura, 1 buscándola sin captura, 8 sin saber qué se buscaba (fuera de la comparación).
- calamar: 1 con captura, 0 buscándola sin captura, 8 sin saber qué se buscaba (fuera de la comparación).
- pintarroja: 2 con captura, 0 buscándola sin captura, 8 sin saber qué se buscaba (fuera de la comparación).
- pulpo: 2 con captura, 3 buscándola sin captura, 8 sin saber qué se buscaba (fuera de la comparación).
- sargo: 1 con captura, 0 buscándola sin captura, 8 sin saber qué se buscaba (fuera de la comparación).

## Ideas para más adelante

- Botón '¿Acertó el índice hoy?' en el panel del spot para quien no usa el diario (necesita una tabla nueva con RLS y probarlo en la preview).
- Calcular los retadores también en vivo al guardar cada salida (indice_factores.sombra), no solo al rejugar los sábados.
- Calibración isotónica del número que se enseña (índice → probabilidad real de pescar) cuando haya 300 salidas o más.
- Ajustar también umbrales de las reglas (no solo su peso) con una búsqueda acotada y el mismo banco de pruebas.
- Validar la temporada con desembarcos oficiales de lonja (cuarta estrella de fiabilidad).
- Pesar menos las salidas con hora estimada (sin hora de inicio) o con condiciones parciales.
- Elegir qué retador probar primero con muestreo de Thompson cuando haya muchos.
