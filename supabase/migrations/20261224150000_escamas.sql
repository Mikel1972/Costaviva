-- Costaviva — «Escamas»: concurso por méritos de la Comunidad (2026-12-24,
-- aprobado por Mikel; CLAUDE.md «Escamas»). Requiere 20261223120000_comunidad.sql.
--
-- Qué hace, en llano:
--   1. escamas_participantes: quién juega. Se apunta con
--      escamas_aceptar_bases(): versión de las bases, «soy mayor de 18» y su
--      país. Solo con el email confirmado.
--   2. escamas_verificacion: por cada captura publicada, si la foto venía
--      fresca (EXIF ≤ 72 h, lo dice el cliente), la distancia a la costa del
--      GPS de la foto (la calcula el servidor), «Verificada ✓» y su hash
--      perceptual (dHash, 64 bits) para encontrar fotos repetidas. Nunca el
--      punto.
--   3. escamas_buenas y escamas_utiles: el botón «¡Buena!» de las capturas y
--      «Útil» de las respuestas. Uno por persona y publicación, nunca a lo
--      propio. Solo con escamas_dar_buena() / escamas_marcar_util().
--   4. escamas_movimientos: cada punto ganado o perdido. Los escribe SOLO el
--      cálculo programado (functions/escamas-calcular.js, service_role) con
--      las reglas de assets/js/escamas-logica.js. Nadie toca sus puntos.
--   5. escamas_premios: niveles (Marinero 1 mes, Patrón 3, Capitán 12),
--      ranking mensual (3 primeros por país, 1 mes), anual (el primero, 12) y
--      récord anual por especie y país (12). escamas_conceder() regala el
--      Premium con una invitación del 100 % (public.invitaciones, el mismo
--      camino que las invitaciones de admin): mi_estado_suscripcion() no
--      cambia. Si ya paga, se guarda como «crédito» y se da cuando deje de
--      pagar: nunca se toca Stripe ni se cobra nada.
--   6. escamas_records: récord por especie (kg o cm) verificado por la IA de
--      /identificar-captura. La foto de la báscula no se muestra nunca.
--   7. Lo que ve la app, por funciones: mi_escamas() (lo mío),
--      escamas_ranking() y escamas_records_tabla() (solo apodo, país,
--      escamas/medidas y nivel) y escamas_sellos() (Verificada ✓, Devuelta,
--      ¡Buena!, récord). Ninguna tabla tiene policies: ni anon ni
--      authenticated las leen directamente.
--
-- Interruptor: ESCAMAS_ACTIVO en Cloudflare Pages (apagado por defecto). Sin
-- él ni se calculan puntos ni la app enseña nada. Idempotente. Se aplica con
-- aplicar-migraciones.yml (input migracion) tras el sí de Mikel y la etiqueta
-- sql-aprobado. baseline-seguridad.json y pruebas-rls/config.sql van en la
-- misma PR.

-- 1. Participantes -----------------------------------------------------------
create table if not exists public.escamas_participantes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  version text not null check (version ~ '^\d{4}-\d{2}-\d{2}$'),
  mayor_18 boolean not null check (mayor_18),
  pais text not null default 'es' check (pais in ('es', 'pt', 'nz')),
  aceptado_en timestamptz not null default now()
);
comment on table public.escamas_participantes is
  'Escamas: quién participa (bases aceptadas, mayor de 18, país). Solo con escamas_aceptar_bases(); el país lo recalcula el servidor.';

