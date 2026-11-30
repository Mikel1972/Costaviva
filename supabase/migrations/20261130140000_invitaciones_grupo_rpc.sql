-- Seguridad (auditoría 2026-11-30, BAJA): las invitaciones a un grupo las
-- crea el servidor.
--
-- grupos.html insertaba directamente en invitaciones_grupo con el código
-- generado en el navegador, y la policy de INSERT dejaba al cliente elegir
-- también codigo y expira_en: un código corto o adivinable, o una
-- invitación que no caduca nunca (expira_en = 9999). Ahora:
--   * crear_invitacion_grupo(p_grupo_id): security definer, comprueba que
--     quien llama es miembro del grupo, genera el código en la base (8
--     caracteres sin I, O, 0 ni 1, gen_random_bytes) y fija expira_en a
--     now() + 7 días (el default de la tabla, lo que ya daba el cliente).
--   * Se quita la policy de INSERT y el permiso de INSERT del cliente
--     (baseline-seguridad.json actualizado en la misma PR). La de SELECT
--     ("ver las invitaciones que yo he creado") se queda.
-- grupos.html llama a la RPC; si aún no existe (migración sin aplicar),
-- vuelve al insert de antes, así que el orden de despliegue da igual.
create or replace function public.crear_invitacion_grupo(p_grupo_id uuid)
returns text
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  alfabeto constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea;
  v text;
begin
  if auth.uid() is null or not es_miembro_de(p_grupo_id) then
    raise exception 'No eres miembro de este grupo';
  end if;
  for intento in 1..5 loop
    bytes := extensions.gen_random_bytes(8);
    v := '';
    for i in 0..7 loop
      v := v || substr(alfabeto, (get_byte(bytes, i) % 32) + 1, 1);
    end loop;
    begin
      insert into public.invitaciones_grupo (grupo_id, creado_por, codigo, expira_en)
      values (p_grupo_id, auth.uid(), v, now() + interval '7 days');
      return v;
    exception when unique_violation then
      -- Código repetido (muy raro, 40 bits): se prueba con otro.
      null;
    end;
  end loop;
  raise exception 'No se pudo generar un código de invitación';
end;
$$;
revoke all on function public.crear_invitacion_grupo(uuid) from public, anon;
grant execute on function public.crear_invitacion_grupo(uuid) to authenticated;

drop policy if exists "un miembro del grupo genera invitaciones" on public.invitaciones_grupo;
revoke insert, update on public.invitaciones_grupo from anon, authenticated;
