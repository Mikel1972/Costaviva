-- Costaviva — las ubicaciones propias ya no se ven sin sesión
-- (2027-01-01, Mikel: «1 sí»).
--
-- La policy de lectura de public.spots_usuario («ver mis ubicaciones o las
-- públicas») no tenía rol (valía para public, anon incluido) y anon tenía
-- el SELECT de la tabla, así que cualquiera, sin cuenta y solo con la clave
-- publicable, podía leer las filas marcadas `publica`: el user_id del
-- dueño y su GPS exacto. Ninguna página ni Function las lee sin sesión
-- (index.html, diario.html y tabla.html exigen sesión; dato-spot-envio-
-- unico.js y scripts/patrones-uso usan la service role).
--
-- 1. anon pierde todos los permisos de la tabla (no escribe nada: las
--    policies de escritura ya exigían auth.uid() = user_id).
-- 2. La policy de lectura pasa a ser solo para authenticated, con el mismo
--    using: cada usuario ve las suyas y las públicas de los demás.

revoke all on public.spots_usuario from anon;

drop policy if exists "ver mis ubicaciones o las públicas" on public.spots_usuario;
create policy "ver mis ubicaciones o las públicas"
  on public.spots_usuario for select
  to authenticated
  using (auth.uid() = user_id or publica = true);
