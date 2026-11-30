-- Seguridad (auditoría 2026-11-30, BAJA): tope de rayos en tiempo real por
-- usuario y día.
--
-- /rayos-cerca reserva cada consulta pagada a Xweather contra un cupo global
-- de 1.400 al mes (reservar_consulta_rayos). Una sola cuenta podía gastarlo
-- entero moviendo el mapa en bucle y dejar a todos sin rayos al momento.
-- Ahora, además, cada usuario tiene como mucho p_limite_dia consultas
-- pagadas al día (60 en functions/rayos-cerca.js; las servidas desde la
-- caché de 60 s no cuentan). Hasta aplicar esto, el endpoint sigue con la
-- reserva global de siempre.
--
-- Tabla nueva solo de servicio: RLS activada sin policies (como
-- rayos_xweather_uso); baseline-seguridad.json actualizado en la misma PR.
create table if not exists public.rayos_xweather_uso_usuario (
  user_id uuid not null references auth.users (id) on delete cascade,
  dia date not null,
  consultas integer not null default 0,
  primary key (user_id, dia)
);
alter table public.rayos_xweather_uso_usuario enable row level security;
revoke all on public.rayos_xweather_uso_usuario from anon, authenticated;

-- 'ok' (reservada), 'limite_usuario' (tope del día de esa cuenta) o
-- 'limite' (cupo global del mes). Atómica: la fila del usuario se bloquea
-- mientras se reserva, así que peticiones a la vez no se cuelan.
create or replace function public.reservar_consulta_rayos_usuario(p_user_id uuid, p_limite integer, p_limite_dia integer)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dia date := (now() at time zone 'UTC')::date;
  v_mes text := to_char(now() at time zone 'UTC', 'YYYY-MM');
  v_usuario integer;
  v_global integer;
begin
  insert into public.rayos_xweather_uso_usuario (user_id, dia, consultas) values (p_user_id, v_dia, 0)
  on conflict (user_id, dia) do nothing;

  select consultas into v_usuario from public.rayos_xweather_uso_usuario
  where user_id = p_user_id and dia = v_dia
  for update;
  if v_usuario >= p_limite_dia then
    return 'limite_usuario';
  end if;

  insert into public.rayos_xweather_uso (mes, consultas) values (v_mes, 0)
  on conflict (mes) do nothing;
  update public.rayos_xweather_uso
  set consultas = consultas + 1
  where mes = v_mes and consultas < p_limite
  returning consultas into v_global;
  if v_global is null then
    return 'limite';
  end if;

  update public.rayos_xweather_uso_usuario
  set consultas = consultas + 1
  where user_id = p_user_id and dia = v_dia;
  return 'ok';
end;
$$;
revoke all on function public.reservar_consulta_rayos_usuario(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.reservar_consulta_rayos_usuario(uuid, integer, integer) to service_role;