-- 2. Verificación de cada captura ------------------------------------------------
create table if not exists public.escamas_verificacion (
  publicacion_id uuid primary key references public.comunidad_publicaciones (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  fecha_ok boolean not null default false,
  dist_costa_km numeric(8, 2),
  verificada boolean not null default false,
  dhash bit(64),
  repetida_de uuid,
  distancia_hash smallint,
  creado_en timestamptz not null default now()
);
create index if not exists escamas_verificacion_user_idx on public.escamas_verificacion (user_id);
comment on table public.escamas_verificacion is
  'Escamas: foto fresca (EXIF), distancia a la costa del GPS de la foto, «Verificada ✓» y dHash para fotos repetidas. Nunca el punto. Solo service_role.';

-- 3. «¡Buena!» y «Útil» ------------------------------------------------------------
create table if not exists public.escamas_buenas (
  publicacion_id uuid not null references public.comunidad_publicaciones (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  creado_en timestamptz not null default now(),
  primary key (publicacion_id, user_id)
);
create table if not exists public.escamas_utiles (
  publicacion_id uuid not null references public.comunidad_publicaciones (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  creado_en timestamptz not null default now(),
  primary key (publicacion_id, user_id)
);

-- 4. Movimientos de puntos ------------------------------------------------------------
create table if not exists public.escamas_movimientos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  motivo text not null check (motivo in ('captura', 'verificada', 'primera_especie_zona', 'respuesta_util', 'buena', 'invitado', 'denuncia')),
  puntos integer not null check (puntos between -50 and 20),
  referencia text not null check (char_length(referencia) between 1 and 120),
  publicacion_id uuid,
  mes date not null check (extract(day from mes) = 1),
  base_en timestamptz not null,
  consolidado_en timestamptz,
  creado_en timestamptz not null default now(),
  unique (user_id, motivo, referencia)
);
create index if not exists escamas_movimientos_mes_idx on public.escamas_movimientos (mes, user_id);
comment on table public.escamas_movimientos is
  'Escamas: cada punto ganado o perdido. Lo escribe solo functions/escamas-calcular.js (service_role). Cuenta cuando consolidado_en no es null.';

-- 5. Premios -------------------------------------------------------------------------------
create table if not exists public.escamas_premios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  tipo text not null check (tipo in ('nivel', 'mensual', 'anual', 'record_anual')),
  clave text not null check (clave ~ '^[a-z0-9:_-]{2,80}$'),
  meses smallint not null check (meses in (1, 3, 12)),
  estado text not null default 'pendiente_revision'
    check (estado in ('pendiente_revision', 'concedido', 'credito', 'rechazado', 'no_aplica')),
  token uuid not null default gen_random_uuid(),
  invitacion_id uuid references public.invitaciones (id) on delete set null,
  detalle jsonb not null default '{}'::jsonb,
  creado_en timestamptz not null default now(),
  resuelto_en timestamptz,
  aviso_admin_en timestamptz,
  aviso_usuario_en timestamptz,
  unique (user_id, tipo, clave)
);
comment on table public.escamas_premios is
  'Escamas: premios (niveles, ranking mensual/anual, récord anual). token = enlace firmado «Conceder» del email a Mikel. Solo service_role.';

-- 6. Récords --------------------------------------------------------------------------------
create table if not exists public.escamas_records (
  publicacion_id uuid primary key references public.comunidad_publicaciones (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  especie_id text not null check (especie_id ~ '^[a-z0-9_-]{2,40}$'),
  pais text check (pais in ('es', 'pt', 'nz')),
  largo_cm numeric(6, 1) not null check (largo_cm > 0 and largo_cm < 400),
  peso_kg numeric(7, 3) check (peso_kg is null or (peso_kg > 0 and peso_kg < 1000)),
  peso_calculado boolean not null default false,
  devuelta boolean not null default false,
  por text not null check (por in ('peso', 'largo')),
  ok boolean not null default false,
  motivos text[] not null default '{}',
  ia jsonb,
  foto_bascula_path text check (foto_bascula_path is null or foto_bascula_path like user_id::text || '/%'),
  creado_en timestamptz not null default now()
);
comment on table public.escamas_records is
  'Escamas: récord por especie verificado por la IA (/identificar-captura). La foto de la báscula no se muestra nunca. Solo service_role.';

-- RLS sin policies en todas: solo service_role y las funciones definer de abajo.
do $$
declare t text;
begin
  foreach t in array array['escamas_participantes', 'escamas_verificacion', 'escamas_buenas', 'escamas_utiles',
                           'escamas_movimientos', 'escamas_premios', 'escamas_records'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- 7. Funciones de la app (authenticated) ------------------------------------------------------
-- País de una zona de costa (assets/js/zonas-costa.js). Igual que paisDeZona().
create or replace function public.escamas_pais_zona(p_zona text)
returns text
language sql
immutable
set search_path = public, extensions
as $$
  select case when p_zona is null then null
              when p_zona in ('auckland', 'wellington', 'christchurch') then 'nz'
              when p_zona in ('porto', 'lisboa', 'algarve', 'madeira') then 'pt'
              else 'es' end;
$$;
revoke all on function public.escamas_pais_zona(text) from public, anon, authenticated;

-- Nivel por total (igual que NIVELES de escamas-logica.js).
create or replace function public.escamas_nivel(p_total integer)
returns text
language sql
immutable
set search_path = public, extensions
as $$
  select case when p_total >= 1000 then 'capitan' when p_total >= 300 then 'patron'
              when p_total >= 100 then 'marinero' else 'grumete' end;
$$;
revoke all on function public.escamas_nivel(integer) from public, anon, authenticated;

-- Movimientos que cuentan: consolidados y sin los positivos de un mes con
-- denuncia confirmada (igual que totales() de escamas-logica.js).
create or replace function public.escamas_validos()
returns table (user_id uuid, puntos integer, mes date)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select m.user_id, m.puntos, m.mes
  from public.escamas_movimientos m
  where m.consolidado_en is not null
    and not (m.puntos > 0 and exists (
      select 1 from public.escamas_movimientos d
      where d.user_id = m.user_id and d.motivo = 'denuncia' and d.mes = m.mes));
$$;
revoke all on function public.escamas_validos() from public, anon, authenticated;

create or replace function public.escamas_aceptar_bases(p_version text, p_mayor_18 boolean, p_pais text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sin sesión'; end if;
  if p_version is null or p_version !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Versión no válida'; end if;
  if p_mayor_18 is distinct from true then raise exception 'Hay que ser mayor de 18'; end if;
  if not exists (select 1 from auth.users u where u.id = uid and u.email_confirmed_at is not null) then
    raise exception 'Hace falta el email confirmado';
  end if;
  insert into public.escamas_participantes as p (user_id, version, mayor_18, pais, aceptado_en)
  values (uid, p_version, true, case when p_pais in ('es', 'pt', 'nz') then p_pais else 'es' end, now())
  on conflict (user_id) do update set version = excluded.version, mayor_18 = true;
  return public.mi_escamas();
end;
$$;

create or replace function public.mi_escamas()
returns jsonb
language sql
stable
security definer
set search_path = public, extensions
as $$
  select case when auth.uid() is null then null else jsonb_build_object(
    'participa', p.user_id is not null,
    'version', p.version,
    'pais', p.pais,
    'total', greatest(0, coalesce((select sum(v.puntos) from public.escamas_validos() v where v.user_id = auth.uid()), 0))::int,
    'pendientes', coalesce((select sum(m.puntos) from public.escamas_movimientos m
                            where m.user_id = auth.uid() and m.consolidado_en is null and m.puntos > 0
                              and not exists (select 1 from public.escamas_movimientos d where d.user_id = m.user_id and d.motivo = 'denuncia' and d.mes = m.mes)), 0)::int,
    'meses_sin_puntuar', coalesce((select jsonb_agg(to_char(d.mes, 'YYYY-MM') order by d.mes) from public.escamas_movimientos d
                                   where d.user_id = auth.uid() and d.motivo = 'denuncia'), '[]'::jsonb),
    'premios', coalesce((select jsonb_agg(jsonb_build_object('tipo', pr.tipo, 'clave', pr.clave, 'meses', pr.meses, 'estado', pr.estado) order by pr.creado_en)
                         from public.escamas_premios pr where pr.user_id = auth.uid()), '[]'::jsonb)
  ) end
  from (select 1) x
  left join public.escamas_participantes p on p.user_id = auth.uid();
$$;

-- Ranking de un país y periodo ('2026-12' o '2026'): solo apodo, país,
-- escamas y nivel (y «yo» para resaltar la fila propia).
create or replace function public.escamas_ranking(p_pais text, p_periodo text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
begin
  if auth.uid() is null then raise exception 'Sin sesión'; end if;
  if p_pais not in ('es', 'pt', 'nz') or p_periodo !~ '^\d{4}(-\d{2})?$' then raise exception 'Parámetros no válidos'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('puesto', r.puesto, 'apodo', r.apodo, 'pais', p_pais, 'escamas', r.escamas,
                                        'nivel', public.escamas_nivel(r.total), 'yo', r.user_id = auth.uid()) order by r.puesto)
    from (
      select s.user_id, s.escamas, nullif(btrim(pf.nombre), '') as apodo,
             (select greatest(0, coalesce(sum(v2.puntos), 0))::int from public.escamas_validos() v2 where v2.user_id = s.user_id) as total,
             row_number() over (order by s.escamas desc, s.user_id) as puesto
      from (
        select v.user_id, sum(v.puntos)::int as escamas
        from public.escamas_validos() v
        join public.escamas_participantes p on p.user_id = v.user_id and p.pais = p_pais
        where to_char(v.mes, case when length(p_periodo) = 4 then 'YYYY' else 'YYYY-MM' end) = p_periodo
        group by v.user_id
        having sum(v.puntos) > 0
      ) s
      left join public.perfiles pf on pf.id = s.user_id
      order by s.escamas desc, s.user_id
      limit 20
    ) r
  ), '[]'::jsonb);
end;
$$;

-- Valor con el que compite un récord (kg o cm).
create or replace function public.escamas_valor_record(r public.escamas_records)
returns numeric
language sql
immutable
set search_path = public, extensions
as $$
  select case when r.por = 'peso' then coalesce(r.peso_kg, 0) else r.largo_cm end;
$$;
revoke all on function public.escamas_valor_record(public.escamas_records) from public, anon, authenticated;

-- Récords verificados de lo aprobado: el mejor de cada especie en un país y
-- periodo. Solo apodo, especie y medidas.
create or replace function public.escamas_records_tabla(p_pais text, p_periodo text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
begin
  if auth.uid() is null then raise exception 'Sin sesión'; end if;
  if p_pais not in ('es', 'pt', 'nz') or p_periodo !~ '^\d{4}(-\d{2})?$' then raise exception 'Parámetros no válidos'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('especie_id', x.especie_id, 'apodo', x.apodo, 'largo_cm', x.largo_cm, 'peso_kg', x.peso_kg,
                                        'peso_calculado', x.peso_calculado, 'devuelta', x.devuelta, 'por', x.por, 'fecha', x.fecha) order by x.especie_id)
    from (
      select distinct on (r.especie_id) r.especie_id, nullif(btrim(pf.nombre), '') as apodo, r.largo_cm, r.peso_kg,
             r.peso_calculado, r.devuelta, r.por, to_char(c.creado_en, 'YYYY-MM-DD') as fecha
      from public.escamas_records r
      join public.comunidad_publicaciones c on c.id = r.publicacion_id and c.estado = 'aprobada'
      left join public.perfiles pf on pf.id = r.user_id
      where r.ok and r.pais = p_pais
        and to_char(c.creado_en, case when length(p_periodo) = 4 then 'YYYY' else 'YYYY-MM' end) = p_periodo
      order by r.especie_id, public.escamas_valor_record(r) desc, c.creado_en
    ) x
  ), '[]'::jsonb);
