# «NO SALGAS A CIEGAS» — entregables

Reel vertical 1080×1920, 30 fps, unos 26 s. El vídeo se ajusta solo a la duración real de cada frase de la voz.
Montaje: `no_salgas.py` (sin IA). Captura de la web: `capturar-web.cjs`.

## 1. Recursos visuales reales y licencias

Todos los clips son de **Coverr** (coverr.co) y se descargaron en 1080p desde su CDN. Comprobado el 27/12/2026 en los datos de cada página: `isPremium: false`, `isAiGenerated: false` y sin colaborador individual (`contributorId: null`), así que no hay autor que citar.

**Licencia de Coverr** (https://coverr.co/license):

- Lo que permite, cita literal: «Coverr.co grants you an irrevocable, non-exclusive, worldwide copyright license to download, copy, modify, perform, and use videos and music from Coverr.co for free, including for commercial purposes, without needing permission from the content creator or Coverr.co.»
- **Uso comercial e Instagram:** sí.
- **Atribución:** no obligatoria.
- **Restricciones:**
  - no montar un servicio que compita con Coverr;
  - no usarlos para entrenar IA;
  - no usar marcas que salgan en el vídeo;
  - Coverr consigue la autorización de las personas que aparecen, pero no la entrega.

| Escena | Clip | Enlace original | Personas | Marcas |
|---|---|---|---|---|
| 1 · Gancho | Ola rompiendo junto a un pescador en las rocas | https://coverr.co/videos/waves-crashing-on-the-rocks-at-sea-4niyj0hk0z | Pescador en plano general, cara no reconocible | No |
| 2 · El mar cambia (viento) | Olas grandes contra la costa (Nazaré) | https://coverr.co/videos/large-waves-crashing-on-the-rocky-shore-b4kvcmy1on | Ninguna | No |
| 2 · El mar cambia (oleaje y corrientes) | Rompiente desde dron | https://coverr.co/videos/drone-footage-of-waves-at-a-beach-q4pfnks6up | Ninguna | No |
| 3 · Antes de salir | Hombre mirando el móvil en un barco | https://coverr.co/videos/man-texting-on-a-boat-r4bu80jepf | De espaldas o de lado, con gafas de sol | Gorra sin logo visible |
| 5 · Cierre | Pescador lanzando desde las rocas | https://coverr.co/videos/a-fisherman-casting-his-hook-into-the-sea-t1iwyawaxt | De espaldas o de lado | Ninguna visible |

**Pexels y Unsplash:**

- **Pexels:** su web bloquea las descargas automáticas desde aquí (código 403), así que no he podido verificar sus licencias clip a clip. No he usado nada suyo.
- **Unsplash:** solo tiene fotos, no vídeo.

**Webcams:** no salen en el reel. Las cámaras de terceros no se publican en redes (regla de Costaviva).

## 2 y 4. Guion de la voz y cómo generarla

Ver `guion-voz-no-salgas-a-ciegas.md` (en la raíz del repo): frases, tiempos, pausas, intención, tono y velocidad.

## 3. Storyboard

| Tiempo | Imagen | Voz | Texto en pantalla |
|---|---|---|---|
| 0–4 s | Ola rompiendo junto al pescador. Acercamiento lento | «¿Y si el problema no es dónde pescas… sino cuándo vas?» | «¿ESTÁS ELIGIENDO / MAL EL MOMENTO?» (desde el fotograma 0) |
| 4–8,3 s | La app de verdad en el móvil (sobre el mar de la Nazaré desenfocado, con ráfagas de viento): mapa → toque en Bakio → su ficha «¿Salgo?» con ola, viento, marea y agua, con zoom | «El mar cambia. El viento cambia. Y las condiciones, también.» | Chips «ELIGE TU SPOT» y «OLA · VIENTO · MAREA · AGUA» |
| 8,9–11,4 s | Hombre consultando el móvil en un barco | «Antes de salir, consulta tu zona…» | Chip «ANTES DE SALIR» |
| 10,9–19,5 s | La tabla de la app: la lista de sitios cercanos → toque en Bakio → la tabla hora a hora (índice de pesca, índice de mar, ola, mar de fondo, viento, rachas, agua…) recorriéndose hacia la derecha, con zoom | «Revisa el estado del mar, descubre qué condiciones te esperan… y prepara mejor cada jornada de pesca con Costaviva.» | Chips «TU ZONA», «TABLA HORA A HORA», «ÍNDICE DE PESCA · OLA · VIENTO · AGUA» |
| 18,7–24 s | Pescador lanzando desde las rocas; la música crece | «No salgas a ciegas. Entra en costaviva.org.» | «NO SALGAS / A CIEGAS» |
| 24–26 s | Pantalla final: logo, «Costaviva» | — | «NO SALGAS A CIEGAS» · «Consulta Costaviva antes de salir» · COSTAVIVA.ORG |

## 5. Música y efectos

- **Música:** pista propia generada con **ACE-Step** (licencia MIT, uso comercial) con el workflow `musica-reel.yml`: piano y cuerdas cinematográficos que crecen hasta un final fuerte.
  - Se sacaron tres versiones y se eligió la que más crece.
  - Entra a los 2,6 s para que su subida caiga en «No salgas a ciegas».
  - Baja sola cuando hay voz.
- **Ambiente:** olas y viento costero sintetizados (sin licencias de terceros) y un golpe de ola al final del gancho.
- **Transiciones:** un soplo de aire muy suave y corto. Si no te gusta, se quita como el «whoosh» del reel del calamar.

## 6. Animaciones (sobre el vídeo real, nunca dibujos)

| Momento | Animación |
|---|---|
| 4–6,7 s | Ráfagas de viento: trazos blancos con punta que cruzan la pantalla |
| 6,7–8,9 s | Frentes de ola: arcos azul claro que avanzan hacia la costa |
| 7,5–8,9 s | Corrientes: líneas de puntos ocre que fluyen en curva |
| 11,4–18,7 s | Entrada del móvil desde abajo, scroll suave entre bloques, zoom hacia cada dato y recuadro ocre que lo destaca |
| 24–26 s | Logo que late suavemente |

## 7. Capturas reales de Costaviva

**Versión final (27/12, Mikel):** el mapa y la tabla de la app se graban con `grabar-app.mjs`: el código de la app es el del repo y los datos, los de producción de ese momento (`/prevision`, `/meteo/*`…, solo lectura). La sesión es de demostración (como en las pruebas del navegador): no se usa ninguna cuenta real ni se escribe nada. Las cámaras de terceros se bloquean. Los toques llevan un círculo ocre y un «tap» suave.

Versión anterior (página pública):

- Página pública **costaviva.org/spots/bakio** en un iPhone 13, capturada con `capturar-web.cjs`, con los datos reales del momento de la captura. No hay nada inventado.
- Bloques que salen: cabecera «Pesca en Bakio», «Condiciones de hoy» (índice de pesca, aviso de ola peligrosa, ola, viento, marea con coeficiente, agua, turbidez de la cámara), «Mareas para pescar hoy» y «Mejor hora para pescar hoy».
- **Antes de publicar, se vuelve a capturar** para que los datos sean del día de la publicación.
- El mapa y la tabla de la app necesitan sesión de usuario: no se pueden grabar desde aquí sin una cuenta.

## 8. Montaje final

`no_salgas.py`, con la voz de Speechma (`VOCES_AUDIO`) y la música de ACE-Step (`MUSICA_WAV`, `MUSICA_RETRASO=2.6`).

## 9. Subtítulos

- Grandes, en grupos de 3 palabras, sobre una pastilla oscura.
- Sincronizados palabra a palabra con la voz real (se transcribe con Whisper para saber cuándo suena cada palabra).
- En la demostración de la web van debajo del móvil para no tapar los datos.

## 10. Portada

Fotograma a 0,5 s: la ola rompiendo junto al pescador con «¿ESTÁS ELIGIENDO MAL EL MOMENTO?» dentro del recorte 3:4 de la cuadrícula del perfil.

## 11. Texto para Instagram

```
¿Y si el problema no es dónde pescas, sino cuándo vas? 🎣

El mar cambia. El viento cambia. Y las condiciones, también.

Antes de salir, mira tu zona en Costaviva: estado del mar, ola y viento, mareas y la mejor hora para pescar hoy, spot a spot.

No salgas a ciegas 👉 enlace en la bio (14 días gratis, sin tarjeta)

¿Cuántas veces has llegado al pesquero y el mar no era lo que esperabas? Cuéntanoslo 👇
Mándaselo a quien pesca contigo.

🔗 costaviva.org/empieza?utm_source=instagram&utm_medium=social&utm_campaign=reel-no-salgas-a-ciegas

#pesca #pescadesdecosta #pescaenelmar #surfcasting #spinning

Vídeos: Coverr. Música generada con IA (ACE-Step). Voz generada con IA.
```

Instagram admite como máximo 5 hashtags por publicación.
