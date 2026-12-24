-- Costaviva — «Comunidad»: capturas, preguntas y cebos y consejos por especie
-- (2026-12-23, diseño aprobado por Mikel). CLAUDE.md, «Comunidad».
--
-- Qué hace, en llano:
--   1. comunidad_consentimientos: una fila por usuario con la versión y la
--      fecha en que aceptó las condiciones de la comunidad, y aparte si deja
--      guardar la ubicación de sus capturas (opcional, nunca se muestra). Se
--      escribe SOLO con comunidad_guardar_consentimiento(); cada uno lee la
--      suya. Al retirar la ubicación se borran las coordenadas ya guardadas.
--   2. comunidad_publicaciones: lo que se publica. Una captura NO copia el
--      diario: apunta a la fila de public.capturas (captura_id) y la especie,
--      la talla, el cebo y la fecha se leen de allí (comunidad_listar). Entra
--      SIEMPRE como 'pendiente' y la publica el administrador desde el email
--      de moderación. Nadie inserta ni cambia filas desde la app: lo hace
--      functions/comunidad-publicar.js con service_role, después de mirar la
--      sesión, las condiciones, la talla mínima y la veda. Cada usuario ve lo
--      aprobado y lo suyo (también pendiente) y borra solo lo suyo. anon nada.
--   3. comunidad_privado: la ubicación EXACTA (si el usuario lo aceptó) y el
--      token de los enlaces de moderación. RLS sin policies y sin permisos
--      para anon/authenticated: solo service_role. Los demás ven solo la zona
--      (comunidad_publicaciones.zona, p. ej. «País Vasco»).
--   4. comunidad_denuncias: botón «Denunciar». Las escribe
--      functions/comunidad-denunciar.js (service_role, con email al admin).
--      Con 3 denuncias de personas distintas la publicación vuelve a
--      'pendiente' sola (deja de verse hasta que el admin decida).
--   5. Si se edita en el diario la especie o la talla de una captura ya
--      publicada, vuelve a 'pendiente' (el diario pide otra revisión).
--   6. comunidad_contadores(): el «+N» de la pestaña y de cada especie
--      (aprobadas en los últimos 30 días, de todas las zonas: la Comunidad
--      es global). comunidad_listar(): lo que ve la app, sin user_id, sin
--      lat/lon y sin notas del diario; las capturas se pueden filtrar por zona
--      (p_zona) y comunidad_zonas() da cuántas hay en cada una.
--   7. Bucket privado comunidad-fotos (JPEG ≤ 2 MB, la app quita el EXIF al
--      recodificar): cada uno sube y borra en su carpeta; con sesión se leen
--      las fotos de publicaciones aprobadas y las propias.
--
-- Sin esta migración la pestaña dice «Todavía no disponible» y nada se rompe.
-- Idempotente. Se aplica con aplicar-migraciones.yml (input migracion) tras el
-- sí de Mikel y la etiqueta sql-aprobado. baseline-seguridad.json y
-- pruebas-rls/config.sql la llevan en esta misma PR.

-- 1. Consentimiento ---------------------------------------------------------
create table if not exists public.comunidad_consentimientos (
  user_id uuid primary key references auth.users (id) on delete cascade,
  version text not null check (version ~ '^\d{4}-\d{2}-\d{2}$'),
  aceptado_en timestamptz not null default now(),
  guardar_ubicacion boolean not null default false,
  ubicacion_cambiada_en timestamptz not null default now()
);
comment on table public.comunidad_consentimientos is
  'Aceptación de las condiciones de la Comunidad (versión y fecha) y permiso opcional para guardar la ubicación exacta. Solo con comunidad_guardar_consentimiento().';
alter table public.comunidad_consentimientos enable row level security;
drop policy if exists "cada usuario ve su consentimiento de la comunidad" on public.comunidad_consentimientos;
create policy "cada usuario ve su consentimiento de la comunidad" on public.comunidad_consentimientos
  for select to authenticated using (user_id = auth.uid());
revoke all on public.comunidad_consentimientos from public, anon, authenticated;
grant all on public.comunidad_consentimientos to service_role;
grant select on public.comunidad_consentimientos to authenticated;