end;
$$;

-- Sellos de las tarjetas: Verificada ✓, 🌊 Devuelta, ¡Buena!, Útil y récord.
-- Solo de lo aprobado o propio (como comunidad_listar).
create or replace function public.escamas_sellos(p_ids uuid[])
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sin sesión'; end if;
  return coalesce((
    select jsonb_object_agg(p.id::text, jsonb_build_object(
      'verificada', coalesce(v.verificada, false),
      'devuelta', coalesce(c.devuelta, false),
      'buenas', (select count(*) from public.escamas_buenas b where b.publicacion_id = p.id),
      'mi_buena', exists (select 1 from public.escamas_buenas b where b.publicacion_id = p.id and b.user_id = uid),
      'util', (select count(*) from public.escamas_utiles u where u.publicacion_id = p.id),
      'mi_util', exists (select 1 from public.escamas_utiles u where u.publicacion_id = p.id and u.user_id = uid),
      'record', coalesce(r.ok, false),
      'peso_calculado', coalesce(r.ok and r.peso_calculado, false),
      'record_mes', coalesce(r.ok, false) and not exists (
        select 1 from public.escamas_records r2
        join public.comunidad_publicaciones p2 on p2.id = r2.publicacion_id and p2.estado = 'aprobada'
        where r2.ok and r2.especie_id = r.especie_id and r2.pais = r.pais and r2.publicacion_id <> r.publicacion_id
          and date_trunc('month', p2.creado_en) = date_trunc('month', p.creado_en)
          and (public.escamas_valor_record(r2) > public.escamas_valor_record(r)
               or (public.escamas_valor_record(r2) = public.escamas_valor_record(r) and p2.creado_en < p.creado_en)))))
    from public.comunidad_publicaciones p
    left join public.escamas_verificacion v on v.publicacion_id = p.id
    left join public.capturas c on c.id = p.captura_id
    left join public.escamas_records r on r.publicacion_id = p.id
    where p.id = any (p_ids[1:60]) and (p.estado = 'aprobada' or p.user_id = uid)
  ), '{}'::jsonb);
