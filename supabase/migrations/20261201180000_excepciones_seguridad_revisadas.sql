-- Excepciones de seguridad revisadas (2026-12-01). Solo comentarios: no
-- cambia permisos ni datos. La consulta de comun
-- (consultas/supabase-seguridad.sql, D10 y D20) no marca un objeto cuyo
-- comentario contiene 'anon-ok'; aquí se dejan anotadas las que son
-- intencionadas, con el motivo.

comment on function public.contar_visita_publica(text, text, text) is
  'anon-ok: contador de visitas anónimo (functions/_lib/visitas.js). Solo suma 1 a un agregado por página/fuente/campaña; sin IP, navegador ni datos de persona.';

-- perfiles: el usuario solo puede cambiar estas columnas de su propia fila
-- (revoke update de la tabla + grant update por columna; la RLS limita a la
-- fila de auth.uid()).
comment on column public.perfiles.nombre is 'anon-ok: el usuario edita su nombre (grant update por columna, RLS a su fila).';
comment on column public.perfiles.base_lat is 'anon-ok: el usuario fija su base (grant update por columna, RLS a su fila).';
comment on column public.perfiles.base_lon is 'anon-ok: el usuario fija su base (grant update por columna, RLS a su fila).';
comment on column public.perfiles.base_nombre is 'anon-ok: el usuario fija su base (grant update por columna, RLS a su fila).';
comment on column public.perfiles.base_origen is 'anon-ok: el usuario fija su base (grant update por columna, RLS a su fila).';
comment on column public.perfiles.base_fijada_en is 'anon-ok: el usuario fija su base (grant update por columna, RLS a su fila).';

-- miembros_grupo: cada miembro decide qué comparte en el grupo.
comment on column public.miembros_grupo.compartir_calendario is 'anon-ok: el miembro decide qué comparte (grant update por columna, RLS a su fila).';
comment on column public.miembros_grupo.compartir_capturas is 'anon-ok: el miembro decide qué comparte (grant update por columna, RLS a su fila).';
comment on column public.miembros_grupo.compartir_capturas_costa is 'anon-ok: el miembro decide qué comparte (grant update por columna, RLS a su fila).';
comment on column public.miembros_grupo.compartir_capturas_embarcacion is 'anon-ok: el miembro decide qué comparte (grant update por columna, RLS a su fila).';
comment on column public.miembros_grupo.compartir_capturas_submarinismo is 'anon-ok: el miembro decide qué comparte (grant update por columna, RLS a su fila).';
comment on column public.miembros_grupo.compartir_ubicaciones is 'anon-ok: el miembro decide qué comparte (grant update por columna, RLS a su fila).';
