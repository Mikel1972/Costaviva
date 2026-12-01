<!-- SINTESIS fecha=2026-12-01 hasta_commit=a6a9167e47704bc976ea5ece8c547e3cdf551818 -->

## 🛠 Trabajo interno (calibración y datos)
El robot de cámaras caídas pasó hoy con datos frescos (03:02 UTC). Gandia fue un fallo puntual: la imagen responde bien y no hace falta cambiar nada. Alcossebre devuelve 404 en todas las variantes probadas (12) y el dueño parece haberla retirado; se vieron alternativas locales (Sea Experience en El Cargador, Alcocebre.biz en La Romana) pero sin URL de imagen estable, así que no se integró ninguna. Orio sigue sin cambios desde el 28/11 (sin alternativa). Bakio y Mundaka figuran como congeladas a las 03:00 UTC, pero es de noche, no una avería. Siguen en rojo Rincón de la Victoria (YouTube sin directo), Pasaia (imagen plana) y Cambrils/Windy (inactiva). No se cambió código. La nota de ROBOT.md no recoge calibración nocturna nueva más allá de las lecturas automáticas de oleaje por cámara.
**Cámaras nuevas encontradas:** 0
**Términos de búsqueda:** "webcam Alcossebre en directo" y "Alcalà de Xivert webcam" (zona Castellón); no dieron una cámara integrable. No apareció ningún tipo de dueño nuevo.

## 🧪 Experiencia de usuario y patrones de uso
**Robot de experiencia de usuario:** no le tocaba pasar hoy.
**Robot de patrones de uso:** no le tocaba pasar esta semana.

## 🔎 Trabajo externo (investigación de contenido)
El buscador de fuentes (martes: caudal de ríos y estaciones de monte) no halló nada integrable en tiempo real; se comprobó que servizos.meteogalicia.gal responde y saihebro.com no contestó (no se da por caído). Sigue pendiente de Mikel: escribir a la Confederación Hidrográfica del Cantábrico, la clave de MeteoGalicia y la de Euskalmet.
**Robot de especies:** no le tocaba pasar hoy.

## 🆕 Nuevas fuentes encontradas, pendientes de validar
### Open Data Euskadi: lecturas de estaciones meteorológicas 2026
Dataset abierto (CC BY 4.0) con lecturas cada 10 minutos de las estaciones de Euskalmet, descargable sin clave (zip de 125 MB, última modificación 2026-11-03). No es tiempo real, se publica por lotes. Aportaría un histórico de lluvia y presión de estaciones de monte vascas para calibrar y para el aprendizaje, sin esperar la clave de Euskalmet. Opinión: parece sólida por licencia y sin clave, aunque el robot no lo descargó ni abrió y el formato por estación es variable; útil como histórico, no para el índice en vivo. Pendiente de decisión de Mikel.
### SAI de la Confederación Hidrográfica del Cantábrico
Datos cada 5 min (83 estaciones en Asturias, 41 en Cantabria), pero sin API ni condiciones de reutilización documentadas. Opinión: prometedora por cobertura, no utilizable hasta pedir acceso por escrito a la CHC.