-- 2. Publicaciones ------------------------------------------------------------
create table if not exists public.comunidad_publicaciones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  tipo text not null check (tipo in ('captura', 'pregunta', 'consejo', 'respuesta')),
  especie_id text not null check (especie_id ~ '^[a-z0-9_]{2,40}$'),
  captura_id uuid unique references public.capturas (id) on delete cascade,
  padre_id uuid references public.comunidad_publicaciones (id) on delete cascade,
  texto text check (texto is null or char_length(texto) <= 1000),
  foto_path text check (foto_path is null or char_length(foto_path) <= 200),
  zona text check (zona is null or zona ~ '^[a-z0-9-]{2,40}$'),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'rechazada')),
  creado_en timestamptz not null default now(),
  moderado_en timestamptz,
  constraint comunidad_captura_con_foto check (tipo <> 'captura' or (captura_id is not null and foto_path is not null)),
  constraint comunidad_texto_obligatorio check (tipo = 'captura' or char_length(btrim(coalesce(texto, ''))) >= 3),
  constraint comunidad_respuesta_con_padre check ((tipo = 'respuesta') = (padre_id is not null)),
  constraint comunidad_foto_en_su_carpeta check (foto_path is null or foto_path like user_id::text || '/%')
);
create index if not exists comunidad_publicaciones_especie_idx
  on public.comunidad_publicaciones (especie_id, tipo, estado, creado_en desc);
create index if not exists comunidad_publicaciones_user_idx on public.comunidad_publicaciones (user_id, creado_en desc);
create index if not exists comunidad_publicaciones_padre_idx on public.comunidad_publicaciones (padre_id) where padre_id is not null;
comment on table public.comunidad_publicaciones is
  'Comunidad: capturas (apuntan a public.capturas), preguntas, respuestas y consejos por especie. Entran pendientes; las escribe solo functions/comunidad-publicar.js (service_role).';

alter table public.comunidad_publicaciones enable row level security;
drop policy if exists "con sesion se ve lo aprobado y lo propio" on public.comunidad_publicaciones;
create policy "con sesion se ve lo aprobado y lo propio" on public.comunidad_publicaciones
  for select to authenticated using (estado = 'aprobada' or user_id = auth.uid());
drop policy if exists "cada usuario borra solo lo suyo de la comunidad" on public.comunidad_publicaciones;
create policy "cada usuario borra solo lo suyo de la comunidad" on public.comunidad_publicaciones
  for delete to authenticated using (user_id = auth.uid());
-- Sin INSERT ni UPDATE para la app (lo hace la Function, con sus controles).
revoke all on public.comunidad_publicaciones from public, anon, authenticated;
grant all on public.comunidad_publicaciones to service_role;
grant select, delete on public.comunidad_publicaciones to authenticated;

-- 3. Lo privado: ubicación exacta y token de moderación -----------------------
create table if not exists public.comunidad_privado (
  publicacion_id uuid primary key references public.comunidad_publicaciones (id) on delete cascade,
  token_moderacion uuid not null default gen_random_uuid(),
  lat double precision,
  lon double precision,
  creado_en timestamptz not null default now(),
  constraint comunidad_privado_punto check ((lat is null and lon is null) or (lat between -90 and 90 and lon between -180 and 180))
);
comment on table public.comunidad_privado is
  'Ubicación exacta (solo con permiso) y token de moderación de cada publicación. Solo service_role: uso interno (calibrar «¿Salgo?», especies por zona y mes).';
alter table public.comunidad_privado enable row level security;
revoke all on public.comunidad_privado from public, anon, authenticated;
grant all on public.comunidad_privado to service_role;