end;
$$;

-- «¡Buena!»: uno por persona y captura aprobada, nunca a la propia.
create or replace function public.escamas_dar_buena(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sin sesión'; end if;
  if not exists (select 1 from public.comunidad_publicaciones p
                 where p.id = p_id and p.tipo = 'captura' and p.estado = 'aprobada' and p.user_id <> uid) then
    raise exception 'No se puede';
  end if;
  insert into public.escamas_buenas (publicacion_id, user_id) values (p_id, uid) on conflict do nothing;
  return jsonb_build_object('buenas', (select count(*) from public.escamas_buenas b where b.publicacion_id = p_id), 'mi_buena', true);
end;
$$;

-- «Útil»: a una respuesta aprobada de otro.
create or replace function public.escamas_marcar_util(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sin sesión'; end if;
  if not exists (select 1 from public.comunidad_publicaciones p
                 where p.id = p_id and p.tipo = 'respuesta' and p.estado = 'aprobada' and p.user_id <> uid) then
    raise exception 'No se puede';
  end if;
  insert into public.escamas_utiles (publicacion_id, user_id) values (p_id, uid) on conflict do nothing;
  return jsonb_build_object('util', (select count(*) from public.escamas_utiles u where u.publicacion_id = p_id), 'mi_util', true);
end;
$$;

do $$
declare f text;
begin
  foreach f in array array['escamas_aceptar_bases(text, boolean, text)', 'mi_escamas()', 'escamas_ranking(text, text)',
                           'escamas_records_tabla(text, text)', 'escamas_sellos(uuid[])', 'escamas_dar_buena(uuid)',
                           'escamas_marcar_util(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- 8. Funciones del servidor (solo service_role) ---------------------------------------------------
-- Todo lo que necesita el cálculo programado, de una vez.
create or replace function public.escamas_datos()
returns jsonb
language sql
stable
security definer
set search_path = public, extensions
as $$
  with part as (
    select p.*, u.email::text as email, u.email_confirmed_at, u.raw_user_meta_data ->> 'idioma' as idioma, nullif(btrim(pf.nombre), '') as apodo
    from public.escamas_participantes p
    join auth.users u on u.id = p.user_id
    left join public.perfiles pf on pf.id = p.user_id
  ), pubs as (
    select c.id, c.user_id, c.tipo, c.especie_id, c.zona, c.estado, c.creado_en, c.moderado_en
    from public.comunidad_publicaciones c
    where c.tipo in ('captura', 'respuesta') and c.user_id in (select user_id from part)
  )
  select jsonb_build_object(
    'participantes', coalesce((select jsonb_agg(jsonb_build_object(
        'user_id', user_id, 'aceptado_en', aceptado_en, 'mayor_18', mayor_18, 'pais', pais,
        'email_confirmado', email_confirmed_at is not null, 'email', email,
        'idioma', case when idioma in ('en', 'pt') then idioma else 'es' end, 'apodo', apodo)) from part), '[]'::jsonb),
    'publicaciones', coalesce((select jsonb_agg(to_jsonb(pubs)) from pubs), '[]'::jsonb),
    'verificaciones', coalesce((select jsonb_agg(jsonb_build_object('publicacion_id', v.publicacion_id, 'verificada', v.verificada, 'repetida_de', v.repetida_de))
                                from public.escamas_verificacion v where v.publicacion_id in (select id from pubs)), '[]'::jsonb),
    'buenas', coalesce((select jsonb_agg(jsonb_build_object('publicacion_id', b.publicacion_id, 'user_id', b.user_id, 'creado_en', b.creado_en))
                        from public.escamas_buenas b where b.publicacion_id in (select id from pubs)), '[]'::jsonb),
    'utiles', coalesce((select jsonb_agg(jsonb_build_object('publicacion_id', u.publicacion_id, 'user_id', u.user_id, 'creado_en', u.creado_en))
                        from public.escamas_utiles u where u.publicacion_id in (select id from pubs)), '[]'::jsonb),
    'denuncias', coalesce((select jsonb_agg(jsonb_build_object('publicacion_id', d.publicacion_id, 'creado_en', d.creado_en))
                           from public.comunidad_denuncias d where d.publicacion_id in (select id from pubs)), '[]'::jsonb),
    'referidos', coalesce((select jsonb_agg(jsonb_build_object('referidor_id', r.referidor_id, 'referido_id', r.referido_id,
                                                               'confirmado_en', u.email_confirmed_at, 'estado', r.estado))
                           from public.referidos r join auth.users u on u.id = r.referido_id
                           where r.referidor_id in (select user_id from part)), '[]'::jsonb),
    'movimientos', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'user_id', m.user_id, 'motivo', m.motivo, 'puntos', m.puntos,
                                                                 'referencia', m.referencia, 'mes', m.mes, 'consolidado_en', m.consolidado_en))
                             from public.escamas_movimientos m), '[]'::jsonb),
    'premios', coalesce((select jsonb_agg(jsonb_build_object('id', pr.id, 'user_id', pr.user_id, 'tipo', pr.tipo, 'clave', pr.clave,
                                                             'meses', pr.meses, 'estado', pr.estado, 'token', pr.token,
                                                             'aviso_admin_en', pr.aviso_admin_en, 'aviso_usuario_en', pr.aviso_usuario_en))
                         from public.escamas_premios pr), '[]'::jsonb),
    'records', coalesce((select jsonb_agg(jsonb_build_object('publicacion_id', r.publicacion_id, 'user_id', r.user_id, 'especie_id', r.especie_id,
                                                             'pais', r.pais, 'largo_cm', r.largo_cm, 'peso_kg', r.peso_kg, 'por', r.por,
                                                             'ok', r.ok, 'creado_en', c.creado_en))
                         from public.escamas_records r join public.comunidad_publicaciones c on c.id = r.publicacion_id and c.estado = 'aprobada'), '[]'::jsonb)
  );
