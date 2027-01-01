-- Pruebas de RLS automáticas: el motor (igual en las cuatro apps).
--
-- Se ejecuta SOLO en una base de prueba desechable (la imagen supabase/postgres
-- con el ESQUEMA de producción, sin datos). Nunca contra producción: crea
-- usuarios y filas de mentira y cambia roles. pruebas-rls.sh lo comprueba
-- antes de empezar.
--
-- Qué hace:
--   1. Crea tres usuarios de prueba en auth.users: A, B y C (C es el que se
--      desactiva, si la app tiene ese concepto).
--   2. Siembra una fila de mentira por usuario en cada tabla de public que
--      cuelga de un usuario (columna que apunta a auth.users, o una
--      columna_usuario sin FK, o una FK a otra tabla que ya cuelga de un
--      usuario, o una tabla raíz como organisations/hogares) y una fila
--      "global" en las demás. Y un objeto por usuario en cada bucket de
--      storage, en la carpeta <uid>/.
--   3. Con `set local role authenticated` y los claims del JWT de cada uno,
--      prueba que A no ve, cambia, borra ni crea filas de B; que anon no ve
--      ni escribe nada de nadie; que un usuario no escribe en las tablas
--      globales; y que C, tras desactivarlo, deja de ver lo que veía.
--   4. Deja el resultado en rls_prueba.resultado (FALLO, AVISO, INFO).
--
-- Lo propio de cada app (tablas compartidas a propósito, valores fijos al
-- sembrar, cómo se desactiva a C...) va en config.sql, que se carga después
-- de este fichero y antes de llamar a rls_prueba.ejecutar().
--
-- Sin datos personales: todo lo que se siembra es inventado y los
-- mensajes solo llevan nombres de tabla, operación y número de filas.

drop schema if exists rls_prueba cascade;
create schema rls_prueba;
revoke all on schema rls_prueba from public;

-- Configuración ------------------------------------------------------------

-- Tablas que se siembran una vez por usuario aunque no apunten a ningún
-- usuario (organizaciones, hogares, grupos...): lo que cuelga de ellas pasa
-- a ser "de" ese usuario.
create table rls_prueba.raiz (tabla text primary key, motivo text not null);

-- Excepciones a propósito. operacion: select|update|delete|insert|mover|*;
-- actor: otro (A sobre lo de B) | anon | desactivado | global (un usuario
-- normal escribe en una tabla global) | *. tabla '*' vale para todas salvo
-- las de rls_prueba.estricta.
create table rls_prueba.compartida (
  tabla text not null, operacion text not null, actor text not null,
  motivo text not null);
create table rls_prueba.estricta (tabla text primary key, motivo text not null);

-- Tablas globales (sin usuario dueño). anon no debe leer ninguna salvo las
-- de rls_prueba.publica (datos públicos a propósito: mareas, catálogos...).
-- Un usuario normal con sesión sí puede leerlas (sale como INFO) salvo las de
-- rls_prueba.sin_lectura (p. ej. solicitudes de acceso que solo ve el
-- superadmin).
create table rls_prueba.publica (tabla text primary key, motivo text not null);
create table rls_prueba.sin_lectura (tabla text primary key, motivo text not null);

-- Tablas que no se siembran ni se prueban.
create table rls_prueba.omitir (tabla text primary key, motivo text not null);

-- Valores fijos al sembrar. expr es SQL; {uid} y {lado} se sustituyen.
create table rls_prueba.valor (
  tabla text not null, columna text not null, expr text not null,
  primary key (tabla, columna));

-- Columnas uuid sin FK que se tratan como "el usuario dueño".
create table rls_prueba.columna_usuario (nombre text primary key);
insert into rls_prueba.columna_usuario values
  ('user_id'), ('owner_id'), ('owner'), ('usuario_id'), ('created_by'),
  ('creado_por'), ('profile_id'), ('auth_user_id'), ('titular_id'),
  ('miembro_id'), ('requested_by'), ('uploaded_by');

-- SQL que corre como superusuario en momentos concretos:
--   despues_sembrar  p. ej. meter a C en la organización de A
--   desactivar_c     p. ej. update profiles set status='suspended' where id={uid_c}
create table rls_prueba.paso (nombre text primary key, sql text not null);

-- Ajustes sueltos. storage_nombre: ruta del objeto de prueba de cada usuario
-- en cada bucket ({uid} se sustituye); por defecto '{uid}/rls-prueba.txt'.
create table rls_prueba.ajuste (clave text primary key, valor text not null);

-- Estado ---------------------------------------------------------------------

create table rls_prueba.tabla (
  tabla text primary key, oid oid not null, tipo text not null, clave text[]);
create table rls_prueba.fila (
  tabla text not null, lado text not null, clave jsonb not null, datos jsonb not null);
create table rls_prueba.resultado (
  id serial primary key, tabla text, operacion text, actor text,
  estado text not null, detalle text not null);
create table rls_prueba.contador (n int not null);
insert into rls_prueba.contador values (0);

create function rls_prueba.uid(lado text) returns uuid language sql immutable as $$
  select case lado
    when 'A' then '00000000-0000-4000-a000-00000000000a'
    when 'B' then '00000000-0000-4000-a000-00000000000b'
    when 'C' then '00000000-0000-4000-a000-00000000000c' end::uuid
