-- Plan gratis con un spot (2026-12-24, Mikel: «sí» a las 4 decisiones del 24/12;
-- CLAUDE.md "Plan gratis: tu spot gratis para siempre").
--
-- Al acabar la prueba sin pagar, la cuenta sigue en el plan gratuito y además
-- puede quedarse UN spot con su índice de pesca y su ventana de actividad (hoy
-- y mañana), para siempre. Se ofrece por email (el del día 14, un envío único
-- a las cuentas que ya estaban en gratis) con un enlace de un clic, y 30 días
-- después de elegirlo sale UN recordatorio para pasar a Premium, con baja en un
-- clic. Lo que se ve lo decide el cliente (assets/js/plan.js), como el resto
-- del plan gratis.
--
-- mi_estado_suscripcion(): MISMO cuerpo que en producción el 2026-12-24
-- (pg_get_functiondef; incluye Bizum de 20261125200000) más tres campos:
-- spot_gratis {slug, ubicacion_id} o null, spot_gratis_ofrecido y
-- spot_gratis_cambio_desde (desde cuándo puede cambiarlo).
--
-- Sin tablas nuevas ni policies nuevas: el baseline del vigía no cambia. Las
-- columnas nuevas de perfiles NO llevan grant de UPDATE (perfiles solo deja
-- actualizar nombre y base_*): se escriben solo por estas funciones.

-- 1. Columnas ------------------------------------------------------------------
alter table public.perfiles
  add column if not exists spot_gratis_slug text,
  add column if not exists spot_gratis_usuario_id uuid,
  add column if not exists spot_gratis_elegido_en timestamptz,
  add column if not exists spot_gratis_token uuid not null default gen_random_uuid(),
  add column if not exists spot_gratis_email_en timestamptz,
  add column if not exists spot_gratis_recordatorio_en timestamptz,
  add column if not exists spot_gratis_recordatorio_baja_en timestamptz;

alter table public.perfiles drop constraint if exists perfiles_spot_gratis_uno;
alter table public.perfiles add constraint perfiles_spot_gratis_uno
  check (spot_gratis_slug is null or spot_gratis_usuario_id is null);
alter table public.perfiles drop constraint if exists perfiles_spot_gratis_slug_formato;
alter table public.perfiles add constraint perfiles_spot_gratis_slug_formato
  check (spot_gratis_slug is null or spot_gratis_slug ~ '^[A-Za-z0-9_-]{1,64}$');

create unique index if not exists perfiles_spot_gratis_token_idx on public.perfiles (spot_gratis_token);

comment on column public.perfiles.spot_gratis_slug is 'Spot fijo elegido como «tu spot gratis» del plan gratuito (slug de functions/prevision.js).';
comment on column public.perfiles.spot_gratis_usuario_id is 'O una ubicación propia (spots_usuario.id) como spot gratis. Nunca los dos.';
comment on column public.perfiles.spot_gratis_elegido_en is 'Cuándo lo eligió por última vez (se puede cambiar 1 vez cada 30 días).';
comment on column public.perfiles.spot_gratis_token is 'Token aleatorio del enlace de un clic del email (elegir spot y baja del recordatorio).';
comment on column public.perfiles.spot_gratis_email_en is 'Cuándo se le ofreció el spot gratis por email (día 14 o envío único). Sin esto no se ofrece en la app.';
comment on column public.perfiles.spot_gratis_recordatorio_en is 'Cuándo salió el recordatorio de los 30 días (uno solo).';
comment on column public.perfiles.spot_gratis_recordatorio_baja_en is 'Baja en un clic del recordatorio de los 30 días.';

