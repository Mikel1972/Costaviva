-- Costaviva — retención de datos (RGPD), segunda tanda (2026-12-02).
-- Estándar `estandares/datos-personales.md` de Mikel1972/comun (R3, R4, R6);
-- plazos decididos por Mikel el 2026-12-02.
--
-- SIN APLICAR: se aplica con aplicar-migraciones.yml desde main cuando
-- Mikel lo apruebe (etiqueta sql-aprobado en la PR). Antes, modo `probar`
-- (rollback). El repo es público: esta migración no imprime recuentos.
--
-- Qué hace, en llano: sustituye public.limpiar_datos_caducados(p_aplicar)
-- (la de 20261202113700, ya aplicada; no se edita) por la misma función con
-- las 7 reglas de antes, idénticas, y 3 nuevas. El trabajo de pg_cron
-- `retencion-datos` (domingo 03:17 UTC) no cambia: llama a la función por su
-- nombre. Reglas nuevas:
--   8. alertas_sos (ubicación de una alerta SOS): se borra a los 12 meses de
--      crearse. La alerta no tiene estado de "cerrada" (solo creado_en): se
--      envía y ya está. La app solo vuelve a mirar las de la última hora
--      (límite de avisos de functions/sos-alerta.js).
--   9. invitaciones con descuento que nadie canjeó (llevan el email de una
--      persona que nunca se dio de alta): se borran 30 días después de
--      caducar o de anularse, lo que llegue antes.
--  10. invitaciones canjeadas cuya cuenta ya se borró (user_id a NULL por el
--      ON DELETE SET NULL; queda el email): se borran 30 días después del
--      canje (si la cuenta se borró antes, en la pasada siguiente).
-- Las invitaciones canjeadas de cuentas vivas se quedan mientras exista la
-- cuenta: sostienen el acceso o el descuento (acceso_hasta,
-- descuento_hasta, aviso de fin) y el email es el de la propia cuenta.
-- Con p_aplicar = false solo cuenta; como mucho 20.000 filas por regla y
-- pasada; si una tabla o columna no existe, esa regla dice «no aplica».

create or replace function public.limpiar_datos_caducados(p_aplicar boolean default false)
returns table (regla text, filas bigint)
language plpgsql
set search_path = public, pg_temp
as $$
declare
  tope constant integer := 20000;
  r record;
  n bigint;
begin
  for r in
    select * from (values
      ('eventos_uso: más de 24 meses (no las aceptaciones del pago)', 'public', 'eventos_uso', 'borrar', null::text,
        $c$t.creado_en < now() - interval '24 months' and t.tipo is distinct from 'acepta_condiciones_pago'$c$),
      ('rayos_xweather_uso_usuario: más de 90 días', 'public', 'rayos_xweather_uso_usuario', 'borrar', null::text,
        $c$t.dia < current_date - 90$c$),
      ('stripe_eventos: más de 90 días', 'public', 'stripe_eventos', 'borrar', null::text,
        $c$t.recibido_en < now() - interval '90 days'$c$),
      ('invitaciones_grupo: 30 días después de caducar', 'public', 'invitaciones_grupo', 'borrar', null::text,
        $c$t.expira_en < now() - interval '30 days'$c$),
      ('cron.job_run_details: más de 30 días', 'cron', 'job_run_details', 'borrar', null::text,
        $c$t.end_time < now() - interval '30 days'$c$),
      ('uso_claude: user_id a NULL a los 13 meses', 'public', 'uso_claude', 'anonimizar', 'user_id',
        $c$t.user_id is not null and t.creado_en < now() - interval '13 months'$c$),
      ('uso_claude: user_id a NULL si la cuenta ya no existe', 'public', 'uso_claude', 'anonimizar', 'user_id',
        $c$t.user_id is not null and not exists (select 1 from auth.users u where u.id = t.user_id)$c$),
      ('alertas_sos: más de 12 meses', 'public', 'alertas_sos', 'borrar', null::text,
        $c$t.creado_en < now() - interval '12 months'$c$),
      ('invitaciones sin canjear: 30 días después de caducar o anularse', 'public', 'invitaciones', 'borrar', null::text,
        $c$t.inscrito_en is null and t.user_id is null and least(t.anulada_en, t.caduca_en) < now() - interval '30 days'$c$),
      ('invitaciones canjeadas de cuentas ya borradas: 30 días después', 'public', 'invitaciones', 'borrar', null::text,
        $c$t.inscrito_en is not null and t.user_id is null and t.inscrito_en < now() - interval '30 days'$c$)
    ) as v(nombre, esquema, tabla, accion, columna, condicion)
  loop
    begin
      if not p_aplicar then
        execute format('select count(*) from (select 1 from %I.%I t where %s limit %s) x',
                       r.esquema, r.tabla, r.condicion, tope) into n;
      elsif r.accion = 'borrar' then
        execute format('delete from %I.%I where ctid in (select t.ctid from %I.%I t where %s limit %s)',
                       r.esquema, r.tabla, r.esquema, r.tabla, r.condicion, tope);
        get diagnostics n = row_count;
      else
        execute format('update %I.%I set %I = null where ctid in (select t.ctid from %I.%I t where %s limit %s)',
                       r.esquema, r.tabla, r.columna, r.esquema, r.tabla, r.condicion, tope);
        get diagnostics n = row_count;
      end if;
      regla := r.nombre;
      filas := n;
      return next;
    exception when undefined_table or undefined_column or invalid_schema_name then
      regla := r.nombre || ' (no aplica: ' || sqlerrm || ')';
      filas := null;
      return next;
    end;
  end loop;
end;
$$;

comment on function public.limpiar_datos_caducados(boolean) is
  'Retención RGPD (comun estandares/datos-personales.md R3/R4): borra o anonimiza solo datos técnicos caducados. false = solo contar. La lanza pg_cron (retencion-datos) cada domingo.';

revoke all on function public.limpiar_datos_caducados(boolean) from public, anon, authenticated;

-- Domingo 03:17 UTC. Con el mismo nombre, cron.schedule sustituye el trabajo.
select cron.schedule('retencion-datos', '17 3 * * 0', $$select count(*) from public.limpiar_datos_caducados(true)$$);
