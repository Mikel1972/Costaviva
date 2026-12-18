-- Prueba → pago cuenta el pago en cuanto ocurre (2026-12-18, Mikel: «en este
-- cuadro debiera aparecer que uno ha pasado de prueba a pago»). Antes, una
-- prueba solo contaba como terminada a los 8 días del alta, así que quien
-- pagaba el primer día no salía hasta una semana después. Ahora una prueba
-- está terminada a los 8 días O cuando paga, y `pagan` cuenta todo pago.
-- Mismo cuerpo que en producción salvo esas dos líneas.
CREATE OR REPLACE FUNCTION public.metricas_captacion(p_semanas integer DEFAULT 8)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_semanas int := least(greatest(coalesce(p_semanas, 8), 1), 52);
  v_hoy date := (now() at time zone 'Europe/Madrid')::date;
  v_lunes date := date_trunc('week', v_hoy)::date;
  v_desde date := v_lunes - (v_semanas - 1) * 7;
  v_resultado jsonb;
begin
  with
  semanas as (
    select generate_series(v_desde, v_lunes, interval '7 days')::date as semana
  ),
  pruebas as (
    -- Altas que cuentan como prueba de verdad.
    select p.id as user_id, p.creado_en,
           date_trunc('week', (p.creado_en at time zone 'Europe/Madrid'))::date as semana,
           (u.email_confirmed_at is not null) as confirmada,
           o.fuente,
           s.primer_pago_en
    from public.perfiles p
    join auth.users u on u.id = p.id
    left join public.origen_altas o on o.user_id = p.id
    left join public.suscripciones s on s.user_id = p.id
    where p.creado_en >= (v_desde::timestamp at time zone 'Europe/Madrid')
      and not exists (select 1 from public.administradores a where a.user_id = p.id)
      and lower(u.email) not like 'etxebe2005+%'
      and not public.tiene_acceso_permanente(u.email)
      and not exists (select 1 from public.invitaciones i where i.user_id = p.id and i.descuento = 100)
  ),
  visitas as (
    select date_trunc('week', v.dia)::date as semana, v.fuente, sum(v.visitas)::bigint as n
    from public.visitas_publicas v
    where v.dia >= v_desde
    group by 1, 2
  ),
  actividad as (
    -- Activo en la semana 2 (días 7-13) y en la semana 4 (días 21-27).
    select t.user_id,
      exists (select 1 from public.eventos_uso e where e.user_id = t.user_id
              and e.creado_en >= t.creado_en + interval '7 days' and e.creado_en < t.creado_en + interval '14 days') as activo_s2,
      exists (select 1 from public.eventos_uso e where e.user_id = t.user_id
              and e.creado_en >= t.creado_en + interval '21 days' and e.creado_en < t.creado_en + interval '28 days') as activo_s4
    from pruebas t where t.confirmada
  ),
  por_semana as (
    select s.semana,
      coalesce((select sum(n) from visitas v where v.semana = s.semana), 0) as visitas,
      coalesce((select jsonb_object_agg(v.fuente, v.n) from visitas v where v.semana = s.semana), '{}'::jsonb) as visitas_por_fuente,
      (select count(*) from pruebas t where t.semana = s.semana) as altas,
      (select count(*) from pruebas t where t.semana = s.semana and t.confirmada) as altas_confirmadas,
      coalesce((select jsonb_object_agg(f, n) from (
         select coalesce(t.fuente, 'desconocido') as f, count(*) as n
         from pruebas t where t.semana = s.semana and t.confirmada group by 1) x), '{}'::jsonb) as altas_por_fuente,
      (select count(*) from public.invitaciones i
        where date_trunc('week', (i.inscrito_en at time zone 'Europe/Madrid'))::date = s.semana) as invitaciones_canjeadas,
      (select count(*) from public.referidos r
        where date_trunc('week', (r.creado_en at time zone 'Europe/Madrid'))::date = s.semana and r.estado <> 'rechazado') as amigos_apuntados,
      (select count(*) from public.referidos r
        where date_trunc('week', (r.pagado_en at time zone 'Europe/Madrid'))::date = s.semana and r.estado in ('pagado', 'recompensado')) as amigos_que_pagan,
      (select count(*) from pruebas t where t.semana = s.semana and t.confirmada
         and (t.creado_en + interval '8 days' <= now() or t.primer_pago_en is not null)) as pruebas_terminadas,
      (select count(*) from pruebas t where t.semana = s.semana and t.confirmada
         and t.primer_pago_en is not null) as pagan,
      (select count(*) from pruebas t where t.semana = s.semana and t.confirmada
         and t.creado_en + interval '14 days' <= now()) as base_s2,
      (select count(*) from pruebas t join actividad a using (user_id) where t.semana = s.semana
         and t.creado_en + interval '14 days' <= now() and a.activo_s2) as activos_s2,
      (select count(*) from pruebas t where t.semana = s.semana and t.confirmada
         and t.creado_en + interval '28 days' <= now()) as base_s4,
      (select count(*) from pruebas t join actividad a using (user_id) where t.semana = s.semana
         and t.creado_en + interval '28 days' <= now() and a.activo_s4) as activos_s4
    from semanas s
  )
  select jsonb_build_object(
    'generado_en', now(),
    'semanas', coalesce((select jsonb_agg(to_jsonb(p) order by p.semana desc) from por_semana p), '[]'::jsonb),
    'norte', (select jsonb_build_object(
        'pruebas_terminadas', coalesce(sum(pruebas_terminadas), 0),
        'pagan', coalesce(sum(pagan), 0),
        'pct', case when coalesce(sum(pruebas_terminadas), 0) = 0 then null
                    else round(100.0 * sum(pagan) / sum(pruebas_terminadas), 1) end)
      from por_semana)
  ) into v_resultado;
  return v_resultado;
end;
$function$;
