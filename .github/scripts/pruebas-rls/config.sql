-- Pruebas de RLS: lo propio de Costaviva (el motor es motor.sql).
--
-- Modelo: cada usuario ve solo lo suyo (salidas, capturas, contactos de
-- emergencia, spots...). Se comparte en grupos (grupos, miembros_grupo,
-- es_miembro_de()), y hay catálogos públicos (mareas, cámaras, flota...).
-- No hay usuarios "desactivados": la prueba del desactivado no aplica.
--
-- Si la prueba sale en rojo por algo que es así a propósito, se declara
-- aquí con el motivo; nunca se quita una comprobación sin decir por qué.

-- Compartido a propósito ----------------------------------------------------

insert into rls_prueba.compartida (tabla, operacion, actor, motivo) values
  ('public.especies_comunidad', 'select', 'otro',
   'la lista de especies que añade la comunidad la ve cualquiera con sesión'),
  ('public.sinonimos_especie', 'insert', 'anon',
   'la anon key solo propone sinónimos sin verificar (with check verificado = false)');

-- Tablas sin dueño que anon lee a propósito (datos públicos del mar, sin
-- nada de usuarios). Cualquier otra tabla que anon pueda leer sale en rojo.
insert into rls_prueba.publica (tabla, motivo) values
  ('public.camara_estado', 'estado público de las cámaras'),
  ('public.coeficiente_marea_actual', 'coeficiente de marea, dato público'),
  ('public.euskalmet_rios', 'precipitación y presión de ríos (Euskalmet), dato público'),
  ('public.flota_parados', 'flota parada (AIS), dato público agregado'),
  ('public.flota_zonas', 'zonas de flota faenando, dato público agregado'),
  ('public.flota_zonas_dia', 'histórico de zonas de flota, dato público agregado'),
  ('public.gfw_esfuerzo', 'esfuerzo pesquero de Global Fishing Watch, dato público'),
  ('public.oleaje_camara_lecturas', 'lecturas de oleaje por cámara, dato público'),
  ('public.presion_historico', 'presión histórica, dato público'),
  ('public.sinonimos_especie', 'sinónimos de especies, lectura pública'),
  ('public.turbidez_historico', 'turbidez histórica, dato público');

-- Valores al sembrar (checks que el motor no adivina) -----------------------

insert into rls_prueba.valor (tabla, columna, expr) values
  ('public.codigos_referido', 'codigo', $$repeat('{lado}', 8)$$),
  ('public.referidos', 'email_hash', $$encode(sha256('{lado}'::bytea), 'hex')$$),
  ('public.contactos_emergencia', 'email', $$'contacto-{lado}@pruebas-rls.invalid'$$),
  ('public.invitaciones', 'duracion_tipo', $$'siempre'$$),
  ('public.invitaciones', 'codigo', $$repeat('{lado}', 12)$$),
  ('public.oleaje_etiquetas', 'origen', $$'spot'$$),
  ('public.oleaje_etiquetas', 'spot_slug', $$'rlsprueba'$$),
  ('public.flota_parados', 'tipo', $$'mar'$$),
  ('public.flota_parados', 'clave', $$'mar:43.00,-2.00'$$),
  ('public.flota_parados', 'n_barcos', $$3$$),
  -- Un spot privado: los públicos (publica = true) los ve cualquiera a propósito.
  ('public.spots_usuario', 'publica', $$false$$),
  -- Matriz de momentos (solo backend): una clave por lado y un tipo válido.
  ('public.matriz_momentos', 'clave', $$'prueba:{lado}'$$),
  ('public.matriz_momentos', 'tipo', $$'nada'$$);
-- Relaciones de la matriz (solo backend, se rehacen cada noche): valores válidos.
insert into rls_prueba.valor (tabla, columna, expr) values
  ('public.matriz_relaciones', 'clave', $$'prueba:{lado}'$$),
  ('public.matriz_relaciones', 'comparacion', $$'base'$$),
  ('public.matriz_relaciones', 'fiabilidad', $$'baja'$$);
-- Predicciones del índice y su verificación (solo backend, sin user_id):
-- valores válidos para sembrar.
insert into rls_prueba.valor (tabla, columna, expr) values
  ('public.predicciones_guardadas', 'spot', $$'prueba-{lado}'$$),
  ('public.predicciones_guardadas', 'modalidad', $$'costa'$$),
  ('public.predicciones_guardadas', 'especie', $$'lubina'$$);
-- Ideas y mejoras (2026-12-06): cada uno solo lo suyo, sin excepciones (ni
-- siquiera una futura compartida con '*'). El usuario solo inserta y lee;
-- valores válidos para sembrar.
insert into rls_prueba.estricta (tabla, motivo) values
  ('public.sugerencias', 'mensajes privados al equipo: cada uno ve solo los suyos, nadie edita ni borra');
insert into rls_prueba.valor (tabla, columna, expr) values
  ('public.sugerencias', 'tipo', $$'idea'$$),
  ('public.sugerencias', 'texto', $$'mensaje de prueba {lado}'$$),
  ('public.sugerencias', 'estado', $$'nueva'$$);
-- Avistamientos del diario (2026-12-08): privados de cada uno, como las
-- picadas. Valores válidos para sembrar.
insert into rls_prueba.estricta (tabla, motivo) values
  ('public.avistamientos_pesca', 'lo que ve cada pescador en su salida: privado, como las picadas');
