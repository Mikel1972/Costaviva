-- Invariantes de datos de producción que NUNCA deben romperse (vigía de
-- esquema, 2027-01-01). Solo lectura (PGOPTIONS en el workflow) y SOLO
-- recuentos: el repo es público y la salida va a los registros de Actions,
-- así que aquí no sale ni un email, id, nombre ni coordenada. La
-- interpretación (qué es rojo) está en scripts/vigia/invariantes-logica.mjs.
--
-- Cada clave cuenta filas que incumplen. 0 = bien.
select json_build_object(
  -- Envíos después de una baja. Cada aviso guarda la marca de su último
  -- envío/reserva y la de la baja; si la del envío es posterior y el aviso
  -- sigue apagado, alguien recibió un email/notificación que había pedido
  -- no recibir (RGPD y confianza). Margen de 1 minuto por los relojes.
  'envio_tras_baja_mar_bueno', (select count(*) from public.perfiles
     where aviso_mar_bueno_baja_en is not null
       and aviso_mar_bueno_ultimo_en > aviso_mar_bueno_baja_en + interval '1 minute'
       and not aviso_mar_bueno and not coalesce(aviso_mar_bueno_push, false)),
  'envio_tras_baja_temporal', (select count(*) from public.perfiles
     where aviso_temporal_baja_en is not null
       and aviso_temporal_en > aviso_temporal_baja_en + interval '1 minute'),
  'envio_tras_baja_consejos', (select count(*) from public.perfiles
     where consejos_prueba_baja_en is not null
       and greatest(consejo_prueba_dia3_en, consejo_prueba_dia10_en) > consejos_prueba_baja_en + interval '1 minute'),
  'envio_tras_baja_spot_gratis', (select count(*) from public.perfiles
     where spot_gratis_recordatorio_baja_en is not null
       and spot_gratis_recordatorio_en > spot_gratis_recordatorio_baja_en + interval '1 minute'),
  'envio_tras_baja_finde', (select count(*) from public.perfiles
     where finde_baja_en is not null
       and finde_en > finde_baja_en + interval '1 minute'
       and not finde_email and not finde_push),
  -- Novedades: lo enviado y la baja van en app_metadata (functions/_lib/
  -- novedades.js): novedades.<ID> = fecha del envío, baja_novedades = fecha.
  'envio_tras_baja_novedades', (select count(distinct u.id) from auth.users u
     cross join lateral jsonb_each_text(case when jsonb_typeof(u.raw_app_meta_data -> 'novedades') = 'object'
                                             then u.raw_app_meta_data -> 'novedades' else '{}'::jsonb end) e
     where u.raw_app_meta_data ->> 'baja_novedades' ~ '^\d{4}-\d{2}-\d{2}'
       and e.value ~ '^\d{4}-\d{2}-\d{2}'
       and left(e.value, 19) > left(u.raw_app_meta_data ->> 'baja_novedades', 19)),
  -- Stripe: una suscripción de Stripe "activa" cuyo periodo acabó hace más
  -- de 3 días es que el webhook no recibió (o no procesó) la renovación o
  -- la baja. Las de Bizum (pago único anual, sin stripe_subscription_id) se
  -- quedan en 'active' al caducar a propósito: mi_estado_suscripcion() las
  -- trata como caducadas por la fecha (v_bizum_caducado).
  'suscripcion_activa_caducada', (select count(*) from public.suscripciones
     where estado in ('active', 'trialing')
       and stripe_subscription_id is not null
       and periodo_actual_fin < now() - interval '3 days'),
  -- Grupos (informativo: puede pasar si el último miembro se va): un grupo
  -- sin ningún miembro no lo ve nadie (la RLS deja verlo solo a sus
  -- miembros; un grupo vacío no se ve, pero su invitación sí se puede canjear).
  'info_grupos_sin_miembros', (select count(*) from public.grupos g
     where not exists (select 1 from public.miembros_grupo m where m.grupo_id = g.id)),
  -- Informativo (no es rojo): si el webhook de Stripe sigue recibiendo.
  -- Nada de recuentos de usuarios o de clientes: el repo es público (D18).
  'info_dias_desde_ultimo_evento_stripe', (select coalesce(extract(day from now() - max(recibido_en))::int, -1) from public.stripe_eventos)
);
