<!-- SINTESIS fecha=2026-12-08 hasta_commit=10c4dc4f147d80b5368b0e5928b19f3fa564e6c4 -->

## 🛠 Trabajo interno (calibración y datos)
El robot de cámaras caídas (05:50 UTC) revisó el parte de las 03:02 UTC. Valencia sigue en 404 (`origen_404`, 184 fallos): imagen retirada por el dueño, sin alternativa verificada. Orio sigue en 404 mientras Zarautz, del mismo servidor, da 200: caída del dueño. Xilxes ya responde 200 (fue transitorio). Mundaka (`kostasystem.com`) no respondió desde la sesión: ni caída ni arreglada, sin verificar. Pasaia y Bakio salen con `frame_congelado` porque detectia.net se para al anochecer (revisar de día). Roses (Windy, dos cámaras), Cambrils (Windy) y Rincón de la Victoria (YouTube) quedan sin verificar. No se cambió código.
**Cámaras nuevas encontradas:** 0
**Términos de búsqueda:** el texto de hoy no menciona términos de webcams probados; no apareció ningún tipo de dueño nuevo.

## 🧪 Experiencia de usuario y patrones de uso
**Robot de experiencia de usuario:** su pasada del lunes 7 (≈08:45 UTC, datos de las 02:45 UTC, sin acceso en vivo a producción) no estaba en la síntesis anterior. Todo bien: 105 spots sin nulos ni errores, viento de MET Norway en todos, mareas coherentes, `/luna` recuperada (200 en 3 zonas), diario sin diferencias y la cuenta B no ve lo de A. Hallazgos:
1. **Turbidez vieja en `/prevision`**: `alicante` (lectura del 2026-10-06, «muy turbia») y `torreblanca` (2026-10-10, «no turbia») siguen con su etiqueta tras 2 meses sin lectura; `orio` (2026-11-29) también atrasada. Si la app no filtra por fecha, enseñaría datos de octubre como actuales: comprobar `datosTurbidezPorSpot` (functions/prevision.js) y el consumidor de index.html. Los otros 39 spots están al día (2026-12-06).
2. **Caudales: Júcar sin dato** (`no se encontró el array de aforos`, el SAIH cambió su web) y `sella` = null; el resto sí trae dato.
3. **Coeficiente de marea llamativo en el Mediterráneo**: Valencia 110 con rango de 0,19 m, Málaga 120 con 0,46 m, Alicante 69 con 0,00 m. Es el diseño documentado, pero puede leerse como mareas vivas fuertes donde casi no hay marea.
4. Menor: `/identificar-captura` con GET sin sesión da 404 con HTML (solo exporta POST); no gasta IA.
Propuesta pendiente (no aplicada) para `scripts/experiencia/sondear.mjs`: sondear con POST sin sesión y avisar de turbidez de más de 3 días.
**Robot de patrones de uso:** no le tocaba pasar esta semana (corre los sábados); no hay entrada nueva.

## 🔎 Trabajo externo (investigación de contenido)
El buscador de fuentes (05:55 UTC, martes: caudal de ríos y estaciones de monte) no hizo cambios de código; solo propuesta. Sin entradas de buenas prácticas de otras apps ni de estudios institucionales.
**Robot de especies:** no le tocaba pasar hoy (corre los jueves).

## 🆕 Nuevas fuentes encontradas, pendientes de validar
### MeteoGalicia, estaciones de 10 minutos
`ultimos10minEstacionsMeteo.action` responde 200 sin clave (~320 KB, 166 estaciones, última lectura 2026-12-08T05:30 UTC) con lluvia, presión (y reducida), viento, humedad y radiación, con código de validación. Aportaría precipitación y presión reales de monte en Galicia, al estilo de `ESTACIONES_AEMET`. Opinión: técnicamente sólida y útil, pero la licencia de reutilización no está confirmada (el aviso legal no menciona CC BY); conviene consultar a MeteoGalicia antes de integrarla.
