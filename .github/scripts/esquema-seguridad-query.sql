-- Foto de los "hechos de seguridad" del esquema de producción, más el
-- registro de migraciones aplicadas. Una sola fila con un único JSON, para
-- que `psql -tAc` la devuelva tal cual, sin cabeceras ni formato de tabla.
-- Se lanza en una transacción de solo lectura (PGOPTIONS en el workflow).
--
-- Adaptado de Pólizas.ai (.github/scripts/schema-seguridad-query.sql), que
-- solo mira RLS y políticas. Aquí se añade `migraciones` porque el incidente
-- propio de este repo fue distinto: el 2026-09-20 se descubrió que ~13
-- migraciones aplicadas entre el 17 y el 19 de septiembre se habían pegado a
-- mano en el SQL Editor, así que la tabla de seguimiento de la CLI nunca se
-- enteró y `supabase migration list` las daba por no aplicadas. Se arregló a
-- posteriori con `migration repair`, pero nada avisó cuando ocurrió.
--
-- 2027-01-01 (D15 de comun/estandares/supabase.md): además, el `using` y el
-- `with check` de cada política, las funciones SECURITY DEFINER (search_path
-- y quién puede ejecutarlas), Storage (buckets y políticas de
-- storage.objects) y los incumplimientos de D5/D7/D9/D10/D19/D20 con la
-- misma lógica que comun/consultas/supabase-seguridad.sql. Nada de datos de
-- filas: solo el catálogo.
select json_build_object(
  'tablas', coalesce((
    select json_agg(row_to_json(t) order by t.tablename) from (
      select
        c.relname as tablename,
        c.relrowsecurity as rls_enabled,
        coalesce((
          select json_agg(
            json_build_object(
              'name', p.polname,
              'cmd', p.polcmd::text,
              'roles', p.polroles::regrole[]::text[],
              'using', pg_get_expr(p.polqual, p.polrelid),
              'check', pg_get_expr(p.polwithcheck, p.polrelid)
            ) order by p.polname
          )
          from pg_policy p where p.polrelid = c.oid
        ), '[]'::json) as policies
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
    ) t
  ), '[]'::json),
  -- Versiones que la CLI de Supabase cree aplicadas. Se compara contra los
  -- ficheros de supabase/migrations/ para cazar los dos sentidos del
  -- desfase: una migración aplicada a mano sin registrar, y un fichero de
  -- migración que nunca llegó a producción.
  'migraciones', coalesce((
    select json_agg(m.version order by m.version)
    from supabase_migrations.schema_migrations m
  ), '[]'::json),
  -- Funciones SECURITY DEFINER de public: quién las ejecuta y con qué
  -- search_path. Una que pasa a ser ejecutable por anon, o pierde el
  -- search_path, es el cambio peligroso que las políticas no enseñan.
  'funciones', coalesce((
    select json_agg(row_to_json(f) order by f.firma) from (
      select
        p.oid::regprocedure::text as firma,
        coalesce((select c from unnest(p.proconfig) c where c like 'search_path=%' limit 1), '') as search_path,
        has_function_privilege('anon', p.oid, 'execute') as anon,
        has_function_privilege('authenticated', p.oid, 'execute') as authenticated
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosecdef
    ) f
  ), '[]'::json),
  'storage', json_build_object(
    'buckets', coalesce((
      select json_agg(json_build_object('id', b.id, 'public', b.public) order by b.id)
      from storage.buckets b
    ), '[]'::json),
    'policies', coalesce((
      select json_agg(json_build_object(
        'name', p.polname,
        'cmd', p.polcmd::text,
        'roles', p.polroles::regrole[]::text[],
        'using', pg_get_expr(p.polqual, p.polrelid),
        'check', pg_get_expr(p.polwithcheck, p.polrelid)
      ) order by p.polname)
      from pg_policy p where p.polrelid = 'storage.objects'::regclass
    ), '[]'::json)
  ),
  -- Incumplimientos de los requisitos [bd] de comun (misma lógica que
  -- comun/consultas/supabase-seguridad.sql). Los aceptados a propósito
  -- viven en supabase/excepciones-seguridad.json con su motivo.
  'requisitos', coalesce((
    with
    tablas as (
      select c.oid, c.relname, c.relrowsecurity
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'p')
    ),
    pols as (
      select p.polname, t.relname, p.polcmd, p.polroles::regrole[]::text[] as roles,
             pg_get_expr(p.polqual, p.polrelid) as qual,
             pg_get_expr(p.polwithcheck, p.polrelid) as wcheck,
             coalesce(obj_description(p.oid, 'pg_policy'), '') as nota
      from pg_policy p join tablas t on t.oid = p.polrelid
    ),
    defs as (
      select p.oid, p.oid::regprocedure::text as firma, p.proconfig,
             coalesce(obj_description(p.oid, 'pg_proc'), '') as nota,
             pg_get_function_result(p.oid) as devuelve
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosecdef
    ),
    spols as (
      select p.polname, p.polcmd, p.polroles::regrole[]::text[] as roles,
             pg_get_expr(p.polqual, p.polrelid) as qual,
             pg_get_expr(p.polwithcheck, p.polrelid) as wcheck,
             coalesce(pg_get_expr(p.polqual, p.polrelid), '') || ' ' ||
               coalesce(pg_get_expr(p.polwithcheck, p.polrelid), '') as expr,
             coalesce(obj_description(p.oid, 'pg_policy'), '') as nota
      from pg_policy p
      where p.polrelid = 'storage.objects'::regclass
    ),
    spols2 as (
      select s.*,
             ('anon' = any(roles) or '-' = any(roles)) as abierta,
             (regexp_replace(expr, 'storage\.(foldername|filename|extension)\(|auth\.role\(|lower\(|upper\(',
                             '', 'g') ~ '(auth\.(uid|jwt)\(|[a-z_][a-z0-9_.]*\()') as mira_auth,
             expr ~ 'bucket_id' as mira_bucket
      from spols s
    ),
    cols as (
      select c.relname, a.attname,
             case when x.grantee = 0 then 'public' else x.grantee::regrole::text end as rol,
             x.privilege_type as priv
      from pg_attribute a
      join pg_class c on c.oid = a.attrelid
      join pg_namespace n on n.oid = c.relnamespace
      cross join lateral aclexplode(a.attacl) x
      where n.nspname = 'public' and a.attnum > 0 and not a.attisdropped
        and a.attacl is not null
        and x.privilege_type in ('SELECT', 'INSERT', 'UPDATE')
        and (x.grantee = 0 or x.grantee::regrole::text in ('anon', 'authenticated'))
        and coalesce(col_description(c.oid, a.attnum), '') not ilike '%anon-ok%'
    ),
    filas as (
      select 'D5' as requisito, relname as objeto, 'tabla de public sin RLS' as detalle
      from tablas where not relrowsecurity
      union all
      select 'D7', relname || ' · ' || polname,
             'escritura con true o para anon: cmd=' || polcmd::text || ' roles=' || array_to_string(roles, ',')
      from pols
      where polcmd::text <> 'r'
        and nota not ilike '%anon-ok%'
        and (qual = 'true' or wcheck = 'true' or 'anon' = any(roles))
      union all
      select 'D9', firma, 'security definer sin search_path'
      from defs
      where not exists (select 1 from unnest(coalesce(proconfig, '{}')) c where c like 'search_path=%')
      union all
      select 'D10', firma,
             case when devuelve in ('trigger', 'event_trigger')
                  then 'función de trigger ejecutable por anon/authenticated'
                  else 'security definer ejecutable por anon' end
      from defs
      where nota not ilike '%anon-ok%'
        and (has_function_privilege('anon', oid, 'execute')
             or (devuelve in ('trigger', 'event_trigger') and has_function_privilege('authenticated', oid, 'execute')))
      union all
      select 'D19', 'bucket ' || id, 'bucket público: sus ficheros se leen sin sesión'
      from storage.buckets where public
      union all
      select 'D19', 'storage.objects · ' || polname,
             case when polcmd::text = 'r'
                  then 'lectura para anon/public sin auth.uid() ni filtro de bucket'
                  when abierta
                  then 'escritura para anon/public sin comprobar la sesión'
                  else 'escritura para cualquier sesión: no mira dueño, carpeta ni permiso' end
      from spols2
      where nota not ilike '%anon-ok%'
        and not mira_auth
        and ((polcmd::text = 'r' and abierta and not mira_bucket)
             or (polcmd::text <> 'r'
                 and (abierta or 'authenticated' = any(roles))))
      union all
      select 'D20', relname || ' · ' || rol || ' · ' || priv,
             'grant por columna (' || string_agg(attname, ', ' order by attname) || ')'
      from cols
      group by relname, rol, priv
    )
    select json_agg(row_to_json(filas) order by requisito, objeto) from filas
  ), '[]'::json)
) ;
