-- Embudo semanal en el email del informe diario (2026-12-02, Mikel: «haz
-- todo»; 30 días con ~150 visitas de buscadores y redes, 2 clics en la
-- llamada, 4 altas, 1 checkout y 0 pagos, sin ver dónde se pierde la gente).
--
-- Qué hace, en llano: una función de SOLO LECTURA que devuelve recuentos de
-- los 7 últimos días cerrados (hora de Madrid, hasta ayer) y de los 7
-- anteriores, paso a paso: visitas a páginas públicas por fuente → clic en
-- la llamada (paso_cta) → /empieza → alta empezada (paso_alta) → alta
-- enviada (paso_alta_ok) → altas (perfiles nuevos) → checkout iniciado
-- (eventos_uso «iniciar_checkout», personas distintas) → primer pago
-- (suscripciones.primer_pago_en). Solo números: ni emails, ni ids, ni nada
-- de nadie. Las altas, checkouts y pagos excluyen igual que
-- metricas_captacion(): administradores, alias admin+ de pruebas, accesos
-- permanentes e invitaciones del 100 %.
--
-- Sin tablas ni policies nuevas (baseline-seguridad.json no cambia). Solo
-- service_role (D10): la llama functions/informe-diario-email.js y el
-- resultado va solo al email, nunca al Issue (el repo es público).

create or replace function public.embudo_semanal()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_hoy date := (now() at time zone 'Europe/Madrid')::date;
  v_semanas jsonb := '[]'::jsonb;
  v_ini date;
  v_fin date;
  v_desde timestamptz;
  v_hasta timestamptz;
  i int;
begin
  for i in 0..1 loop
    v_fin := v_hoy - 1 - 7 * i;
    v_ini := v_fin - 6;
    v_desde := v_ini::timestamp at time zone 'Europe/Madrid';
    v_hasta := (v_fin + 1)::timestamp at time zone 'Europe/Madrid';
    v_semanas := v_semanas || jsonb_build_array(jsonb_build_object(
      'desde', v_ini,
      'hasta', v_fin,
      'visitas', coalesce((
        select jsonb_object_agg(x.fuente, x.n)
        from (
          select v.fuente, sum(v.visitas)::bigint as n
          from public.visitas_publicas v
          where v.dia between v_ini and v_fin
            and v.pagina in ('mareas', 'spots', 'especies', 'en_spots', 'en_tides', 'en_species')
          group by v.fuente
        ) x), '{}'::jsonb),
      'paso_cta', (select coalesce(sum(v.visitas), 0)::bigint from public.visitas_publicas v
                   where v.dia between v_ini and v_fin and v.pagina = 'paso_cta' and v.campana <> 'empieza'),
      'empieza', (select coalesce(sum(v.visitas), 0)::bigint from public.visitas_publicas v
                  where v.dia between v_ini and v_fin and v.pagina = 'empieza'),
      'paso_alta', (select coalesce(sum(v.visitas), 0)::bigint from public.visitas_publicas v
                    where v.dia between v_ini and v_fin and v.pagina = 'paso_alta'),
      'paso_alta_ok', (select coalesce(sum(v.visitas), 0)::bigint from public.visitas_publicas v
                       where v.dia between v_ini and v_fin and v.pagina = 'paso_alta_ok'),
      'altas', (
        select count(*) from public.perfiles p
        join auth.users u on u.id = p.id
        where p.creado_en >= v_desde and p.creado_en < v_hasta
          and not exists (select 1 from public.administradores a where a.user_id = p.id)
          and lower(u.email) not like 'admin+%'
          and not public.tiene_acceso_permanente(u.email)
          and not exists (select 1 from public.invitaciones i where i.user_id = p.id and i.descuento = 100)),
      'altas_confirmadas', (
        select count(*) from public.perfiles p
        join auth.users u on u.id = p.id
        where p.creado_en >= v_desde and p.creado_en < v_hasta
          and u.email_confirmed_at is not null
          and not exists (select 1 from public.administradores a where a.user_id = p.id)
          and lower(u.email) not like 'admin+%'
          and not public.tiene_acceso_permanente(u.email)
          and not exists (select 1 from public.invitaciones i where i.user_id = p.id and i.descuento = 100)),
      'checkout', (
        select count(distinct e.user_id) from public.eventos_uso e
        join auth.users u on u.id = e.user_id
        where e.tipo = 'iniciar_checkout' and e.creado_en >= v_desde and e.creado_en < v_hasta
          and not exists (select 1 from public.administradores a where a.user_id = e.user_id)
          and lower(u.email) not like 'admin+%'),
      'pagos', (
        select count(*) from public.suscripciones s
        join auth.users u on u.id = s.user_id
        where s.primer_pago_en >= v_desde and s.primer_pago_en < v_hasta
          and not exists (select 1 from public.administradores a where a.user_id = s.user_id)
          and lower(u.email) not like 'admin+%')
    ));
  end loop;
  return jsonb_build_object('semanas', v_semanas);
end;
$$;

revoke all on function public.embudo_semanal() from public, anon, authenticated;
grant execute on function public.embudo_semanal() to service_role;

comment on function public.embudo_semanal() is
  'Embudo de los 7 últimos días cerrados (Madrid) y los 7 anteriores: solo recuentos. service_role (email del informe diario).';