$$;

create function rls_prueba.anotar(t text, op text, actor text, estado text, detalle text)
returns void language sql as $$
  insert into rls_prueba.resultado (tabla, operacion, actor, estado, detalle)
  values (t, op, actor, estado, detalle)
$$;

create function rls_prueba.nombre(o oid) returns text language sql stable as $$
  select n.nspname || '.' || c.relname from pg_class c
  join pg_namespace n on n.oid = c.relnamespace where c.oid = o
$$;

-- ¿Está permitido a propósito? Devuelve el motivo o null.
create function rls_prueba.permitido(t text, op text, act text) returns text
language sql stable as $$
  select motivo from rls_prueba.compartida
  where (tabla = t or (tabla = '*' and not exists (select 1 from rls_prueba.estricta e where e.tabla = t)))
    and operacion in (op, '*') and actor in (act, '*')
  order by (tabla = t) desc limit 1
$$;

-- Columnas FK de una sola columna: (columna, tabla referenciada, columna referenciada)
create function rls_prueba.fks(o oid)
returns table (col text, ref_oid oid, ref_tabla text, ref_col text, autoref boolean)
language sql stable as $$
  select a.attname::text, c.confrelid, rls_prueba.nombre(c.confrelid), ra.attname::text,
         c.confrelid = o
  from pg_constraint c
  join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
  join pg_attribute ra on ra.attrelid = c.confrelid and ra.attnum = c.confkey[1]
  where c.conrelid = o and c.contype = 'f' and cardinality(c.conkey) = 1
$$;

-- ¿Es una columna "de usuario"? (FK a auth.users, o nombre conocido sin FK)
create function rls_prueba.es_col_usuario(o oid, col text) returns boolean
language sql stable as $$
  select exists (select 1 from rls_prueba.fks(o) f where f.col = es_col_usuario.col and f.ref_tabla = 'auth.users')
      or (exists (select 1 from rls_prueba.columna_usuario u where u.nombre = es_col_usuario.col)
          and not exists (select 1 from rls_prueba.fks(o) f where f.col = es_col_usuario.col)
          and exists (select 1 from pg_attribute a where a.attrelid = o and a.attname = es_col_usuario.col
                      and a.atttypid in ('uuid'::regtype, 'text'::regtype)))
$$;

-- Expresión de la clave de una fila (para encontrarla luego).
create function rls_prueba.expr_clave(t text) returns text language sql stable as $$
  select case when clave is null or cardinality(clave) = 0
    then 'jsonb_build_object(''ctid'', ctid::text)'
    else 'jsonb_build_object(' || (select string_agg(format('%L, %I', c, c), ', ') from unnest(clave) c) || ')' end
  from rls_prueba.tabla where tabla = t
$$;

-- 1. Clasificar tablas -------------------------------------------------------

create function rls_prueba.clasificar() returns void language plpgsql as $$
declare
  cambio boolean := true;
begin
  delete from rls_prueba.tabla;
  insert into rls_prueba.tabla (tabla, oid, tipo, clave)
  select rls_prueba.nombre(c.oid), c.oid, 'global',
         (select array_agg(a.attname::text order by k.i)
            from pg_index ix, unnest(ix.indkey) with ordinality k(attnum, i)
            join pg_attribute a on a.attrelid = c.oid and a.attnum = k.attnum
           where ix.indrelid = c.oid and ix.indisprimary)
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition
    and rls_prueba.nombre(c.oid) not in (select tabla from rls_prueba.omitir);

  update rls_prueba.tabla t set tipo = 'lado'
  where t.tabla in (select tabla from rls_prueba.raiz)
     or exists (select 1 from pg_attribute a where a.attrelid = t.oid and a.attnum > 0
                and not a.attisdropped and rls_prueba.es_col_usuario(t.oid, a.attname));

  while cambio loop
    update rls_prueba.tabla t set tipo = 'lado'
    where t.tipo = 'global' and exists (
      select 1 from rls_prueba.fks(t.oid) f join rls_prueba.tabla r on r.oid = f.ref_oid
      where r.tipo = 'lado' and not f.autoref);
    cambio := found;
  end loop;
end $$;

-- 2. Sembrar -------------------------------------------------------------------

create function rls_prueba.literal_check(o oid, col text) returns text language sql stable as $$
  -- Solo literales comparados por igualdad: col = 'x' o col = ANY (ARRAY['x', ...]).
  select (regexp_match(pg_get_constraintdef(c.oid), '(?:= |ARRAY\[)''([^'']*)'''))[1]
  from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
  where c.conrelid = o and c.contype = 'c' and cardinality(c.conkey) = 1 and a.attname = col
    and pg_get_constraintdef(c.oid) !~ '~'   -- un patrón no es un valor válido
  limit 1
$$;

-- Valor (como texto SQL) para una columna; null = no ponerla.
create function rls_prueba.valor_columna(
  t text, o oid, col text, tipo oid, tipo_txt text, obligatoria boolean,
  lado text, intento int) returns text
language plpgsql as $$
declare
  v text; f record; base oid; n int; enum_val text;
