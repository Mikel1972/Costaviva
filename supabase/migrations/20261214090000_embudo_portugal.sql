-- Costaviva — Embudo de Portugal (2026-12-13, Mikel: «mejorar al máximo lo
-- de NZ para que de allí también nos lleguen altas. Como de Portugal»).
--
-- Qué hace, en llano:
-- 1. El contador propio de visitas (visitas_publicas) acepta tres «páginas»
--    más: pt_spots, pt_mareas y pt_especies (las páginas /pt/ en portugués).
--    Hasta hoy las visitas a /pt/ no se contaban: no se puede saber cuánta
--    gente llega de Portugal ni cuánta pulsa «Experimente grátis». Misma
--    tabla, mismas fuentes, mismo tope y mismos permisos que
--    20261210120000_visitas_pasos_alta.sql: solo cambia la lista cerrada.
--    Sin datos personales: un recuento por día, página, fuente y campaña.
-- 2. Los emails de bienvenida, recordatorio y fin de la prueba salen en el
--    idioma de la cuenta también en PORTUGUÉS (antes, «en» o español), y si
--    la cuenta no tiene `idioma` se usa el del alta (condiciones_alta_idioma,
--    que se guarda desde el 2026-10-22): así el alta en inglés del 8/11, que
--    no tenía `idioma`, habría recibido los emails en inglés. Mismas
--    funciones, mismas columnas y mismos filtros que en producción hoy; solo
--    cambia la columna idioma.
-- Lo usan functions/_lib/visitas.js (PAGINAS_CONTADAS) y
-- functions/avisar-fin-prueba.js (textos en pt). Sin esta migración, la
-- función de visitas ignora pt_* sin error y los emails siguen en es/en.

alter table public.visitas_publicas drop constraint if exists visitas_publicas_pagina_check;
alter table public.visitas_publicas add constraint visitas_publicas_pagina_check
  check (pagina in ('empieza', 'mareas', 'spots', 'especies', 'login', 'en_spots', 'en_tides', 'en_species',
                    'paso_cta', 'paso_alta', 'paso_alta_ok',
                    'paso_alta_vista', 'paso_alta_error', 'paso_alta_google', 'paso_alta_enlace',
                    'pt_spots', 'pt_mareas', 'pt_especies'));

create or replace function public.contar_visita_publica(p_pagina text, p_fuente text, p_campana text default null)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_fuente text := lower(coalesce(p_fuente, ''));
  v_campana text := lower(coalesce(p_campana, ''));
begin
  if p_pagina is null or p_pagina not in ('empieza', 'mareas', 'spots', 'especies', 'login', 'en_spots', 'en_tides', 'en_species',
                                          'paso_cta', 'paso_alta', 'paso_alta_ok',
                                          'paso_alta_vista', 'paso_alta_error', 'paso_alta_google', 'paso_alta_enlace',
                                          'pt_spots', 'pt_mareas', 'pt_especies') then
    return;
  end if;
  if v_fuente not in ('instagram', 'facebook', 'google', 'bing', 'duckduckgo', 'ecosia', 'yahoo',
      'whatsapp', 'telegram', 'x', 'email', 'referido', 'invitacion', 'directo', 'otro') then
    v_fuente := 'otro';
  end if;
  if v_campana !~ '^[a-z0-9][a-z0-9_-]{0,59}$' then v_campana := ''; end if;

  insert into public.visitas_publicas as v (dia, pagina, fuente, campana, visitas)
  values ((now() at time zone 'Europe/Madrid')::date, p_pagina, v_fuente, v_campana, 1)
  on conflict (dia, pagina, fuente, campana)
  do update set visitas = least(v.visitas + 1, 1000000);
end;
$$;
revoke all on function public.contar_visita_publica(text, text, text) from public, anon, authenticated;
-- anon-ok: la llama el servidor con la clave anon; solo suma 1 a un
-- recuento agregado con valores de listas cerradas, no lee ni devuelve nada.
grant execute on function public.contar_visita_publica(text, text, text) to anon, authenticated, service_role;
comment on function public.contar_visita_publica(text, text, text) is
  'anon-ok: contador de visitas anónimo (functions/_lib/visitas.js). Solo suma 1 a un agregado por página/fuente/campaña; sin IP, navegador ni datos de persona.';

-- Idioma del email de la prueba: el de la cuenta (es/en/pt) o, si no lo
-- tiene, el del alta. Cualquier otro valor, español.
create or replace function public.idioma_email_cuenta(p_meta jsonb)
returns text
language sql
immutable
set search_path = public
as $$
  select case coalesce(p_meta->>'idioma', p_meta->>'condiciones_alta_idioma')
           when 'en' then 'en' when 'pt' then 'pt' else 'es' end;
$$;
revoke all on function public.idioma_email_cuenta(jsonb) from public, anon, authenticated;
grant execute on function public.idioma_email_cuenta(jsonb) to service_role;

create or replace function public.usuarios_bienvenida_pendiente_email()
returns table(user_id uuid, email text, prueba_termina_en timestamp with time zone, idioma text)
language sql
security definer
set search_path = public
as $$
  select p.id, u.email::text, p.creado_en + interval '14 days',
         public.idioma_email_cuenta(u.raw_user_meta_data)
  from public.perfiles p
  join auth.users u on u.id = p.id
  where p.bienvenida_email_en is null
    and u.email_confirmed_at is not null
    and p.creado_en + interval '11 days' > now()
    and not public.fin_prueba_fuera_de_ciclo(p.id);
$$;

create or replace function public.usuarios_fin_prueba_pendiente_recordatorio()
returns table(user_id uuid, email text, desactivar_en timestamp with time zone, idioma text)
language sql
security definer
set search_path = public
as $$
  select p.id, u.email::text,
         greatest(p.creado_en + interval '14 days', now() + interval '2 days'),
         public.idioma_email_cuenta(u.raw_user_meta_data)
  from public.perfiles p
  join auth.users u on u.id = p.id
  where p.fin_prueba_recordatorio_en is null
    and p.desactivado_en is null
    and p.creado_en + interval '11 days' < now()
    and u.email_confirmed_at is not null
    and not public.fin_prueba_fuera_de_ciclo(p.id)
    and not exists (
      select 1 from public.suscripciones s
      where s.user_id = p.id and s.estado in ('trialing', 'active')
    );
$$;

create or replace function public.usuarios_fin_prueba_pendiente_desactivar()
returns table(user_id uuid, email text, idioma text)
language sql
security definer
set search_path = public
as $$
  select p.id, u.email::text,
         public.idioma_email_cuenta(u.raw_user_meta_data)
  from public.perfiles p
  join auth.users u on u.id = p.id
  where p.desactivar_previsto_en is not null
    and p.desactivar_previsto_en < now()
    and p.desactivado_en is null
    and not public.fin_prueba_fuera_de_ciclo(p.id)
    and not exists (
      select 1 from public.suscripciones s
      where s.user_id = p.id and s.estado in ('trialing', 'active')
    );
$$;
