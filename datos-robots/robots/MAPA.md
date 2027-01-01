# Mapa de los robots de Costaviva

Lo genera cada lunes `vigia-robots.yml` con `node scripts/robots/mapa.mjs` (sin IA). No se edita a mano: los dueños y familias están en `scripts/robots/duenos.json` y los enlaces que no se ven en los ficheros, en `scripts/robots/dependencias-extra.json`.

Robots programados: **56** (y 44 workflows que solo se lanzan a mano o con un push). Dependencias: **93**.

**Nivel**: 0 = no depende de ningún otro robot; 1 = usa lo que deja uno de nivel 0; y así. Si un robot de nivel bajo se para, los de encima se quedan con datos viejos.

**Salud 30 d** (API de Actions, rama main): % de éxito (y el de 7 días si difiere), duración mediana / p90 en minutos y fallos seguidos. ⚠️ si lleva 3 fallos seguidos, menos del 90 % de éxito en 7 días o su p90 roza el `timeout-minutes`.

## CAD: datos del mar, cámaras (también su encuadre), algoritmo, previsiones y la calidad de los datos (22 programados)

### Algoritmo y aprendizaje

| Robot | Cuándo (UTC) | Nivel | Usa lo de | Lo usan | Salud 30 d |
|---|---|---|---|---|---|
| Aprender la ola que rompe (modelo físico + benchmark) (`aprender-ola-rompiente.yml`) | `17 4 * * 0` | 1 | espuma-camaras, modelos-externos | 6 | sin ejecuciones |
| Modelos externos (lo que ves en Windy/Windguru) (`modelos-externos.yml`) | `41 5 * * *` | 1 | espuma-camaras | 1 | sin ejecuciones |
| Robot buscador de fuentes (`robot-buscador-fuentes.yml`) | a mano | 1 | metricas-instagram | — | sin ejecuciones |
| Series históricas por spot (sin IA) (`series-spots.yml`) | `37 3 * * *` | 1 | turbidez | — | ✅ 55,4 % (7 d: 100 %) · 0,3/7,9 min |
| Simulaciones por variable (`simulaciones.yml`) | `23 6 * * *` `13 18 * * *` `43 7 * * 0` | 1 | fuentes-gratuitas, turbidez | — | ✅ 96,1 % (7 d: 100 %) · 2,6/3,8 min |
| Aprendizaje semanal del índice (sin IA) (`aprendizaje-semanal.yml`) | `41 4 * * 1` | 2 | espuma-camaras, fuentes-gratuitas, matriz-momentos, observaciones | 8 | ✅ 100 % · 1,5/2 min |
| Matriz de momentos (sin IA) (`matriz-momentos.yml`) | `23 5 * * *` | 2 | aprendizaje-semanal, corrientes-radar, fuentes-gratuitas, metricas-instagram, observaciones | 1 | ✅ 100 % · 0,4/1 min |
| Predicciones y aciertos del índice (sin IA) (`predicciones-indice.yml`) | `7 19 * * *` | 3 | aprendizaje-semanal, corrientes-radar, fuentes-gratuitas, metricas-instagram, observaciones | — | ✅ 100 % · 0,6/1,1 min |

### Datos del mar y del tiempo

| Robot | Cuándo (UTC) | Nivel | Usa lo de | Lo usan | Salud 30 d |
|---|---|---|---|---|---|
| Boyas del mapa (Copernicus Marine In Situ) (`boyas-copernicus.yml`) | `13 */2 * * *` | 0 | — | — | ✅ 100 % · 1,4/1,9 min |
| Capturas de la capa de Global Fishing Watch (`capturas-gfw.yml`) | a mano | 0 | — | — | sin ejecuciones |
| Climatología del agua (Copernicus Marine) (`climatologia-agua.yml`) | a mano | 0 | — | — | ✅ 100 % · 7,8/7,8 min |
| Corrientes medidas por radar HF (Copernicus) (`corrientes-radar.yml`) | `47 2,8,14,20 * * *` | 0 | — | 2 | ✅ 100 % · 1,1/1,4 min |
| Actividad pesquera (Global Fishing Watch) (`esfuerzo-gfw.yml`) | `37 5 * * *` | 0 | — | 1 | ✅ 100 % · 0,7/1,2 min |
| Precipitación/presión ríos vascos (Euskalmet) (`euskalmet-rios.yml`) | `30 5 * * *` | 0 | — | 2 | ✅ 100 % · 0,2/0,3 min |
| Flota pesquera faenando (AIS) (`flota-ais.yml`) | `41 */2 * * *` | 0 | — | 1 | ⚠️ 36 fallos seguidos · 91,8 % (7 d: 66,7 %) · 40,5/41 min |
| Fuentes gratuitas (MET Norway, Copernicus) y comparativa (`fuentes-gratuitas.yml`) | `47 4 * * *` `37 6 * * *` `13 8 * * *` `53 16 * * *` `13 9 * * *` `13 21 * * *` | 0 | — | 10 | ✅ 79,2 % (7 d: 97,6 %) · 2,3/27,6 min |
| Histórico del agua de una zona (Copernicus Marine, desde 1993) (`historico-agua-zona.yml`) | a mano | 0 | — | — | ✅ 100 % · 1,5/1,5 min |
| Datos de Florida (mareas NOAA) (`noaa-mareas.yml`) | a mano | 0 | — | 1 | sin ejecuciones |
| Histórico de presión (`presion-historico.yml`) | `7 * * * *` | 0 | — | 2 | ✅ 99,1 % (7 d: 100 %) · 0,3/0,4 min |
| Relieve EMODnet para la vista 3D (`relieve-emodnet.yml`) | a mano | 0 | — | — | sin ejecuciones |
| Traducir reglas de las zonas sin pesca (DeepL) (`traducir-reglas-zonas.yml`) | a mano | 0 | — | 1 | sin ejecuciones |
| Turbidez del agua (`turbidez.yml`) | `0 11 * * *` | 0 | — | 3 | ✅ 100 % · 1,7/2,4 min |
| Datos de Nueva Zelanda (mareas LINZ y reservas DOC) (`linz-mareas.yml`) | a mano | 1 | traducir-reglas-zonas | 2 | sin ejecuciones |
| Observaciones abiertas (GBIF / iNaturalist) (`observaciones.yml`) | `41 5 * * 2` | 2 | aprendizaje-semanal | 5 | ✅ 75 % (7 d: 100 %) · 4,1/5,4 min |

