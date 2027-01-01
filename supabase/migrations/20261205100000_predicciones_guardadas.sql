-- Costaviva — verificador de aciertos del índice (2026-12-04)
--
-- Mikel: «que nos den pautas para acertar dónde y cuándo pescar» (fase 2
-- del planificador). Cada día, sin IA, scripts/aprendizaje/predicciones.mjs
-- (predicciones-indice.yml) guarda lo que el índice predice para MAÑANA en
-- los spots con actividad (por spot, modalidad y especie: la nota de cada
-- hora y las ventanas buenas) y, con las capturas, picadas, salidas y
-- observaciones que van llegando, apunta en `resultado` si acertó (captura
-- dentro de una ventana buena), falló (captura fuera, o se buscaba esa
-- especie en una ventana buena y no salió) o no hay dato (nadie fue).
--
-- Qué hace, en llano:
--   1. Tabla PRIVADA predicciones_guardadas: RLS sin policies y sin permisos
--      para anon ni authenticated (solo la service_role del robot). Sin
--      nada que identifique a nadie: el resultado solo lleva horas, tipo y cantidad.
--   2. admin_aciertos_indice(): el admin lee el % de acierto por especie y
--      modalidad y los aciertos recientes (security definer, search_path
--      fijo, es_admin()).
--   3. pg_cron lanza el workflow cada día a las 17:41 UTC (lanzar_workflow_github
--      admite predicciones-indice.yml). La lista de la función es la de
--      20261204230000_programador_series_matriz.sql (sin aplicar) más este
--      fichero: si aquella se aplica DESPUÉS de esta, hay que volver a
--      añadir predicciones-indice.yml (comprobar con pg_get_functiondef).
--
-- Idempotente. Se aplica con aplicar-migraciones.yml (input migracion) tras
-- el sí de Mikel y la etiqueta sql-aprobado. baseline-seguridad.json y
-- pruebas-rls/config.sql la llevan en esta misma PR.

create table if not exists public.predicciones_guardadas (
  id bigint generated always as identity primary key,
  fecha date not null,
  spot text not null check (length(spot) between 1 and 80),
  modalidad text not null check (modalidad in ('costa', 'embarcacion', 'submarina')),
  especie text not null check (length(especie) between 1 and 80),
  horas jsonb not null default '{}'::jsonb check (jsonb_typeof(horas) = 'object'),
  ventanas jsonb not null default '[]'::jsonb check (jsonb_typeof(ventanas) = 'array'),
  nota_max smallint check (nota_max is null or nota_max between 0 and 100),
  version text,
  resultado jsonb check (resultado is null or jsonb_typeof(resultado) = 'object'),
  guardado_en timestamptz not null default now(),
  verificado_en timestamptz,
  unique (fecha, spot, modalidad, especie)
);
create index if not exists predicciones_guardadas_fecha_idx on public.predicciones_guardadas (fecha desc);

alter table public.predicciones_guardadas enable row level security;
-- Sin policies a propósito: solo service_role y la función de abajo.
revoke all on public.predicciones_guardadas from public, anon, authenticated;
comment on table public.predicciones_guardadas is
  'Predicciones del índice para el día siguiente y su verificación (robot sin IA, predicciones.mjs). Privada: solo service_role y admin_aciertos_indice(). CLAUDE.md, «Verificador de aciertos».';

-- Lectura del admin («Aciertos del índice» en admin.html): % por especie y
-- modalidad en los últimos p_dias y los aciertos recientes.
create or replace function public.admin_aciertos_indice(p_dias int default 90)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  desde date := current_date - least(greatest(coalesce(p_dias, 90), 1), 400);
begin
  if not public.es_admin() then
    raise exception 'No autorizado';
  end if;
  return jsonb_build_object(
    'desde', desde,
    'totales', (
      select jsonb_build_object(
        'predicciones', count(*),
        'verificadas', count(*) filter (where p.resultado is not null),
        'sin_dato', count(*) filter (where p.resultado->>'estado' = 'sin_dato'))
      from public.predicciones_guardadas p where p.fecha >= desde),
    'por_especie', coalesce((
      select jsonb_agg(x order by x->>'especie', x->>'modalidad')
      from (
        select jsonb_build_object(
          'especie', p.especie, 'modalidad', p.modalidad,
          'aciertos', sum(coalesce((p.resultado->>'aciertos')::int, 0)),
          'fallos', sum(coalesce((p.resultado->>'fallos_fuera')::int, 0) + coalesce((p.resultado->>'fallos_vacia')::int, 0)),
          'dias_con_dato', count(*) filter (where p.resultado->>'estado' in ('acierto', 'fallo', 'mixto'))) as x
        from public.predicciones_guardadas p
        where p.fecha >= desde and p.resultado is not null and p.resultado->>'estado' <> 'sin_dato'
        group by p.especie, p.modalidad
      ) t), '[]'::jsonb),
    'recientes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'fecha', p.fecha, 'spot', p.spot, 'modalidad', p.modalidad, 'especie', p.especie,
        'ventanas', p.ventanas, 'nota_max', p.nota_max, 'resultado', p.resultado) order by p.fecha desc, p.spot, p.especie)
      from (
        select * from public.predicciones_guardadas p
        where p.fecha >= desde and (p.resultado->>'aciertos')::int > 0
        order by p.fecha desc limit 100
      ) p), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.admin_aciertos_indice(int) from public, anon;
grant execute on function public.admin_aciertos_indice(int) to authenticated;

-- pg_cron: la lista cerrada de workflows (la de 20261204230000 + este).
create or replace function public.lanzar_workflow_github(workflow text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  token text;
  peticion bigint;
begin
  if workflow not in ('camaras-salud.yml', 'notificar-altas.yml', 'espuma-camaras.yml',
                      'robot-marketing-instagram.yml', 'robot-reel-instagram.yml',
                      'aprendizaje-semanal.yml', 'publicar-con-veto.yml', 'flota-ais.yml',
                      'boyas-copernicus.yml', 'prevision-precalculada.yml', 'lonjas-historico.yml',
                      'vigia-frescura.yml', 'presion-historico.yml',
                      'series-spots.yml', 'matriz-momentos.yml',
                      'predicciones-indice.yml') then
    raise exception 'Workflow no permitido: %', workflow;
  end if;

  select decrypted_secret into token
  from vault.decrypted_secrets
  where name = 'github_lanzar_workflows'
  limit 1;

  if token is null then
    raise notice 'Falta la clave github_lanzar_workflows en Vault: no se lanza %', workflow;
    return null;
  end if;

  select net.http_post(
    url := format('https://api.github.com/repos/Mikel1972/Costaviva/actions/workflows/%s/dispatches', workflow),
    body := jsonb_build_object('ref', 'main'),
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || token,
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'costaviva-pg-cron',
      'Content-Type', 'application/json'
    )
  ) into peticion;

  return peticion;
end;
$$;

revoke all on function public.lanzar_workflow_github(text) from public, anon, authenticated;
grant execute on function public.lanzar_workflow_github(text) to service_role;

-- 17:41 UTC (18:41 en invierno en Madrid): la previsión del día siguiente
-- ya es la de la tarde y quedan horas antes de la medianoche.
select cron.schedule('lanzar-predicciones-indice', '41 17 * * *', $$select public.lanzar_workflow_github('predicciones-indice.yml')$$);
