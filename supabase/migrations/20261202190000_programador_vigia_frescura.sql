-- Costaviva — pg_cron lanza el vigía de frescura de los datos
-- (vigia-frescura.yml) y el histórico de presión (presion-historico.yml)
-- (2026-12-02).
--
-- SIN APLICAR: se aplica con aplicar-migraciones.yml desde main cuando
-- Mikel lo apruebe (etiqueta sql-aprobado en la PR). Fusionar DESPUÉS de la
-- PR del vigía (claude/vigia-frescura): pg_cron lanza el fichero de main.
--
-- Por qué (trampa 15 de comun): GitHub trata los `schedule:` como "cuando
-- pueda".
--   - vigia-frescura.yml tiene que acabar antes de las 09:00 de Madrid para
--     que la rutina que repara los datos viejos lea datos-robots/frescura.json
--     del día.
--   - presion-historico.yml (cada hora por `schedule:`) salió el 30/11 a las
--     00:01, 08:00 y 21:17, el 01/12 a las 10:45 y el 02/12 a las 08:52: la
--     presión de los spots (tendencia de /prevision) tenía 13 h el 02/12 a las
--     22:00 UTC. Lo vio el propio vigía en su primera pasada.
--
-- Qué hace, en llano:
--   1. lanzar_workflow_github() admite esos dos ficheros en su lista cerrada
--      (la de 20261122080000 más estos dos; si producción ha cambiado desde
--      entonces, comprobar antes con pg_get_functiondef). Sigue sin poder
--      lanzar publicar-post-instagram.yml ni aplicar-migraciones.yml.
--   2. pg_cron lanza el vigía a las 05:17 UTC (06:17 en invierno, 07:17 en
--      verano) y la presión a los :07 de cada hora, como su `schedule:`, que
--      se queda de respaldo.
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
                      'vigia-frescura.yml', 'presion-historico.yml') then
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

select cron.schedule('lanzar-vigia-frescura', '17 5 * * *', $$select public.lanzar_workflow_github('vigia-frescura.yml')$$);
select cron.schedule('lanzar-presion-historico', '7 * * * *', $$select public.lanzar_workflow_github('presion-historico.yml')$$);