### Cámaras

| Robot | Cuándo (UTC) | Nivel | Usa lo de | Lo usan | Salud 30 d |
|---|---|---|---|---|---|
| Salud de las webcams (`camaras-salud.yml`) | `*/30 * * * *` | 0 | — | 5 | ✅ 99,9 % (7 d: 100 %) · 2,8/4,3 min |
| Buscar cámaras nuevas (`buscar-camaras.yml`) | `47 6 * * 1` | 1 | camaras-salud | — | ✅ 100 % · 3,1/4,9 min |
| Oleaje por cámara (espuma de las webcams) (`espuma-camaras.yml`) | `7,37 5-18 * * *` `7,37 0-4,19-23 * * *` | 1 | aprender-ola-rompiente, fuentes-gratuitas | 11 | ✅ 99,7 % · 1,1/3,5 min |
| Robot de cámaras caídas (`robot-camaras-caidas.yml`) | `23 5 * * *` | 1 | camaras-salud | — | ✅ 100 % · 0,5/0,7 min |
| Vigía de encuadre de las cámaras de oleaje (sin IA) (`vigia-encuadre-camaras.yml`) | `41 16 * * *` | 2 | espuma-camaras | — | sin ejecuciones |

### Previsiones

| Robot | Cuándo (UTC) | Nivel | Usa lo de | Lo usan | Salud 30 d |
|---|---|---|---|---|---|
| Grabador del temporal (TEMPORAL, hasta el 21/12) (`grabador-temporal.yml`) | a mano | 0 | — | — | ⚠️ 100 % · 0,2/337,5 min |
| Previsión precalculada (cada 30 min) (`prevision-precalculada.yml`) | `7,37 * * * *` | 2 | aprender-ola-rompiente, camaras-salud, espuma-camaras, euskalmet-rios, fuentes-gratuitas, presion-historico | — | ✅ 93,8 % (7 d: 100 %) · 0,8/3 min |

## CTO: vigías, seguridad y privacidad técnica, copias, pruebas (también las de pago), mantenimiento y velocidad de la app (12 programados)

### Mantenimiento

| Robot | Cuándo (UTC) | Nivel | Usa lo de | Lo usan | Salud 30 d |
|---|---|---|---|---|---|
| Aplicar migraciones a producción (`aplicar-migraciones.yml`) | a mano | 0 | — | — | ⚠️ 86,2 % (7 d: 80 %) · 0,6/0,8 min |
| Borrar ramas fusionadas (`borrar-ramas.yml`) | `47 4 * * 0` | 0 | — | — | ✅ 100 % · 1,5/1,6 min |
| Comprobar clave de DeepL (`comprobar-deepl.yml`) | a mano | 0 | — | — | sin ejecuciones |
| Consultar la base de datos (solo lectura, solo agregados) (`consultar-bd.yml`) | a mano | 0 | — | — | sin ejecuciones |
| Contraste de traducciones con DeepL (`i18n-contraste.yml`) | a mano | 0 | — | — | ✅ 100 % · 0,8/0,8 min |
| Migraciones aprobadas (`migraciones-aprobadas.yml`) | a mano | 0 | — | — | sin ejecuciones |
| Abrir PR de las propuestas de diseño del robot (`robot-diseno-pr.yml`) | a mano | 0 | — | — | sin ejecuciones |

### Seguridad

| Robot | Cuándo (UTC) | Nivel | Usa lo de | Lo usan | Salud 30 d |
|---|---|---|---|---|---|
| Test de autenticación (endpoints de usuario) (`auth-test.yml`) | `19 6 * * *` | 0 | — | — | ✅ 100 % · 0,5/1 min |
| Aviso de caducidad del token del programador (`aviso-token-programador.yml`) | `17 7 * * 1` | 0 | — | — | ✅ 100 % · 0,2/0,3 min |
| Guardar clave del programador (pg_cron → GitHub) (`guardar-token-programador.yml`) | a mano | 0 | — | — | sin ejecuciones |
| Pruebas de RLS (`pruebas-rls.yml`) | `37 3 * * 1` | 0 | — | — | ✅ 100 % · 2,4/3,4 min |
| Escaneo de secretos (`secretos.yml`) | a mano | 0 | — | — | sin ejecuciones |
| Escaneo de seguridad (OWASP ZAP baseline) (`security-scan.yml`) | `30 4 * * 1` | 0 | — | — | ✅ 100 % · 2,2/2,6 min |

### Copias de seguridad

| Robot | Cuándo (UTC) | Nivel | Usa lo de | Lo usan | Salud 30 d |
|---|---|---|---|---|---|
| Copia de seguridad de la base de datos (`copia-bd.yml`) | `17 2 * * *` | 0 | — | — | ✅ 100 % · 2,1/2,7 min |

### Pruebas

