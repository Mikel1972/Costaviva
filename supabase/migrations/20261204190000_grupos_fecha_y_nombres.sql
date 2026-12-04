-- Grupos: fecha de cada captura compartida, y nombres de especie unificados
-- (2026-12-04, Mikel: «sí a las dos»; «si hay alguna diferencia, haz valer el
-- tuyo, avisando»).
--
-- 1) obtener_capturas_grupo() añade `fecha` (la de la salida) a cada captura
--    y las ordena de la más reciente a la más antigua. Misma firma, mismos
--    filtros de permisos (miembro del grupo y lo que cada uno comparte por
--    tipo de salida); create or replace conserva los grants actuales.
--
-- 2) Nombres escritos a mano bajo «Otra» antes de que la lista de especies
--    los reconociera, pasados al nombre de la lista (assets/datos/
--    especies.json). Comprobado el 2026-12-04: todas esas capturas son de un
--    solo usuario (quien lo pidió). Avisado antes:
--      Pitarroja   -> Pintarroja (Scyliorhinus canicula; errata)
--      Pulpo común -> Pulpo      (Octopus vulgaris)
--      Pagel       -> Breca      (Pagellus erythrinus; pagel = breca)
--      Cabra       -> Cabrilla   (Serranus cabrilla; «cabra» en el Cantábrico)
--    Y se quitan esos 4 de especies_comunidad, para que no salgan repetidos
--    en el desplegable junto al nombre de la lista.

create or replace function public.obtener_capturas_grupo(p_grupo_id uuid)
returns setof jsonb
language sql
stable
security definer
set search_path to 'public'
as $$
  select to_jsonb(c.*) || jsonb_build_object('autor_nombre', coalesce(p.nombre, 'Miembro del grupo'), 'fecha', s.fecha)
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

update public.capturas set especie = 'Pintarroja' where especie = 'Pitarroja';
update public.capturas set especie = 'Pulpo' where especie = 'Pulpo común';
update public.capturas set especie = 'Breca' where especie = 'Pagel';
update public.capturas set especie = 'Cabrilla' where especie = 'Cabra';

delete from public.especies_comunidad where nombre in ('Pitarroja', 'Pulpo común', 'Pagel', 'Cabra');

-- Comprobación (sale en el log de «probar»).
select especie, count(*) as capturas from public.capturas
where especie in ('Pintarroja', 'Pulpo', 'Breca', 'Cabrilla', 'Pitarroja', 'Pulpo común', 'Pagel', 'Cabra')
group by especie order by especie;
