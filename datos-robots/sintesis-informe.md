<!-- SINTESIS fecha=2026-12-29 hasta_commit=54a36af73080cd87f43c5179e5057e3333125c2f -->

## 🛠 Trabajo interno (calibración y datos)
Dos entradas nuevas. El robot de cámaras caídas (28/12) confirmó que Sopelana (IPCamLive) volvió a emitir tras un apagado temporal del origen y se recuperará sola; Alboraya y Benidorm siguen en 404 (el dueño no publica sus ficheros, 3 pasadas seguidas) y quedan pendientes de sustitutas. El buscador de fuentes (hoy 29/12, caudal de ríos y estaciones de monte) no tocó código ni spots: solo comprobaciones HTTP. MeteoGalicia, AEMET (inventario de estaciones) y chcantabrico.es respondieron 200; Euskalmet da 403 (sin clave); SNIRH (Portugal) 403 y saihcantabrico.es sin respuesta desde la sesión, no se dan por caídos; la URL de observaciones de IPMA devuelve HTML, no JSON (la que usa la app es otra).
**Cámaras nuevas encontradas:** 0
**Términos de búsqueda:** sin pruebas nuevas; siguen pendientes «webcam playa Patacona», «webcam Benidorm Levante en directo» y Nerja (Comunitat Valenciana / Andalucía). No aparece ningún tipo de dueño nuevo.

## 🧪 Experiencia de usuario y patrones de uso
**Robot de experiencia de usuario:** entrada del 28/12 (los datos del sondeo, de hace 7 h, frescos). 105 de 105 spots completos, mareas, agua y boyas coherentes, diario sin diferencias. Hallazgos: (1) leve, del sondeo: `/identificar-captura` sin sesión da 404 con HTML porque solo exporta `onRequestPost` y el sondeo hace GET; no gasta IA. (2) A vigilar, posible repetición del caso Donostia del 19/12: orilla muy baja con mar de fondo largo en spots con cámara vecina; Lekeitio con mar abierto 3,1-3,4 m (Pasaia II mide 2,9 m, 12,4 s) muestra «en la orilla» 0,5-0,6 m con `coefCosta` 0,185 y periodo 13 s; mismo patrón en Getaria (2,8-3,1 → 0,5-0,6), Suances (3,3-3,6 → 0,7-0,8), Castro Urdiales (2,8-3,1 → 0,4-0,5) y Deba (2,0-2,3 → 0,4-0,5). Ninguno marca `orillaFiable: false`; no se pudo confirmar con fotos y subestimar la ola es costoso; el robot sugiere comparar con las cámaras de Deba/Zumaia en un día de mar de fondo ≥ 3 m y ≥ 12 s. (3) Menor: coeficiente de marea sin sentido en el Mediterráneo (Palma 88 con 21 cm de rango; Valencia 65, Alicante 44); convendría ocultarlo si el rango es < 0,3 m. Hoy martes no le tocaba pasar.
**Robot de patrones de uso:** no le tocaba pasar esta semana (corre los sábados), sin entrada nueva.

## 🔎 Trabajo externo (investigación de contenido)
Sin estudios ni buenas prácticas de otras apps nuevos desde la última síntesis; solo las comprobaciones de fuentes de caudal y estaciones de monte de hoy.
**Robot de especies:** no le tocaba pasar hoy.

## 🆕 Nuevas fuentes encontradas, pendientes de validar
Ninguna fuente nueva desde la última síntesis. Pendientes de Mikel sin cambios: clave Euskalmet, licencia MeteoGalicia, acceso SAIH Cantábrico y contacto APA/SNIRH.
