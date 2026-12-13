-- Personal programmes and the shared library.
-- Safe to run more than once. Uses the publishable key on the site.
-- Do not put a service-role key in the repo.
-- The built-in "Tewie's program" import is supabase/seed/tewie-program.sql.

create table if not exists public.programmes (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null references public.profiles (id) on delete cascade,
    name text not null,
    description text not null default '',
    shared boolean not null default false,
    is_active boolean not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint programmes_name_len check (char_length(btrim(name)) between 1 and 80),
    constraint programmes_description_len check (char_length(description) <= 500)
);

create index if not exists programmes_owner_idx
    on public.programmes (owner_id);

create index if not exists programmes_shared_idx
    on public.programmes (shared, name)
    where shared;

create unique index if not exists programmes_one_active_idx
    on public.programmes (owner_id)
    where is_active;

create table if not exists public.programme_days (
    id uuid primary key default gen_random_uuid(),
    programme_id uuid not null references public.programmes (id) on delete cascade,
    owner_id uuid not null references public.profiles (id) on delete cascade,
    name text not null,
    position integer not null default 0,
    constraint programme_days_name_len check (char_length(btrim(name)) between 1 and 60),
    constraint programme_days_position check (position >= 0 and position < 100)
);

create index if not exists programme_days_programme_idx
    on public.programme_days (programme_id, position);

create table if not exists public.programme_exercises (
    id uuid primary key default gen_random_uuid(),
    day_id uuid not null references public.programme_days (id) on delete cascade,
    programme_id uuid not null references public.programmes (id) on delete cascade,
    owner_id uuid not null references public.profiles (id) on delete cascade,
    name text not null,
    sets integer not null default 3,
    reps text not null default '',
    notes text not null default '',
    position integer not null default 0,
    constraint programme_exercises_name_len check (char_length(btrim(name)) between 1 and 80),
    constraint programme_exercises_sets check (sets between 1 and 20),
    constraint programme_exercises_reps_len check (char_length(reps) <= 40),
    constraint programme_exercises_notes_len check (char_length(notes) <= 300),
    constraint programme_exercises_position check (position >= 0 and position < 200)
);

create index if not exists programme_exercises_day_idx
    on public.programme_exercises (day_id, position);

alter table public.programmes enable row level security;
alter table public.programme_days enable row level security;
alter table public.programme_exercises enable row level security;

grant select on public.programmes to anon, authenticated;
grant insert, update, delete on public.programmes to authenticated;

grant select on public.programme_days to anon, authenticated;
grant insert, update, delete on public.programme_days to authenticated;

grant select on public.programme_exercises to anon, authenticated;
grant insert, update, delete on public.programme_exercises to authenticated;

grant select (username, display_name) on public.profiles to anon;

drop policy if exists "profiles shared author" on public.profiles;
create policy "profiles shared author"
    on public.profiles for select
    to anon
    using (
        exists (
            select 1 from public.programmes as programme
            where programme.owner_id = profiles.id
              and programme.shared
        )
    );

drop policy if exists "programmes read" on public.programmes;
create policy "programmes read"
    on public.programmes for select
    to anon, authenticated
    using (shared or owner_id = (select auth.uid()));

drop policy if exists "programmes insert own" on public.programmes;
create policy "programmes insert own"
    on public.programmes for insert
    to authenticated
    with check (owner_id = (select auth.uid()));

drop policy if exists "programmes update own" on public.programmes;
create policy "programmes update own"
    on public.programmes for update
    to authenticated
    using (owner_id = (select auth.uid()))
    with check (owner_id = (select auth.uid()));

drop policy if exists "programmes delete own" on public.programmes;
create policy "programmes delete own"
    on public.programmes for delete
    to authenticated
    using (owner_id = (select auth.uid()));

drop policy if exists "programme days read" on public.programme_days;
create policy "programme days read"
    on public.programme_days for select
    to anon, authenticated
    using (
        exists (
            select 1 from public.programmes as programme
            where programme.id = programme_days.programme_id
              and (programme.shared or programme.owner_id = (select auth.uid()))
        )
    );

drop policy if exists "programme days write" on public.programme_days;
create policy "programme days write"
    on public.programme_days for all
    to authenticated
    using (owner_id = (select auth.uid()))
    with check (
        owner_id = (select auth.uid())
        and exists (
            select 1 from public.programmes as programme
            where programme.id = programme_id
              and programme.owner_id = (select auth.uid())
        )
    );

drop policy if exists "programme exercises read" on public.programme_exercises;
create policy "programme exercises read"
    on public.programme_exercises for select
    to anon, authenticated
    using (
        exists (
            select 1 from public.programmes as programme
            where programme.id = programme_exercises.programme_id
              and (programme.shared or programme.owner_id = (select auth.uid()))
        )
    );

drop policy if exists "programme exercises write" on public.programme_exercises;
create policy "programme exercises write"
    on public.programme_exercises for all
    to authenticated
    using (owner_id = (select auth.uid()))
    with check (
        owner_id = (select auth.uid())
        and exists (
            select 1 from public.programmes as programme
            where programme.id = programme_id
              and programme.owner_id = (select auth.uid())
        )
    );

create or replace function public.programmes_one_active()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
    if new.is_active then
        update public.programmes
            set is_active = false
            where owner_id = new.owner_id
              and id <> new.id
              and is_active;
    end if;
    return new;
end;
$$;

drop trigger if exists programmes_one_active on public.programmes;
create trigger programmes_one_active
    before insert or update of is_active on public.programmes
    for each row execute function public.programmes_one_active();

revoke all on function public.programmes_one_active() from public, anon;
grant execute on function public.programmes_one_active() to authenticated;

drop trigger if exists programmes_touch on public.programmes;
create trigger programmes_touch
    before update on public.programmes
    for each row execute function public.touch_programme_log();
