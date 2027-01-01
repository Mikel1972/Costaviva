-- «El mar de tu finde» (email y/o notificación los jueves por la tarde) y
-- notificaciones push web para el aviso de mar bueno (2026-12-24, aprobado
-- por Mikel). CLAUDE.md, «El mar de tu finde y notificaciones push».
--
-- Qué hace, en llano:
--   1. Guarda en public.perfiles si cada persona quiere el resumen del finde
--      (por email, por notificación o las dos), si quiere el aviso de mar
--      bueno también por notificación, y qué finde se le mandó (nunca dos
--      por el mismo finde).
--   2. Crea public.push_suscripciones: la dirección de notificaciones de
--      cada móvil u ordenador en el que la persona pulsó «Avisarme en el
--      móvil» y dio permiso. Es de cada uno (RLS estricta): la ve y la borra
--      solo su dueño; se guarda con la RPC guardar_push_suscripcion() y la
--      lee para enviar solo la service_role.
--   3. Funciones para el robot (solo service_role): a quién le toca el finde,
--      reservar/anular/baja (como el aviso de mar bueno y el de temporal), y
--      la lista de dispositivos de una persona.
--   4. El aviso de mar bueno pasa a contar también a quien lo quiere solo
--      por notificación: usuarios_aviso_mar_bueno_pendientes() devuelve los
--      dos canales y reservar_aviso_mar_bueno() acepta cualquiera de ellos.
--
-- Todo apagado por defecto (opt-in). Los envíos, además, van detrás de
-- FINDE_ACTIVO y PUSH_ACTIVO en Cloudflare Pages.
--
-- Columnas nuevas en perfiles (el usuario sigue sin UPDATE sobre ellas: las
-- cambian fijar_finde() y fijar_aviso_mar_bueno_push(), solo su fila):
--   finde_email, finde_push      los canales elegidos (false por defecto).
--   finde_consentido_en          cuándo encendió alguno (constancia).
--   finde_baja_en                cuándo apagó los dos (o el enlace del email).
--   finde_semana                 sábado (AAAA-MM-DD, hora del spot) del
--                                último finde reservado/enviado.
--   finde_en                     cuándo se reservó (la marca de la reserva).
--   finde_token                  token del enlace de baja en un clic.
--   aviso_mar_bueno_push         el aviso de mar bueno, por notificación.

alter table public.perfiles
  add column if not exists finde_email boolean not null default false,
  add column if not exists finde_push boolean not null default false,
  add column if not exists finde_consentido_en timestamptz,
  add column if not exists finde_baja_en timestamptz,
  add column if not exists finde_semana text,
  add column if not exists finde_en timestamptz,
  add column if not exists finde_token uuid not null default gen_random_uuid(),
  add column if not exists aviso_mar_bueno_push boolean not null default false;

create unique index if not exists perfiles_finde_token on public.perfiles (finde_token);

comment on column public.perfiles.finde_email is 'Opt-in del email «El mar de tu finde» (jueves por la tarde). false por defecto; lo cambia fijar_finde() o el enlace de baja.';
comment on column public.perfiles.finde_push is 'Opt-in de la notificación «El mar de tu finde». false por defecto; lo cambia fijar_finde().';
comment on column public.perfiles.finde_consentido_en is 'Cuándo encendió el resumen del finde (constancia del consentimiento).';
comment on column public.perfiles.finde_baja_en is 'Cuándo apagó el resumen del finde (cuenta o enlace del email).';
comment on column public.perfiles.finde_semana is 'Sábado (AAAA-MM-DD) del último finde reservado para envío: nunca dos por el mismo finde.';
comment on column public.perfiles.finde_en is 'Cuándo se reservó el último resumen del finde (marca de la reserva).';
comment on column public.perfiles.finde_token is 'Token del enlace de baja en un clic del email del finde.';
comment on column public.perfiles.aviso_mar_bueno_push is 'Opt-in del aviso de mar bueno por notificación push (aparte del email, aviso_mar_bueno).';

