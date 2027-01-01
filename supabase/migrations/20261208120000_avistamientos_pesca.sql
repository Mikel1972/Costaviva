-- Costa Viva — avistamientos del diario (2026-12-08, Mikel: «1, 2 y 3»; idea de
-- la presentación de previsión de medusas con observaciones de la gente en
-- las Ocean Sessions de Copernicus Marine).
--
-- Durante una salida, el pescador apunta lo que ve en el agua con un toque,
-- como «+1 picada»: medusas, pájaros comiendo (señal de pasto), banco de
-- peces o peces saltando, delfines u otro. Cada avistamiento guarda la hora,
-- el punto (en barco, GPS; si no, el de la salida) y las condiciones de ese
-- momento, para que la matriz cruce lo que se ve con lo que se pesca.
--
-- Dato privado de cada usuario, igual que picadas_pesca: solo lo ve y lo toca
-- su dueño (authenticated, auth.uid() = user_id), y solo en sus propias
-- salidas. anon no tiene nada. Se borra con la salida y con la cuenta. Sin
-- texto libre (nada de nombres ni datos personales en la matriz).

create table if not exists public.avistamientos_pesca (
  id uuid primary key default gen_random_uuid(),
  salida_id uuid not null references public.salidas_pesca (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tipo text not null check (tipo in ('medusas', 'pajaros', 'banco_peces', 'delfines', 'otro')),
  hora time not null,
  lat double precision,
  lon double precision,
  condiciones jsonb check (condiciones is null or jsonb_typeof(condiciones) = 'object'),
  creado_en timestamptz not null default now(),
  constraint avistamientos_pesca_punto_valido check (
    (lat is null and lon is null)
    or (lat between -90 and 90 and lon between -180 and 180)
  )
);
create index if not exists avistamientos_pesca_salida_idx on public.avistamientos_pesca (salida_id);
create index if not exists avistamientos_pesca_user_idx on public.avistamientos_pesca (user_id);

alter table public.avistamientos_pesca enable row level security;
revoke all on public.avistamientos_pesca from anon, authenticated;
grant select, insert, update, delete on public.avistamientos_pesca to authenticated;

drop policy if exists "cada usuario ve solo sus avistamientos" on public.avistamientos_pesca;
create policy "cada usuario ve solo sus avistamientos"
  on public.avistamientos_pesca for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "cada usuario inserta solo sus avistamientos" on public.avistamientos_pesca;
create policy "cada usuario inserta solo sus avistamientos"
  on public.avistamientos_pesca for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.salidas_pesca s where s.id = salida_id and s.user_id = auth.uid())
  );

drop policy if exists "cada usuario actualiza solo sus avistamientos" on public.avistamientos_pesca;
create policy "cada usuario actualiza solo sus avistamientos"
  on public.avistamientos_pesca for update to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.salidas_pesca s where s.id = salida_id and s.user_id = auth.uid())
  );

drop policy if exists "cada usuario borra solo sus avistamientos" on public.avistamientos_pesca;
create policy "cada usuario borra solo sus avistamientos"
  on public.avistamientos_pesca for delete to authenticated
  using (auth.uid() = user_id);

comment on table public.avistamientos_pesca is 'Lo que se ve en el agua durante una salida (medusas, pájaros comiendo, banco de peces, delfines, otro) con su hora, punto y condiciones. Privado de cada usuario. 2026-12-08.';

-- Comprobación (sale en el log de «probar»).
select tablename, policyname, cmd, roles from pg_policies
where schemaname = 'public' and tablename = 'avistamientos_pesca' order by cmd;