-- 2. ¿Sigue en el plan gratis? (lo mismo que mi_estado_suscripcion da como
--    plan "gratis", sin auth.uid(): para las listas de los emails) ------------
create or replace function public.spot_gratis_en_plan_gratis(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, extensions
as $$
  select p.creado_en + interval '14 days' <= now()
     and not exists (select 1 from public.administradores a where a.user_id = p.id)
     and not public.tiene_acceso_permanente(u.email)
     and public.invitacion_gratis_vigente(p.id) is null
     and not exists (
       select 1 from public.suscripciones s
       where s.user_id = p.id and s.estado in ('trialing', 'active')
         and not (coalesce(s.metodo_pago = 'bizum', false) and coalesce(s.periodo_actual_fin <= now(), true))
     )
  from public.perfiles p
  join auth.users u on u.id = p.id
  where p.id = p_user_id;
$$;
revoke all on function public.spot_gratis_en_plan_gratis(uuid) from public, anon, authenticated;
grant execute on function public.spot_gratis_en_plan_gratis(uuid) to service_role;

-- 3. Elegir el spot (lógica común; solo la llaman las dos de abajo) -------------
-- Devuelve {ok, motivo?, cambio_desde?}. Motivos: no_ofrecido, spot_no_valido,
-- espera (eligió otro hace menos de 30 días). Elegir el mismo es idempotente.
create or replace function public.spot_gratis_elegir_interno(p_user_id uuid, p_slug text, p_ubicacion uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v record;
begin
  select spot_gratis_slug, spot_gratis_usuario_id, spot_gratis_elegido_en, spot_gratis_email_en
    into v from public.perfiles where id = p_user_id for update;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'sin_perfil'); end if;
  if v.spot_gratis_email_en is null then return jsonb_build_object('ok', false, 'motivo', 'no_ofrecido'); end if;
  if (p_slug is null) = (p_ubicacion is null) then return jsonb_build_object('ok', false, 'motivo', 'spot_no_valido'); end if;
  if p_slug is not null and p_slug !~ '^[A-Za-z0-9_-]{1,64}$' then
    return jsonb_build_object('ok', false, 'motivo', 'spot_no_valido');
  end if;
  if p_ubicacion is not null and not exists (
    select 1 from public.spots_usuario su where su.id = p_ubicacion and su.user_id = p_user_id
  ) then
    return jsonb_build_object('ok', false, 'motivo', 'spot_no_valido');
  end if;
  -- El mismo spot: nada que cambiar.
  if v.spot_gratis_slug is not distinct from p_slug and v.spot_gratis_usuario_id is not distinct from p_ubicacion then
    return jsonb_build_object('ok', true, 'cambio_desde', v.spot_gratis_elegido_en + interval '30 days');
  end if;
  if v.spot_gratis_elegido_en is not null and v.spot_gratis_elegido_en > now() - interval '30 days' then
    return jsonb_build_object('ok', false, 'motivo', 'espera', 'cambio_desde', v.spot_gratis_elegido_en + interval '30 days');
  end if;
  update public.perfiles
     set spot_gratis_slug = p_slug, spot_gratis_usuario_id = p_ubicacion, spot_gratis_elegido_en = now()
   where id = p_user_id;
  return jsonb_build_object('ok', true, 'cambio_desde', now() + interval '30 days');
end;
$$;
revoke all on function public.spot_gratis_elegir_interno(uuid, text, uuid) from public, anon, authenticated, service_role;

-- Desde la app (con sesión).
create or replace function public.elegir_mi_spot_gratis(p_slug text default null, p_ubicacion uuid default null)
returns jsonb
language sql
security definer
set search_path = public, extensions
as $$
  select case when auth.uid() is null then jsonb_build_object('ok', false, 'motivo', 'sin_sesion')
              else public.spot_gratis_elegir_interno(auth.uid(), p_slug, p_ubicacion) end;
$$;
revoke all on function public.elegir_mi_spot_gratis(text, uuid) from public, anon;
grant execute on function public.elegir_mi_spot_gratis(text, uuid) to authenticated;

-- Desde el enlace del email (functions/spot-gratis.js, sin sesión): el token.
create or replace function public.elegir_spot_gratis_por_token(p_token uuid, p_slug text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.perfiles where spot_gratis_token = p_token;
  if v_id is null then return jsonb_build_object('ok', false, 'motivo', 'token'); end if;
  return public.spot_gratis_elegir_interno(v_id, p_slug, null);
end;
$$;
revoke all on function public.elegir_spot_gratis_por_token(uuid, text) from public, anon, authenticated;
grant execute on function public.elegir_spot_gratis_por_token(uuid, text) to service_role;

-- 4. Emails -----------------------------------------------------------------------
-- Datos para el email del día 14 (functions/avisar-fin-prueba.js): token y
-- spot que se le sugiere (primer favorito fijo; si no, su base).
create or replace function public.spot_gratis_datos_email(p_user_id uuid)
returns table(token uuid, favorito_slug text, base_lat double precision, base_lon double precision)
language sql
stable
security definer
set search_path = public
as $$
  select p.spot_gratis_token,
         (select f.spot_slug from public.spots_favoritos f
           where f.user_id = p.id and f.spot_slug is not null
           order by f.creado_en limit 1),
         p.base_lat, p.base_lon
  from public.perfiles p where p.id = p_user_id;
$$;
revoke all on function public.spot_gratis_datos_email(uuid) from public, anon, authenticated;
grant execute on function public.spot_gratis_datos_email(uuid) to service_role;

-- Marca que se le ofreció (tras confirmar Resend). false si ya estaba.
create or replace function public.marcar_spot_gratis_email(p_user_id uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  with u as (
    update public.perfiles set spot_gratis_email_en = now()
     where id = p_user_id and spot_gratis_email_en is null
    returning 1
  ) select exists (select 1 from u);
$$;
revoke all on function public.marcar_spot_gratis_email(uuid) from public, anon, authenticated;
grant execute on function public.marcar_spot_gratis_email(uuid) to service_role;

-- Envío único (a mano, .github/workflows/spot-gratis-envio-unico.yml): las
-- cuentas que YA pasaron a gratis y aún no tienen la oferta.
create or replace function public.usuarios_spot_gratis_envio_unico()
returns table(user_id uuid, email text, idioma text, token uuid, favorito_slug text, base_lat double precision, base_lon double precision)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, u.email::text, public.idioma_email_cuenta(u.raw_user_meta_data),
         p.spot_gratis_token,
         (select f.spot_slug from public.spots_favoritos f
           where f.user_id = p.id and f.spot_slug is not null
           order by f.creado_en limit 1),
         p.base_lat, p.base_lon
  from public.perfiles p
  join auth.users u on u.id = p.id
  where p.desactivado_en is not null
    and p.spot_gratis_email_en is null
    and p.spot_gratis_elegido_en is null
    and u.email_confirmed_at is not null
    and not public.fin_prueba_fuera_de_ciclo(p.id)
    and public.spot_gratis_en_plan_gratis(p.id);
$$;
revoke all on function public.usuarios_spot_gratis_envio_unico() from public, anon, authenticated;
grant execute on function public.usuarios_spot_gratis_envio_unico() to service_role;

-- Recordatorio de los 30 días: eligió su spot hace 30 días o más, sigue en
-- gratis, no se ha dado de baja y no lo ha recibido.
create or replace function public.usuarios_spot_gratis_recordatorio()
returns table(user_id uuid, email text, idioma text, token uuid, spot_slug text, ubicacion_nombre text)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, u.email::text, public.idioma_email_cuenta(u.raw_user_meta_data),
         p.spot_gratis_token, p.spot_gratis_slug,
         (select su.nombre from public.spots_usuario su where su.id = p.spot_gratis_usuario_id)
  from public.perfiles p
  join auth.users u on u.id = p.id
  where p.spot_gratis_elegido_en is not null
    and p.spot_gratis_elegido_en <= now() - interval '30 days'
    and p.spot_gratis_recordatorio_en is null
    and p.spot_gratis_recordatorio_baja_en is null
    and u.email_confirmed_at is not null
    and public.spot_gratis_en_plan_gratis(p.id);
$$;
revoke all on function public.usuarios_spot_gratis_recordatorio() from public, anon, authenticated;
grant execute on function public.usuarios_spot_gratis_recordatorio() to service_role;

create or replace function public.marcar_spot_gratis_recordatorio(p_user_id uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  with u as (
    update public.perfiles set spot_gratis_recordatorio_en = now()
     where id = p_user_id and spot_gratis_recordatorio_en is null
    returning 1
  ) select exists (select 1 from u);
$$;
revoke all on function public.marcar_spot_gratis_recordatorio(uuid) from public, anon, authenticated;
grant execute on function public.marcar_spot_gratis_recordatorio(uuid) to service_role;

-- Baja en un clic del recordatorio (solo apaga).
create or replace function public.baja_spot_gratis_recordatorio(p_token uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  with u as (
    update public.perfiles set spot_gratis_recordatorio_baja_en = coalesce(spot_gratis_recordatorio_baja_en, now())
     where spot_gratis_token = p_token
    returning 1
  ) select exists (select 1 from u);
$$;
revoke all on function public.baja_spot_gratis_recordatorio(uuid) from public, anon, authenticated;
grant execute on function public.baja_spot_gratis_recordatorio(uuid) to service_role;

-- 5. Estado de la cuenta: el de producción + spot_gratis -----------------------------
create or replace function public.mi_estado_suscripcion()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $function$
declare
  v_creado_en timestamptz;
  v_prueba_termina_en timestamptz;
  v_sub record;
  v_invitacion timestamptz;
  v_pagando boolean;
  v_en_prueba boolean;
  v_bizum_caducado boolean;
  v_sg record;
begin
  if public.es_admin() then
    return jsonb_build_object('estado', 'admin', 'plan', 'admin', 'con_acceso', true, 'premium', true,
      'ambito', 'mundial', 'region_contenido', null, 'en_prueba', false,
      'prueba_termina_en', null, 'periodo_actual_fin', null, 'periodo', null, 'fundador', false);
  end if;

  if public.tiene_acceso_permanente(auth.email()) then
    return jsonb_build_object('estado', 'permanente', 'plan', 'permanente', 'con_acceso', true, 'premium', true,
      'ambito', 'mundial', 'region_contenido', null, 'en_prueba', false,
      'prueba_termina_en', null, 'periodo_actual_fin', null, 'periodo', null, 'fundador', false);
  end if;

  v_invitacion := public.invitacion_gratis_vigente(auth.uid());
  if v_invitacion is not null then
    return jsonb_build_object('estado', 'invitacion', 'plan', 'invitacion', 'con_acceso', true, 'premium', true,
      'ambito', 'mundial', 'region_contenido', null, 'en_prueba', false,
      'acceso_hasta', case when v_invitacion = 'infinity'::timestamptz then null else v_invitacion end,
      'prueba_termina_en', null, 'periodo_actual_fin', null, 'periodo', null, 'fundador', false);
  end if;

  select creado_en into v_creado_en from public.perfiles where id = auth.uid();
  if v_creado_en is null then
    return jsonb_build_object('estado', 'sin_perfil', 'plan', 'gratis', 'con_acceso', false, 'premium', false,
      'ambito', null, 'region_contenido', null, 'en_prueba', false,
      'prueba_termina_en', null, 'periodo_actual_fin', null, 'periodo', null, 'fundador', false);
  end if;
  v_prueba_termina_en := v_creado_en + interval '14 days';

  select estado, periodo, periodo_actual_fin, ambito, region_contenido, fundador, metodo_pago
    into v_sub
    from public.suscripciones
    where user_id = auth.uid();

  -- Bizum: sin fecha de fin o con ella pasada, no hay acceso.
  v_bizum_caducado := coalesce(v_sub.metodo_pago = 'bizum', false)
    and coalesce(v_sub.periodo_actual_fin <= now(), true);
  v_pagando := coalesce(v_sub.estado in ('trialing', 'active'), false) and not v_bizum_caducado;
  v_en_prueba := now() < v_prueba_termina_en;

  -- Spot gratis (2026-12-24).
  select spot_gratis_slug, spot_gratis_usuario_id, spot_gratis_elegido_en, spot_gratis_email_en
    into v_sg from public.perfiles where id = auth.uid();

  return jsonb_build_object(
    'estado', case when v_bizum_caducado then 'caducada' else coalesce(v_sub.estado, 'sin_suscripcion') end,
    'plan', case when v_pagando then 'premium' when v_en_prueba then 'prueba' else 'gratis' end,
    'con_acceso', v_pagando or v_en_prueba,
    'premium', v_pagando or v_en_prueba,
    -- Con suscripción manda su ámbito; en la prueba, Mundial.
    'ambito', case when v_pagando then coalesce(v_sub.ambito, 'regional') when v_en_prueba then 'mundial' else null end,
    'region_contenido', case when v_pagando then coalesce(v_sub.region_contenido, 'es') else null end,
    'en_prueba', v_en_prueba and not v_pagando,
    'prueba_termina_en', v_prueba_termina_en,
    'periodo_actual_fin', v_sub.periodo_actual_fin,
    'periodo', v_sub.periodo,
    'fundador', coalesce(v_sub.fundador, false),
    'metodo_pago', coalesce(v_sub.metodo_pago, case when v_sub.estado is not null then 'tarjeta' end),
    'spot_gratis', case when v_sg.spot_gratis_slug is not null or v_sg.spot_gratis_usuario_id is not null
      then jsonb_build_object('slug', v_sg.spot_gratis_slug, 'ubicacion_id', v_sg.spot_gratis_usuario_id) end,
    'spot_gratis_ofrecido', v_sg.spot_gratis_email_en is not null,
    'spot_gratis_cambio_desde', v_sg.spot_gratis_elegido_en + interval '30 days'
  );
end;
$function$;

-- Comprobación para el modo probar (NOTICE en la salida).
do $$
declare n_unico int; n_rec int;
begin
  select count(*) into n_unico from public.usuarios_spot_gratis_envio_unico();
  select count(*) into n_rec from public.usuarios_spot_gratis_recordatorio();
  raise notice 'spot gratis: % cuenta(s) recibirían el envío único; % el recordatorio de 30 días', n_unico, n_rec;
end $$;
