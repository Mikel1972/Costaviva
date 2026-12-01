-- Aviso de «mar bueno» (2026-12-01, Mikel: «hazlo»; idea del robot de
-- patrones de uso del 30/11: retención de las cuentas que se enfrían).
-- CLAUDE.md, "Aviso de mar bueno".
--
-- Email de servicio que la persona PIDE (opt-in, LSSI): apagado por defecto,
-- se enciende con la casilla de «Tu cuenta» (suscripcion.html) y se apaga
-- ahí o con el enlace de baja de cada email. Como mucho 1 email cada 7 días.
--
-- Solo columnas nuevas en public.perfiles y funciones. Sin tablas nuevas ni
-- cambios de RLS/policies: baseline-seguridad.json no se toca. El usuario
-- sigue sin UPDATE sobre estas columnas (solo nombre, 20260913010000): la
-- casilla la cambia la RPC fijar_aviso_mar_bueno (solo su fila); el resto,
-- la service_role (functions/avisar-mar-bueno.js y baja-mar-bueno.js).
--
--   aviso_mar_bueno               la casilla (false por defecto).
--   aviso_mar_bueno_consentido_en cuándo la marcó (constancia del opt-in).
--   aviso_mar_bueno_baja_en       cuándo se dio de baja (casilla o enlace).
--   aviso_mar_bueno_ultimo_en     último aviso reservado/enviado (límite
--                                 semanal; solo service_role).
--   aviso_mar_bueno_token         token aleatorio del enlace de baja en un
--                                 clic (sin sesión). No es un secreto de
--                                 nadie más: solo apaga este aviso.

alter table public.perfiles
  add column if not exists aviso_mar_bueno boolean not null default false,
  add column if not exists aviso_mar_bueno_consentido_en timestamptz,
  add column if not exists aviso_mar_bueno_baja_en timestamptz,
  add column if not exists aviso_mar_bueno_ultimo_en timestamptz,
  add column if not exists aviso_mar_bueno_token uuid not null default gen_random_uuid();

create unique index if not exists perfiles_aviso_mar_bueno_token
  on public.perfiles (aviso_mar_bueno_token);

comment on column public.perfiles.aviso_mar_bueno is
  'Opt-in del aviso de mar bueno (email como mucho semanal). false por defecto; lo cambia fijar_aviso_mar_bueno() o el enlace de baja.';
comment on column public.perfiles.aviso_mar_bueno_consentido_en is
  'Cuándo marcó la casilla del aviso de mar bueno (constancia del consentimiento).';
comment on column public.perfiles.aviso_mar_bueno_baja_en is
  'Cuándo se dio de baja del aviso de mar bueno (casilla o enlace del email).';
comment on column public.perfiles.aviso_mar_bueno_ultimo_en is
  'Último aviso de mar bueno reservado para envío (límite de 1 cada 7 días).';
comment on column public.perfiles.aviso_mar_bueno_token is
  'Token del enlace de baja en un clic del aviso de mar bueno.';

-- 1. La casilla (solo la fila de quien llama).
create or replace function public.fijar_aviso_mar_bueno(p_activo boolean)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_activo boolean := coalesce(p_activo, false);
begin
  if auth.uid() is null then
    raise exception 'sin sesión';
  end if;
  update public.perfiles
     set aviso_mar_bueno = v_activo,
         aviso_mar_bueno_consentido_en = case when v_activo then now() else aviso_mar_bueno_consentido_en end,
         aviso_mar_bueno_baja_en = case when v_activo then null else now() end
   where id = auth.uid();
  return v_activo;
end;
$$;

revoke execute on function public.fijar_aviso_mar_bueno(boolean) from public, anon;
grant execute on function public.fijar_aviso_mar_bueno(boolean) to authenticated;

-- 2. A quién le puede tocar hoy: casilla marcada, email confirmado, cuenta no
--    pausada (perfiles.aprobado) ni bloqueada, sin aviso en los últimos 7
--    días y con al menos un spot fijo favorito (los personalizados no están
--    en /prevision). Devuelve el idioma de user_metadata para el email.
create or replace function public.usuarios_aviso_mar_bueno_pendientes()
returns table (id uuid, email text, idioma text, token uuid, spots text[])
language sql
security definer
set search_path = public
stable
as $$
  select u.id, u.email::text, u.raw_user_meta_data->>'idioma', p.aviso_mar_bueno_token,
         array(select f.spot_slug from public.spots_favoritos f
                where f.user_id = u.id and f.spot_slug is not null
                order by f.creado_en)
  from auth.users u
  join public.perfiles p on p.id = u.id
  where p.aviso_mar_bueno
    and coalesce(p.aprobado, true)
    and u.email is not null
    and u.email_confirmed_at is not null
    and u.deleted_at is null
    and (u.banned_until is null or u.banned_until < now())
    and (p.aviso_mar_bueno_ultimo_en is null or p.aviso_mar_bueno_ultimo_en < now() - interval '7 days')
    and exists (select 1 from public.spots_favoritos f where f.user_id = u.id and f.spot_slug is not null);
$$;
revoke all on function public.usuarios_aviso_mar_bueno_pendientes() from public, authenticated, anon;
grant execute on function public.usuarios_aviso_mar_bueno_pendientes() to service_role;

-- 3. Reserva ANTES de enviar: solo una pasada gana, y nunca dos avisos en
--    7 días aunque falle algo después. Devuelve la marca puesta (o null si no
--    toca: ya avisado, o se dio de baja entre medias).
create or replace function public.reservar_aviso_mar_bueno(p_user_id uuid)
returns timestamptz
language sql
security definer
set search_path = public
as $$
  update public.perfiles
     set aviso_mar_bueno_ultimo_en = now()
   where id = p_user_id
     and aviso_mar_bueno
     and (aviso_mar_bueno_ultimo_en is null or aviso_mar_bueno_ultimo_en < now() - interval '7 days')
  returning aviso_mar_bueno_ultimo_en;
$$;
revoke all on function public.reservar_aviso_mar_bueno(uuid) from public, authenticated, anon;
grant execute on function public.reservar_aviso_mar_bueno(uuid) to service_role;

-- 4. Si Resend no confirma el envío, se anula ESA reserva (el aviso anterior
--    ya tenía más de 7 días, así que vuelve a poder recibirlo otro día).
create or replace function public.anular_reserva_aviso_mar_bueno(p_user_id uuid, p_reserva timestamptz)
returns void
language sql
security definer
set search_path = public
as $$
  update public.perfiles
     set aviso_mar_bueno_ultimo_en = null
   where id = p_user_id and aviso_mar_bueno_ultimo_en = p_reserva;
$$;
revoke all on function public.anular_reserva_aviso_mar_bueno(uuid, timestamptz) from public, authenticated, anon;
grant execute on function public.anular_reserva_aviso_mar_bueno(uuid, timestamptz) to service_role;

-- 5. Baja en un clic desde el email (sin sesión; la llama baja-mar-bueno.js
--    con la service_role). Devuelve true si el token existe.
create or replace function public.baja_aviso_mar_bueno(p_token uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  with b as (
    update public.perfiles
       set aviso_mar_bueno = false,
           aviso_mar_bueno_baja_en = case when aviso_mar_bueno then now() else coalesce(aviso_mar_bueno_baja_en, now()) end
     where aviso_mar_bueno_token = p_token
    returning 1
  )
  select exists (select 1 from b);
$$;
revoke all on function public.baja_aviso_mar_bueno(uuid) from public, authenticated, anon;
grant execute on function public.baja_aviso_mar_bueno(uuid) to service_role;
