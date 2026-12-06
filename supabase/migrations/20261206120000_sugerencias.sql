-- Costaviva — «💬 Ideas y mejoras»: buzón de ideas, cosas que no van bien y
-- comentarios (2026-12-06, Mikel: «igual deberíamos crear un textual para que
-- nos sugieran ideas, propongan cosas o comenten fallos»).
--
-- Qué hace, en llano:
--   1. Tabla PRIVADA public.sugerencias. Tipo: 'mejora' («🔧 Algo no va
--      bien») u 'otra' («💬 ¿Algo más que quieras contarnos?», ideas
--      incluidas); 'idea' se admite (primer diseño) pero la ventana no lo
--      ofrece. Cada usuario con sesión INSERTA las
--      suyas (user_id = auth.uid()) y VE las suyas, sin la nota interna; no
--      puede editarlas ni borrarlas. anon no puede nada. Se borran con la
--      cuenta (FK a auth.users con ON DELETE CASCADE).
--   2. Trigger antes de insertar: estado 'nueva', sin nota y con la hora del
--      servidor pase lo que pase, y como mucho 10 por usuario en 24 horas
--      (error 'limite_diario_sugerencias').
--   3. admin_sugerencias() y admin_marcar_sugerencia(): el admin las lee
--      (con el email solo si la persona marcó «Podéis responderme») y cambia
--      el estado y la nota (security definer, search_path fijo, es_admin()).
--
-- La web (assets/js/buzon.js) y el informe diario por email
-- (functions/_lib/sugerencias.js) funcionan sin esta migración: dicen
-- «Todavía no disponible» / «falta aplicar la migración». Idempotente. Se
-- aplica con aplicar-migraciones.yml (input migracion) tras el sí de Mikel y
-- la etiqueta sql-aprobado. baseline-seguridad.json y pruebas-rls/config.sql
-- la llevan en esta misma PR. CLAUDE.md, «Ideas y mejoras».

create table if not exists public.sugerencias (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tipo text not null check (tipo in ('idea', 'mejora', 'otra')),
  texto text not null check (char_length(texto) <= 2000 and char_length(btrim(texto)) >= 1),
  responder boolean not null default true,
  pagina text check (pagina is null or char_length(pagina) <= 200),
  idioma text check (idioma is null or idioma in ('es', 'en', 'pt')),
  dispositivo text check (dispositivo is null or dispositivo in ('movil', 'tableta', 'ordenador')),
  navegador text check (navegador is null or char_length(navegador) <= 80),
  version_app text check (version_app is null or char_length(version_app) <= 40),
  estado text not null default 'nueva' check (estado in ('nueva', 'vista', 'hecha', 'descartada')),
  nota_admin text check (nota_admin is null or char_length(nota_admin) <= 2000),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz
);
create index if not exists sugerencias_user_creado_idx on public.sugerencias (user_id, creado_en desc);
create index if not exists sugerencias_estado_idx on public.sugerencias (estado, creado_en desc);
comment on table public.sugerencias is
  'Ideas y mejoras que mandan los usuarios desde la app (assets/js/buzon.js). Privada: cada uno inserta y ve las suyas; el admin con admin_sugerencias(). CLAUDE.md, «Ideas y mejoras».';

alter table public.sugerencias enable row level security;

drop policy if exists "cada usuario inserta solo sus sugerencias" on public.sugerencias;
create policy "cada usuario inserta solo sus sugerencias" on public.sugerencias
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "cada usuario ve solo sus sugerencias" on public.sugerencias;
create policy "cada usuario ve solo sus sugerencias" on public.sugerencias
  for select to authenticated using (user_id = auth.uid());

-- Permisos: nada para anon; el usuario inserta y lee (sin la nota interna).
-- Sin UPDATE ni DELETE: no hay policies ni permisos para eso.
revoke all on public.sugerencias from public, anon, authenticated;
grant insert (user_id, tipo, texto, responder, pagina, idioma, dispositivo, navegador, version_app)
  on public.sugerencias to authenticated;
grant select (id, user_id, tipo, texto, responder, pagina, idioma, dispositivo, navegador, version_app, estado, creado_en)
  on public.sugerencias to authenticated;

-- Al insertar: lo del admin no lo pone el usuario, y límite de abuso.
create or replace function public.sugerencias_antes_insertar()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  n int;
begin
  new.estado := 'nueva';
  new.nota_admin := null;
  new.creado_en := now();
  new.actualizado_en := null;
  -- Solo para usuarios con sesión (service_role y el superusuario, sin límite).
  if auth.uid() is not null then
    perform pg_advisory_xact_lock(hashtext('sugerencias:' || new.user_id::text));
    select count(*) into n from public.sugerencias s
    where s.user_id = new.user_id and s.creado_en > now() - interval '24 hours';
    if n >= 10 then
      raise exception 'limite_diario_sugerencias' using errcode = 'P0001',
        hint = 'Como mucho 10 mensajes por usuario en 24 horas.';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.sugerencias_antes_insertar() from public, anon, authenticated;

drop trigger if exists sugerencias_antes_insertar on public.sugerencias;
create trigger sugerencias_antes_insertar
  before insert on public.sugerencias
  for each row execute function public.sugerencias_antes_insertar();

-- Lectura del admin («💬 Ideas y mejoras» en admin.html). El email solo si la
-- persona marcó la casilla de responder.
create or replace function public.admin_sugerencias(
  p_estado text default null, p_tipo text default null, p_limite int default 200)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.es_admin() then
    raise exception 'No autorizado';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', s.id, 'tipo', s.tipo, 'texto', s.texto, 'responder', s.responder,
      'email', case when s.responder then u.email end,
      'pagina', s.pagina, 'idioma', s.idioma, 'dispositivo', s.dispositivo,
      'navegador', s.navegador, 'version_app', s.version_app, 'estado', s.estado,
      'nota_admin', s.nota_admin, 'creado_en', s.creado_en, 'actualizado_en', s.actualizado_en)
      order by s.creado_en desc)
    from (
      select * from public.sugerencias x
      where (p_estado is null or x.estado = p_estado)
        and (p_tipo is null or x.tipo = p_tipo)
      order by x.creado_en desc
      limit least(greatest(coalesce(p_limite, 200), 1), 1000)
    ) s
    left join auth.users u on u.id = s.user_id
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.admin_sugerencias(text, text, int) from public, anon;
grant execute on function public.admin_sugerencias(text, text, int) to authenticated;

-- Cambio de estado y nota interna. p_nota null deja la que hubiera; '' la borra.
create or replace function public.admin_marcar_sugerencia(
  p_id bigint, p_estado text, p_nota text default null)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.es_admin() then
    raise exception 'No autorizado';
  end if;
  if p_estado is null or p_estado not in ('nueva', 'vista', 'hecha', 'descartada') then
    raise exception 'Estado no válido';
  end if;
  update public.sugerencias
  set estado = p_estado,
      nota_admin = case when p_nota is null then nota_admin else nullif(btrim(left(p_nota, 2000)), '') end,
      actualizado_en = now()
  where id = p_id;
  if not found then
    raise exception 'No existe';
  end if;
end;
$$;
revoke all on function public.admin_marcar_sugerencia(bigint, text, text) from public, anon;
grant execute on function public.admin_marcar_sugerencia(bigint, text, text) to authenticated;