| Robot | Cuándo (UTC) | Nivel | Usa lo de | Lo usan | Salud 30 d |
|---|---|---|---|---|---|
| Pruebas en el navegador (`navegador.yml`) | a mano | 0 | — | — | sin ejecuciones |
| Probar el checkout de Stripe (`probar-checkout-stripe.yml`) | a mano | 0 | — | — | sin ejecuciones |
| Smoke test E2E (`smoke-test.yml`) | `0 5 * * *` | 0 | — | — | ✅ 100 % · 0,5/0,6 min |
| Tests (`tests.yml`) | a mano | 0 | — | 1 | sin ejecuciones |
| Probar cobro y cambios de plan (Stripe test) (`probar-cambio-plan.yml`) | a mano | 1 | precios-stripe | 2 | sin ejecuciones |

### Vigías

| Robot | Cuándo (UTC) | Nivel | Usa lo de | Lo usan | Salud 30 d |
|---|---|---|---|---|---|
| Vigía del alta (todas las entradas, sin IA) (`vigia-alta.yml`) | `37 6 * * *` | 0 | — | — | ✅ 100 % · 2,6/2,8 min |
| Vigía de esquema (RLS, políticas y migraciones) (`vigia-esquema.yml`) | `41 3 * * *` | 0 | — | 1 | ⚠️ 3 fallos seguidos · 90,9 % (7 d: 70 %) · 0,5/0,7 min |
| Vigía de páginas (sitemap entero, sin IA) (`vigia-paginas.yml`) | `37 7 * * *` | 0 | — | — | ✅ 76,7 % (7 d: 100 %) · 2,4/3,4 min |
| Vigía de robots, despliegue y fugas (sin IA) (`vigia-robots.yml`) | `47 8 * * *` | 1 | vigia-esquema | — | ⚠️ 0 % · 1,6/1,8 min |
| Vigía de frescura de los datos (sin IA) (`vigia-frescura.yml`) | `23 4 * * *` | 3 | camaras-salud, esfuerzo-gfw, espuma-camaras, euskalmet-rios, flota-ais, linz-mareas, lonjas-galicia, observaciones, presion-historico, turbidez | — | ⚠️ 4 fallos seguidos · 34,4 % (7 d: 64,3 %) · 0,6/0,9 min |

## CBD: marketing, reels, Instagram, SEO, idiomas de las páginas públicas, KPIs de captación y mercado (13 programados)

### Instagram y reels

| Robot | Cuándo (UTC) | Nivel | Usa lo de | Lo usan | Salud 30 d |
|---|---|---|---|---|---|
| Comprobar token de Instagram (`comprobar-token-instagram.yml`) | a mano | 0 | — | — | ✅ 100 % · 0,6/0,6 min |
| Datos de Copernicus para reels (oleaje, corrientes, temperatura) (`datos-reel-copernicus.yml`) | a mano | 0 | — | — | ✅ 100 % · 0,7/1,1 min |
| Datos del reel del agua que se enfría (Copernicus Marine) (`datos-reel-sst.yml`) | a mano | 0 | — | — | ⚠️ 50 % · 0,6/0,6 min |
| Métricas de Instagram (`metricas-instagram.yml`) | `0 8 * * *` | 0 | — | 8 | ✅ 96,7 % (7 d: 100 %) · 0,5/0,9 min |
| Publicar con veto (Instagram y Facebook) (`publicar-con-veto.yml`) | `17,47 * * * *` | 0 | — | 3 | ✅  |
| Publicar post de Instagram (`publicar-post-instagram.yml`) | a mano | 0 | — | 3 | ⚠️ 86,1 % (7 d: 84,6 %) · 2,8/3,9 min |
| Robot de reels de datos (borradores, nunca publica) (`reels-datos-robot.yml`) | `41 20 * * 0` `23 9 * * 2` `52 19 * * 4` `17 5 * * *` `43 21 * * *` | 1 | metricas-instagram, noaa-mareas, publicar-con-veto, publicar-post-instagram | 2 | ✅ 95,5 % (7 d: 94,1 %) · 6,8/20,2 min |
| Serie horaria de los reels (`reels-serie.yml`) | `17 * * * *` | 1 | metricas-instagram, publicar-con-veto, publicar-post-instagram | 2 | ✅ 100 % · 2,2/3,1 min |
| Datos de un acierto (ERA5 + Copernicus IBI, sin Open-Meteo) (`acierto-datos.yml`) | a mano | 3 | aprender-ola-rompiente, aprendizaje-semanal, espuma-camaras, fuentes-gratuitas, metricas-instagram | — | sin ejecuciones |
| Robot de marketing — Instagram (`robot-marketing-instagram.yml`) | `40 18 * * 1,3,4` `40 6 * * 1,4` | 3 | aprender-ola-rompiente, aprendizaje-semanal, espuma-camaras, fuentes-gratuitas | — | ✅ 100 % · 0,6/1 min |
| Robot de marketing — reel de Instagram (`robot-reel-instagram.yml`) | `20 18 * * 5` `20 6 * * 5` | 3 | aprender-ola-rompiente, aprendizaje-semanal, espuma-camaras, fuentes-gratuitas, metricas-instagram | 1 | ⚠️ 84,6 % (7 d: 66,7 %) · 5,5/8,7 min |
| Música de un reel (ACE-Step) (`musica-reel.yml`) | a mano | 4 | reels-datos-robot, reels-serie, robot-reel-instagram | — | ✅ 100 % · 11,5/15 min |

### KPIs e informes

| Robot | Cuándo (UTC) | Nivel | Usa lo de | Lo usan | Salud 30 d |
|---|---|---|---|---|---|
| KPIs de facturación (`kpis.yml`) | `37 5 * * *` | 2 | multiplicadores-anual, precios-semanal, precios-stripe, probar-cambio-plan | — | ✅ 100 % · 0,5/0,8 min |
| Informe diario (`daily-report.yml`) | `13 6 * * *` `13 7 * * *` | 3 | aprender-ola-rompiente, camaras-salud, espuma-camaras, fuentes-gratuitas, linz-mareas, metricas-instagram, multiplicadores-anual, observaciones, precios-semanal, precios-stripe, probar-cambio-plan, publicar-con-veto, publicar-post-instagram, reels-datos-robot, reels-serie | — | ✅ 100 % · 4,8/10,6 min |

