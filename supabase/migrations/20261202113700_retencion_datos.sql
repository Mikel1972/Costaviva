-- Costaviva — retención de datos (RGPD) con pg_cron (2026-12-02).
-- Estándar `estandares/datos-personales.md` de Mikel1972/comun (R3, R4).
--
-- SIN APLICAR: se aplica con aplicar-migraciones.yml desde main cuando
-- Mikel lo apruebe (etiqueta sql-aprobado en la PR). Antes, modo `probar`
-- (rollback). El repo es público: esta migración no imprime recuentos.
--
-- Qué hace, en llano: crea public.limpiar_datos_caducados(p_aplicar), que
-- borra o anonimiza SOLO datos técnicos caducados, y pg_cron la lanza cada
-- domingo a las 03:17 UTC (Costaviva ya usa pg_cron; trampa 15 de comun).
-- Nunca toca el diario (salidas, capturas, fotos, marcas, picadas), perfiles,
-- suscripciones, grupos, spots, contactos de emergencia, alertas SOS ni
-- ficheros: eso se guarda mientras exista la cuenta. Reglas:
--   1. eventos_uso (analítica de uso propia): se borra a los 24 meses. Salvo
--      `acepta_condiciones_pago`: es la prueba de que el usuario aceptó las
--      condiciones del pago (crear-checkout-stripe.js, cambiar-plan.js) y se
--      queda mientras exista la cuenta.
--   2. rayos_xweather_uso_usuario (consultas de rayos por usuario y día, para
--      el límite diario): se borra a los 90 días.
--   3. stripe_eventos (ids de eventos del webhook, solo para no procesar dos
--      veces un reintento de Stripe): se borran a los 90 días.
--   4. invitaciones_grupo (códigos para unirse a un grupo): se borran 30 días
--      después de caducar.
--   5. cron.job_run_details (registro de cada ejecución de pg_cron; sin datos
--      de personas, pero crece sin fin): se borra a los 30 días.
--   6. uso_claude (gasto de IA): la fila se queda, porque es la contabilidad
--      del gasto, pero el user_id se pone a NULL a los 13 meses...
--   7. ...y en cuanto la cuenta ya no existe (uso_claude.user_id no tiene
--      clave foránea).
-- Con p_aplicar = false solo cuenta. Como mucho 20.000 filas por regla y
-- pasada: si un error de fechas lo disparara, el daño queda acotado y el resto
-- sale en la pasada siguiente. Si una tabla o columna no existe, esa regla
-- sale como "no aplica" y las demás siguen. El resultado de cada pasada queda
-- en cron.job_run_details (dentro de la base de datos, no en GitHub).
--
-- No es security definer: la llama pg_cron como postgres (dueño). Nadie la
-- puede llamar desde la API.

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
        $c$t.user_id is not null and not exists (select 1 from auth.users u where u.id = t.user_id)$c$)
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