begin
  select expr into v from rls_prueba.valor where tabla = t and columna = col;
  if v is not null then
    return replace(replace(v, '{uid}', coalesce(rls_prueba.uid(lado)::text, '')), '{lado}', lado);
  end if;

  select * into f from rls_prueba.fks(o) x where x.col = valor_columna.col;
  if found then
    if f.autoref then return null; end if;
    if f.ref_tabla = 'auth.users' then
      return case when lado = 'G' then null else quote_literal(rls_prueba.uid(lado)) || '::' || tipo_txt end;
    end if;
    -- Una FK opcional se deja vacía en el tercer intento.
    if intento = 3 and not obligatoria then return null; end if;
    -- A una tabla "de usuario", solo una fila del mismo usuario.
    if lado <> 'G' and exists (select 1 from rls_prueba.tabla x where x.tabla = f.ref_tabla and x.tipo = 'lado') then
      select x.datos ->> f.ref_col into v from rls_prueba.fila x where x.tabla = f.ref_tabla and x.lado = valor_columna.lado limit 1;
      if v is null then return case when obligatoria then 'FALTA' else null end; end if;
      return quote_literal(v) || '::' || tipo_txt;
    end if;
    if v is null then
      select x.datos ->> f.ref_col into v from rls_prueba.fila x where x.tabla = f.ref_tabla and x.lado = 'G' limit 1;
    end if;
    if v is null then
      begin
        execute format('select %I::text from %s limit 1', f.ref_col, f.ref_tabla) into v;
      exception when others then v := null;
      end;
    end if;
    if v is null then
      return case when obligatoria then 'FALTA' else null end;
    end if;
    return quote_literal(v) || '::' || tipo_txt;
  end if;

  if lado <> 'G' and rls_prueba.es_col_usuario(o, col) then
    return quote_literal(rls_prueba.uid(lado)) || '::' || tipo_txt;
  end if;

  if not obligatoria then return null; end if;

  update rls_prueba.contador x set n = x.n + 1 returning x.n into n;
  select coalesce(nullif(typbasetype, 0), oid) into base from pg_type where oid = tipo;

  v := rls_prueba.literal_check(o, col);
  if v is not null then return quote_literal(v) || '::' || tipo_txt; end if;

  select enumlabel into enum_val from pg_enum where enumtypid = base order by enumsortorder limit 1;
  if enum_val is not null then return quote_literal(enum_val) || '::' || tipo_txt; end if;

  return case
    when base = 'uuid'::regtype then 'gen_random_uuid()'
    when col ~ 'email' and base in ('text'::regtype, 'varchar'::regtype)
      then quote_literal('rls-' || lower(lado) || '-' || n || '@pruebas-rls.invalid') || '::' || tipo_txt
    when col ~ '(sha256|hash)' and base in ('text'::regtype, 'varchar'::regtype)
      then quote_literal(encode(sha256(convert_to('rls-' || lado || '-' || n, 'UTF8')), 'hex')) || '::' || tipo_txt
    when col ~ 'url' and base in ('text'::regtype, 'varchar'::regtype)
      then quote_literal('https://pruebas-rls.invalid/' || lower(lado) || n) || '::' || tipo_txt
    when base in ('text'::regtype, 'varchar'::regtype, 'bpchar'::regtype)
      or (select typname from pg_type where oid = base) = 'citext'
      then quote_literal('rls-' || lower(lado) || '-' || n) || '::' || tipo_txt
    when base in ('int2'::regtype, 'int4'::regtype, 'int8'::regtype, 'numeric'::regtype,
                  'float4'::regtype, 'float8'::regtype)
      then (case when intento = 2 then n else 1 end)::text || '::' || tipo_txt
    when base = 'bool'::regtype then 'false'
    when base in ('date'::regtype, 'timestamp'::regtype, 'timestamptz'::regtype) then 'now()::' || tipo_txt
    when base = 'time'::regtype then '''12:00''::time'
    when base = 'interval'::regtype then '''1 hour''::interval'
    when base in ('json'::regtype, 'jsonb'::regtype) then '''{}''::' || tipo_txt
    when base = 'bytea'::regtype then '''\x00''::bytea'
    when base = 'inet'::regtype then '''127.0.0.1''::inet'
    when exists (select 1 from pg_type where oid = base and typcategory = 'A') then '''{}''::' || tipo_txt
    else 'FALTA'
  end;
end $$;

-- Columnas a rellenar de una tabla.
create function rls_prueba.columnas(o oid)
returns table (col text, tipo oid, tipo_txt text, obligatoria boolean)
language sql stable as $$
  select a.attname::text, a.atttypid, format_type(a.atttypid, a.atttypmod),
         a.attnotnull and not a.atthasdef and a.attidentity = ''
  from pg_attribute a
  where a.attrelid = o and a.attnum > 0 and not a.attisdropped
    and a.attgenerated = '' and a.attidentity <> 'a'
  order by a.attnum
$$;

create function rls_prueba.sembrar_fila(t text, lado text) returns text
language plpgsql as $$
declare
  o oid := t::regclass::oid; c record; v text; cols text[]; vals text[];
  sql text; ok jsonb; clave jsonb; err text; intento int;
