-- Peces devueltos al mar en el diario (2026-12-13, Mikel: «¿Y si ha habido
-- picadas pero de cabrillas que hemos devuelto al mar?» y «Que no sea
-- obligatorio marcar. Habremos pescado unas 25 cabrillas, en todas partes.»).
--
-- Una fila de capturas puede ser ahora un RECUENTO de peces devueltos al mar:
--   devuelta = true, cantidad = 25, especie = 'Cabrilla', sin talla, peso ni
--   foto; hora, lat y lon opcionales (null = «en toda la salida»).
-- Las capturas de siempre quedan igual: devuelta = false, cantidad = 1.
--
-- RLS: sin cambios. Las cuatro policies de public.capturas son por fila
-- (auth.uid() = user_id: ver, insertar, actualizar y borrar solo lo suyo) y
-- cubren cualquier columna nueva; no hay grants por columna.
--
-- La estadística anónima por spot, especie y mes
-- (registrar_estadistica_captura_anonima, 20260915140000) sumaba 1 por fila:
-- ahora suma la cantidad (25 cabrillas devueltas son 25, no 1). Mismo cuerpo
-- que el original; CREATE OR REPLACE conserva dueño y permisos (el revoke de
-- 20261007160000 sigue valiendo).

alter table public.capturas
  add column if not exists devuelta boolean not null default false,
  add column if not exists cantidad integer not null default 1;

alter table public.capturas
  drop constraint if exists capturas_cantidad_valida,
  add constraint capturas_cantidad_valida check (cantidad between 1 and 999);

comment on column public.capturas.devuelta is 'true: peces devueltos al mar apuntados en el diario (recuento, sin talla/peso/foto obligatorios)';
comment on column public.capturas.cantidad is 'Número de peces de la fila (1 en una captura normal; p. ej. 25 cabrillas devueltas). Entre 1 y 999';

create or replace function public.registrar_estadistica_captura_anonima()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
v_consiente boolean;
v_spot_slug text;
v_mes int;
v_n int;
begin
if new.especie is null or trim(new.especie) = '' then
return new;
end if;
select consiente_uso_datos_capturas into v_consiente from public.perfiles where id = new.user_id;
if not coalesce(v_consiente, false) then
return new;
end if;
select spot_slug, extract(month from fecha)::int into v_spot_slug, v_mes from public.salidas_pesca where id = new.salida_id;
if v_spot_slug is null then
return new;
end if;
v_n := greatest(coalesce(new.cantidad, 1), 1);
insert into public.estadisticas_capturas_anonimas (spot_slug, especie, mes, total)
values (v_spot_slug, new.especie, v_mes, v_n)
on conflict (spot_slug, especie, mes) do update set total = estadisticas_capturas_anonimas.total + v_n;
return new;
end;
$$;

-- Comprobación (sale en el modo probar).
do $$
begin
  raise notice 'capturas.devuelta: %', (select data_type from information_schema.columns where table_schema = 'public' and table_name = 'capturas' and column_name = 'devuelta');
  raise notice 'capturas.cantidad: %', (select data_type from information_schema.columns where table_schema = 'public' and table_name = 'capturas' and column_name = 'cantidad');
  raise notice 'filas de capturas (todas quedan devuelta=false, cantidad=1): %', (select count(*) from public.capturas);
end $$;