insert into rls_prueba.valor (tabla, columna, expr) values
  ('public.avistamientos_pesca', 'tipo', $$'medusas'$$);
-- Comunidad (2026-12-23, 20261223120000_comunidad.sql). Lo aprobado lo ve
-- cualquiera con sesión a propósito (es la comunidad); lo pendiente o
-- rechazado, solo su dueño. Nadie inserta ni cambia desde la app (lo hace
-- functions/comunidad-publicar.js con service_role) y cada uno borra lo suyo.
-- comunidad_privado (ubicación exacta y token de moderación) no tiene dueño
-- ni policies: ni anon ni authenticated la leen. Consentimientos y denuncias,
-- de cada uno.
insert into rls_prueba.compartida (tabla, operacion, actor, motivo) values
  ('public.comunidad_publicaciones', 'select', 'otro',
   'las publicaciones APROBADAS de la Comunidad las ve cualquiera con sesión (las pendientes y rechazadas, solo su dueño)');
insert into rls_prueba.estricta (tabla, motivo) values
  ('public.comunidad_consentimientos', 'aceptación de las condiciones y permiso de ubicación: de cada uno'),
  ('public.comunidad_denuncias', 'quién denuncia qué: privado de cada uno');
insert into rls_prueba.valor (tabla, columna, expr) values
  ('public.comunidad_publicaciones', 'tipo', $$'pregunta'$$),
  ('public.comunidad_publicaciones', 'especie_id', $$'lubina'$$),
  ('public.comunidad_publicaciones', 'texto', $$'pregunta de prueba {lado}'$$),
  ('public.comunidad_publicaciones', 'estado', $$'aprobada'$$),
  ('public.comunidad_publicaciones', 'captura_id', $$null$$),
  ('public.comunidad_publicaciones', 'padre_id', $$null$$),
  ('public.comunidad_publicaciones', 'foto_path', $$null$$),
  ('public.comunidad_consentimientos', 'version', $$'2026-12-23'$$);
-- Escamas (2026-12-24, 20261224150000_escamas.sql): siete tablas con RLS y SIN
-- policies ni permisos para anon/authenticated (nadie toca sus puntos; la app
-- solo lee por funciones definer que exponen apodo, país, escamas y nivel).
-- Nada compartido a propósito: si alguien ve una fila de otro, es un fallo.
-- Valores válidos para sembrar (checks que el motor no adivina).
insert into rls_prueba.valor (tabla, columna, expr) values
  ('public.escamas_participantes', 'version', $$'2026-12-24'$$),
  ('public.escamas_participantes', 'mayor_18', $$true$$),
  ('public.escamas_participantes', 'pais', $$'es'$$),
  ('public.escamas_movimientos', 'motivo', $$'captura'$$),
  ('public.escamas_movimientos', 'puntos', $$10$$),
  ('public.escamas_movimientos', 'referencia', $$'prueba-{lado}'$$),
  ('public.escamas_movimientos', 'mes', $$date '2026-12-01'$$),
  ('public.escamas_premios', 'tipo', $$'nivel'$$),
  ('public.escamas_premios', 'clave', $$'marinero'$$),
  ('public.escamas_premios', 'meses', $$1$$),
  ('public.escamas_premios', 'estado', $$'pendiente_revision'$$),
  ('public.escamas_premios', 'invitacion_id', $$null$$),
  ('public.escamas_records', 'especie_id', $$'lubina'$$),
  ('public.escamas_records', 'pais', $$'es'$$),
  ('public.escamas_records', 'largo_cm', $$50$$),
  ('public.escamas_records', 'peso_kg', $$null$$),
  ('public.escamas_records', 'por', $$'largo'$$),
  ('public.escamas_records', 'foto_bascula_path', $$null$$),
  ('public.escamas_verificacion', 'dhash', $$null$$),
  ('public.escamas_verificacion', 'repetida_de', $$null$$);
-- Notificaciones push (2026-12-24, 20261224180000_finde_y_push.sql): el
-- dispositivo de cada uno, sin excepciones. Cada uno ve y borra lo suyo;
-- nadie inserta ni cambia desde la app (lo hace guardar_push_suscripcion()).
insert into rls_prueba.estricta (tabla, motivo) values
  ('public.push_suscripciones', 'la dirección de notificaciones del móvil de cada uno: privada, solo su dueño la ve y la borra');
insert into rls_prueba.valor (tabla, columna, expr) values
  ('public.push_suscripciones', 'endpoint', $$'https://fcm.googleapis.com/fcm/send/prueba-{lado}'$$),
  ('public.push_suscripciones', 'p256dh', $$repeat('{lado}', 65)$$),
  ('public.push_suscripciones', 'auth', $$repeat('{lado}', 22)$$),
  ('public.push_suscripciones', 'plataforma', $$'otro'$$);
-- Muro del grupo con reacciones (2027-01-01, 20270101120000_reacciones_grupo.sql):
-- los miembros de un grupo ven las reacciones de su grupo a las capturas que
-- siguen compartidas en él (captura_visible_en_grupo); cada uno crea y quita
-- solo la suya; nadie las cambia; anon nada. A y B están cada uno en su
-- grupo, así que no hay nada compartido a propósito que declarar: si A ve una
-- reacción de B, es un fallo. Se siembra compartiendo capturas para que A
-- vea las suyas y la prueba de «A no ve las de B» tenga sentido.
insert into rls_prueba.valor (tabla, columna, expr) values
  ('public.miembros_grupo', 'compartir_capturas', $$true$$);