-- 4. Denuncias ---------------------------------------------------------------
create table if not exists public.comunidad_denuncias (
  publicacion_id uuid not null references public.comunidad_publicaciones (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  motivo text check (motivo is null or char_length(motivo) <= 300),
  creado_en timestamptz not null default now(),
  primary key (publicacion_id, user_id)
);
alter table public.comunidad_denuncias enable row level security;
drop policy if exists "cada usuario ve solo sus denuncias" on public.comunidad_denuncias;
create policy "cada usuario ve solo sus denuncias" on public.comunidad_denuncias
  for select to authenticated using (user_id = auth.uid());
revoke all on public.comunidad_denuncias from public, anon, authenticated;
grant all on public.comunidad_denuncias to service_role;
grant select on public.comunidad_denuncias to authenticated;

create or replace function public.comunidad_tras_denuncia()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if (select count(*) from public.comunidad_denuncias d where d.publicacion_id = new.publicacion_id) >= 3 then
    update public.comunidad_publicaciones set estado = 'pendiente', moderado_en = null
     where id = new.publicacion_id and estado = 'aprobada';
  end if;
  return new;
end;
$$;
revoke all on function public.comunidad_tras_denuncia() from public, anon, authenticated;
drop trigger if exists comunidad_tras_denuncia on public.comunidad_denuncias;
create trigger comunidad_tras_denuncia after insert on public.comunidad_denuncias
  for each row execute function public.comunidad_tras_denuncia();

-- 5. Editar en el diario una captura publicada la devuelve a revisión ---------
create or replace function public.comunidad_captura_editada()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.especie is distinct from old.especie or new.talla_cm is distinct from old.talla_cm then
    update public.comunidad_publicaciones set estado = 'pendiente', moderado_en = null
     where captura_id = new.id and estado <> 'pendiente';
  end if;
  return new;
end;
$$;
revoke all on function public.comunidad_captura_editada() from public, anon, authenticated;
drop trigger if exists comunidad_captura_editada on public.capturas;
create trigger comunidad_captura_editada after update on public.capturas
  for each row execute function public.comunidad_captura_editada();

-- 6. Consentimiento, contadores y lista ----------------------------------------
create or replace function public.comunidad_guardar_consentimiento(p_version text, p_guardar_ubicacion boolean)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  fila public.comunidad_consentimientos;
begin
  if uid is null then raise exception 'Sin sesión'; end if;
  if p_version is null or p_version !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Versión no válida'; end if;
  insert into public.comunidad_consentimientos as c (user_id, version, aceptado_en, guardar_ubicacion, ubicacion_cambiada_en)
  values (uid, p_version, now(), coalesce(p_guardar_ubicacion, false), now())
  on conflict (user_id) do update set
    version = excluded.version,
    aceptado_en = case when c.version = excluded.version then c.aceptado_en else now() end,
    guardar_ubicacion = excluded.guardar_ubicacion,
    ubicacion_cambiada_en = case when c.guardar_ubicacion = excluded.guardar_ubicacion then c.ubicacion_cambiada_en else now() end
  returning * into fila;
  -- Retirar el permiso borra lo ya guardado.
  if not fila.guardar_ubicacion then
    update public.comunidad_privado pr set lat = null, lon = null
      from public.comunidad_publicaciones p
     where p.id = pr.publicacion_id and p.user_id = uid and pr.lat is not null;
  end if;
  return jsonb_build_object('version', fila.version, 'aceptado_en', fila.aceptado_en, 'guardar_ubicacion', fila.guardar_ubicacion);
end;
$$;
revoke all on function public.comunidad_guardar_consentimiento(text, boolean) from public, anon;
grant execute on function public.comunidad_guardar_consentimiento(text, boolean) to authenticated;

-- «+N en el último mes»: publicaciones aprobadas (sin contar respuestas).
create or replace function public.comunidad_contadores()
returns jsonb
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select case when auth.uid() is null then null else jsonb_build_object(
    'total', coalesce(sum(x.n), 0),
    'especies', coalesce(jsonb_object_agg(x.especie_id, x.n), '{}'::jsonb)) end
  from (
    select especie_id, count(*) as n
    from public.comunidad_publicaciones
    where estado = 'aprobada' and tipo <> 'respuesta' and creado_en > now() - interval '30 days'
    group by especie_id
  ) x;
$$;
revoke all on function public.comunidad_contadores() from public, anon;
grant execute on function public.comunidad_contadores() to authenticated;

-- Lo que enseña la app. Definer porque la talla, el cebo y la fecha están en
-- capturas/salidas_pesca (privadas): solo se sacan esos campos, nunca lat/lon
-- ni las notas del diario, y solo de lo aprobado o propio.
create or replace function public.comunidad_listar(
  p_especie text, p_tipo text, p_padre uuid default null, p_limite int default 30, p_antes timestamptz default null,
  p_zona text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sin sesión'; end if;
  return coalesce((
    select jsonb_agg(fila order by (fila ->> 'creado_en') desc)
    from (
      select jsonb_build_object(
        'id', p.id, 'tipo', p.tipo, 'especie_id', p.especie_id, 'texto', p.texto,
        'foto_path', p.foto_path, 'zona', p.zona, 'estado', p.estado, 'creado_en', p.creado_en,
        'mia', p.user_id = uid,
        'autor', nullif(btrim(pf.nombre), ''),
        'especie', c.especie, 'talla_cm', c.talla_cm, 'cebo', c.cebo, 'tecnica', c.tecnica,
        'senuelo', c.senuelo, 'fecha', s.fecha,
        'respuestas', (select count(*) from public.comunidad_publicaciones r
                        where r.padre_id = p.id and (r.estado = 'aprobada' or r.user_id = uid)),
        'denunciada', exists (select 1 from public.comunidad_denuncias d where d.publicacion_id = p.id and d.user_id = uid)
      ) as fila
      from public.comunidad_publicaciones p
      left join public.capturas c on c.id = p.captura_id
      left join public.salidas_pesca s on s.id = c.salida_id
      left join public.perfiles pf on pf.id = p.user_id
      where (p.estado = 'aprobada' or p.user_id = uid)
        and (p_padre is not null or p.especie_id = p_especie)
        and (p_padre is null or p.padre_id = p_padre)
        and p.tipo = coalesce(p_tipo, p.tipo)
        and (p_antes is null or p.creado_en < p_antes)
        and (p_zona is null or p.zona = p_zona)
      order by p.creado_en desc
      limit least(greatest(coalesce(p_limite, 30), 1), 60)
    ) q
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.comunidad_listar(text, text, uuid, int, timestamptz, text) from public, anon;
grant execute on function public.comunidad_listar(text, text, uuid, int, timestamptz, text) to authenticated;

-- Capturas aprobadas de una especie por zona (chips de la pestaña Capturas:
-- la Comunidad es global, las capturas se miran por zonas, Mikel 2026-12-23).
create or replace function public.comunidad_zonas(p_especie text)
returns jsonb
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select case when auth.uid() is null then null else coalesce(jsonb_object_agg(x.zona, x.n), '{}'::jsonb) end
  from (
    select zona, count(*) as n
    from public.comunidad_publicaciones
    where estado = 'aprobada' and tipo = 'captura' and especie_id = p_especie and zona is not null
    group by zona
  ) x;
$$;
revoke all on function public.comunidad_zonas(text) from public, anon;
grant execute on function public.comunidad_zonas(text) to authenticated;

-- 7. Fotos -------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comunidad-fotos', 'comunidad-fotos', false, 2097152, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 2097152, allowed_mime_types = array['image/jpeg'];

drop policy if exists "comunidad: cada usuario sube a su carpeta" on storage.objects;
create policy "comunidad: cada usuario sube a su carpeta" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'comunidad-fotos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "comunidad: se leen las fotos aprobadas y las propias" on storage.objects;
create policy "comunidad: se leen las fotos aprobadas y las propias" on storage.objects
  for select to authenticated
  using (bucket_id = 'comunidad-fotos' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.comunidad_publicaciones p where p.foto_path = name and p.estado = 'aprobada')));
drop policy if exists "comunidad: cada usuario borra en su carpeta" on storage.objects;
create policy "comunidad: cada usuario borra en su carpeta" on storage.objects
  for delete to authenticated
  using (bucket_id = 'comunidad-fotos' and (storage.foldername(name))[1] = auth.uid()::text);

-- Comprobación visible en el modo probar.
do $$
begin
  raise notice 'comunidad: tablas=%, policies=%, bucket=%',
    (select count(*) from pg_tables where schemaname = 'public' and tablename like 'comunidad\_%'),
    (select count(*) from pg_policies where (schemaname = 'public' and tablename like 'comunidad\_%')
                                       or (schemaname = 'storage' and policyname like 'comunidad:%')),
    (select count(*) from storage.buckets where id = 'comunidad-fotos');
end $$;
