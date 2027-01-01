-- Costaviva: errores de JavaScript en el navegador de los usuarios (2026-12-02)
--
-- assets/js/errores-navegador.js (primer script de las páginas de la app)
-- manda cada error a POST /errores-navegador (functions/errores-navegador.js),
-- que lo limpia (functions/_lib/errores-navegador.js) y llama a
-- registrar_error_navegador con la service_role. El email del informe diario
-- (informe-diario-email.js; NO el Issue, el repo es público) enseña los más
-- repetidos de las últimas 24 h.
--
-- Agregada: UNA fila por día y error (huella = md5 de tipo, mensaje,
-- fichero, línea y página) con un contador, no una fila por aparición.
-- Privacidad: nada de IP, User-Agent completo, usuario, sesión ni query
-- strings; el mensaje llega ya sin emails, tokens, ids ni números largos.
--
-- Solo backend: RLS activada, 0 policies y sin permisos para anon ni
-- authenticated (el cliente nunca la lee). Al aplicarla, el baseline del
-- vigía (supabase/baseline-seguridad.json) ya la lleva (misma PR que esta
-- migración).
--
-- RETENCIÓN: 30 días. La propia función borra las filas de más de 30 días
-- cada vez que registra un error (barato: la clave primaria empieza por
-- dia). Si un mes no hay ningún error no se borra nada, pero tampoco hay
-- nada nuevo que guardar; cuando exista un trabajo de retención general
-- (RGPD), puede borrar igual `where dia < current_date - 30`.
--
-- Tope contra abusos (el endpoint no pide sesión): como mucho 200 errores
-- distintos al día; los repetidos solo suben el contador.
--
-- Idempotente. Se aplica con aplicar-migraciones.yml (input migracion) tras
-- el sí de Mikel y la etiqueta sql-aprobado.

create table if not exists public.errores_navegador (
  dia date not null default current_date,
  huella text not null,
  tipo text not null check (tipo in ('error', 'promesa', 'recurso')),
  mensaje text not null check (length(mensaje) between 1 and 300),
  fichero text check (length(fichero) <= 150),
  linea integer check (linea >= 0),
  pagina text check (length(pagina) <= 150),
  navegador text check (length(navegador) <= 30),
  version text check (length(version) <= 12),
  veces integer not null default 1 check (veces >= 1),
  primera timestamptz not null default now(),
  ultima timestamptz not null default now(),
  primary key (dia, huella)
);

alter table public.errores_navegador enable row level security;

revoke all on public.errores_navegador from public, anon, authenticated;

comment on table public.errores_navegador is
  'Errores de JavaScript en el navegador de los usuarios, agregados por día (POST /errores-navegador). Solo service_role. Retención 30 días (la borra registrar_error_navegador).';

create or replace function public.registrar_error_navegador(
  p_tipo text, p_mensaje text, p_fichero text, p_linea integer,
  p_pagina text, p_navegador text, p_version text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hoy date := current_date;
  v_tipo text := case when p_tipo in ('error', 'promesa', 'recurso') then p_tipo else 'error' end;
  v_mensaje text := left(nullif(btrim(p_mensaje), ''), 300);
  v_fichero text := left(p_fichero, 150);
  v_pagina text := left(p_pagina, 150);
  v_huella text;
begin
  if v_mensaje is null then
    return;
  end if;
  v_huella := md5(concat_ws('|', v_tipo, v_mensaje, v_fichero, p_linea::text, v_pagina));

  -- Retención: 30 días.
  delete from public.errores_navegador where dia < v_hoy - 30;

  -- Tope: 200 errores distintos al día.
  if not exists (select 1 from public.errores_navegador where dia = v_hoy and huella = v_huella)
     and (select count(*) from public.errores_navegador where dia = v_hoy) >= 200 then
    return;
  end if;

  insert into public.errores_navegador as e
    (dia, huella, tipo, mensaje, fichero, linea, pagina, navegador, version)
  values
    (v_hoy, v_huella, v_tipo, v_mensaje, v_fichero, case when p_linea >= 0 then p_linea end,
     v_pagina, left(p_navegador, 30), left(p_version, 12))
  on conflict (dia, huella) do update
    set veces = least(e.veces + 1, 1000000),
        ultima = now(),
        navegador = excluded.navegador,
        version = coalesce(excluded.version, e.version);
end;
$$;

revoke all on function public.registrar_error_navegador(text, text, text, integer, text, text, text) from public, anon, authenticated;
grant execute on function public.registrar_error_navegador(text, text, text, integer, text, text, text) to service_role;

comment on function public.registrar_error_navegador(text, text, text, integer, text, text, text) is
  'Suma un error del navegador en errores_navegador (una fila por día y huella), con tope de 200 distintos al día y retención de 30 días. Solo service_role (functions/errores-navegador.js).';

-- Comprobación (sale en la salida de probar): RLS activada, 0 policies y
-- ni anon ni authenticated pueden leer ni ejecutar.
do $$
begin
  if not (select relrowsecurity from pg_class where oid = 'public.errores_navegador'::regclass) then
    raise exception 'errores_navegador sin RLS';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'errores_navegador') then
    raise exception 'errores_navegador no debe tener policies';
  end if;
  if has_table_privilege('anon', 'public.errores_navegador', 'select')
     or has_table_privilege('authenticated', 'public.errores_navegador', 'select') then
    raise exception 'anon/authenticated no deben leer errores_navegador';
  end if;
  if has_function_privilege('anon', 'public.registrar_error_navegador(text, text, text, integer, text, text, text)', 'execute')
     or has_function_privilege('authenticated', 'public.registrar_error_navegador(text, text, text, integer, text, text, text)', 'execute') then
    raise exception 'anon/authenticated no deben ejecutar registrar_error_navegador';
  end if;
  perform public.registrar_error_navegador('error', 'prueba de la migración', '/x.js', 1, '/x', 'otro', null);
  perform public.registrar_error_navegador('error', 'prueba de la migración', '/x.js', 1, '/x', 'otro', null);
  if (select veces from public.errores_navegador
      where dia = current_date and mensaje = 'prueba de la migración') <> 2 then
    raise exception 'registrar_error_navegador no suma';
  end if;
  delete from public.errores_navegador where mensaje = 'prueba de la migración';
  raise notice 'errores_navegador: RLS sí, 0 policies, sin permisos de anon/authenticated, la función suma bien';
end $$;
