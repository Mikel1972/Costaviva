<!-- SINTESIS fecha=2026-12-06 hasta_commit=161396e3a872ad1117bd58f898ce702e0831dfc9 -->

## 🛠 Trabajo interno (calibración y datos)
El robot de cámaras caídas (05:45 UTC) revisó el parte de las 03:02 UTC. Valencia (Las Arenas) sigue en 404 en la imagen (83 fallos seguidos), sin alternativa verificada y sin cambios de código. Pasaia, Bakio y Mundaka salen en rojo (`frame_plano`/`frame_congelado`) pero eran las 03:00-05:40 UTC, de noche: se revisan de día. Orio ya está en `ok`. Roses (Windy, dos cámaras), Cambrils (Windy) y Rincón de la Victoria (YouTube) quedan sin verificar por falta de clave desde la sesión.
**Cámaras nuevas encontradas:** 0
**Términos de búsqueda:** hoy la pasada fue de presión atmosférica, no de webcams; no se probaron términos nuevos ni apareció un tipo de dueño nuevo.

## 🧪 Experiencia de usuario y patrones de uso
**Robot de experiencia de usuario:** no le tocaba pasar hoy (corre los lunes); no hay entrada suya.
**Robot de patrones de uso:** no le tocaba pasar esta semana (corre los sábados); no hay entrada nueva.

## 🔎 Trabajo externo (investigación de contenido)
El robot buscador de fuentes (05:55 UTC, domingo) hizo la pasada de presión atmosférica e histórico, sin cambios de código; solo propuesta, porque tocar `functions/prevision.js` es decisión de Mikel. No hay entradas de buenas prácticas de otras apps ni de estudios institucionales.
**Robot de especies:** no le tocaba pasar hoy (corre los jueves).

## 🆕 Nuevas fuentes encontradas, pendientes de validar
### IPMA (Portugal): observaciones con presión
Responde bien: `observations.json` con la última hora a las 05:00 del 6-dic, 227 estaciones y 80 con presión real (`pressao`). Serviría como presión medida para los spots de Portugal, al estilo de `ESTACIONES_AEMET`. Opinión: parece sólida técnicamente, pero la licencia de reutilización sigue sin confirmar; hay que confirmarla antes de integrar nada.
### MeteoGalicia: últimos 10 minutos de estaciones
La ruta `servizos.meteogalicia.gal/mgrss/observacion/ultimos10minEstacionsMeteo.action` responde 200 y sustituye a la antigua, que daba 404. Aún no se ha comprobado que traiga presión ni su licencia. Opinión: prometedora para Galicia, pero sin validar; el robot la mirará en la siguiente pasada.
