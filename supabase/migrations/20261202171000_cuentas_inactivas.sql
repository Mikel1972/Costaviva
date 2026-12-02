-- Costaviva — cuentas inactivas (RGPD R9 de Mikel1972/comun
-- estandares/datos-personales.md; decisión de Mikel del 2026-12-02).
--
-- SIN APLICAR: se aplica con aplicar-migraciones.yml desde main cuando
-- Mikel lo apruebe (etiqueta sql-aprobado en la PR). Antes, modo `probar`
-- (rollback). El repo es público: no imprime recuentos.
--
-- Qué hace, en llano: aviso por email a los 24 meses sin entrar, segundo
-- aviso a los 35, y borrado de la cuenta a los 36 SOLO si se enviaron los dos
-- avisos (el segundo hace al menos 30 días) y la persona no ha vuelto. El
-- trabajo lo hace /cuentas-inactivas (functions/_lib/cuentas-inactivas.js),
-- lanzado cada semana por cuentas-inactivas.yml, y por defecto solo cuenta.
-- Aquí solo:
--   1. public.avisos_inactividad: cuándo se envió cada aviso a cada cuenta
--      (una fila por cuenta; se va con la cuenta por el cascade). Un aviso
--      solo cuenta si es posterior a la última actividad: si la persona
--      entra, vuelve a empezar de cero.
--   2. public.cuentas_inactivas_pasadas: un registro por pasada, solo con
--      números (sin datos de personas), para ver qué haría el modo contar.
--   3. public.cuentas_inactivas_candidatas(): quién está en qué paso. Última
--      actividad = la mayor de último inicio de sesión, alta, última
--      renovación de la sesión (auth.sessions: con la sesión abierta la app
--      no vuelve a "iniciar sesión") y último evento de uso. Nunca devuelve
--      cuentas con pago vivo (Stripe activa, en prueba, pendiente de cobro o
--      sin pagar; o año de Bizum vigente), de administrador ni con acceso
--      permanente.
-- Las dos tablas: RLS activado y sin policies (solo service_role). La
-- función es security definer (lee auth.users) y solo la ejecuta
-- service_role.

create table if not exists public.avisos_inactividad (
  user_id uuid primary key references auth.users(id) on delete cascade,
  aviso1_en timestamptz,
  aviso2_en timestamptz
);
alter table public.avisos_inactividad enable row level security;
revoke all on public.avisos_inactividad from anon, authenticated;
comment on table public.avisos_inactividad is
  'RGPD R9: avisos de cuenta inactiva (24 y 35 meses). Solo service_role (functions/cuentas-inactivas.js).';

create table if not exists public.cuentas_inactivas_pasadas (
  id bigint generated always as identity primary key,
  ejecutada_en timestamptz not null default now(),
  modo text not null check (modo in ('contar', 'aplicar')),
  pendientes_aviso1 integer not null default 0,
  pendientes_aviso2 integer not null default 0,
  pendientes_borrar integer not null default 0,
  avisos1_enviados integer not null default 0,
  avisos2_enviados integer not null default 0,
  borradas integer not null default 0,
  fallos integer not null default 0
);
alter table public.cuentas_inactivas_pasadas enable row level security;
revoke all on public.cuentas_inactivas_pasadas from anon, authenticated;
comment on table public.cuentas_inactivas_pasadas is
  'RGPD R9: un registro por pasada de cuentas-inactivas, solo números. Solo service_role.';

create or replace function public.cuentas_inactivas_candidatas()
returns table (user_id uuid, email text, idioma text, ultima_actividad timestamptz, paso text)
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  with actividad as (
    select u.id, u.email::text as email, u.raw_user_meta_data->>'idioma' as idioma,
           greatest(
             u.created_at,
             u.last_sign_in_at,
             (select max(greatest(s.updated_at, s.refreshed_at::timestamptz, s.created_at)) from auth.sessions s where s.user_id = u.id),
             (select max(e.creado_en) from public.eventos_uso e where e.user_id = u.id)
           ) as ultima
      from auth.users u
     where u.email is not null
       and u.deleted_at is null
       and not exists (select 1 from public.administradores a where a.user_id = u.id)
       and not exists (select 1 from public.accesos_permanentes p where lower(p.email) = lower(u.email))
       and not exists (
         select 1 from public.suscripciones s
          where s.user_id = u.id
            and (s.estado in ('active', 'trialing', 'past_due', 'unpaid', 'incomplete', 'paused')
                 or (s.metodo_pago = 'bizum' and s.periodo_actual_fin > now()))
       )
  ), con_avisos as (
    select a.*,
           (v.aviso1_en is not null and v.aviso1_en > a.ultima) as hay1,
           (v.aviso2_en is not null and v.aviso2_en > a.ultima and v.aviso1_en is not null and v.aviso1_en > a.ultima) as hay2,
           v.aviso1_en, v.aviso2_en
      from actividad a
      left join public.avisos_inactividad v on v.user_id = a.id
     where a.ultima < now() - interval '24 months'
  )
  select id, email, idioma, ultima,
         case
           when ultima < now() - interval '36 months' and hay1 and hay2
                and aviso2_en < now() - interval '30 days' then 'borrar'
           when ultima < now() - interval '35 months' and hay1 and not hay2
                and aviso1_en < now() - interval '30 days' then 'aviso2'
           when not hay1 then 'aviso1'
         end
    from con_avisos
   where case
           when ultima < now() - interval '36 months' and hay1 and hay2
                and aviso2_en < now() - interval '30 days' then true
           when ultima < now() - interval '35 months' and hay1 and not hay2
                and aviso1_en < now() - interval '30 days' then true
           when not hay1 then true
           else false
         end
   order by ultima
   limit 5000;
$$;

revoke all on function public.cuentas_inactivas_candidatas() from public, anon, authenticated;
grant execute on function public.cuentas_inactivas_candidatas() to service_role;