### SEO

| Robot | Cuándo (UTC) | Nivel | Usa lo de | Lo usan | Salud 30 d |
|---|---|---|---|---|---|
| Espejo de idiomas (cada lunes) (`espejo-semanal.yml`) | `17 6 * * 1` | 0 | — | — | ⚠️ 3 fallos seguidos · 25 % (7 d: 0 %) · 1/1,8 min |
| Fusionar solas las PR del robot de SEO (`fusion-robot-seo.yml`) | a mano | 2 | espuma-camaras, tests | — | ✅ 100 % · 0,7/1 min |
| Comprobar indexación en Google (`indexacion-google.yml`) | `23 3 * * 2,5` | 3 | aprendizaje-semanal | — | ✅ 100 % · 8,6/8,8 min |
| IndexNow (avisar a Bing y compañía) (`indexnow.yml`) | `17 5 * * *` | 3 | aprendizaje-semanal | — | ✅ 100 % · 1,8/2,3 min |

### Mercado y lonjas

| Robot | Cuándo (UTC) | Nivel | Usa lo de | Lo usan | Salud 30 d |
|---|---|---|---|---|---|
| Lonjas de Galicia (primera venta) (`lonjas-galicia.yml`) | `17 10 * * *` | 0 | — | 1 | ✅ 93,1 % (7 d: 100 %) · 0,7/1 min |
| Lonjas de Galicia (histórico para patrones) (`lonjas-historico.yml`) | `41 2 * * *` | 0 | — | — | ✅ 98,3 % (7 d: 100 %) · 0,6/1 min |

## Vicepresidente: avisos a los usuarios, suscripciones y precios, experiencia y uso de la app, comunidad y buzón, y todo lo demás (9 programados)

### Avisos a los usuarios

| Robot | Cuándo (UTC) | Nivel | Usa lo de | Lo usan | Salud 30 d |
|---|---|---|---|---|---|
| Aviso de condiciones (2026-10) (`aviso-condiciones.yml`) | a mano | 0 | — | — | sin ejecuciones |
| Aviso de mar bueno (`aviso-mar-bueno.yml`) | `43 17 * * *` | 0 | — | — | ✅ 100 % · 0,2/0,3 min |
| Aviso de temporal (robot) (`aviso-temporal.yml`) | `41 */3 * * *` | 0 | — | — | ✅ 100 % · 1,1/1,5 min |
| Cuentas inactivas (`cuentas-inactivas.yml`) | `47 9 * * 2` | 0 | — | — | ✅ 100 % · 0,2/0,2 min |
| Dato de tu spot — envío único (pruebas que acaban pronto) (`dato-spot-envio-unico.yml`) | a mano | 0 | — | — | ✅ 100 % · 0,8/1,2 min |
| Email personal a un alta sin confirmar (`email-alta-personal.yml`) | a mano | 0 | — | — | ✅ 100 % · 0,7/0,7 min |
| Email de gracias por una especie validada (`email-especie-validada.yml`) | a mano | 0 | — | — | ✅ 100 % · 0,7/0,7 min |
| Email de prueba del finde (`email-finde-prueba.yml`) | a mano | 0 | — | — | sin ejecuciones |
| Email personal «plaza de fundador» a un suscriptor (`email-fundador.yml`) | a mano | 0 | — | — | sin ejecuciones |
| Email personal de agradecimiento a un suscriptor (`email-suscriptor-personal.yml`) | a mano | 0 | — | — | ✅ 100 % · 0,6/0,6 min |
| Email del aviso de temporal (`email-temporal.yml`) | a mano | 0 | — | — | ✅ 100 % · 0,3/0,6 min |
| Enviar invitación (email) (`enviar-invitacion.yml`) | a mano | 0 | — | — | sin ejecuciones |
| Notificar altas (`notificar-altas.yml`) | `*/30 * * * *` | 0 | — | — | ✅ 100 % · 0,3/0,5 min |
| Novedades 2027 «Costaviva 2027» — envío único (`novedades-2027-envio.yml`) | a mano | 0 | — | — | sin ejecuciones |
| Novedades — envío único (prueba y Premium) (`novedades-envio-unico.yml`) | a mano | 0 | — | — | ⚠️ 60 % · 0,4/0,6 min |
| Reenviar enlace de acceso (`reenviar-enlace-acceso.yml`) | a mano | 0 | — | — | sin ejecuciones |
| Spot gratis — envío único a las cuentas en gratis (`spot-gratis-envio-unico.yml`) | a mano | 0 | — | — | ✅ 100 % · 0,2/0,2 min |
| Spot gratis — reenvío del email de Mikel (`spot-gratis-reenvio-mikel.yml`) | a mano | 0 | — | — | ✅ 100 % · 0,8/0,9 min |

### Suscripciones y precios

| Robot | Cuándo (UTC) | Nivel | Usa lo de | Lo usan | Salud 30 d |
|---|---|---|---|---|---|
| Aviso de renovación Bizum (`aviso-renovacion-bizum.yml`) | `41 9 * * *` | 0 | — | — | ✅ 100 % · 0,2/0,3 min |
| Crear código promocional en Stripe (`crear-codigo-stripe.yml`) | a mano | 0 | — | — | sin ejecuciones |
| Precios (multiplicadores por renta, anual) (`multiplicadores-anual.yml`) | `41 6 15 7 *` | 0 | — | 2 | sin ejecuciones |
| Precios (equivalentes en EUR, semanal) (`precios-semanal.yml`) | `23 4 * * 1` | 0 | — | 2 | ✅ 100 % · 0,6/0,7 min |
| Precios de Stripe (`precios-stripe.yml`) | a mano | 0 | — | 3 | sin ejecuciones |

