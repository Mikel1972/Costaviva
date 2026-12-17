-- Aviso de temporal por email (2026-12-17, Mikel: «mandar un email en el
-- cual pongamos un cuadrito con las olas esperadas, con el viento esperado…
-- avisándole de no salgas este fin de semana»). CLAUDE.md, «Aviso de
-- temporal».
--
-- Qué hace, en llano: guarda en public.perfiles qué temporal se le avisó por
-- email a cada persona (para no mandar nunca dos por el mismo temporal) y si
-- se dio de baja de estos avisos con el enlace del email. Los envía
-- functions/avisar-temporal.js, a mano (workflow email-temporal.yml) y
-- apagado hasta que Mikel ponga AVISO_TEMPORAL_ACTIVO=true en Cloudflare.
--
-- A quién: cuentas con acceso (en la prueba de 14 días, con suscripción
-- activa, acceso permanente, invitación vigente o admin), con el email
-- confirmado, no bloqueadas ni pausadas, sin baja de estos avisos y sin
-- email de ESTE temporal. Es un aviso de seguridad del servicio, sin nada
-- comercial, con baja en un clic.
--
-- Solo columnas nuevas en perfiles y funciones de service_role. Sin tablas
-- ni cambios de RLS/policies (baseline-seguridad.json no se toca); el
-- usuario sigue sin poder escribir estas columnas.
--
--   aviso_temporal_id       id del último temporal avisado o reservado
--                           (p. ej. "temporal-2026-12-17").
--   aviso_temporal_en       cuándo se reservó/envió (la marca de la reserva).
--   aviso_temporal_baja_en  se dio de baja de los avisos de temporal.
--   aviso_temporal_token    token aleatorio del enlace de baja (sin sesión;
--                           solo apaga estos avisos).

alter table public.perfiles
  add column if not exists aviso_temporal_id text,
  add column if not exists aviso_temporal_en timestamptz,
  add column if not exists aviso_temporal_baja_en timestamptz,
  add column if not exists aviso_temporal_token uuid not null default gen_random_uuid();

create unique index if not exists perfiles_aviso_temporal_token
  on public.perfiles (aviso_temporal_token);

comment on column public.perfiles.aviso_temporal_id is
  'Último temporal avisado por email (reservado antes de enviar; se anula si Resend falla). Nunca dos por el mismo temporal.';
comment on column public.perfiles.aviso_temporal_en is
  'Cuándo se reservó el último aviso de temporal (marca de la reserva).';
comment on column public.perfiles.aviso_temporal_baja_en is
  'Cuándo se dio de baja de los avisos de temporal por email (enlace del email).';
comment on column public.perfiles.aviso_temporal_token is
  'Token del enlace de baja en un clic de los avisos de temporal.';

-- 1. A quién le toca el email de este temporal. Devuelve el idioma de
--    user_metadata y sus spots fijos favoritos (para poner sus zonas
--    primero en el cuadro).
create or replace function public.usuarios_aviso_temporal_pendientes(p_temporal text)
returns table (id uuid, email text, idioma text, token uuid, spots text[])
language sql
security definer
set search_path = public
stable
as $$
  select u.id, u.email::text, u.raw_user_meta_data->>'idioma', p.aviso_temporal_token,
         array(select f.spot_slug from public.spots_favoritos f
                where f.user_id = u.id and f.spot_slug is not null
                order by f.creado_en)
  from auth.users u
  join public.perfiles p on p.id = u.id
  where coalesce(p_temporal, '') <> ''
    and u.email is not null
    and u.email_confirmed_at is not null
    and u.deleted_at is null
    and (u.banned_until is null or u.banned_until < now())
    and coalesce(p.aprobado, true)
    and p.aviso_temporal_baja_en is null
    and p.aviso_temporal_id is distinct from p_temporal
    and (
      p.creado_en + interval '14 days' > now()
      or exists (select 1 from public.suscripciones s where s.user_id = p.id and s.estado in ('trialing', 'active'))
      or exists (select 1 from public.administradores a where a.user_id = p.id)
      or public.tiene_acceso_permanente(u.email::text)
      or public.invitacion_gratis_vigente(p.id) is not null
    )
  order by p.creado_en;
$$;
revoke all on function public.usuarios_aviso_temporal_pendientes(text) from public, authenticated, anon;
grant execute on function public.usuarios_aviso_temporal_pendientes(text) to service_role;

-- 2. Reserva ANTES de enviar: solo una pasada gana y nunca dos emails por el
--    mismo temporal. Devuelve la marca puesta (o null si no toca: ya
--    avisado de este temporal, o se dio de baja entre medias).
create or replace function public.reservar_aviso_temporal(p_user_id uuid, p_temporal text)
returns timestamptz
language sql
security definer
set search_path = public
as $$
  update public.perfiles
     set aviso_temporal_id = p_temporal,
         aviso_temporal_en = now()
   where id = p_user_id
     and coalesce(p_temporal, '') <> ''
     and aviso_temporal_baja_en is null
     and aviso_temporal_id is distinct from p_temporal
  returning aviso_temporal_en;
$$;
revoke all on function public.reservar_aviso_temporal(uuid, text) from public, authenticated, anon;
grant execute on function public.reservar_aviso_temporal(uuid, text) to service_role;

-- 3. Si Resend no confirma el envío, se anula ESA reserva (vuelve a poder
--    recibir el de este temporal en la siguiente pasada).
create or replace function public.anular_reserva_aviso_temporal(p_user_id uuid, p_temporal text, p_reserva timestamptz)
returns void
language sql
security definer
set search_path = public
as $$
  update public.perfiles
     set aviso_temporal_id = null,
         aviso_temporal_en = null
   where id = p_user_id and aviso_temporal_id = p_temporal and aviso_temporal_en = p_reserva;
$$;
revoke all on function public.anular_reserva_aviso_temporal(uuid, text, timestamptz) from public, authenticated, anon;
grant execute on function public.anular_reserva_aviso_temporal(uuid, text, timestamptz) to service_role;

-- 4. Baja en un clic desde el email (sin sesión; la llama
--    functions/baja-temporal.js con la service_role). Devuelve true si el
--    token existe.
create or replace function public.baja_aviso_temporal(p_token uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  with b as (
    update public.perfiles
       set aviso_temporal_baja_en = coalesce(aviso_temporal_baja_en, now())
     where aviso_temporal_token = p_token
    returning 1
  )
  select exists (select 1 from b);
$$;
revoke all on function public.baja_aviso_temporal(uuid) from public, authenticated, anon;
grant execute on function public.baja_aviso_temporal(uuid) to service_role;

do $$
declare n integer;
begin
  select count(*) into n from public.usuarios_aviso_temporal_pendientes('temporal-prueba-recuento');
  raise notice 'aviso_temporal: % cuentas recibirían el email de un temporal nuevo', n;
end $$;
