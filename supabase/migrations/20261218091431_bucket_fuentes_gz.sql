-- Costa Viva — el bucket "fuentes-gratuitas" acepta también .gz (2026-12-18)
-- MOTIVO: desde #919 los robots suben copias comprimidas (<ruta>.gz,
-- application/gzip) y Storage las rechazaba con 415 «mime type
-- application/gzip is not supported»: no se subía ni el mar (España y NZ)
-- ni la previsión precalculada. Aplicada el 2026-12-18 con el sí de Mikel.
update storage.buckets
   set allowed_mime_types = array['application/json', 'image/png', 'application/gzip']
 where id = 'fuentes-gratuitas';
