<!-- SINTESIS fecha=2026-12-13 hasta_commit=73bcd63fb884b9a29479f7c4e4228d153302fb21 -->

## 🛠 Trabajo interno (calibración y datos)
El robot de cámaras caídas (05:45 UTC) revisó `camaras-estado.json` (fresco, 03:01 UTC). En rojo: Valencia (`origen_404`, retirada por el dueño, sin alternativa verificada), Pasaia (imagen sin actualizar desde el anochecer; revisar de día), Bakio y Mundaka (congeladas a las 03:00 UTC, es de noche: sin acción), el directo de YouTube de Rincón de la Victoria y 3 de Windy (2 inexistentes, 1 inactiva), candidatas a retirar de `camaras-externas.js`. No se tocó código. Del resto de pasadas de datos (calibración, corrientes, presión, caudal) el texto no dice nada nuevo.

**Cámaras nuevas encontradas:** 0
**Términos de búsqueda:** el texto no menciona términos de webcams probados ni tipos de dueño nuevos.

## 🧪 Experiencia de usuario y patrones de uso
**Robot de experiencia de usuario:** no le tocaba pasar hoy (corre los lunes); sin entrada suya.
**Robot de patrones de uso:** pasó el sábado 12-12, pero su dato (`ultima.json`) es del 5-12, 7 días viejo: el workflow del viernes parece no haberlo regenerado (a revisar). Con eso: 14 perfiles, 0 altas en 7 días (3 en 28), 5 activos en 7 días y 9 en 28. Propuestas (solo propuestas):
1. **Punto ciego:** `tabla.html` no registra ningún evento (`registrarEvento`) y ya es la pantalla de inicio en móvil; sugiere registrar `ver_tabla`, `abrir_sitio_tabla` y `ver_en_mapa`. Hasta entonces, la caída de `ver_mapa` (33 filas en 7 días, 5 usuarios) no distinguirá abandono de cambio de pantalla.
2. **Diario:** solo 2 de 9 activos en 28 días (siempre los mismos; 19 salidas y 14 capturas en toda la vida). Comprobar por qué el resto no lo abre; opción barata: enlace al diario desde la ficha del spot.
3. **Pago:** 3 de 9 activos vieron la suscripción en 28 días y ninguno inició checkout (último, 5-nov). Pocos datos para concluir.
4. **Abandono:** 9 de 14 perfiles viejos no usan la app; confirmar antes que llegan los emails de fin de prueba/consejos (apagados hasta que Mikel los encienda).
Nada sobre SOS (1 uso en total).

## 🔎 Trabajo externo (investigación de contenido)
Pasada de domingo del buscador de fuentes (buenas prácticas de otras apps): sin notas de versión nuevas de Fishbrain, Windy ni Tides4fishing en diciembre. Idea menor para Mikel, sin implementar: enseñar un indicador de confianza junto a la nota del índice, como Wildlane (Costaviva ya calcula la fiabilidad ★ pero no la muestra por decisión suya). Pendiente del 22-11 (aviso de PescaREC en el diario): sin novedad.
**Robot de especies:** no le tocaba pasar hoy (corre los jueves).

## 🆕 Nuevas fuentes encontradas, pendientes de validar
Ninguna fuente nueva desde la última síntesis.