begin
  for intento in 1..3 loop
    cols := '{}'; vals := '{}'; err := null;
    for c in select * from rls_prueba.columnas(o) loop
      v := rls_prueba.valor_columna(t, o, c.col, c.tipo, c.tipo_txt, c.obligatoria, lado, intento);
      if v = 'FALTA' then err := 'no sé qué poner en ' || c.col; exit; end if;
      if v is not null then cols := cols || quote_ident(c.col); vals := vals || v; end if;
    end loop;
    if err is not null then continue; end if;
    sql := case when cardinality(cols) = 0
      then format('insert into %s default values', t)
      else format('insert into %s (%s) values (%s)', t, array_to_string(cols, ', '), array_to_string(vals, ', ')) end
      || format(' returning to_jsonb(%1$s.*), %2$s', t, rls_prueba.expr_clave(t));
    begin
      execute sql into ok, clave;
      insert into rls_prueba.fila values (t, lado, clave, ok);
      return null;
    exception when others then
      err := sqlerrm;
    end;
  end loop;
  return err;
end $$;

create function rls_prueba.sembrar() returns void language plpgsql as $$
declare
  t record; l text; err text; pendientes int; antes int; ultimo_error jsonb := '{}';
begin
  perform set_config('session_replication_role', 'replica', true);

  -- Usuarios de prueba (dominio .invalid: nunca recibe correo).
  foreach l in array array['A', 'B', 'C'] loop
    execute format($f$
      insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data,
                              created_at, updated_at, email_confirmed_at)
      values ('00000000-0000-0000-0000-000000000000', %L, 'authenticated', 'authenticated', %L,
              '{"provider":"email"}', '{}', now(), now(), now())$f$,
      rls_prueba.uid(l), 'rls-' || lower(l) || '@pruebas-rls.invalid');
  end loop;

  -- Pasadas hasta que no se pueda sembrar nada más (las FK marcan el orden).
  loop
    select count(*) into antes from rls_prueba.fila;
    for t in select * from rls_prueba.tabla order by tabla loop
      foreach l in array case when t.tipo = 'lado' then array['A', 'B', 'C'] else array['G'] end loop
        continue when exists (select 1 from rls_prueba.fila f where f.tabla = t.tabla and f.lado = l);
        err := rls_prueba.sembrar_fila(t.tabla, l);
        if err is not null then ultimo_error := ultimo_error || jsonb_build_object(t.tabla, err); end if;
      end loop;
    end loop;
    exit when (select count(*) from rls_prueba.fila) = antes;
  end loop;

  for t in select * from rls_prueba.tabla x
           where not exists (select 1 from rls_prueba.fila f where f.tabla = x.tabla) loop
    perform rls_prueba.anotar(t.tabla, 'sembrar', null, 'AVISO',
      'no se pudo crear una fila de prueba, así que esta tabla NO se ha probado ('
      || coalesce(ultimo_error ->> t.tabla, '¿?') || ')');
  end loop;

  -- Storage: un objeto por usuario en cada bucket, en su carpeta <uid>/.
  if to_regclass('storage.objects') is not null and to_regclass('storage.buckets') is not null then
    insert into rls_prueba.tabla (tabla, oid, tipo, clave)
    values ('storage.objects', 'storage.objects'::regclass, 'lado', array['id']) on conflict do nothing;
    foreach l in array array['A', 'B', 'C'] loop
      declare b record; ok jsonb;
      begin
        for b in select id from storage.buckets loop
          execute format($f$insert into storage.objects (bucket_id, name, owner, metadata)
                  values (%L, %L, %L, '{}') returning to_jsonb(objects.*)$f$,
                  b.id, replace(coalesce((select valor from rls_prueba.ajuste where clave = 'storage_nombre'),
                                         '{uid}/rls-prueba.txt'), '{uid}', rls_prueba.uid(l)::text),
                  rls_prueba.uid(l)) into ok;
          insert into rls_prueba.fila values ('storage.objects', l, jsonb_build_object('id', ok -> 'id'), ok);
        end loop;
      exception when others then
        perform rls_prueba.anotar('storage.objects', 'sembrar', null, 'AVISO',
          'no se pudo crear un objeto de prueba: ' || sqlerrm);
      end;
    end loop;
  end if;

  if exists (select 1 from rls_prueba.paso where nombre = 'despues_sembrar') then
    begin
      execute (select replace(replace(replace(sql, '{uid_a}', rls_prueba.uid('A')::text),
                '{uid_b}', rls_prueba.uid('B')::text), '{uid_c}', rls_prueba.uid('C')::text)
               from rls_prueba.paso where nombre = 'despues_sembrar');
    exception when others then
      perform rls_prueba.anotar(null, 'sembrar', null, 'AVISO', 'falló el paso despues_sembrar de config.sql: ' || sqlerrm);
    end;
  end if;
  perform set_config('session_replication_role', 'origin', true);
end $$;

-- 3. Probar ----------------------------------------------------------------------

-- Ejecuta sql como actor (A, B, C o anon) y lo deshace todo. Devuelve
-- {"n": filas, "despues": ..., "error": sqlstate, "mensaje": ...}.
-- sql es un SELECT que devuelve un número, o un INSERT/UPDATE/DELETE (sin
-- RETURNING: con RETURNING entrarían también las policies de SELECT y un
-- "no" de estas taparía un "sí" de la de escritura).
-- sin_triggers: los triggers (y las FK) no se disparan, para medir solo la RLS.
-- despues: SQL que corre como superusuario tras sql y antes de deshacer (para
-- mirar qué ha quedado escrito).
create function rls_prueba.como(actor text, sql text, claves jsonb[], datos jsonb, sin_triggers boolean,
                                despues text default null)