-- 1. Dispositivos para las notificaciones push ------------------------------
create table if not exists public.push_suscripciones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- La dirección del servicio de notificaciones del navegador (FCM, Mozilla,
  -- Apple). Única: un dispositivo es de una cuenta a la vez.
  endpoint text not null unique check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh text not null check (length(p256dh) between 40 and 200),
  auth text not null check (length(auth) between 10 and 100),
  -- Solo el tipo (ios, android, escritorio): para saber dónde funciona, sin
  -- el agente de usuario completo.
  plataforma text check (plataforma in ('ios', 'android', 'escritorio', 'otro')),
  creado_en timestamptz not null default now(),
  ultimo_ok_en timestamptz,
  fallos integer not null default 0
);
create index if not exists push_suscripciones_user on public.push_suscripciones (user_id);

comment on table public.push_suscripciones is 'Dispositivos donde la persona activó las notificaciones push (CLAUDE.md «El mar de tu finde y notificaciones push»). De cada uno; las escribe guardar_push_suscripcion() y las lee para enviar la service_role.';

alter table public.push_suscripciones enable row level security;
revoke all on public.push_suscripciones from anon, authenticated;
grant select, delete on public.push_suscripciones to authenticated;

drop policy if exists "cada usuario ve solo sus dispositivos push" on public.push_suscripciones;
create policy "cada usuario ve solo sus dispositivos push" on public.push_suscripciones
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "cada usuario borra solo sus dispositivos push" on public.push_suscripciones;
create policy "cada usuario borra solo sus dispositivos push" on public.push_suscripciones
  for delete to authenticated using (user_id = auth.uid());

-- Guardar el dispositivo de quien llama. Si ese navegador ya estaba en otra
-- cuenta (se cambió de cuenta en el mismo móvil), pasa a la de quien llama:
-- las notificaciones de ese aparato las ve quien lo usa ahora.
create or replace function public.guardar_push_suscripcion(p_endpoint text, p_p256dh text, p_auth text, p_plataforma text default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plataforma text := case when p_plataforma in ('ios', 'android', 'escritorio', 'otro') then p_plataforma else 'otro' end;
begin
  if auth.uid() is null then
    raise exception 'sin sesión';
  end if;
  insert into public.push_suscripciones (user_id, endpoint, p256dh, auth, plataforma)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, v_plataforma)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        plataforma = excluded.plataforma, fallos = 0;
  -- Como mucho 10 dispositivos por persona: se van los más viejos.
  delete from public.push_suscripciones
   where user_id = auth.uid()
     and id not in (select id from public.push_suscripciones where user_id = auth.uid() order by creado_en desc limit 10);
  return true;
end;
$$;
revoke all on function public.guardar_push_suscripcion(text, text, text, text) from public, anon;
grant execute on function public.guardar_push_suscripcion(text, text, text, text) to authenticated;

-- Dispositivos de una persona (para enviar; solo service_role).
create or replace function public.push_suscripciones_de(p_user_id uuid)
returns table (endpoint text, p256dh text, auth text)
language sql
security definer
set search_path = public
stable
as $$
  select s.endpoint, s.p256dh, s.auth from public.push_suscripciones s
   where s.user_id = p_user_id order by s.creado_en desc limit 10;
$$;
revoke all on function public.push_suscripciones_de(uuid) from public, authenticated, anon;
grant execute on function public.push_suscripciones_de(uuid) to service_role;

-- Resultado de un envío: ok apunta la fecha; 404/410 (el navegador ya no la
-- tiene) la borra; otro fallo suma uno y a los 5 seguidos se borra.
create or replace function public.resultado_push(p_endpoint text, p_ok boolean, p_caducada boolean default false)
returns void
language sql
security definer
set search_path = public
as $$
  update public.push_suscripciones
     set ultimo_ok_en = case when p_ok then now() else ultimo_ok_en end,
         fallos = case when p_ok then 0 else fallos + 1 end
   where endpoint = p_endpoint and not coalesce(p_caducada, false);
  delete from public.push_suscripciones
   where endpoint = p_endpoint and (coalesce(p_caducada, false) or fallos >= 5);
$$;
revoke all on function public.resultado_push(text, boolean, boolean) from public, authenticated, anon;
grant execute on function public.resultado_push(text, boolean, boolean) to service_role;

