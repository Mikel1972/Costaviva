-- Punto de cada captura y picada en las salidas en barco (2026-12-06, Mikel:
-- «cuando es embarcación, el spot de salida es uno pero el de capturas irá
-- variando»; «puedes poner un botón que calcule el GPS del sitio»).
--
-- 1) capturas y picadas_pesca guardan lat/lon propios (opcionales). En barco
--    los pone el GPS del móvil («📍 Estoy aquí», o solo con la jornada en
--    curso) o una marca de la salida. Vacíos = el puerto de salida
--    (salidas_pesca.lat/lon), como hasta ahora. Las condiciones del momento y
--    la matriz se calculan en ese punto.
--
-- 2) Dato privado: las policies de las dos tablas no cambian (cada usuario
--    solo ve lo suyo). obtener_capturas_grupo() devolvía to_jsonb(c.*), así
--    que enseñaría el punto exacto a los miembros del grupo: ahora quita lat y
--    lon. La comunidad (capturas_compartidas) sigue usando la salida
--    difuminada a 5 km, no este punto.

alter table public.capturas
  add column if not exists lat double precision,
  add column if not exists lon double precision;
alter table public.picadas_pesca
  add column if not exists lat double precision,
  add column if not exists lon double precision;

alter table public.capturas drop constraint if exists capturas_punto_valido;
alter table public.capturas add constraint capturas_punto_valido check (
  (lat is null and lon is null)
  or (lat between -90 and 90 and lon between -180 and 180)
);
alter table public.picadas_pesca drop constraint if exists picadas_pesca_punto_valido;
alter table public.picadas_pesca add constraint picadas_pesca_punto_valido check (
  (lat is null and lon is null)
  or (lat between -90 and 90 and lon between -180 and 180)
);

-- Igual que 20261204190000_grupos_fecha_y_nombres.sql, sin lat/lon.
create or replace function public.obtener_capturas_grupo(p_grupo_id uuid)
returns setof jsonb
language sql
stable
security definer
set search_path to 'public'
as $$
  select (to_jsonb(c.*) - 'lat' - 'lon') || jsonb_build_object('autor_nombre', coalesce(p.nombre, 'Miembro del grupo'), 'fecha', s.fecha)
  from public.capturas c
  join public.salidas_pesca s on s.id = c.salida_id
  join public.miembros_grupo mg on mg.user_id = c.user_id and mg.grupo_id = p_grupo_id and mg.compartir_capturas
  left join public.perfiles p on p.id = c.user_id
  where es_miembro_de(p_grupo_id)
    and (
      (coalesce(s.tipo_salida, 'costa') = 'costa' and mg.compartir_capturas_costa)
      or (s.tipo_salida = 'embarcacion' and mg.compartir_capturas_embarcacion)
      or (s.tipo_salida = 'submarinismo' and mg.compartir_capturas_submarinismo)
    )
  order by s.fecha desc, c.hora desc nulls last, c.creado_en desc;
$$;

-- Comprobación (sale en el log de «probar»): columnas nuevas y que la función
-- de grupos ya no lleva el punto.
select table_name, column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name in ('capturas', 'picadas_pesca') and column_name in ('lat', 'lon')
order by 1, 2;
select position('- ''lat''' in pg_get_functiondef('public.obtener_capturas_grupo(uuid)'::regprocedure)) > 0 as grupo_sin_punto;