$$;

-- La foto más parecida (dHash, distancia de Hamming ≤ 6) de otra publicación.
create or replace function public.escamas_foto_parecida(p_hash text, p_excluir uuid)
returns table (publicacion_id uuid, distancia integer)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select v.publicacion_id, bit_count(v.dhash # ('x' || p_hash)::bit(64))::int
  from public.escamas_verificacion v
  where p_hash ~ '^[0-9a-f]{16}$' and v.dhash is not null and v.publicacion_id <> p_excluir
    and bit_count(v.dhash # ('x' || p_hash)::bit(64)) <= 6
  order by 2
  limit 1;
$$;

-- Regalar el Premium de un premio. Nunca cobra ni toca Stripe:
--   admin o acceso permanente/para siempre → no_aplica (ya lo tiene todo);
--   paga (Stripe o Bizum en vigor)         → credito (se da cuando deje de pagar);
--   si no → invitación del 100 % (como las de admin) que SUMA el tiempo a lo
--   que tenga: prueba en curso o invitación en vigor. mi_estado_suscripcion()
--   ya la entiende (estado 'invitacion').
create or replace function public.escamas_conceder(p_premio uuid)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  pr public.escamas_premios;
  v_email text;
  v_inv timestamptz;
  v_creado timestamptz;
  v_fin timestamptz;
  v_id uuid;
  v_codigo text := '';
  v_bytes bytea := extensions.gen_random_bytes(12);
  alfabeto constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  select * into pr from public.escamas_premios where id = p_premio for update;
  if not found then raise exception 'Premio no encontrado'; end if;
  if pr.estado in ('concedido', 'rechazado', 'no_aplica') then return pr.estado; end if;
  select lower(u.email) into v_email from auth.users u where u.id = pr.user_id;
  v_inv := public.invitacion_gratis_vigente(pr.user_id);
  if v_email is null or position('@' in v_email) < 2
     or exists (select 1 from public.administradores a where a.user_id = pr.user_id)
     or public.tiene_acceso_permanente(v_email)
     or v_inv = 'infinity'::timestamptz then
    update public.escamas_premios set estado = 'no_aplica', resuelto_en = now() where id = pr.id;
    return 'no_aplica';
  end if;
  if exists (select 1 from public.suscripciones s
             where s.user_id = pr.user_id and s.estado in ('trialing', 'active')
               and not (coalesce(s.metodo_pago = 'bizum', false) and coalesce(s.periodo_actual_fin <= now(), true))) then
    update public.escamas_premios set estado = 'credito' where id = pr.id;
    return 'credito';
  end if;
  select creado_en into v_creado from public.perfiles where id = pr.user_id;
  v_fin := greatest(now(), coalesce(v_inv, now()), coalesce(v_creado + interval '14 days', now())) + make_interval(months => pr.meses);
  for i in 0..11 loop
    v_codigo := v_codigo || substr(alfabeto, (get_byte(v_bytes, i) % 32) + 1, 1);
  end loop;
  insert into public.invitaciones (codigo, email, descuento, duracion_tipo, duracion_meses, caduca_en, nota, user_id, inscrito_en, acceso_hasta)
  values (v_codigo, v_email, 100, 'meses', pr.meses, now(), left('Escamas: ' || pr.tipo || ' ' || pr.clave, 500), pr.user_id, now(), v_fin)
  returning id into v_id;
  -- Las invitaciones que acaban antes ya no deben avisar «tu acceso termina».
  update public.invitaciones set aviso_fin_enviado_en = now()
   where user_id = pr.user_id and id <> v_id and descuento = 100 and aviso_fin_enviado_en is null
     and acceso_hasta is not null and acceso_hasta < v_fin;
  -- Como al canjear una invitación: fuera la marca de fin de prueba.
  update public.perfiles set desactivado_en = null where id = pr.user_id and desactivado_en is not null;
  update public.escamas_premios
     set estado = 'concedido', invitacion_id = v_id, resuelto_en = now(),
         detalle = detalle || jsonb_build_object('acceso_hasta', v_fin)
   where id = pr.id;
  return 'concedido';
end;
$$;

do $$
declare f text;
begin
  foreach f in array array['escamas_datos()', 'escamas_foto_parecida(text, uuid)', 'escamas_conceder(uuid)', 'escamas_validos()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- Comprobación visible en el modo probar (y que nada nace con policies).
do $$
declare n_tablas int; n_pol int;
begin
  select count(*) into n_tablas from pg_tables where schemaname = 'public' and tablename like 'escamas\_%';
  select count(*) into n_pol from pg_policies where schemaname = 'public' and tablename like 'escamas\_%';
  if n_pol > 0 then raise exception 'escamas: las tablas no deben tener policies (%).', n_pol; end if;
  if exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
             where n.nspname = 'public' and c.relname like 'escamas\_%' and c.relkind = 'r' and not c.relrowsecurity) then
    raise exception 'escamas: tabla sin RLS';
  end if;
  raise notice 'escamas: tablas=%, policies=%, datos=% bytes, ranking_es=%',
    n_tablas, n_pol, length(public.escamas_datos()::text), public.escamas_nivel(120);
end $$;