-- 2. Las casillas (solo la fila de quien llama) ------------------------------
create or replace function public.fijar_finde(p_email boolean, p_push boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email boolean := coalesce(p_email, false);
  v_push boolean := coalesce(p_push, false);
begin
  if auth.uid() is null then
    raise exception 'sin sesión';
  end if;
  update public.perfiles
     set finde_email = v_email,
         finde_push = v_push,
         finde_consentido_en = case when (v_email or v_push) and not (finde_email or finde_push) then now() else finde_consentido_en end,
         finde_baja_en = case when v_email or v_push then null when finde_email or finde_push then now() else finde_baja_en end
   where id = auth.uid();
  return jsonb_build_object('email', v_email, 'push', v_push);
end;
$$;
revoke all on function public.fijar_finde(boolean, boolean) from public, anon;
grant execute on function public.fijar_finde(boolean, boolean) to authenticated;

create or replace function public.fijar_aviso_mar_bueno_push(p_activo boolean)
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
     set aviso_mar_bueno_push = v_activo,
         aviso_mar_bueno_consentido_en = case when v_activo then now() else aviso_mar_bueno_consentido_en end
   where id = auth.uid();
  return v_activo;
end;
$$;
revoke all on function public.fijar_aviso_mar_bueno_push(boolean) from public, anon;
grant execute on function public.fijar_aviso_mar_bueno_push(boolean) to authenticated;

-- 3. El finde: a quién le toca (solo service_role) ---------------------------
-- Canal encendido, email confirmado (para el email), cuenta no pausada ni
-- bloqueada, sin el email de ESTE finde. Devuelve sus spots fijos favoritos
-- (en el orden en que los marcó), su base, si tiene Premium (la misma regla
-- que mi_estado_suscripcion) y su spot gratis, si la columna existe (la
-- migración del spot gratis puede no estar aplicada: se lee con to_jsonb).
create or replace function public.usuarios_finde_pendientes(p_semana text)
returns table (id uuid, email text, idioma text, token uuid, finde_email boolean, finde_push boolean,
               spots text[], base_lat double precision, base_lon double precision, premium boolean, spot_gratis text,
               dispositivos integer)
language sql
security definer
set search_path = public
stable
as $$
  select u.id,
         case when u.email_confirmed_at is not null then u.email::text end,
         coalesce(u.raw_user_meta_data->>'idioma', u.raw_user_meta_data->>'condiciones_alta_idioma'),
         p.finde_token, p.finde_email, p.finde_push,
         array(select f.spot_slug from public.spots_favoritos f
                where f.user_id = u.id and f.spot_slug is not null
                order by f.creado_en),
         p.base_lat::double precision, p.base_lon::double precision,
         (
           exists (select 1 from public.administradores a where a.user_id = p.id)
           or public.tiene_acceso_permanente(u.email::text)
           or public.invitacion_gratis_vigente(p.id) is not null
           or p.creado_en + interval '14 days' > now()
           or exists (select 1 from public.suscripciones s
                       where s.user_id = p.id and s.estado in ('trialing', 'active')
                         and not (coalesce(s.metodo_pago = 'bizum', false) and coalesce(s.periodo_actual_fin <= now(), true)))
         ),
         to_jsonb(p)->>'spot_gratis_slug',
         (select count(*)::integer from public.push_suscripciones ps where ps.user_id = u.id)
  from auth.users u
  join public.perfiles p on p.id = u.id
  where coalesce(p_semana, '') ~ '^\d{4}-\d{2}-\d{2}$'
    and (p.finde_email or p.finde_push)
    and coalesce(p.aprobado, true)
    and u.deleted_at is null
    and (u.banned_until is null or u.banned_until < now())
    and p.finde_semana is distinct from p_semana
  order by p.creado_en;
$$;
revoke all on function public.usuarios_finde_pendientes(text) from public, authenticated, anon;
grant execute on function public.usuarios_finde_pendientes(text) to service_role;

-- Reserva ANTES de enviar: solo una pasada gana y nunca dos por el mismo
-- finde. Devuelve la marca puesta, o null si no toca.
create or replace function public.reservar_finde(p_user_id uuid, p_semana text)
returns timestamptz
language sql
security definer
set search_path = public
as $$
  update public.perfiles
     set finde_semana = p_semana, finde_en = now()
   where id = p_user_id
     and coalesce(p_semana, '') ~ '^\d{4}-\d{2}-\d{2}$'
     and (finde_email or finde_push)
     and finde_semana is distinct from p_semana
  returning finde_en;
$$;
revoke all on function public.reservar_finde(uuid, text) from public, authenticated, anon;
grant execute on function public.reservar_finde(uuid, text) to service_role;

-- Si no salió nada (Resend falló y ninguna notificación llegó), se anula ESA
-- reserva y la pasada siguiente lo vuelve a intentar.
create or replace function public.anular_reserva_finde(p_user_id uuid, p_semana text, p_reserva timestamptz)
returns void
language sql
security definer
set search_path = public
as $$
  update public.perfiles
     set finde_semana = null, finde_en = null
   where id = p_user_id and finde_semana = p_semana and finde_en = p_reserva;
$$;
revoke all on function public.anular_reserva_finde(uuid, text, timestamptz) from public, authenticated, anon;
grant execute on function public.anular_reserva_finde(uuid, text, timestamptz) to service_role;

-- Baja en un clic desde el email (sin sesión; functions/baja-finde.js con la
-- service_role): apaga el EMAIL del finde (la notificación se apaga en la
-- cuenta o quitando el permiso). true si el token existe.
create or replace function public.baja_finde(p_token uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  with b as (
    update public.perfiles
       set finde_email = false,
           finde_baja_en = case when finde_push then finde_baja_en when finde_email then now() else coalesce(finde_baja_en, now()) end
     where finde_token = p_token
    returning 1
  )
  select exists (select 1 from b);
$$;
revoke all on function public.baja_finde(uuid) from public, authenticated, anon;
grant execute on function public.baja_finde(uuid) to service_role;

-- 4. Aviso de mar bueno: email y/o notificación ------------------------------
-- Cambia lo que devuelve (dos columnas más), así que se borra y se vuelve a
-- crear con los mismos permisos.
drop function if exists public.usuarios_aviso_mar_bueno_pendientes();
create function public.usuarios_aviso_mar_bueno_pendientes()
returns table (id uuid, email text, idioma text, token uuid, spots text[], por_email boolean, por_push boolean)
language sql
security definer
set search_path = public
stable
as $$
  select u.id,
         case when u.email_confirmed_at is not null then u.email::text end,
         u.raw_user_meta_data->>'idioma', p.aviso_mar_bueno_token,
         array(select f.spot_slug from public.spots_favoritos f
                where f.user_id = u.id and f.spot_slug is not null
                order by f.creado_en),
         p.aviso_mar_bueno and u.email is not null and u.email_confirmed_at is not null,
         p.aviso_mar_bueno_push and exists (select 1 from public.push_suscripciones ps where ps.user_id = u.id)
  from auth.users u
  join public.perfiles p on p.id = u.id
  where (
          (p.aviso_mar_bueno and u.email is not null and u.email_confirmed_at is not null)
          or (p.aviso_mar_bueno_push and exists (select 1 from public.push_suscripciones ps where ps.user_id = u.id))
        )
    and coalesce(p.aprobado, true)
    and u.deleted_at is null
    and (u.banned_until is null or u.banned_until < now())
    and (p.aviso_mar_bueno_ultimo_en is null or p.aviso_mar_bueno_ultimo_en < now() - interval '7 days')
    and exists (select 1 from public.spots_favoritos f where f.user_id = u.id and f.spot_slug is not null);
$$;
revoke all on function public.usuarios_aviso_mar_bueno_pendientes() from public, authenticated, anon;
grant execute on function public.usuarios_aviso_mar_bueno_pendientes() to service_role;

create or replace function public.reservar_aviso_mar_bueno(p_user_id uuid)
returns timestamptz
language sql
security definer
set search_path = public
as $$
  update public.perfiles
     set aviso_mar_bueno_ultimo_en = now()
   where id = p_user_id
     and (aviso_mar_bueno or aviso_mar_bueno_push)
     and (aviso_mar_bueno_ultimo_en is null or aviso_mar_bueno_ultimo_en < now() - interval '7 days')
  returning aviso_mar_bueno_ultimo_en;
$$;
revoke all on function public.reservar_aviso_mar_bueno(uuid) from public, authenticated, anon;
grant execute on function public.reservar_aviso_mar_bueno(uuid) to service_role;

-- Comprobación para el modo probar (NOTICE en la salida).
do $$
declare n_finde int; n_mar int; n_push int;
begin
  select count(*) into n_finde from public.usuarios_finde_pendientes('2000-01-01');
  select count(*) into n_mar from public.usuarios_aviso_mar_bueno_pendientes();
  select count(*) into n_push from public.push_suscripciones;
  raise notice 'finde: % cuenta(s) con el resumen del finde encendido (hoy, 0: es nuevo); mar bueno: % pendiente(s); dispositivos push: %', n_finde, n_mar, n_push;
end $$;
