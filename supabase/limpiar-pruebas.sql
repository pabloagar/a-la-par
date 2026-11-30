-- Borra TODOS los usuarios y, con ellos, sus perfiles, grupos, rutinas del grupo y avances.
-- Úsalo sólo antes de empezar a usar la app de verdad, para quitar los datos de prueba.
-- No toca lo guardado en los celulares (historial personal).
delete from auth.users;
