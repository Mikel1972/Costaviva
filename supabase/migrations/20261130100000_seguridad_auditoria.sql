-- Auditoría de seguridad del 2026-11-30: las 6 migraciones en un único fichero
-- (aplicar-migraciones.yml aplica una sola pendiente cada vez). Mismo SQL y
-- mismo orden que los ficheros originales, cuyas cabeceras se conservan.

-- ======================================================================
-- Parte: 20261130100000_miembros_grupo_update_columnas
-- ======================================================================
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

-- ======================================================================
-- Parte: 20261130110000_contactos_emergencia_maximo
-- ======================================================================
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

-- ======================================================================
-- Parte: 20261130120000_regalo_black_friday_unico
-- ======================================================================
-- Seguridad (auditoría 2026-11-30, BAJA): un solo regalo de Black Friday
-- por comprador también con dos peticiones a la vez.
--
-- functions/regalo-black-friday.js comprueba "ya regaló" leyendo y luego
-- inserta: dos POST simultáneos podían crear dos invitaciones de 12 meses
-- al 100 %. El índice único parcial lo impide en la base; el endpoint
-- responde 409 "ya_regalado" si choca con él.
--
-- La marca es invitaciones.nota = 'black-friday-2026' (MARCA_BF de
-- functions/_lib/black-friday.js) y el comprador, invitaciones.creada_por.
-- Si en producción ya hubiera dos filas del mismo comprador, el índice no
-- se puede crear: comprobarlo antes con
--   select creada_por, count(*) from public.invitaciones
--    where nota = 'black-friday-2026' group by 1 having count(*) > 1;
-- Sin tablas ni policies nuevas (baseline-seguridad.json no cambia).
create unique index if not exists invitaciones_un_regalo_bf_por_creador
  on public.invitaciones (creada_por)
  where nota = 'black-friday-2026';

-- ======================================================================
-- Parte: 20261130130000_rayos_tope_usuario
-- ======================================================================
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

-- ======================================================================
-- Parte: 20261130140000_invitaciones_grupo_rpc
-- ======================================================================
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

-- ======================================================================
-- Parte: 20261130150000_permisos_funciones
-- ======================================================================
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