### Experiencia de usuario y uso

| Robot | Cuándo (UTC) | Nivel | Usa lo de | Lo usan | Salud 30 d |
|---|---|---|---|---|---|
| Robot de experiencia de usuario (`robot-experiencia-usuario.yml`) | `30 21 * * 0` | 0 | — | — | ✅ 100 % · 0,9/1,2 min |
| Robot de patrones de uso (`robot-patrones-uso.yml`) | `12 22 * * 5` | 0 | — | — | ✅ 100 % · 0,5/0,7 min |

## Robots que se alimentan en círculo

Cada uno usa algo que deja el otro (p. ej. uno reaprende un modelo que usa el otro, y este le da los datos). No es un fallo, pero si uno se para, el otro se queda con lo viejo. Comparten nivel.

- `aprender-ola-rompiente.yml` ⇄ `espuma-camaras.yml` ⇄ `modelos-externos.yml`
- `aprendizaje-semanal.yml` ⇄ `matriz-momentos.yml` ⇄ `observaciones.yml`

## Dependencias

Flecha: el de la izquierda deja algo que usa el de la derecha. Solo los workflows que tienen alguna dependencia.

```mermaid
graph LR
  subgraph g_CBD["CBD"]
    acierto_datos["acierto-datos (a mano)"]
    daily_report["daily-report"]
    fusion_robot_seo["fusion-robot-seo (a mano)"]
    indexacion_google["indexacion-google"]
    indexnow["indexnow"]
    kpis["kpis"]
    lonjas_galicia["lonjas-galicia"]
    metricas_instagram["metricas-instagram"]
    musica_reel["musica-reel (a mano)"]
    publicar_con_veto["publicar-con-veto"]
    publicar_post_instagram["publicar-post-instagram (a mano)"]
    reels_datos_robot["reels-datos-robot"]
    reels_serie["reels-serie"]
    robot_marketing_instagram["robot-marketing-instagram"]
    robot_reel_instagram["robot-reel-instagram"]
  end
  subgraph g_CAD["CAD"]
    aprender_ola_rompiente["aprender-ola-rompiente"]
    aprendizaje_semanal["aprendizaje-semanal"]
    buscar_camaras["buscar-camaras"]
    camaras_salud["camaras-salud"]
    corrientes_radar["corrientes-radar"]
    esfuerzo_gfw["esfuerzo-gfw"]
    espuma_camaras["espuma-camaras"]
    euskalmet_rios["euskalmet-rios"]
    flota_ais["flota-ais"]
    fuentes_gratuitas["fuentes-gratuitas"]
    linz_mareas["linz-mareas (a mano)"]
    matriz_momentos["matriz-momentos"]
    modelos_externos["modelos-externos"]
    noaa_mareas["noaa-mareas (a mano)"]
    observaciones["observaciones"]
    predicciones_indice["predicciones-indice"]
    presion_historico["presion-historico"]
    prevision_precalculada["prevision-precalculada"]
    robot_buscador_fuentes["robot-buscador-fuentes (a mano)"]
    robot_camaras_caidas["robot-camaras-caidas"]
    series_spots["series-spots"]
    simulaciones["simulaciones"]
    traducir_reglas_zonas["traducir-reglas-zonas (a mano)"]
    turbidez["turbidez"]
    vigia_encuadre_camaras["vigia-encuadre-camaras"]
  end
  subgraph g_Vicepresidente["Vicepresidente"]
    multiplicadores_anual["multiplicadores-anual"]
    precios_semanal["precios-semanal"]
    precios_stripe["precios-stripe (a mano)"]
  end
  subgraph g_CTO["CTO"]
    probar_cambio_plan["probar-cambio-plan (a mano)"]
    tests["tests (a mano)"]
    vigia_esquema["vigia-esquema"]
    vigia_frescura["vigia-frescura"]
    vigia_robots["vigia-robots"]
  end
  aprender_ola_rompiente --> acierto_datos
  aprender_ola_rompiente --> daily_report
  aprender_ola_rompiente --> espuma_camaras
  aprender_ola_rompiente -.-> prevision_precalculada
  aprender_ola_rompiente --> robot_marketing_instagram
  aprender_ola_rompiente --> robot_reel_instagram
  aprendizaje_semanal --> acierto_datos
  aprendizaje_semanal --> indexacion_google
  aprendizaje_semanal --> indexnow
  aprendizaje_semanal --> matriz_momentos
  aprendizaje_semanal --> observaciones
  aprendizaje_semanal --> predicciones_indice
  aprendizaje_semanal --> robot_marketing_instagram
  aprendizaje_semanal --> robot_reel_instagram
  camaras_salud --> buscar_camaras
  camaras_salud --> daily_report
  camaras_salud -.-> prevision_precalculada
  camaras_salud -.-> robot_camaras_caidas
  camaras_salud --> vigia_frescura
  corrientes_radar -.-> matriz_momentos
  corrientes_radar -.-> predicciones_indice
  esfuerzo_gfw -.-> vigia_frescura
  espuma_camaras --> acierto_datos
  espuma_camaras --> aprender_ola_rompiente
  espuma_camaras --> aprendizaje_semanal
  espuma_camaras --> daily_report
  espuma_camaras --> fusion_robot_seo
  espuma_camaras --> modelos_externos
  espuma_camaras -.-> prevision_precalculada
  espuma_camaras --> robot_marketing_instagram
  espuma_camaras --> robot_reel_instagram
  espuma_camaras --> vigia_encuadre_camaras
  espuma_camaras -.-> vigia_frescura
  euskalmet_rios -.-> prevision_precalculada
  euskalmet_rios -.-> vigia_frescura
  flota_ais -.-> vigia_frescura
  fuentes_gratuitas --> acierto_datos
  fuentes_gratuitas -.-> aprendizaje_semanal
  fuentes_gratuitas --> daily_report
  fuentes_gratuitas --> espuma_camaras
  fuentes_gratuitas -.-> matriz_momentos
  fuentes_gratuitas -.-> predicciones_indice
  fuentes_gratuitas -.-> prevision_precalculada
  fuentes_gratuitas --> robot_marketing_instagram
  fuentes_gratuitas --> robot_reel_instagram
  fuentes_gratuitas --> simulaciones
  linz_mareas --> daily_report
  linz_mareas --> vigia_frescura
  lonjas_galicia -.-> vigia_frescura
  matriz_momentos --> aprendizaje_semanal
  metricas_instagram --> acierto_datos
  metricas_instagram --> daily_report
  metricas_instagram --> matriz_momentos
  metricas_instagram --> predicciones_indice
  metricas_instagram --> reels_datos_robot
  metricas_instagram --> reels_serie
  metricas_instagram --> robot_buscador_fuentes
  metricas_instagram --> robot_reel_instagram
  modelos_externos --> aprender_ola_rompiente
  multiplicadores_anual --> daily_report
  multiplicadores_anual --> kpis
  noaa_mareas --> reels_datos_robot
  observaciones --> aprendizaje_semanal
  observaciones --> daily_report
  observaciones --> matriz_momentos
  observaciones --> predicciones_indice
  observaciones --> vigia_frescura
  precios_semanal --> daily_report
  precios_semanal --> kpis
  precios_stripe --> daily_report
  precios_stripe --> kpis
  precios_stripe --> probar_cambio_plan
  presion_historico -.-> prevision_precalculada
  presion_historico -.-> vigia_frescura
  probar_cambio_plan --> daily_report
  probar_cambio_plan --> kpis
  publicar_con_veto --> daily_report
  publicar_con_veto --> reels_datos_robot
  publicar_con_veto --> reels_serie
  publicar_post_instagram --> daily_report
  publicar_post_instagram --> reels_datos_robot
  publicar_post_instagram --> reels_serie
  reels_datos_robot --> daily_report
  reels_datos_robot --> musica_reel
  reels_serie --> daily_report
  reels_serie --> musica_reel
  robot_reel_instagram --> musica_reel
  tests --> fusion_robot_seo
  traducir_reglas_zonas --> linz_mareas
  turbidez -.-> series_spots
  turbidez -.-> simulaciones
  turbidez -.-> vigia_frescura
  vigia_esquema --> vigia_robots
```

