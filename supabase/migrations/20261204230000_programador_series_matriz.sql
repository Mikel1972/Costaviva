-- Costaviva — pg_cron lanza los robots nocturnos de la matriz de momentos:
-- las series por spot (series-spots.yml) y la matriz (matriz-momentos.yml)
-- (2026-12-04).
--
-- SIN APLICAR: se aplica con aplicar-migraciones.yml desde main cuando
-- Mikel lo apruebe (etiqueta sql-aprobado en la PR).
--
-- Por qué (trampa 15 de comun): GitHub trata los `schedule:` como "cuando
-- pueda" y un diario puede salir horas tarde o saltarse días. La matriz tiene
-- que correr DESPUÉS de las series de esa noche (lee sus ficheros), y con dos
-- `schedule:` de GitHub ese orden no está garantizado.
--
-- Qué hace, en llano:
--   1. lanzar_workflow_github() admite esos dos ficheros en su lista cerrada
--      (la de 20261202190000_programador_vigia_frescura.sql más estos dos; si
--      producción ha cambiado desde entonces, comprobar antes con
--      pg_get_functiondef). Misma clave de Vault (github_lanzar_workflows),
--      ningún secreto nuevo. Sigue sin poder lanzar publicar-post-instagram.yml
--      ni aplicar-migraciones.yml.
--   2. pg_cron lanza las series a las 01:03 UTC (02:03 en invierno, 03:03 en
--      verano en Madrid) y la matriz a las 03:03 UTC, dos horas después (el
--      tope de tiempo de las series). Horas sin otros robots pesados: la
--      copia de la base de datos va a las 02:17, lonjas-historico a las 02:41,
--      la retención de los domingos a las 03:17 y el vigía del esquema a las
--      03:41. Los `schedule:` de los dos workflows (03:37 y 05:23 UTC) quedan
--      de respaldo y no repiten si pg_cron ya los lanzó ese día.
--
-- Estándares: la función sigue con search_path vacío, SECURITY DEFINER y
-- sin EXECUTE para public, anon ni authenticated (D9-D10).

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
                      'series-spots.yml', 'matriz-momentos.yml') then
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

select cron.schedule('lanzar-series-spots', '3 1 * * *', $$select public.lanzar_workflow_github('series-spots.yml')$$);
select cron.schedule('lanzar-matriz-momentos', '3 3 * * *', $$select public.lanzar_workflow_github('matriz-momentos.yml')$$);
