-- Post-login intake and weekly check-ins.
-- Safe to run more than once. Uses the publishable key on the site.
-- Do not put a service-role key in the repo.
-- Run after 20261128120000_community.sql.
-- Intake stays on its own table: profiles are readable by other signed-in people.

create table if not exists public.user_intake (
    user_id uuid primary key references public.profiles (id) on delete cascade,
    height_cm numeric(5, 1),
    age integer,
    current_weight_kg numeric(5, 2),
    starting_weight_kg numeric(5, 2),
    goal_weight_kg numeric(5, 2),
    primary_goal text,
    training_days integer,
    equipment text,
    injuries text not null default '',
    target_date date,
    completed_at timestamptz,
    skipped_at timestamptz,
    updated_at timestamptz not null default now()
);

alter table public.user_intake add column if not exists height_cm numeric(5, 1);
alter table public.user_intake add column if not exists age integer;
alter table public.user_intake add column if not exists current_weight_kg numeric(5, 2);
alter table public.user_intake add column if not exists starting_weight_kg numeric(5, 2);
alter table public.user_intake add column if not exists goal_weight_kg numeric(5, 2);
alter table public.user_intake add column if not exists primary_goal text;
alter table public.user_intake add column if not exists training_days integer;
alter table public.user_intake add column if not exists equipment text;
alter table public.user_intake add column if not exists injuries text not null default '';
alter table public.user_intake add column if not exists target_date date;
alter table public.user_intake add column if not exists completed_at timestamptz;
alter table public.user_intake add column if not exists skipped_at timestamptz;
alter table public.user_intake add column if not exists updated_at timestamptz not null default now();

do $$
begin
    if not exists (
        select 1 from pg_constraint
        where conname = 'user_intake_height'
          and conrelid = 'public.user_intake'::regclass
    ) then
        alter table public.user_intake
            add constraint user_intake_height
            check (height_cm is null or (height_cm >= 120 and height_cm <= 230));
    end if;
    if not exists (
        select 1 from pg_constraint
        where conname = 'user_intake_age'
          and conrelid = 'public.user_intake'::regclass
    ) then
        alter table public.user_intake
            add constraint user_intake_age
            check (age is null or (age >= 13 and age <= 100));
    end if;
    if not exists (
        select 1 from pg_constraint
        where conname = 'user_intake_current_weight'
          and conrelid = 'public.user_intake'::regclass
    ) then
        alter table public.user_intake
            add constraint user_intake_current_weight
            check (current_weight_kg is null or (current_weight_kg >= 30 and current_weight_kg <= 300));
    end if;
    if not exists (
        select 1 from pg_constraint
        where conname = 'user_intake_starting_weight'
          and conrelid = 'public.user_intake'::regclass
    ) then
        alter table public.user_intake
            add constraint user_intake_starting_weight
            check (starting_weight_kg is null or (starting_weight_kg >= 30 and starting_weight_kg <= 300));
    end if;
    if not exists (
        select 1 from pg_constraint
        where conname = 'user_intake_goal_weight'
          and conrelid = 'public.user_intake'::regclass
    ) then
        alter table public.user_intake
            add constraint user_intake_goal_weight
            check (goal_weight_kg is null or (goal_weight_kg >= 30 and goal_weight_kg <= 300));
    end if;
    if not exists (
        select 1 from pg_constraint
        where conname = 'user_intake_goal'
          and conrelid = 'public.user_intake'::regclass
    ) then
        alter table public.user_intake
            add constraint user_intake_goal
            check (primary_goal is null or primary_goal in ('cut', 'bulk', 'recomp', 'strength', 'athletic'));
    end if;
    if not exists (
        select 1 from pg_constraint
        where conname = 'user_intake_days'
          and conrelid = 'public.user_intake'::regclass
    ) then
        alter table public.user_intake
            add constraint user_intake_days
            check (training_days is null or (training_days >= 1 and training_days <= 7));
    end if;
    if not exists (
        select 1 from pg_constraint
        where conname = 'user_intake_equipment'
          and conrelid = 'public.user_intake'::regclass
    ) then
        alter table public.user_intake
            add constraint user_intake_equipment
            check (equipment is null or equipment in ('gym', 'home', 'hotel'));
    end if;
    if not exists (
        select 1 from pg_constraint
        where conname = 'user_intake_injuries_len'
          and conrelid = 'public.user_intake'::regclass
    ) then
        alter table public.user_intake
            add constraint user_intake_injuries_len
            check (char_length(injuries) <= 200);
    end if;
end $$;

