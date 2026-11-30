-- Seguridad (auditoría 2026-11-30, BAJA): permisos de dos funciones.
--
-- 1) es_miembro_de(p_grupo_id, p_user_id default auth.uid()). Es UNA sola
--    función (no hay versión de un argumento): las policies y las RPC la
--    llaman con un argumento y usan el default. No se le puede quitar el
--    EXECUTE a authenticated, porque las policies de grupos,
--    miembros_grupo e invitaciones_grupo se evalúan con el rol de quien
--    consulta y darían "permission denied" (ver
--    20261007160000_revocar_execute_definer.sql). Lo que sí sobraba: con el
--    segundo argumento, cualquiera con sesión podía preguntar si OTRA persona
--    es miembro de un grupo. Ahora solo responde por uno mismo (nadie la
--    llama con otro usuario: comprobado en migraciones, HTML y functions/).
--    Misma firma, mismo lenguaje, mismos permisos.
create or replace function public.es_miembro_de(p_grupo_id uuid, p_user_id uuid default auth.uid())
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select p_user_id is not null
     and p_user_id = auth.uid()
     and exists(
       select 1 from public.miembros_grupo
       where grupo_id = p_grupo_id and user_id = p_user_id
     );
$$;

-- 2) rls_auto_enable(): función de event trigger que crea Supabase (activa
--    RLS en las tablas nuevas). No tiene sentido que anon/authenticated
--    puedan ejecutarla; el event trigger sigue funcionando sin ese permiso.
--    Si no existe en esta base, no se hace nada.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  else
    raise notice 'no existe en esta base: public.rls_auto_enable()';
  end if;
end;
$$;

-- sinonimos_especie: la policy de INSERT para anon SE QUEDA. La usa la
-- rutina del robot de datos (ROBOT_REGLAS.md, "Solo propone, nunca
-- verifica"), que inserta con la anon key y verificado=false; es la
-- excepción documentada D7 (20261007120000_escrituras_solo_service_role.sql).
