-- Costaviva — Cuatro pasos más del alta en el contador de visitas (2026-12-10).
--
-- Qué hace, en llano: en un mes ~190 visitas de Google y redes llegaron al
-- alta y ninguna mandó el email. Para ver en qué punto exacto se van, el
-- contador propio (visitas_publicas) acepta cuatro «páginas» más que son
-- pasos del alta: paso_alta_vista (se ve el formulario), paso_alta_error
-- (falla el envío del email), paso_alta_google (pulsa «Continuar con Google»
-- en el alta) y paso_alta_enlace (vuelve del enlace del email con la cuenta
-- recién creada). Misma tabla, mismas fuentes, mismo tope y mismos permisos
-- que 20261126230000_visitas_pasos.sql: solo cambia la lista cerrada de
-- páginas. Sin datos personales: un recuento por día, paso, fuente y campaña.
-- Lo llama functions/_lib/visitas.js (PASOS); hasta aplicar esto, la función
-- ignora esos cuatro pasos sin error.

alter table public.visitas_publicas drop constraint if exists visitas_publicas_pagina_check;
alter table public.visitas_publicas add constraint visitas_publicas_pagina_check
  check (pagina in ('empieza', 'mareas', 'spots', 'especies', 'login', 'en_spots', 'en_tides', 'en_species',
                    'paso_cta', 'paso_alta', 'paso_alta_ok',
                    'paso_alta_vista', 'paso_alta_error', 'paso_alta_google', 'paso_alta_enlace'));

create or replace function public.contar_visita_publica(p_pagina text, p_fuente text, p_campana text default null)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_fuente text := lower(coalesce(p_fuente, ''));
  v_campana text := lower(coalesce(p_campana, ''));
begin
  if p_pagina is null or p_pagina not in ('empieza', 'mareas', 'spots', 'especies', 'login', 'en_spots', 'en_tides', 'en_species',
                                          'paso_cta', 'paso_alta', 'paso_alta_ok',
                                          'paso_alta_vista', 'paso_alta_error', 'paso_alta_google', 'paso_alta_enlace') then
    return;
  end if;
  if v_fuente not in ('instagram', 'facebook', 'google', 'bing', 'duckduckgo', 'ecosia', 'yahoo',
      'whatsapp', 'telegram', 'x', 'email', 'referido', 'invitacion', 'directo', 'otro') then
    v_fuente := 'otro';
  end if;
  if v_campana !~ '^[a-z0-9][a-z0-9_-]{0,59}$' then v_campana := ''; end if;

  insert into public.visitas_publicas as v (dia, pagina, fuente, campana, visitas)
  values ((now() at time zone 'Europe/Madrid')::date, p_pagina, v_fuente, v_campana, 1)
  on conflict (dia, pagina, fuente, campana)
  do update set visitas = least(v.visitas + 1, 1000000);
end;
$$;
revoke all on function public.contar_visita_publica(text, text, text) from public, anon, authenticated;
-- anon-ok: la llama el servidor con la clave anon; solo suma 1 a un
-- recuento agregado con valores de listas cerradas, no lee ni devuelve nada.
grant execute on function public.contar_visita_publica(text, text, text) to anon, authenticated, service_role;
comment on function public.contar_visita_publica(text, text, text) is
  'anon-ok: contador de visitas anónimo (functions/_lib/visitas.js). Solo suma 1 a un agregado por página/fuente/campaña; sin IP, navegador ni datos de persona.';