create table if not exists public.weekly_checkins (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.profiles (id) on delete cascade,
    checkin_date date not null,
    weight_kg numeric(5, 2) not null,
    waist_cm numeric(5, 1),
    adherence integer,
    energy integer,
    notes text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

alter table public.weekly_checkins add column if not exists waist_cm numeric(5, 1);
alter table public.weekly_checkins add column if not exists adherence integer;
alter table public.weekly_checkins add column if not exists energy integer;
alter table public.weekly_checkins add column if not exists notes text not null default '';
alter table public.weekly_checkins add column if not exists created_at timestamptz not null default now();
alter table public.weekly_checkins add column if not exists updated_at timestamptz not null default now();

do $$
begin
    if not exists (
        select 1 from pg_constraint
        where conname = 'weekly_checkins_weight'
          and conrelid = 'public.weekly_checkins'::regclass
    ) then
        alter table public.weekly_checkins
            add constraint weekly_checkins_weight
            check (weight_kg >= 30 and weight_kg <= 300);
    end if;
    if not exists (
        select 1 from pg_constraint
        where conname = 'weekly_checkins_waist'
          and conrelid = 'public.weekly_checkins'::regclass
    ) then
        alter table public.weekly_checkins
            add constraint weekly_checkins_waist
            check (waist_cm is null or (waist_cm >= 40 and waist_cm <= 200));
    end if;
    if not exists (
        select 1 from pg_constraint
        where conname = 'weekly_checkins_adherence'
          and conrelid = 'public.weekly_checkins'::regclass
    ) then
        alter table public.weekly_checkins
            add constraint weekly_checkins_adherence
            check (adherence is null or (adherence >= 1 and adherence <= 5));
    end if;
    if not exists (
        select 1 from pg_constraint
        where conname = 'weekly_checkins_energy'
          and conrelid = 'public.weekly_checkins'::regclass
    ) then
        alter table public.weekly_checkins
            add constraint weekly_checkins_energy
            check (energy is null or (energy >= 1 and energy <= 5));
    end if;
    if not exists (
        select 1 from pg_constraint
        where conname = 'weekly_checkins_notes_len'
          and conrelid = 'public.weekly_checkins'::regclass
    ) then
        alter table public.weekly_checkins
            add constraint weekly_checkins_notes_len
            check (char_length(notes) <= 300);
    end if;
    if not exists (
        select 1 from pg_constraint
        where conname = 'weekly_checkins_date'
          and conrelid = 'public.weekly_checkins'::regclass
    ) then
        alter table public.weekly_checkins
            add constraint weekly_checkins_date
            check (checkin_date >= date '1990-01-01');
    end if;
    if not exists (
        select 1 from pg_constraint
        where conname = 'weekly_checkins_user_date'
          and conrelid = 'public.weekly_checkins'::regclass
    ) then
        alter table public.weekly_checkins
            add constraint weekly_checkins_user_date
            unique (user_id, checkin_date);
    end if;
end $$;

create index if not exists weekly_checkins_user_idx
    on public.weekly_checkins (user_id);

create index if not exists weekly_checkins_user_date_idx
    on public.weekly_checkins (user_id, checkin_date desc);

alter table public.user_intake enable row level security;
alter table public.weekly_checkins enable row level security;

revoke all on public.user_intake from public, anon;
revoke all on public.weekly_checkins from public, anon;

grant select, insert, update, delete on public.user_intake to authenticated;
grant select, insert, update, delete on public.weekly_checkins to authenticated;

drop policy if exists "intake read own" on public.user_intake;
create policy "intake read own"
    on public.user_intake for select
    to authenticated
    using ((select auth.uid()) = user_id);

drop policy if exists "intake insert own" on public.user_intake;
create policy "intake insert own"
    on public.user_intake for insert
    to authenticated
    with check ((select auth.uid()) = user_id);

drop policy if exists "intake update own" on public.user_intake;
create policy "intake update own"
    on public.user_intake for update
    to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

drop policy if exists "intake delete own" on public.user_intake;
create policy "intake delete own"
    on public.user_intake for delete
    to authenticated
    using ((select auth.uid()) = user_id);

drop policy if exists "checkins read own" on public.weekly_checkins;
create policy "checkins read own"
    on public.weekly_checkins for select
    to authenticated
    using ((select auth.uid()) = user_id);

drop policy if exists "checkins insert own" on public.weekly_checkins;
create policy "checkins insert own"
    on public.weekly_checkins for insert
    to authenticated
    with check ((select auth.uid()) = user_id);

drop policy if exists "checkins update own" on public.weekly_checkins;
create policy "checkins update own"
    on public.weekly_checkins for update
    to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

drop policy if exists "checkins delete own" on public.weekly_checkins;
create policy "checkins delete own"
    on public.weekly_checkins for delete
    to authenticated
    using ((select auth.uid()) = user_id);

create or replace function public.touch_user_intake()
returns trigger
language plpgsql
set search_path = public
as $$
begin
    new.updated_at = now();
    new.injuries = coalesce(new.injuries, '');
    return new;
end;
$$;

drop trigger if exists user_intake_touch on public.user_intake;
create trigger user_intake_touch
    before insert or update on public.user_intake
    for each row execute function public.touch_user_intake();

revoke all on function public.touch_user_intake() from public, anon;
grant execute on function public.touch_user_intake() to authenticated;

create or replace function public.touch_weekly_checkin()
returns trigger
language plpgsql
set search_path = public
as $$
begin
    if new.checkin_date > (current_date + 1) then
        raise exception 'The check-in date cannot be in the future.';
    end if;
    new.updated_at = now();
    new.notes = coalesce(new.notes, '');
    return new;
end;
$$;

drop trigger if exists weekly_checkins_touch on public.weekly_checkins;
create trigger weekly_checkins_touch
    before insert or update on public.weekly_checkins
    for each row execute function public.touch_weekly_checkin();

revoke all on function public.touch_weekly_checkin() from public, anon;
grant execute on function public.touch_weekly_checkin() to authenticated;
