-- Config del esquema de juguete.
insert into rls_prueba.raiz values ('public.organizaciones', 'cada usuario de prueba tiene su organización');
insert into rls_prueba.compartida values
  ('public.spots', 'select', 'otro', 'los spots marcados como públicos los ve todo el mundo'),
  ('public.spots', 'select', 'anon', 'los spots marcados como públicos los ve todo el mundo');
-- C entra en la organización de A; desactivarlo es poner activo = false.
insert into rls_prueba.paso values
  ('despues_sembrar', $$insert into public.miembros (org_id, user_id)
     select org_id, '{uid_c}' from public.miembros where user_id = '{uid_a}'$$),
  ('desactivar_c', $$update public.miembros set activo = false where user_id = '{uid_c}'$$);
-- En el juguete solo lo de la organización exige estar activo.
insert into rls_prueba.compartida values
  ('*', '*', 'desactivado', 'juguete: las tablas personales no miran si el usuario está activo');
insert into rls_prueba.estricta values
  ('public.organizaciones', 'exige miembro activo'), ('public.miembros', 'exige miembro activo'),
  ('public.documentos', 'exige miembro activo'), ('public.facturas', 'exige miembro activo');
insert into rls_prueba.sin_lectura values ('public.solicitudes', 'solo las ve el administrador');
insert into rls_prueba.publica values
  ('public.catalogo', 'catálogo público'),
  ('public.tarifas', 'tarifas públicas');