Línea de puntos: enlace puesto a mano (por ejemplo, una tabla de Supabase que escribe uno y lee otro).

## Qué pasa por cada enlace

- `aprender-ola-rompiente.yml` → `acierto-datos.yml`: `functions/_lib/ola-rompiente-datos.js`
- `aprender-ola-rompiente.yml` → `daily-report.yml`: `functions/_lib/ola-rompiente-datos.js`
- `aprender-ola-rompiente.yml` → `espuma-camaras.yml`: `functions/_lib/ola-rompiente-datos.js`
- `aprender-ola-rompiente.yml` → `prevision-precalculada.yml`: `functions/_lib/ola-rompiente-datos.js` — precalcular.mjs importa functions/prevision.js, que usa el modelo de ola rompiente que reaprende este robot
- `aprender-ola-rompiente.yml` → `robot-marketing-instagram.yml`: `functions/_lib/ola-rompiente-datos.js`
- `aprender-ola-rompiente.yml` → `robot-reel-instagram.yml`: `functions/_lib/ola-rompiente-datos.js`
- `aprendizaje-semanal.yml` → `acierto-datos.yml`: `assets/datos/especies.json`
- `aprendizaje-semanal.yml` → `indexacion-google.yml`: `assets/datos/especies.json`
- `aprendizaje-semanal.yml` → `indexnow.yml`: `assets/datos/especies.json`
- `aprendizaje-semanal.yml` → `matriz-momentos.yml`: `assets/datos/especies.json`
- `aprendizaje-semanal.yml` → `observaciones.yml`: `assets/datos/especies.json`
- `aprendizaje-semanal.yml` → `predicciones-indice.yml`: `assets/datos/especies.json`
- `aprendizaje-semanal.yml` → `robot-marketing-instagram.yml`: `assets/datos/especies.json`
- `aprendizaje-semanal.yml` → `robot-reel-instagram.yml`: `assets/datos/especies.json`
- `camaras-salud.yml` → `buscar-camaras.yml`: `datos-robots/camaras-estado.json`
- `camaras-salud.yml` → `daily-report.yml`: `datos-robots/camaras-reserva.json`
- `camaras-salud.yml` → `prevision-precalculada.yml`: `tabla:camara_estado` — precalcular.mjs ejecuta calcularPrevisionEs de functions/prevision.js, que lee camara_estado para saber qué cámaras sirven
- `camaras-salud.yml` → `robot-camaras-caidas.yml`: `tabla:camara_estado` — camaras-salud escribe el estado de cada webcam en camara_estado y el robot de cámaras caídas lo lee para avisar
- `camaras-salud.yml` → `vigia-frescura.yml`: `datos-robots/camaras-reserva.json`, `tabla:camara_estado` — el vigía de frescura mira la fecha de la última fila de camara_estado
- `corrientes-radar.yml` → `matriz-momentos.yml`: `storage:fuentes-gratuitas/corrientes-radar` — corrientes-radar sube corrientes-radar/<red>/<día>.json (sin prefijo) y matriz.mjs lo lee para la corriente de cada momento
- `corrientes-radar.yml` → `predicciones-indice.yml`: `storage:fuentes-gratuitas/corrientes-radar` — las predicciones del índice usan la corriente medida por radar HF
- `esfuerzo-gfw.yml` → `vigia-frescura.yml`: `tabla:gfw_esfuerzo` — esfuerzo-gfw escribe gfw_esfuerzo y el vigía de frescura la vigila
- `espuma-camaras.yml` → `acierto-datos.yml`: `functions/_lib/coef-costa-datos.js`, `functions/_lib/relaciones-vecinos-datos.js`, `functions/_lib/sesgo-plazo-datos.js`
- `espuma-camaras.yml` → `aprender-ola-rompiente.yml`: `datos-robots/oleaje-camaras/avisos-vecinos.json`, `datos-robots/oleaje-camaras/calibracion.json`, `datos-robots/oleaje-camaras/espuma.jsonl`, `datos-robots/oleaje-camaras/etiquetas-claude.jsonl`, `datos-robots/oleaje-camaras/examen.json` — scripts/oleaje-reglas/aprender.mjs aprende de las lecturas y etiquetas de oleaje por cámara (oleaje_camara_lecturas, oleaje_etiquetas)
- `espuma-camaras.yml` → `aprendizaje-semanal.yml`: `datos-robots/oleaje-camaras/avisos-vecinos.json`, `datos-robots/oleaje-camaras/calibracion.json`, `datos-robots/oleaje-camaras/espuma.jsonl`
- `espuma-camaras.yml` → `daily-report.yml`: `functions/_lib/coef-costa-datos.js`, `functions/_lib/relaciones-vecinos-datos.js`, `functions/_lib/sesgo-plazo-datos.js`
- `espuma-camaras.yml` → `fusion-robot-seo.yml`: `datos-robots/oleaje-camaras/etiquetas-claude.jsonl`
- `espuma-camaras.yml` → `modelos-externos.yml`: `datos-robots/oleaje-camaras/espuma.jsonl`
- `espuma-camaras.yml` → `prevision-precalculada.yml`: `tabla:oleaje_camara_lecturas` — functions/prevision.js usa la última lectura de oleaje por cámara y los coeficientes (*-datos.js) que deja espuma-camaras
- `espuma-camaras.yml` → `robot-marketing-instagram.yml`: `functions/_lib/coef-costa-datos.js`, `functions/_lib/relaciones-vecinos-datos.js`, `functions/_lib/sesgo-plazo-datos.js`
- `espuma-camaras.yml` → `robot-reel-instagram.yml`: `functions/_lib/coef-costa-datos.js`, `functions/_lib/relaciones-vecinos-datos.js`, `functions/_lib/sesgo-plazo-datos.js`
- `espuma-camaras.yml` → `vigia-encuadre-camaras.yml`: `datos-robots/oleaje-camaras/espuma.jsonl`, `functions/_lib/examen-olas-datos.js`
- `espuma-camaras.yml` → `vigia-frescura.yml`: `tabla:oleaje_camara_lecturas` — espuma-camaras escribe oleaje_camara_lecturas y el vigía de frescura la vigila
- `euskalmet-rios.yml` → `prevision-precalculada.yml`: `tabla:euskalmet_rios` — functions/prevision.js lee la lluvia y los ríos de euskalmet_rios para la turbidez
- `euskalmet-rios.yml` → `vigia-frescura.yml`: `tabla:euskalmet_rios` — euskalmet-rios escribe euskalmet_rios (por /actualizar-euskalmet-rios) y el vigía de frescura la vigila
- `flota-ais.yml` → `vigia-frescura.yml`: `tabla:flota_zonas` — flota-ais escribe flota_zonas y el vigía de frescura la vigila (así se vio su racha en rojo del 30/12)
- `fuentes-gratuitas.yml` → `acierto-datos.yml`: `functions/_lib/periodo-boyas-datos.js`
- `fuentes-gratuitas.yml` → `aprendizaje-semanal.yml`: `storage:fuentes-gratuitas/capas/historico` — fuentes-gratuitas sube capas/historico (sin prefijo) y el aprendizaje semanal lo usa
- `fuentes-gratuitas.yml` → `daily-report.yml`: `functions/_lib/periodo-boyas-datos.js`
- `fuentes-gratuitas.yml` → `espuma-camaras.yml`: `functions/_lib/periodo-boyas-datos.js`
- `fuentes-gratuitas.yml` → `matriz-momentos.yml`: `storage:fuentes-gratuitas/capas/historico` — la matriz de momentos rellena el mar de cada momento con capas/historico
- `fuentes-gratuitas.yml` → `predicciones-indice.yml`: `storage:fuentes-gratuitas/capas/historico` — las predicciones del índice usan capas/historico
- `fuentes-gratuitas.yml` → `prevision-precalculada.yml`: `functions/_lib/periodo-boyas-datos.js` — functions/prevision.js usa el periodo de las boyas reaprendido en fuentes-gratuitas
- `fuentes-gratuitas.yml` → `robot-marketing-instagram.yml`: `functions/_lib/periodo-boyas-datos.js`
- `fuentes-gratuitas.yml` → `robot-reel-instagram.yml`: `functions/_lib/periodo-boyas-datos.js`
- `fuentes-gratuitas.yml` → `simulaciones.yml`: `storage:fuentes-gratuitas/mar/spots.json` — fuentes-gratuitas sube mar/spots.json (se sube sin prefijo) y simular.mjs lo baja para el agua y el oleaje de cada spot
- `linz-mareas.yml` → `daily-report.yml`: `datos/nz`
- `linz-mareas.yml` → `vigia-frescura.yml`: `datos/nz`
- `lonjas-galicia.yml` → `vigia-frescura.yml`: `tabla:lonja_ventas` — lonjas-galicia escribe lonja_ventas y el vigía de frescura la vigila
- `matriz-momentos.yml` → `aprendizaje-semanal.yml`: `aprendizaje/matriz-anonima.json`
- `metricas-instagram.yml` → `acierto-datos.yml`: `CALIBRACION.jsonl`
- `metricas-instagram.yml` → `daily-report.yml`: `CALIBRACION.jsonl`, `scripts/marketing/posts-publicados.jsonl`
- `metricas-instagram.yml` → `matriz-momentos.yml`: `CALIBRACION.jsonl`
- `metricas-instagram.yml` → `predicciones-indice.yml`: `CALIBRACION.jsonl`
- `metricas-instagram.yml` → `reels-datos-robot.yml`: `scripts/marketing/posts-publicados.jsonl`
- `metricas-instagram.yml` → `reels-serie.yml`: `scripts/marketing/posts-publicados.jsonl`
- `metricas-instagram.yml` → `robot-buscador-fuentes.yml`: `CALIBRACION.jsonl`
- `metricas-instagram.yml` → `robot-reel-instagram.yml`: `CALIBRACION.jsonl`
- `modelos-externos.yml` → `aprender-ola-rompiente.yml`: `datos-robots/modelos-externos/ww3-previsiones`, `datos-robots/modelos-externos/ww3-serie.json`
- `multiplicadores-anual.yml` → `daily-report.yml`: `functions/_lib/precios-zonas.json`
- `multiplicadores-anual.yml` → `kpis.yml`: `functions/_lib/precios-zonas.json`
- `noaa-mareas.yml` → `reels-datos-robot.yml`: `datos/us`, `datos/us/especies-us.json`, `datos/us/noaa-estaciones.json`
- `observaciones.yml` → `aprendizaje-semanal.yml`: `datos-robots/observaciones/comercial`
- `observaciones.yml` → `daily-report.yml`: `datos-robots/observaciones/recuento.json`
- `observaciones.yml` → `matriz-momentos.yml`: `datos-robots/observaciones/comercial`
- `observaciones.yml` → `predicciones-indice.yml`: `datos-robots/observaciones/comercial`
- `observaciones.yml` → `vigia-frescura.yml`: `datos-robots/observaciones/recuento.json`
- `precios-semanal.yml` → `daily-report.yml`: `functions/_lib/precios-zonas.json`
- `precios-semanal.yml` → `kpis.yml`: `functions/_lib/precios-zonas.json`
- `precios-stripe.yml` → `daily-report.yml`: `functions/_lib/precios-zonas.json`
- `precios-stripe.yml` → `kpis.yml`: `functions/_lib/precios-zonas.json`
- `precios-stripe.yml` → `probar-cambio-plan.yml`: `functions/_lib/stripe-ids.json`
- `presion-historico.yml` → `prevision-precalculada.yml`: `tabla:presion_historico` — la previsión precalculada usa la tendencia de la presión y el coeficiente de marea que deja /registrar-presion
- `presion-historico.yml` → `vigia-frescura.yml`: `tabla:presion_historico` — presion-historico llama a /registrar-presion, que escribe presion_historico y coeficiente_marea_actual; el vigía de frescura mira las dos
- `probar-cambio-plan.yml` → `daily-report.yml`: `functions/_lib/precios-zonas.json`
- `probar-cambio-plan.yml` → `kpis.yml`: `functions/_lib/precios-zonas.json`
- `publicar-con-veto.yml` → `daily-report.yml`: `scripts/marketing/posts-publicados.jsonl`
- `publicar-con-veto.yml` → `reels-datos-robot.yml`: `scripts/marketing/posts-publicados.jsonl`
- `publicar-con-veto.yml` → `reels-serie.yml`: `scripts/marketing/posts-publicados.jsonl`
- `publicar-post-instagram.yml` → `daily-report.yml`: `scripts/marketing/posts-publicados.jsonl`
- `publicar-post-instagram.yml` → `reels-datos-robot.yml`: `scripts/marketing/posts-publicados.jsonl`
- `publicar-post-instagram.yml` → `reels-serie.yml`: `scripts/marketing/posts-publicados.jsonl`
- `reels-datos-robot.yml` → `daily-report.yml`: `datos-robots/marketing/reels-aprendizaje.json`
- `reels-datos-robot.yml` → `musica-reel.yml`: `datos-robots/marketing/musica-usada.json`
- `reels-serie.yml` → `daily-report.yml`: `datos-robots/marketing/reels-aprendizaje.json`
- `reels-serie.yml` → `musica-reel.yml`: `datos-robots/marketing/musica-usada.json`
- `robot-reel-instagram.yml` → `musica-reel.yml`: `datos-robots/marketing/musica-usada.json`
- `tests.yml` → `fusion-robot-seo.yml`: `workflow_run «Tests»`
- `traducir-reglas-zonas.yml` → `linz-mareas.yml`: `datos/zonas-sin-pesca-traducciones.json`
- `turbidez.yml` → `series-spots.yml`: `tabla:turbidez_historico` — scripts/series/actualizar.mjs mete la turbidez histórica en la serie de cada spot
- `turbidez.yml` → `simulaciones.yml`: `tabla:turbidez_historico` — las simulaciones de claridad entrenan con turbidez_historico
- `turbidez.yml` → `vigia-frescura.yml`: `tabla:turbidez_historico` — turbidez escribe turbidez_historico y el vigía de frescura la vigila
- `vigia-esquema.yml` → `vigia-robots.yml`: `supabase/baseline-seguridad.json`
