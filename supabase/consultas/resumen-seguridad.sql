-- Resumen de seguridad de producción, solo recuentos (consultar-bd.yml).
-- Útil tras aplicar una migración o para el informe mensual de seguridad.
select 'tablas de public sin RLS' as que, count(*) as n
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
union all
select 'funciones definer ejecutables por anon', count(*)
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')
union all
select 'funciones definer sin search_path', count(*)
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef
    and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')
union all
select 'buckets públicos', count(*) from storage.buckets where public
union all
select 'ubicaciones de usuario públicas (anon ve su user_id)', count(*) from public.spots_usuario where publica
