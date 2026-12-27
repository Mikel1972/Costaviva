-- Escamas por especie aportada (2026-12-27, Mikel: «le he dado ok … asegúrate
-- de que sus escamas aparecen, y que aparezcan en el ranking»).
-- Una petición de «¿Falta tu especie?» (public.sugerencias, texto
-- «🐟 Especie nueva: …») que Mikel marca como «hecha» en admin suma
-- 20 escamas a quien la envió, si participa en Escamas. El cálculo y el
-- ranking siguen en assets/js/escamas-logica.js (motivo especie_aportada).

-- 1. El motivo nuevo en los movimientos.
alter table public.escamas_movimientos drop constraint escamas_movimientos_motivo_check;
alter table public.escamas_movimientos add constraint escamas_movimientos_motivo_check
  check (motivo = any (array['captura', 'verificada', 'primera_especie_zona', 'respuesta_util', 'buena', 'invitado', 'denuncia', 'especie_aportada']));

-- 2. escamas_datos() devuelve también las especies aportadas y validadas.
create or replace function public.escamas_datos()
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public', 'extensions'
as $function$
  with part as (
    select p.*, u.email::text as email, u.email_confirmed_at, u.raw_user_meta_data ->> 'idioma' as idioma, nullif(btrim(pf.nombre), '') as apodo
    from public.escamas_participantes p
    join auth.users u on u.id = p.user_id
    left join public.perfiles pf on pf.id = p.user_id
  ), pubs as (
    select c.id, c.user_id, c.tipo, c.especie_id, c.zona, c.estado, c.creado_en, c.moderado_en
    from public.comunidad_publicaciones c
    where c.tipo in ('captura', 'respuesta') and c.user_id in (select user_id from part)
  )
  select jsonb_build_object(
    'participantes', coalesce((select jsonb_agg(jsonb_build_object(
        'user_id', user_id, 'aceptado_en', aceptado_en, 'mayor_18', mayor_18, 'pais', pais,
        'email_confirmado', email_confirmed_at is not null, 'email', email,
        'idioma', case when idioma in ('en', 'pt') then idioma else 'es' end, 'apodo', apodo)) from part), '[]'::jsonb),
    'publicaciones', coalesce((select jsonb_agg(to_jsonb(pubs)) from pubs), '[]'::jsonb),
    'verificaciones', coalesce((select jsonb_agg(jsonb_build_object('publicacion_id', v.publicacion_id, 'verificada', v.verificada, 'repetida_de', v.repetida_de))
                                from public.escamas_verificacion v where v.publicacion_id in (select id from pubs)), '[]'::jsonb),
    'buenas', coalesce((select jsonb_agg(jsonb_build_object('publicacion_id', b.publicacion_id, 'user_id', b.user_id, 'creado_en', b.creado_en))
                        from public.escamas_buenas b where b.publicacion_id in (select id from pubs)), '[]'::jsonb),
    'utiles', coalesce((select jsonb_agg(jsonb_build_object('publicacion_id', u.publicacion_id, 'user_id', u.user_id, 'creado_en', u.creado_en))
                        from public.escamas_utiles u where u.publicacion_id in (select id from pubs)), '[]'::jsonb),
    'denuncias', coalesce((select jsonb_agg(jsonb_build_object('publicacion_id', d.publicacion_id, 'creado_en', d.creado_en))
                           from public.comunidad_denuncias d where d.publicacion_id in (select id from pubs)), '[]'::jsonb),
    'referidos', coalesce((select jsonb_agg(jsonb_build_object('referidor_id', r.referidor_id, 'referido_id', r.referido_id,
                                                               'confirmado_en', u.email_confirmed_at, 'estado', r.estado))
                           from public.referidos r join auth.users u on u.id = r.referido_id
                           where r.referidor_id in (select user_id from part)), '[]'::jsonb),
    'aportaciones', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'user_id', s.user_id, 'creado_en', s.creado_en))
                              from public.sugerencias s
                              where s.estado = 'hecha' and s.texto like '🐟 Especie nueva:%'
                                and s.user_id in (select user_id from part)), '[]'::jsonb),
    'movimientos', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'user_id', m.user_id, 'motivo', m.motivo, 'puntos', m.puntos,
                                                                 'referencia', m.referencia, 'mes', m.mes, 'consolidado_en', m.consolidado_en))
                             from public.escamas_movimientos m), '[]'::jsonb),
    'premios', coalesce((select jsonb_agg(jsonb_build_object('id', pr.id, 'user_id', pr.user_id, 'tipo', pr.tipo, 'clave', pr.clave,
                                                             'meses', pr.meses, 'estado', pr.estado, 'token', pr.token,
                                                             'aviso_admin_en', pr.aviso_admin_en, 'aviso_usuario_en', pr.aviso_usuario_en))
                         from public.escamas_premios pr), '[]'::jsonb),
    'records', coalesce((select jsonb_agg(jsonb_build_object('publicacion_id', r.publicacion_id, 'user_id', r.user_id, 'especie_id', r.especie_id,
                                                             'pais', r.pais, 'largo_cm', r.largo_cm, 'peso_kg', r.peso_kg, 'por', r.por,
                                                             'ok', r.ok, 'creado_en', c.creado_en))
                         from public.escamas_records r join public.comunidad_publicaciones c on c.id = r.publicacion_id and c.estado = 'aprobada'), '[]'::jsonb)
  );
$function$;

-- Comprobación (sale en el log de «probar»): cuántas aportaciones validadas devuelve.
select jsonb_array_length(public.escamas_datos() -> 'aportaciones') as aportaciones_validadas;