returns jsonb language plpgsql as $$
declare
  n bigint; ret jsonb; res_despues jsonb; estado text; mensaje text;
begin
  begin
    perform set_config('session_replication_role', case when sin_triggers then 'replica' else 'origin' end, true);
    perform set_config('statement_timeout', '10s', true);
    if actor = 'anon' then
      perform set_config('request.jwt.claims', '{"role":"anon"}', true);
      perform set_config('request.jwt.claim.sub', '', true);
      perform set_config('request.jwt.claim.role', 'anon', true);
      perform set_config('role', 'anon', true);
    else
      perform set_config('request.jwt.claims', json_build_object(
        'sub', rls_prueba.uid(actor), 'role', 'authenticated', 'aud', 'authenticated',
        'email', 'rls-' || lower(actor) || '@pruebas-rls.invalid')::text, true);
      perform set_config('request.jwt.claim.sub', rls_prueba.uid(actor)::text, true);
      perform set_config('request.jwt.claim.role', 'authenticated', true);
      perform set_config('role', 'authenticated', true);
    end if;
    if sql ilike 'select%' then
      execute sql into ret using claves, datos;
      n := (ret #>> '{}')::bigint;
    else
      execute sql using claves, datos;
      get diagnostics n = row_count;
    end if;
    if despues is not null then
      execute 'reset role';
      perform set_config('session_replication_role', 'origin', true);
      execute despues into res_despues using claves, datos;
    end if;
    raise exception using errcode = 'RLS01';
  exception
    when sqlstate 'RLS01' then null;
    when others then estado := sqlstate; mensaje := sqlerrm;
  end;
  return jsonb_build_object('n', n, 'despues', res_despues, 'error', estado, 'mensaje', mensaje);
end $$;

create function rls_prueba.claves(t text, lados text[]) returns jsonb[] language sql stable as $$
  select coalesce(array_agg(clave), '{}') from rls_prueba.fila where tabla = t and lado = any(lados)
$$;

-- Cuántas de esas filas ve el actor.
create function rls_prueba.ver(t text, actor text, lados text[]) returns jsonb language sql as $$
  select rls_prueba.como(actor,
    format('select to_jsonb(count(*)) from %s where %s = any($1)', t, rls_prueba.expr_clave(t)),
    rls_prueba.claves(t, lados), null, true)
$$;

-- Columna para el update de prueba: la primera que no está en ningún índice
-- único (todas las víctimas toman el mismo valor). Se le pone un valor sacado
-- de una fila sembrada, sin leer la tabla: si el SET leyera la columna
-- (x = x), Postgres sumaría las policies de SELECT.
create function rls_prueba.col_tocable(t text) returns text language sql stable as $$
  select col from rls_prueba.columnas(t::regclass) c
  order by exists (select 1 from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
                   where i.indrelid = t::regclass and i.indisunique and a.attname = c.col), c.col <> 'id'
  limit 1
$$;

-- Cambiar y borrar van SIN WHERE, como un PATCH o DELETE sin filtros de la
-- API: con WHERE, Postgres suma las policies de SELECT y lo que se ve sería
-- menos de lo que de verdad se puede tocar. Luego, como superusuario, se
-- cuenta cuántas filas de las víctimas han cambiado (su ctid es otro) o ya
-- no están.
create function rls_prueba.ctids(t text, lados text[]) returns jsonb language plpgsql as $$
declare res jsonb;
begin
  execute format('select coalesce(jsonb_agg(ctid::text), ''[]'') from %s where %s = any($1)', t, rls_prueba.expr_clave(t))
    into res using rls_prueba.claves(t, lados);
  return jsonb_build_object('ctids', res, 'fila',
    (select datos from rls_prueba.fila where tabla = t and lado = any(lados) limit 1));
end $$;

create function rls_prueba.cambiar(t text, actor text, lados text[]) returns jsonb language sql as $$
  select rls_prueba.como(actor,
    format('update %1$s set %2$I = (jsonb_populate_record(null::%1$s, $2 -> ''fila'')).%2$I', t, rls_prueba.col_tocable(t)),
    rls_prueba.claves(t, lados), rls_prueba.ctids(t, lados), true,
    -- Una fila cambiada deja su ctid antiguo vacío (vale también sin clave primaria).
    format('select to_jsonb(count(*)) from jsonb_array_elements_text($2 -> ''ctids'') c where not exists (select 1 from %s where ctid = c::tid)', t))
$$;

create function rls_prueba.borrar(t text, actor text, lados text[]) returns jsonb language sql as $$
  select rls_prueba.como(actor,
    format('delete from %s', t),
    rls_prueba.claves(t, lados), null, true,
    format('select to_jsonb(count(*)) from unnest($1) k where not exists (select 1 from %s where %s = k)',
           t, rls_prueba.expr_clave(t)))
$$;

-- Columnas que marcan de quién es una fila (usuario o FK a otra tabla "lado").
create function rls_prueba.cols_dueno(t text) returns text[] language sql stable as $$
  select coalesce(array_agg(c.col), '{}') from rls_prueba.columnas(t::regclass) c
  where rls_prueba.es_col_usuario(t::regclass, c.col)
     or exists (select 1 from rls_prueba.fks(t::regclass) f join rls_prueba.tabla r on r.oid = f.ref_oid
                where f.col = c.col and r.tipo = 'lado' and not f.autoref)
$$;

-- Insertar una copia de una fila ajena (de "lado"), con la clave nueva si
-- tiene valor por defecto. Con triggers: así un trigger que pone
-- user_id = auth.uid() cuenta como protección.
create function rls_prueba.crear(t text, actor text, lado text) returns jsonb language plpgsql as $$
declare
  o oid := t::regclass::oid; datos jsonb; cols text; dueno text[]; ret_expr text;
begin
  select f.datos into datos from rls_prueba.fila f where f.tabla = t and f.lado = crear.lado limit 1;
  if datos is null then return null; end if;
  select string_agg(quote_ident(c.col), ', ') into cols from rls_prueba.columnas(o) c
  where not exists (select 1 from pg_attribute a where a.attrelid = o and a.attname = c.col and a.atthasdef
                    and c.col = any(coalesce((select clave from rls_prueba.tabla where tabla = t), '{}')));
  dueno := rls_prueba.cols_dueno(t);
  ret_expr := case when cardinality(dueno) = 0 then '''{}''::jsonb'
    else 'jsonb_build_object(' || (select string_agg(format('%L, %I', d, d), ', ') from unnest(dueno) d) || ')' end;
  -- Lo que quedó escrito (las filas que no son de la siembra), mirado como superusuario.
  return rls_prueba.como(actor,
    format('insert into %1$s (%2$s) select %2$s from jsonb_populate_record(null::%1$s, $2)', t, cols),
    rls_prueba.claves(t, array['A', 'B', 'C', 'G']), datos, false,
    format('select coalesce(jsonb_agg(%1$s), ''[]'') from %2$s where %3$s <> all($1)', ret_expr, t, rls_prueba.expr_clave(t)))
    || jsonb_build_object('original', (select jsonb_object_agg(d, datos -> d) from unnest(dueno) d));
end $$;

-- Pasar una fila propia a otro (cambiar sus columnas de dueño a las de B).
create function rls_prueba.mover(t text, actor text, lado_dest text) returns jsonb language plpgsql as $$
declare
  dueno text[] := rls_prueba.cols_dueno(t); dest jsonb; sets text;
begin
  if cardinality(dueno) = 0 then return null; end if;
  select datos into dest from rls_prueba.fila where tabla = t and lado = lado_dest limit 1;
  if dest is null then return null; end if;
  select string_agg(format('%1$I = (jsonb_populate_record(null::%2$s, $2)).%1$I', d, t), ', ') into sets
  from unnest(dueno) d;
  return rls_prueba.como(actor,
    -- Sin WHERE: con WHERE, Postgres exige además que la fila nueva pase la
    -- policy de SELECT; sin él (un PATCH sin filtros de la API) no.
    format('update %1$s set %2$s', t, sets),
    rls_prueba.claves(t, array[actor]), dest, true);
end $$;

-- Interpreta el resultado de ver/cambiar/borrar: n filas afectadas o error.
create function rls_prueba.filas(r jsonb) returns int language sql immutable as $$
  -- Si hay "despues" numérico (cambiar/borrar), cuenta solo las filas de las víctimas.
  select case when r ->> 'error' is null then
    coalesce(case when jsonb_typeof(r -> 'despues') = 'number' then (r ->> 'despues')::int end, (r ->> 'n')::int, 0) end
$$;

create function rls_prueba.juzgar(t text, op text, actor text, r jsonb, quien text, que text,
                                  act_cfg text default null)
returns void language plpgsql as $$
declare n int := rls_prueba.filas(r); motivo text;
begin
  if r is null then return; end if;
  if r ->> 'error' is not null and r ->> 'error' <> '42501' then
    -- Un error que no es "permiso denegado": la RLS no lo paró, pero algo
    -- (un trigger, una restricción) sí. No se da por bueno ni por malo.
    perform rls_prueba.anotar(t, op, actor, 'AVISO',
      format('%s %s: no lo paró la RLS sino un error %s (%s)', quien, que, r ->> 'error', left(r ->> 'mensaje', 160)));
    return;
  end if;
  if coalesce(n, 0) > 0 then
    motivo := rls_prueba.permitido(t, op, coalesce(act_cfg, case actor when 'A' then 'otro' else actor end));
    if motivo is not null then
      perform rls_prueba.anotar(t, op, actor, 'OK', format('%s %s (%s fila/s), a propósito: %s', quien, que, n, motivo));
    else
      perform rls_prueba.anotar(t, op, actor, 'FALLO', format('%s %s (%s fila/s)', quien, que, n));
    end if;
  else
    perform rls_prueba.anotar(t, op, actor, 'OK', format('%s no %s', quien, que));
  end if;
end $$;

create function rls_prueba.juzgar_crear(t text, actor text, r jsonb, quien text, que text, act_cfg text)
returns void language plpgsql as $$
declare motivo text; fila jsonb; ajena boolean := false;
begin
  if r is null then return; end if;
  if r ->> 'error' = '42501' then
    perform rls_prueba.anotar(t, 'insert', actor, 'OK', format('%s no %s', quien, que));
    return;
  end if;
  if r ->> 'error' is not null then
    -- Para insert la RLS se comprueba ANTES que las restricciones (únicas,
    -- check, not null), así que un 23xxx quiere decir que la RLS lo dejó pasar.
    if r ->> 'error' like '23%' then
      ajena := true;
    else
      perform rls_prueba.anotar(t, 'insert', actor, 'AVISO',
        format('%s %s: no lo paró la RLS sino un error %s (%s)', quien, que, r ->> 'error', left(r ->> 'mensaje', 160)));
      return;
    end if;
  else
    -- Entró: ¿con el dueño ajeno, o un trigger la hizo propia?
    for fila in select * from jsonb_array_elements(coalesce(r -> 'despues', '[]')) loop
      if fila = '{}'::jsonb or exists (select 1 from jsonb_each(fila) e
                                      where e.value = (r -> 'original') -> e.key) then
        ajena := true;
      end if;
    end loop;
  end if;
  if ajena then
    motivo := rls_prueba.permitido(t, 'insert', act_cfg);
    perform rls_prueba.anotar(t, 'insert', actor, case when motivo is null then 'FALLO' else 'OK' end,
      format('%s %s', quien, que) || case when motivo is null then '' else ', a propósito: ' || motivo end
      || case when r ->> 'error' is not null then format(' (la RLS lo dejó pasar; lo paró después un %s)', r ->> 'error') else '' end);
  else
    perform rls_prueba.anotar(t, 'insert', actor, 'OK', format('%s no %s (un trigger la hizo suya)', quien, que));
  end if;
end $$;

create function rls_prueba.probar() returns void language plpgsql as $$
declare
  t record; r jsonb; n1 int; n2 int; hay_desactivar boolean; v record; uid_txt text; sql_des text;
  activo_ve jsonb := '{}';
begin
  for t in select * from rls_prueba.tabla x
           where exists (select 1 from rls_prueba.fila f where f.tabla = x.tabla) order by tabla loop
    if t.tipo = 'lado' then
      -- Control: A ve lo suyo (si no, la prueba de "no ve lo de B" no dice nada).
      r := rls_prueba.ver(t.tabla, 'A', array['A']);
      if coalesce(rls_prueba.filas(r), 0) = 0 then
        perform rls_prueba.anotar(t.tabla, 'select', 'A', 'INFO', 'A no ve ni sus propias filas (tabla solo de backend o sin policy de lectura)');
      end if;
      perform rls_prueba.juzgar(t.tabla, 'select', 'A', rls_prueba.ver(t.tabla, 'A', array['B']), 'A', 've filas de B');
      perform rls_prueba.juzgar(t.tabla, 'update', 'A', rls_prueba.cambiar(t.tabla, 'A', array['B']), 'A', 'cambia filas de B');
      perform rls_prueba.juzgar(t.tabla, 'delete', 'A', rls_prueba.borrar(t.tabla, 'A', array['B']), 'A', 'borra filas de B');
      perform rls_prueba.juzgar_crear(t.tabla, 'A', rls_prueba.crear(t.tabla, 'A', 'B'), 'A', 'crea filas a nombre de B', 'otro');
      r := rls_prueba.mover(t.tabla, 'A', 'B');
      if r is not null and r ->> 'error' is null and rls_prueba.filas(r) > 0 then
        perform rls_prueba.juzgar(t.tabla, 'mover', 'A', r, 'A', 'pasa una fila suya a B');
      end if;
      perform rls_prueba.juzgar(t.tabla, 'select', 'anon', rls_prueba.ver(t.tabla, 'anon', array['A', 'B', 'C']), 'anon', 've filas de usuarios');
      perform rls_prueba.juzgar(t.tabla, 'update', 'anon', rls_prueba.cambiar(t.tabla, 'anon', array['A', 'B', 'C']), 'anon', 'cambia filas de usuarios');
      perform rls_prueba.juzgar(t.tabla, 'delete', 'anon', rls_prueba.borrar(t.tabla, 'anon', array['A', 'B', 'C']), 'anon', 'borra filas de usuarios');
      perform rls_prueba.juzgar_crear(t.tabla, 'anon', rls_prueba.crear(t.tabla, 'anon', 'A'), 'anon', 'crea filas a nombre de un usuario', 'anon');
      -- Lo que ve C activo (para compararlo después de desactivarlo).
      activo_ve := activo_ve || jsonb_build_object(t.tabla, coalesce(rls_prueba.filas(rls_prueba.ver(t.tabla, 'C', array['A', 'B', 'C'])), 0));
    else
      -- Tabla global: un usuario normal o anon no escribe en ella.
      perform rls_prueba.juzgar(t.tabla, 'update', 'A', rls_prueba.cambiar(t.tabla, 'A', array['G']), 'un usuario normal', 'cambia esta tabla global', 'global');
      perform rls_prueba.juzgar(t.tabla, 'delete', 'A', rls_prueba.borrar(t.tabla, 'A', array['G']), 'un usuario normal', 'borra en esta tabla global', 'global');
      perform rls_prueba.juzgar_crear(t.tabla, 'A', rls_prueba.crear(t.tabla, 'A', 'G'), 'un usuario normal', 'escribe en esta tabla global', 'global');
      perform rls_prueba.juzgar(t.tabla, 'update', 'anon', rls_prueba.cambiar(t.tabla, 'anon', array['G']), 'anon', 'cambia esta tabla global');
      perform rls_prueba.juzgar(t.tabla, 'delete', 'anon', rls_prueba.borrar(t.tabla, 'anon', array['G']), 'anon', 'borra en esta tabla global');
      perform rls_prueba.juzgar_crear(t.tabla, 'anon', rls_prueba.crear(t.tabla, 'anon', 'G'), 'anon', 'escribe en esta tabla global', 'anon');
      r := rls_prueba.ver(t.tabla, 'anon', array['G']);
      if t.tabla in (select tabla from rls_prueba.publica) then
        if coalesce(rls_prueba.filas(r), 0) > 0 then
          perform rls_prueba.anotar(t.tabla, 'select', 'anon', 'OK', 'anon lee esta tabla global, a propósito: '
            || (select motivo from rls_prueba.publica where tabla = t.tabla));
        end if;
      else
        perform rls_prueba.juzgar(t.tabla, 'select', 'anon', r, 'anon', 'lee esta tabla sin dueño (si es pública a propósito, va en rls_prueba.publica)', 'anon');
      end if;
      r := rls_prueba.ver(t.tabla, 'A', array['G']);
      if t.tabla in (select tabla from rls_prueba.sin_lectura) then
        perform rls_prueba.juzgar(t.tabla, 'select', 'A', r, 'un usuario normal', 'lee esta tabla reservada', 'global');
      elsif coalesce(rls_prueba.filas(r), 0) > 0 then
        perform rls_prueba.anotar(t.tabla, 'select', 'A', 'INFO', 'cualquier usuario con sesión lee esta tabla global (sin usuario dueño)');
      end if;
      activo_ve := activo_ve || jsonb_build_object(t.tabla, coalesce(rls_prueba.filas(rls_prueba.ver(t.tabla, 'C', array['G'])), 0));
    end if;
  end loop;

  -- Vistas de public: una vista sin security_invoker se salta la RLS.
  for v in select rls_prueba.nombre(c.oid) as vista from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'v' order by 1 loop
    r := rls_prueba.como('A', format('select to_jsonb(count(*)) from %s x where to_jsonb(x)::text like %L', v.vista,
                                     '%' || rls_prueba.uid('B') || '%'), null, null, true);
    perform rls_prueba.juzgar(v.vista, 'select', 'A', r, 'A', 've en la vista filas que llevan el id de B');
    r := rls_prueba.como('anon', format('select to_jsonb(count(*)) from %s x where to_jsonb(x)::text ~ %L', v.vista,
                                        '00000000-0000-4000-a000-00000000000[abc]'), null, null, true);
    perform rls_prueba.juzgar(v.vista, 'select', 'anon', r, 'anon', 've en la vista filas que llevan el id de un usuario');
  end loop;

  -- Usuario desactivado.
  select sql into sql_des from rls_prueba.paso where nombre = 'desactivar_c';
  if sql_des is null then
    perform rls_prueba.anotar(null, 'desactivado', 'C', 'INFO', 'la app no tiene usuarios desactivados en la config: no se prueba');
    return;
  end if;
  if not exists (select 1 from jsonb_each_text(activo_ve) e where e.value::int > 0) then
    perform rls_prueba.anotar(null, 'desactivado', 'C', 'AVISO',
      'C activo no ve nada en ninguna tabla: la prueba del desactivado no comprueba nada (revisar config.sql)');
  end if;
  perform set_config('session_replication_role', 'replica', true);
  begin
    execute replace(replace(replace(sql_des, '{uid_a}', rls_prueba.uid('A')::text),
              '{uid_b}', rls_prueba.uid('B')::text), '{uid_c}', rls_prueba.uid('C')::text);
  exception when others then
    perform rls_prueba.anotar(null, 'desactivado', 'C', 'FALLO',
      'no se pudo desactivar a C con el paso desactivar_c de config.sql (' || sqlerrm || '): la prueba del desactivado no se ha hecho');
    return;
  end;
  perform set_config('session_replication_role', 'origin', true);
  for t in select * from rls_prueba.tabla x
           where exists (select 1 from rls_prueba.fila f where f.tabla = x.tabla) order by tabla loop
    n1 := coalesce((activo_ve ->> t.tabla)::int, 0);
    r := rls_prueba.ver(t.tabla, 'C', array['A', 'B', 'C', 'G']);
    n2 := rls_prueba.filas(r);
    if n1 > 0 or coalesce(n2, 0) > 0 then
      perform rls_prueba.juzgar(t.tabla, 'select', 'desactivado', r, 'C desactivado', format('sigue viendo filas (activo veía %s)', n1));
    end if;
    r := rls_prueba.cambiar(t.tabla, 'C', array['A', 'B', 'C', 'G']);
    perform rls_prueba.juzgar(t.tabla, 'update', 'desactivado', r, 'C desactivado', 'cambia filas');
    r := rls_prueba.borrar(t.tabla, 'C', array['A', 'B', 'C', 'G']);
    perform rls_prueba.juzgar(t.tabla, 'delete', 'desactivado', r, 'C desactivado', 'borra filas');
  end loop;
end $$;

create function rls_prueba.ejecutar() returns void language plpgsql as $$
begin
  perform rls_prueba.clasificar();
  perform rls_prueba.sembrar();
  perform rls_prueba.probar();
end $$;
