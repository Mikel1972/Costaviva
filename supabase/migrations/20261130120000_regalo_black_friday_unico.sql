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
