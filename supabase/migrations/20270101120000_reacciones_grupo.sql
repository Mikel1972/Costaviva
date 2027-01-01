-- Muro del grupo con reacciones (2027-01-01, Mikel: «Haz todo»).
--
-- grupos.html ya enseña las capturas que cada miembro comparte con sus
-- amigos del grupo (obtener_capturas_grupo). Ahora cada miembro puede dar un «👏»
-- a una captura compartida: una reacción por persona y captura en ese grupo,
-- y se ve cuántas lleva.
--
-- Seguridad (misma idea que el resto de tablas de grupos: es_miembro_de()):
--   * Ver: solo los miembros del grupo, y solo reacciones a capturas que hoy
--     siguen compartidas en ESE grupo (captura_visible_en_grupo, el mismo
--     filtro que obtener_capturas_grupo: el dueño comparte capturas y ese tipo
--     de salida en ese grupo). Si el dueño deja de compartir, sus reacciones
--     dejan de verse. Nada pasa de un grupo a otro: la clave lleva el grupo.
--   * Crear: solo para uno mismo (user_id = auth.uid()), siendo miembro del
--     grupo y sobre una captura compartida en él.
--   * Quitar: solo la propia, siendo miembro.
--   * Nadie la cambia (sin UPDATE); anon no ve ni toca nada.
--   * Al salir del grupo se borran tus reacciones (FK a miembros_grupo); al
--     borrar la captura o la cuenta, también (on delete cascade).
-- Ni textos ni comentarios: solo quién aplaude qué (ids) y cuándo.
--
-- No hay cuentas «desactivadas» que mirar aquí: las demás tablas de grupos
-- tampoco lo miran (pruebas-rls/config.sql: «No hay usuarios desactivados»).

create table if not exists public.reacciones_captura_grupo (
  grupo_id uuid not null references public.grupos(id) on delete cascade,
  captura_id uuid not null references public.capturas(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  creado_en timestamptz not null default now(),
  primary key (grupo_id, captura_id, user_id),
  foreign key (grupo_id, user_id) references public.miembros_grupo(grupo_id, user_id) on delete cascade
);

create index if not exists reacciones_captura_grupo_user_idx on public.reacciones_captura_grupo (user_id);
create index if not exists reacciones_captura_grupo_captura_idx on public.reacciones_captura_grupo (captura_id);

alter table public.reacciones_captura_grupo enable row level security;
revoke all on public.reacciones_captura_grupo from anon, authenticated;
grant select, insert, delete on public.reacciones_captura_grupo to authenticated;

-- ¿Esta captura está compartida hoy en este grupo y quien pregunta es
-- miembro? El mismo filtro que obtener_capturas_grupo (20261204190000).
-- security definer para poder mirar capturas de otros sin abrir su RLS; solo
-- devuelve sí/no.
create or replace function public.captura_visible_en_grupo(p_grupo_id uuid, p_captura_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select es_miembro_de(p_grupo_id) and exists (
    select 1
    from public.capturas c
    join public.salidas_pesca s on s.id = c.salida_id
    join public.miembros_grupo mg on mg.user_id = c.user_id and mg.grupo_id = p_grupo_id and mg.compartir_capturas
    where c.id = p_captura_id
      and (
        (coalesce(s.tipo_salida, 'costa') = 'costa' and mg.compartir_capturas_costa)
        or (s.tipo_salida = 'embarcacion' and mg.compartir_capturas_embarcacion)
        or (s.tipo_salida = 'submarinismo' and mg.compartir_capturas_submarinismo)
      )
  );
$$;
revoke all on function public.captura_visible_en_grupo(uuid, uuid) from public, anon;
grant execute on function public.captura_visible_en_grupo(uuid, uuid) to authenticated;

drop policy if exists "los miembros ven las reacciones de su grupo" on public.reacciones_captura_grupo;
create policy "los miembros ven las reacciones de su grupo"
  on public.reacciones_captura_grupo for select to authenticated
  using (public.captura_visible_en_grupo(grupo_id, captura_id));

drop policy if exists "un miembro reacciona a una captura compartida en su grupo" on public.reacciones_captura_grupo;
create policy "un miembro reacciona a una captura compartida en su grupo"
  on public.reacciones_captura_grupo for insert to authenticated
  with check (user_id = auth.uid() and public.captura_visible_en_grupo(grupo_id, captura_id));

drop policy if exists "cada miembro quita solo su reaccion" on public.reacciones_captura_grupo;
create policy "cada miembro quita solo su reaccion"
  on public.reacciones_captura_grupo for delete to authenticated
  using (user_id = auth.uid() and public.es_miembro_de(grupo_id));

-- Comprobación (sale en el log de «probar»).
select tablename, rowsecurity from pg_tables where schemaname = 'public' and tablename = 'reacciones_captura_grupo';
select policyname, cmd, roles from pg_policies where schemaname = 'public' and tablename = 'reacciones_captura_grupo' order by policyname;
