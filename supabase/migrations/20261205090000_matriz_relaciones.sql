-- Costaviva — relaciones que va encontrando el robot en la matriz (2026-12-04)
--
-- Mikel: «que un robot/agente busque permanentemente una relación». Cada
-- noche, sin IA, scripts/aprendizaje/matriz-relaciones.mjs (en
-- matriz-momentos.yml, después de matriz.mjs) compara las condiciones de las
-- capturas de cada especie, modalidad y estación con los intentos sin
-- captura buscándola y con todas las horas de esos spots y meses, con pruebas
-- exactas corregidas por comparaciones múltiples, y deja aquí las más fuertes
-- (sustituye las de la noche anterior).
--
-- Privada, igual de cerrada que matriz_momentos: una relación puede ser el
-- caso de una sola persona y el filtro lleva spot y fecha. RLS activada, sin
-- policies y sin permisos para anon ni authenticated; la escribe la
-- service_role (el robot) y el admin la lee con admin_matriz_relaciones()
-- (security definer, search_path fijo, comprueba es_admin()). D5-D10 de
-- comun. No depende de matriz_momentos ni de ninguna otra migración pendiente.
-- Sin datos personales directos (sin user_id): se rehace entera cada noche.
--
-- Idempotente. Se aplica con aplicar-migraciones.yml (input migracion) tras
-- el sí de Mikel y la etiqueta sql-aprobado. baseline-seguridad.json la lleva
-- en esta misma PR.

create table if not exists public.matriz_relaciones (
  id bigint generated always as identity primary key,
  clave text not null unique check (length(clave) between 3 and 300),
  especie text not null,
  modalidad text,
  estacion text,
  rasgo text not null,
  rasgo_texto text,
  comparacion text not null check (comparacion in ('esfuerzo', 'base')),
  n_con integer not null check (n_con >= 0),
  k_con integer not null check (k_con >= 0),
  n_ref integer not null check (n_ref >= 0),
  k_ref integer not null check (k_ref >= 0),
  p_con numeric,
  p_ref numeric,
  diferencia numeric,
  z numeric,
  p_valor double precision,
  q_valor double precision,
  fiabilidad text not null check (fiabilidad in ('baja', 'media', 'alta')),
  n_personas integer,
  fuerza numeric,
  frase text check (frase is null or length(frase) <= 600),
  falta text check (falta is null or length(falta) <= 600),
  filtro jsonb not null default '{}'::jsonb check (jsonb_typeof(filtro) = 'object'),
  calculado_en timestamptz not null default now()
);
create index if not exists matriz_relaciones_fuerza_idx on public.matriz_relaciones (fuerza desc);

alter table public.matriz_relaciones enable row level security;
-- Sin policies a propósito: solo service_role y la función de abajo.
revoke all on public.matriz_relaciones from public, anon, authenticated;
comment on table public.matriz_relaciones is
  'Relaciones de la matriz de momentos (robot nocturno sin IA, matriz-relaciones.mjs). Privada: solo service_role y admin_matriz_relaciones(). CLAUDE.md, «Lo que va encontrando el robot».';

-- Lectura del admin (admin.html, «Lo que va encontrando el robot»), de más a
-- menos fuerza.
create or replace function public.admin_matriz_relaciones(p_limite int default 300)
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
      'clave', r.clave, 'especie', r.especie, 'modalidad', r.modalidad, 'estacion', r.estacion,
      'rasgo', r.rasgo, 'rasgo_texto', r.rasgo_texto, 'comparacion', r.comparacion,
      'n_con', r.n_con, 'k_con', r.k_con, 'n_ref', r.n_ref, 'k_ref', r.k_ref,
      'p_con', r.p_con, 'p_ref', r.p_ref, 'diferencia', r.diferencia, 'z', r.z,
      'p_valor', r.p_valor, 'q_valor', r.q_valor, 'fiabilidad', r.fiabilidad, 'n_personas', r.n_personas,
      'fuerza', r.fuerza, 'frase', r.frase, 'falta', r.falta, 'filtro', r.filtro, 'calculado_en', r.calculado_en
    ) order by r.fuerza desc nulls last, r.clave)
    from (select * from public.matriz_relaciones order by fuerza desc nulls last, clave limit least(greatest(coalesce(p_limite, 300), 1), 2000)) r
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.admin_matriz_relaciones(int) from public, anon;
grant execute on function public.admin_matriz_relaciones(int) to authenticated;
