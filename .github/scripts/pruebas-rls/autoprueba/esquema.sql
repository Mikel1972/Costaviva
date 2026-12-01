-- Esquema de juguete con fallos plantados a propósito, para comprobar que el
-- motor los encuentra (y que no da falsos rojos en lo que está bien).
-- Lo que debe salir está en esperado.txt.

-- Bien: cada uno lo suyo.
create table public.perfiles (
  id uuid primary key references auth.users(id), apodo text, activo boolean not null default true);
alter table public.perfiles enable row level security;
create policy p_sel on public.perfiles for select to authenticated using (id = auth.uid());
create policy p_upd on public.perfiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create table public.notas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  texto text not null,
  tipo text not null check (tipo in ('corta', 'larga')),
  importe numeric not null check (importe > 0));
alter table public.notas enable row level security;
create policy n_all on public.notas for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Hija sin columna de usuario: cuelga de notas.
create table public.adjuntos (
  id bigint generated always as identity primary key,
  nota_id uuid not null references public.notas(id) on delete cascade,
  nombre text not null);
alter table public.adjuntos enable row level security;
create policy a_all on public.adjuntos for all to authenticated
  using (exists (select 1 from public.notas n where n.id = nota_id and n.user_id = auth.uid()))
  with check (exists (select 1 from public.notas n where n.id = nota_id and n.user_id = auth.uid()));

-- FALLO plantado: cualquiera con sesión ve todo.
create table public.fuga_lectura (
  id serial primary key, user_id uuid not null, dato text);
alter table public.fuga_lectura enable row level security;
create policy f_sel on public.fuga_lectura for select to authenticated using (true);
create policy f_ins on public.fuga_lectura for insert to authenticated with check (user_id = auth.uid());

-- FALLO plantado: el update solo tiene USING propio... pero el WITH CHECK es true:
-- A puede pasar su fila a B ("mover").
create table public.fuga_mover (
  id serial primary key, user_id uuid not null references auth.users(id), dato text);
alter table public.fuga_mover enable row level security;
create policy m_sel on public.fuga_mover for select to authenticated using (user_id = auth.uid());
create policy m_upd on public.fuga_mover for update to authenticated using (user_id = auth.uid()) with check (true);

-- FALLO plantado: anon lee (policy a public).
create table public.fuga_anon (
  id serial primary key, user_id uuid not null references auth.users(id));
alter table public.fuga_anon enable row level security;
create policy an_sel on public.fuga_anon for select using (true);

-- FALLO plantado: insert con check true.
create table public.fuga_insert (
  id serial primary key, user_id uuid not null references auth.users(id), unico text unique);
alter table public.fuga_insert enable row level security;
create policy i_ins on public.fuga_insert for insert to authenticated with check (true);

-- FALLO plantado: cualquiera (también anon) cambia y borra.
create table public.fuga_escritura (
  id serial primary key, user_id uuid not null references auth.users(id), dato text);
alter table public.fuga_escritura enable row level security;
create policy e_sel on public.fuga_escritura for select to authenticated using (user_id = auth.uid());
create policy e_upd on public.fuga_escritura for update to authenticated using (true) with check (user_id = auth.uid() or true);
create policy e_del on public.fuga_escritura for delete using (true);

-- Bien: un trigger pone el dueño (insert "ajeno" que acaba siendo propio).
create table public.con_trigger (
  id serial primary key, user_id uuid not null references auth.users(id));
alter table public.con_trigger enable row level security;
create function public.poner_dueno() returns trigger language plpgsql as $$
begin new.user_id := auth.uid(); return new; end $$;
create trigger t_dueno before insert on public.con_trigger for each row execute function public.poner_dueno();
create policy ct_ins on public.con_trigger for insert to authenticated with check (true);

-- Organizaciones con miembros activos (como Etxeapala/Lurnahi).
create table public.organizaciones (id uuid primary key default gen_random_uuid(), nombre text not null);
alter table public.organizaciones enable row level security;
create table public.miembros (
  org_id uuid not null references public.organizaciones(id),
  user_id uuid not null references auth.users(id),
  activo boolean not null default true,
  primary key (org_id, user_id));
alter table public.miembros enable row level security;
create function public.es_miembro_activo(o uuid) returns boolean language sql stable security definer
set search_path = public as $$
  select exists (select 1 from public.miembros where org_id = o and user_id = auth.uid() and activo)
$$;
create policy o_sel on public.organizaciones for select to authenticated using (public.es_miembro_activo(id));
create policy mi_sel on public.miembros for select to authenticated using (public.es_miembro_activo(org_id));
create table public.documentos (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizaciones(id), titulo text not null);
alter table public.documentos enable row level security;
create policy d_all on public.documentos for all to authenticated
  using (public.es_miembro_activo(org_id)) with check (public.es_miembro_activo(org_id));
-- FALLO plantado: esta solo mira si es miembro, no si está activo.
create table public.facturas (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizaciones(id), total int not null);
alter table public.facturas enable row level security;
create function public.es_miembro(o uuid) returns boolean language sql stable security definer
set search_path = public as $$
  select exists (select 1 from public.miembros where org_id = o and user_id = auth.uid())
$$;
create policy fa_sel on public.facturas for select to authenticated using (public.es_miembro(org_id));

-- Global: catálogo que todos leen. FALLO plantado: cualquier sesión lo cambia.
create table public.catalogo (id serial primary key, nombre text not null);
alter table public.catalogo enable row level security;
create policy c_sel on public.catalogo for select using (true);
create policy c_upd on public.catalogo for update to authenticated using (true);
-- Bien: global de solo lectura.
create table public.tarifas (id serial primary key, precio int not null);
alter table public.tarifas enable row level security;
create policy t_sel on public.tarifas for select using (true);

-- FALLO plantado: vista sin security_invoker que enseña notas de todos.
create view public.resumen_notas as select user_id, count(*) n from public.notas group by user_id;

-- Compartida a propósito (se declara en config): spots públicos.
create table public.spots (
  id serial primary key, user_id uuid not null references auth.users(id), publica boolean not null default true);
alter table public.spots enable row level security;
create policy s_sel on public.spots for select using (user_id = auth.uid() or publica);

-- Storage: carpetas por usuario. FALLO plantado: el bucket "abierto" deja leer todo.
insert into storage.buckets (id, name) values ('privado', 'privado'), ('abierto', 'abierto');
create policy st_sel on storage.objects for select to authenticated
  using (bucket_id = 'privado' and (storage.foldername(name))[1] = auth.uid()::text or bucket_id = 'abierto');

grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;

-- FALLO plantado: tabla reservada (sin_lectura en config) que cualquiera con sesión lee.
create table public.solicitudes (id serial primary key, email text not null);
alter table public.solicitudes enable row level security;
create policy so_sel on public.solicitudes for select to authenticated using (true);
grant all on public.solicitudes to anon, authenticated;
grant all on sequence public.solicitudes_id_seq to anon, authenticated;

-- FALLO plantado: tabla sin dueño que anon lee sin estar declarada pública.
create table public.ajustes_internos (id serial primary key, valor text not null);
alter table public.ajustes_internos enable row level security;
create policy aj_sel on public.ajustes_internos for select using (true);
grant all on public.ajustes_internos to anon, authenticated;
