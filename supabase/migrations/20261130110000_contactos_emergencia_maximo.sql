-- Seguridad (auditoría 2026-11-30, MEDIA): como mucho 5 contactos de
-- emergencia por usuario.
--
-- /sos-alerta manda un email a cada contacto desde sos@costaviva.org; sin
-- tope, una cuenta podía guardar cientos de direcciones y usar el SOS para
-- mandar spam. El endpoint ya solo escribe a los 5 primeros y limita a 3
-- avisos por hora; esto lo cierra también en la tabla. Los usuarios que ya
-- tengan más de 5 no pierden ninguno (solo se frena el alta del sexto).
--
-- Sin tablas ni policies nuevas (baseline-seguridad.json no cambia). La
-- función es security definer para contar todas las filas del usuario con
-- independencia de la RLS; search_path fijo y sin EXECUTE para nadie (solo
-- la usa el trigger).
create or replace function public.limitar_contactos_emergencia()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtext('contactos_emergencia:' || new.user_id::text));
  if (select count(*) from public.contactos_emergencia where user_id = new.user_id) >= 5 then
    raise exception 'maximo_contactos_emergencia: como mucho 5 contactos de emergencia'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke execute on function public.limitar_contactos_emergencia() from public, anon, authenticated;

drop trigger if exists trg_limitar_contactos_emergencia on public.contactos_emergencia;
create trigger trg_limitar_contactos_emergencia
  before insert on public.contactos_emergencia
  for each row execute function public.limitar_contactos_emergencia();
