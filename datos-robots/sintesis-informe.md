<!-- SINTESIS fecha=2026-12-20 hasta_commit=5e9550c57440cc63a8801e6c5e66efe845dd40c8 -->

## 🛠 Trabajo interno (calibración y datos)
El robot de corrientes (domingo) comprobó que los radares HF siguen vivos: EUSKOOS (último dato 19/12 22:00), DeltaEbro, ICATMAR, Ibiza y Gibraltar al día; Cantabria sigue sin red de radar. El robot de cámaras caídas ve en rojo Orio (desde el 16/12), Deba (desde hoy 00:14) y Sopelana (desde las 02:00), más Windy Cambrils inactiva. Orio y Deba dan 404 en el servidor de la Diputación mientras Zarautz funciona: caída del dueño, no URL movida; conviene vigilar si se extiende a más playas de Gipuzkoa. Sopelana: el alias de IPCamLive responde «sin stream» (apagada en origen). Pasaia, Bakio y Mundaka son noche/avería ya conocida.
**Cámaras nuevas encontradas:** 0 (el sábado, zona Asturias: ninguna integrada ni spot creado; Ribadesella y Llanes siguen sin cámara usable).
**Términos de búsqueda:** Asturias: webcams de Ribadesella/Llanes y dueños propios (puerto de Gijón, RCN Salinas); sin resultados nuevos, ningún tipo de dueño nuevo. Para Orio: «Orio webcam playa en directo» solo devolvió agregadores que reenvían la misma fuente.

## 🧪 Experiencia de usuario y patrones de uso
**Robot de experiencia de usuario:** no le tocaba pasar hoy.
**Robot de patrones de uso** (último informe, sábado 19/12): 45 perfiles (30 altas en 7 días), 31 activos. La tabla (`abrir_tabla`) la usan 25 usuarios frente a 24 del mapa; el diario casi nada (2 usuarios en toda la historia). Bienvenida: 4 la vieron, 4 eligieron spot, 2 activaron el aviso, 2 la saltaron (muestra muy pequeña). Propuestas (sin tocar código): eventos `abrir_sitio_tabla` y `ver_en_mapa`; enlace «Apunta tu salida» en la ficha de la tabla; seguir midiendo la bienvenida otra semana; sin retirar capas. Falta ver conversión alta→pago.

## 🔎 Trabajo externo (investigación de contenido)
El viernes 18/12 la rutina de estudios revisó la luna: sin estudio abierto para lubina/dorada/calamar en España y Portugal; el único comprobado (Lowry et al. 2007, Australia) muestra efectos distintos por especie y no aplica. Sin cambio de pesos: la luna sigue en peso 0. Quedan pendientes migraciones (bonito, jurel, caballa).
**Robot de especies:** no le tocaba pasar hoy.

## 🆕 Nuevas fuentes encontradas, pendientes de validar
### Webcamsdeasturias (barra del Sella y puerto de Llanes)
Proveedor con cámaras que cubrirían Ribadesella y Llanes, pero usa un backend (rtsp.me) que no se puede integrar sin proxy con token; hay que pedirles código oficial de inserción o permiso. Opinión: útil para cerrar el hueco de Asturias, pero depende de su permiso; sin él no es utilizable.
