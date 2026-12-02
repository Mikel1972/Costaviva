-- Consejos durante la prueba de 14 días (2026-12-02, Mikel: «haz todo»;
-- 4 altas en 30 días, 1 checkout y 0 pagos). CLAUDE.md, "Consejos durante la
-- prueba".
--
-- Qué hace, en llano: guarda en public.perfiles cuándo se le mandó a cada
-- persona en prueba el email del día 3 (cómo sacarle partido: índice,
-- cámaras, diario) y el del día 10 («te quedan 4 días»: cuándo acaba, qué
-- sigue gratis, qué necesita Premium, que no se cobra nada), para no
-- mandarlo nunca dos veces, y si se dio de baja de ellos con el enlace del
-- email. Los envía functions/avisar-consejos-prueba.js (apagado hasta que
-- Mikel ponga CONSEJOS_PRUEBA_ACTIVO=true en Cloudflare Pages).
--
-- LSSI: no es publicidad. Son emails de servicio sobre la prueba que la
-- persona empezó al darse de alta (su propio contrato), sin ofertas ni
-- descuentos, solo mientras esa prueba está en curso y con baja en un clic.
--
-- Solo columnas nuevas en perfiles y funciones de service_role. Sin tablas
-- ni cambios de RLS/policies (baseline-seguridad.json no se toca); el
-- usuario sigue sin poder escribir estas columnas.
--
--   consejo_prueba_dia3_en   email del día 3 enviado (Resend confirmado).
--   consejo_prueba_dia10_en  email del día 10 enviado (Resend confirmado).
--   consejos_prueba_baja_en  se dio de baja de estos dos emails.
--   consejos_prueba_token    token aleatorio del enlace de baja (sin sesión;
--                            solo apaga estos consejos).

alter table public.perfiles
  add column if not exists consejo_prueba_dia3_en timestamptz,
  add column if not exists consejo_prueba_dia10_en timestamptz,
  add column if not exists consejos_prueba_baja_en timestamptz,
  add column if not exists consejos_prueba_token uuid not null default gen_random_uuid();

create unique index if not exists perfiles_consejos_prueba_token
  on public.perfiles (consejos_prueba_token);

comment on column public.perfiles.consejo_prueba_dia3_en is
  'Email de consejos del día 3 de la prueba enviado (confirmado por Resend). Nunca se repite.';
comment on column public.perfiles.consejo_prueba_dia10_en is
  'Email del día 10 de la prueba («quedan 4 días») enviado (confirmado por Resend). Hace de recordatorio de fin de prueba.';
comment on column public.perfiles.consejos_prueba_baja_en is
  'Cuándo se dio de baja de los consejos de la prueba (enlace del email). Sigue recibiendo el recordatorio del día 11 y el de fin.';
comment on column public.perfiles.consejos_prueba_token is
  'Token del enlace de baja en un clic de los consejos de la prueba.';

-- 1. A quién le toca hoy. Solo personas en la prueba que empezaron al darse
--    de alta: email confirmado, cuenta no pausada ni bloqueada, sin baja de
--    estos consejos, sin suscripción ni acceso por otra vía
--    (fin_prueba_fuera_de_ciclo: admin, alias de prueba, accesos
--    permanentes, cualquier suscripción, invitación del 100 %), sin pasar
--    aún a gratis y dentro de los 14 días.
--      dia3:  del día 3 al 9 (si se retrasa más, ya no tiene sentido).
--      dia10: del día 10 al 13, si aún no recibió el recordatorio del día
--             11. Su fecha de fin es la misma regla que la del recordatorio:
--             greatest(alta + 14 días, ahora + 2 días).
create or replace function public.usuarios_consejos_prueba_pendientes()
returns table (user_id uuid, email text, idioma text, paso text, prueba_termina_en timestamptz, token uuid)
language sql
security definer
set search_path = public
stable
as $$
  select p.id, u.email::text, u.raw_user_meta_data->>'idioma',
         case when p.creado_en + interval '10 days' <= now() then 'dia10' else 'dia3' end,
         greatest(p.creado_en + interval '14 days', now() + interval '2 days'),
         p.consejos_prueba_token
  from public.perfiles p
  join auth.users u on u.id = p.id
  where u.email is not null
    and u.email_confirmed_at is not null
    and u.deleted_at is null
    and (u.banned_until is null or u.banned_until < now())
    and coalesce(p.aprobado, true)
    and p.consejos_prueba_baja_en is null
    and p.desactivado_en is null
    and p.creado_en + interval '14 days' > now()
    and not exists (select 1 from public.administradores a where a.user_id = p.id)
    and not public.fin_prueba_fuera_de_ciclo(p.id)
    and not exists (
      select 1 from public.suscripciones s
      where s.user_id = p.id and s.estado in ('trialing', 'active')
    )
    and (
      (p.consejo_prueba_dia3_en is null
        and p.creado_en + interval '3 days' <= now()
        and p.creado_en + interval '9 days' > now())
      or
      (p.consejo_prueba_dia10_en is null
        and p.fin_prueba_recordatorio_en is null
        and p.creado_en + interval '10 days' <= now()
        and p.creado_en + interval '13 days' > now())
    )
  order by p.creado_en;
$$;
revoke all on function public.usuarios_consejos_prueba_pendientes() from public, authenticated, anon;
grant execute on function public.usuarios_consejos_prueba_pendientes() to service_role;

-- 2. Se marca DESPUÉS de que Resend confirme el envío (E8 de comun). El del
--    día 10 dice la fecha de fin, así que hace también de recordatorio: pone
--    fin_prueba_recordatorio_en y desactivar_previsto_en (la fecha del
--    email) y el del día 11 ya no sale. Nunca adelanta una fecha ya puesta.
--    Devuelve false si ya estaba marcado (otra pasada se adelantó).
create or replace function public.marcar_consejo_prueba(p_user_id uuid, p_paso text, p_fin timestamptz default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_paso = 'dia3' then
    update public.perfiles
       set consejo_prueba_dia3_en = now()
     where id = p_user_id and consejo_prueba_dia3_en is null;
    return found;
  elsif p_paso = 'dia10' then
    update public.perfiles
       set consejo_prueba_dia10_en = now(),
           fin_prueba_recordatorio_en = coalesce(fin_prueba_recordatorio_en, now()),
           desactivar_previsto_en = coalesce(desactivar_previsto_en,
             greatest(creado_en + interval '14 days', coalesce(p_fin, now() + interval '2 days')))
     where id = p_user_id and consejo_prueba_dia10_en is null;
    return found;
  end if;
  return false;
end;
$$;
revoke all on function public.marcar_consejo_prueba(uuid, text, timestamptz) from public, authenticated, anon;
grant execute on function public.marcar_consejo_prueba(uuid, text, timestamptz) to service_role;

-- 3. Baja en un clic desde el email (sin sesión; la llama
--    functions/baja-consejos-prueba.js con la service_role). Solo apaga
--    estos consejos. Devuelve true si el token existe.
create or replace function public.baja_consejos_prueba(p_token uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  with b as (
    update public.perfiles
       set consejos_prueba_baja_en = coalesce(consejos_prueba_baja_en, now())
     where consejos_prueba_token = p_token
    returning 1
  )
  select exists (select 1 from b);
$$;
revoke all on function public.baja_consejos_prueba(uuid) from public, authenticated, anon;
grant execute on function public.baja_consejos_prueba(uuid) to service_role;
