-- Costaviva — las ubicaciones públicas de los demás, sin dueño y aproximadas
-- (2027-01-01, Mikel: «Sí. Si son públicos»).
--
-- Hasta ahora la policy de lectura de public.spots_usuario dejaba a cualquier
-- usuario con sesión leer TODAS las columnas de las ubicaciones públicas de
-- los demás: el user_id del dueño y su GPS exacto. La app solo necesita, de
-- las ajenas, el nombre, el tipo, el país/comunidad y dónde poner el
-- marcador (y pedir la previsión de ese punto), así que:
--
-- 1. La tabla: cada usuario lee SOLO sus filas (auth.uid() = user_id).
-- 2. public.ubicaciones_publicas_otros(): las públicas de los demás sin
--    user_id y con lat/lon redondeadas a 2 decimales (~1 km), para
--    authenticated (no anon). SECURITY DEFINER con search_path vacío y
--    nombres completos.
--
-- Lo compartido en un grupo (obtener_ubicaciones_grupo) no cambia: es a
-- propósito y solo entre miembros que lo activan.

drop policy if exists "ver mis ubicaciones o las públicas" on public.spots_usuario;
drop policy if exists "ver solo mis ubicaciones" on public.spots_usuario;
create policy "ver solo mis ubicaciones"
  on public.spots_usuario for select
  to authenticated
  using (auth.uid() = user_id);

create or replace function public.ubicaciones_publicas_otros()
returns table (id uuid, nombre text, tipo text, pais text, ccaa text, lat double precision, lon double precision)
language sql
stable
security definer
set search_path = ''
as $$
  select su.id, su.nombre, su.tipo, su.pais, su.ccaa,
         round(su.lat::numeric, 2)::double precision,
         round(su.lon::numeric, 2)::double precision
  from public.spots_usuario su
  where auth.uid() is not null
    and su.publica = true
    and su.user_id <> auth.uid()
  order by su.creado_en
  limit 5000;
$$;

comment on function public.ubicaciones_publicas_otros() is
  'Ubicaciones públicas de los demás usuarios: sin user_id y con lat/lon redondeadas a 2 decimales (~1 km). Solo authenticated.';

revoke all on function public.ubicaciones_publicas_otros() from public, anon;
grant execute on function public.ubicaciones_publicas_otros() to authenticated;
