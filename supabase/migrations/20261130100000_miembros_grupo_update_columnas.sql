-- Seguridad (auditoría 2026-11-30, MEDIA): nadie se cuela en un grupo ajeno.
--
-- La policy de UPDATE de miembros_grupo solo exige user_id = auth.uid(), y
-- authenticated tenía UPDATE sobre TODAS las columnas (comprobado en
-- producción). Con un PATCH a su propia fila, un usuario podía cambiar
-- grupo_id (o user_id) y entrar en cualquier grupo sin invitación.
--
-- Arreglo: UPDATE solo en las columnas que la app cambia de verdad (los
-- interruptores de compartir de grupos.html). ultima_visita la escribe
-- marcar_grupos_visitados(), que es security definer y no necesita el grant.
-- La entrada en un grupo sigue siendo solo por crear_grupo()/unirse_a_grupo().
revoke update on public.miembros_grupo from authenticated, anon;
grant update (
  compartir_ubicaciones,
  compartir_capturas,
  compartir_capturas_costa,
  compartir_capturas_embarcacion,
  compartir_capturas_submarinismo,
  compartir_calendario
) on public.miembros_grupo to authenticated;

-- Las policies de UPDATE de salidas_pesca y spots_usuario no tenían WITH
-- CHECK: una fila propia se podía "regalar" a otro user_id. Mismo nombre,
-- mismo comando y mismos roles (el baseline de seguridad no cambia).
drop policy if exists "cada usuario actualiza solo sus salidas" on public.salidas_pesca;
create policy "cada usuario actualiza solo sus salidas"
  on public.salidas_pesca for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "editar solo mis ubicaciones" on public.spots_usuario;
create policy "editar solo mis ubicaciones"
  on public.spots_usuario for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
