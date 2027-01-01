-- Errores del navegador de las últimas 6 horas (solo lectura, sin datos personales).
select tipo, left(mensaje, 160) as mensaje, fichero, linea, pagina, navegador, veces,
       to_char(ultima at time zone 'Europe/Madrid', 'HH24:MI') as ultima
from public.errores_navegador
where ultima > now() - interval '6 hours'
order by ultima desc
limit 40;
