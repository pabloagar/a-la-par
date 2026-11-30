-- A la par: tablas para grupos, rutinas compartidas y entrenar juntos.
-- Pegar completo en Supabase > SQL Editor y presionar Run. Se puede correr más de una vez.
--
-- Lo personal (tus series, tu historial) vive en el celular. Aquí sólo va lo que se comparte:
-- tu nombre y racha, los grupos, sus rutinas y el avance en vivo cuando entrenan juntos.

-- ---------- Tablas ----------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  goal_per_week int check (goal_per_week between 1 and 7),
  this_week int not null default 0,
  streak int not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  invite_code text not null unique,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

-- items: [{ "name": "Press banca", "measure": "peso", "sets": 3, "reps": 10 }]
create table if not exists public.group_routines (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  items jsonb not null default '[]'::jsonb,
  archived boolean not null default false,
  updated_by uuid references public.profiles (id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now()
);

-- Un entrenamiento del grupo. clock y clock_state se usan para el reloj compartido.
create table if not exists public.group_sessions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  name text not null,
  started_by uuid references public.profiles (id) on delete set null default auth.uid(),
  started_at timestamptz not null default now(),
  shared_clock boolean not null default false,
  clock jsonb,
  clock_state jsonb,
  updated_at timestamptz not null default now()
);

-- Cuánto lleva cada persona en cada ejercicio durante un entrenamiento del grupo.
create table if not exists public.session_progress (
  session_id uuid not null references public.group_sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  exercise text not null,
  position int not null default 0,
  done int not null default 0,
  total int not null default 0,
  last_set text,
  finished boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (session_id, user_id, exercise)
);

create index if not exists group_members_user_idx on public.group_members (user_id);
create index if not exists group_routines_group_idx on public.group_routines (group_id);
create index if not exists group_sessions_group_idx on public.group_sessions (group_id, started_at desc);

-- ---------- Ayudantes ----------

create or replace function public.is_member(gid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.group_members m
    where m.group_id = gid and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.shares_group(other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.group_members a
    join public.group_members b on a.group_id = b.group_id
    where a.user_id = (select auth.uid()) and b.user_id = other
  );
$$;

create or replace function public.new_invite_code()
returns text
language plpgsql
set search_path = ''
as $$
declare
  alphabet constant text := 'abcdefghjkmnpqrstuvwxyz23456789';
  code text;
begin
  loop
    code := '';
    for i in 1..7 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.groups g where g.invite_code = code);
  end loop;
  return code;
end;
$$;

-- Crear un grupo y quedar como miembro.
create or replace function public.create_group(group_name text)
returns public.groups
language plpgsql
security definer
set search_path = ''
as $$
declare
  created public.groups;
begin
  if (select auth.uid()) is null then
    raise exception 'Hace falta una sesión';
  end if;
  insert into public.groups (name, invite_code, created_by)
  values (trim(group_name), public.new_invite_code(), (select auth.uid()))
  returning * into created;
  insert into public.group_members (group_id, user_id) values (created.id, (select auth.uid()));
  return created;
end;
$$;

-- Ver a qué grupo invita un código, antes de unirse.
create or replace function public.peek_group(code text)
returns table (group_id uuid, group_name text, member_names text[])
language sql
stable
security definer
set search_path = ''
as $$
  select g.id, g.name,
    coalesce(array(
      select p.name from public.group_members m
      join public.profiles p on p.id = m.user_id
      where m.group_id = g.id order by m.joined_at
    ), '{}')
  from public.groups g
  where g.invite_code = lower(trim(code));
$$;

-- Unirse con el código del link.
create or replace function public.join_group(code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  gid uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Hace falta una sesión';
  end if;
  select g.id into gid from public.groups g where g.invite_code = lower(trim(code));
  if gid is null then
    raise exception 'Ese link de invitación no existe';
  end if;
  insert into public.group_members (group_id, user_id)
  values (gid, (select auth.uid()))
  on conflict do nothing;
  return gid;
end;
$$;

-- Hora del servidor en milisegundos: con ella cada celular corrige su reloj, y el
-- cronómetro compartido marca lo mismo en todos aunque sus relojes difieran.
create or replace function public.server_now()
returns double precision
language sql
volatile
set search_path = ''
as $$
  select extract(epoch from clock_timestamp()) * 1000;
$$;
grant execute on function public.server_now() to authenticated;

revoke execute on function public.create_group(text), public.peek_group(text), public.join_group(text) from public, anon;
grant execute on function public.create_group(text), public.peek_group(text), public.join_group(text) to authenticated;

-- ---------- Acceso desde la app ----------
-- Explícito, por si el proyecto se creó sin "dar acceso automático a tablas nuevas".
-- Igual sólo se ve lo que permiten las reglas de privacidad de más abajo.

grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.profiles, public.groups, public.group_members,
  public.group_routines, public.group_sessions, public.session_progress
to authenticated;
grant execute on function public.is_member(uuid), public.shares_group(uuid) to authenticated;

-- ---------- Privacidad: cada uno ve sólo lo de sus grupos ----------

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_routines enable row level security;
alter table public.group_sessions enable row level security;
alter table public.session_progress enable row level security;

drop policy if exists "perfil propio o de mi grupo" on public.profiles;
create policy "perfil propio o de mi grupo" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.shares_group(id));
drop policy if exists "crear mi perfil" on public.profiles;
create policy "crear mi perfil" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
drop policy if exists "editar mi perfil" on public.profiles;
create policy "editar mi perfil" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "ver mis grupos" on public.groups;
create policy "ver mis grupos" on public.groups for select to authenticated
  using (public.is_member(id));
drop policy if exists "renombrar mis grupos" on public.groups;
create policy "renombrar mis grupos" on public.groups for update to authenticated
  using (public.is_member(id)) with check (public.is_member(id));

drop policy if exists "ver miembros de mis grupos" on public.group_members;
create policy "ver miembros de mis grupos" on public.group_members for select to authenticated
  using (public.is_member(group_id));
drop policy if exists "salir de un grupo" on public.group_members;
create policy "salir de un grupo" on public.group_members for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "rutinas de mis grupos" on public.group_routines;
create policy "rutinas de mis grupos" on public.group_routines for all to authenticated
  using (public.is_member(group_id)) with check (public.is_member(group_id));

drop policy if exists "entrenamientos de mis grupos" on public.group_sessions;
create policy "entrenamientos de mis grupos" on public.group_sessions for all to authenticated
  using (public.is_member(group_id)) with check (public.is_member(group_id));

drop policy if exists "ver avance en mis grupos" on public.session_progress;
create policy "ver avance en mis grupos" on public.session_progress for select to authenticated
  using (exists (
    select 1 from public.group_sessions s where s.id = session_id and public.is_member(s.group_id)
  ));
drop policy if exists "anotar mi avance" on public.session_progress;
create policy "anotar mi avance" on public.session_progress for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.group_sessions s where s.id = session_id and public.is_member(s.group_id)
  ));
drop policy if exists "corregir mi avance" on public.session_progress;
create policy "corregir mi avance" on public.session_progress for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "borrar mi avance" on public.session_progress;
create policy "borrar mi avance" on public.session_progress for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------- En vivo ----------

do $$
declare
  t text;
begin
  foreach t in array array['profiles', 'group_members', 'group_routines', 'group_sessions', 'session_progress'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;
