-- Costaviva — matriz de momentos y objetivo de la salida (2026-12-04)
--
-- Mikel: «Quiero un mapa de N variables con puntos cada vez que alguien
-- pesca algo: qué, cuándo y en qué condiciones; lo que pasó los días antes,
-- lo que decía el pronóstico y lo que pasó de verdad después. Que no se
-- pesque otro pez puede ser solo porque no se fue a pescar ese pez».
--
-- 1. salidas_pesca: a qué se iba (formulario «¿Qué buscabas?» del diario).
--    especies_objetivo: ids de assets/datos/especies.json y/o 'lo_que_salga';
--    tecnicas_objetivo: las técnicas del diario (TECNICAS de diario.html);
--    cebo_objetivo: cebo o señuelo, texto corto opcional. Todo opcional: si
--    queda en blanco, la matriz lo deduce (assets/datos/objetivo-tecnica.json)
--    o lo marca como desconocido. Las policies de salidas_pesca (cada uno lo
--    suyo) ya cubren las columnas nuevas.
--
-- 2. matriz_momentos: una fila por MOMENTO (captura, picada, salida sin nada,
--    observación de terceros) con todas las variables. Datos personales de
--    pesca: SOLO BACKEND. RLS activada, sin policies y sin permisos para anon
--    ni authenticated; la rellena matriz-momentos.yml con la service_role y el
--    admin la lee con admin_matriz_momentos() (security definer, comprueba
--    es_admin(), como admin_metricas_captacion). D5-D10 de comun.
--    Retención: lo que la salida o la cuenta (FK con cascade a salidas,
--    capturas, picadas y auth.users); quien se opone a las estadísticas
--    (perfiles.consiente_uso_datos_capturas = false) no entra y el robot
--    borra sus filas en cada pasada.
--
-- Idempotente. Se aplica con aplicar-migraciones.yml (input migracion) tras
-- el sí de Mikel y la etiqueta sql-aprobado. Al aplicarla, el baseline del
-- vigía (supabase/baseline-seguridad.json) ya la lleva (misma PR).

alter table public.salidas_pesca add column if not exists especies_objetivo text[];
alter table public.salidas_pesca add column if not exists tecnicas_objetivo text[];
alter table public.salidas_pesca add column if not exists cebo_objetivo text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'salidas_pesca_objetivo_tamano') then
    alter table public.salidas_pesca add constraint salidas_pesca_objetivo_tamano check (
      (especies_objetivo is null or cardinality(especies_objetivo) <= 20)
      and (tecnicas_objetivo is null or cardinality(tecnicas_objetivo) <= 12)
      and (cebo_objetivo is null or length(cebo_objetivo) <= 80)
    );
  end if;
end;
$$;

create table if not exists public.matriz_momentos (
  id bigint generated always as identity primary key,
  clave text not null unique check (length(clave) between 3 and 120),
  tipo text not null check (tipo in ('captura', 'picada', 'nada', 'observada')),
  user_id uuid references auth.users (id) on delete cascade,
  salida_id uuid references public.salidas_pesca (id) on delete cascade,
  captura_id uuid references public.capturas (id) on delete cascade,
  picada_id uuid references public.picadas_pesca (id) on delete cascade,
  fecha date not null,
  hora_local text check (hora_local is null or hora_local ~ '^\d\d:\d\d$'),
  region text,
  modalidad text,
  spot_serie text,
  especie text,
  cantidad integer check (cantidad is null or cantidad between 0 and 10000),
  objetivo_origen text check (objetivo_origen is null or objetivo_origen in ('declarado', 'deducido', 'desconocido', 'observado')),
  datos jsonb not null default '{}'::jsonb check (jsonb_typeof(datos) = 'object'),
  completo boolean not null default false,
  version integer not null default 1,
  calculado_en timestamptz not null default now()
);
create index if not exists matriz_momentos_user_idx on public.matriz_momentos (user_id);
create index if not exists matriz_momentos_salida_idx on public.matriz_momentos (salida_id);
create index if not exists matriz_momentos_especie_idx on public.matriz_momentos (especie, fecha);

alter table public.matriz_momentos enable row level security;
-- Sin policies a propósito: solo service_role y la función de abajo.
revoke all on public.matriz_momentos from public, anon, authenticated;
comment on table public.matriz_momentos is
  'Matriz de momentos de pesca (captura, picada, salida sin nada, observación) con sus variables. Datos personales: solo service_role (matriz-momentos.yml) y admin_matriz_momentos(). CLAUDE.md, «Matriz de momentos».';

-- Lectura del admin (admin.html, «Matriz de momentos»). Sin user_id ni
-- ids: el mapa no los necesita.
create or replace function public.admin_matriz_momentos(p_limite int default 5000)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.es_admin() then
    raise exception 'No autorizado';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'clave', m.clave, 'tipo', m.tipo, 'fecha', m.fecha, 'hora_local', m.hora_local,
      'region', m.region, 'modalidad', m.modalidad, 'spot_serie', m.spot_serie,
      'especie', m.especie, 'cantidad', m.cantidad, 'objetivo_origen', m.objetivo_origen,
      'datos', m.datos, 'completo', m.completo
    ) order by m.fecha desc, m.hora_local desc)
    from (select * from public.matriz_momentos order by fecha desc, hora_local desc limit least(greatest(coalesce(p_limite, 5000), 1), 20000)) m
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.admin_matriz_momentos(int) from public, anon;
grant execute on function public.admin_matriz_momentos(int) to authenticated;
