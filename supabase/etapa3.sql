-- Etapa 3 (reloj compartido): pegar en Supabase > SQL Editor y presionar Run.
-- Ya está incluido en esquema.sql; este archivo es sólo para quien ya corrió el esquema antes.

create or replace function public.server_now()
returns double precision
language sql
volatile
set search_path = ''
as $$
  select extract(epoch from clock_timestamp()) * 1000;
$$;
grant execute on function public.server_now() to authenticated;
