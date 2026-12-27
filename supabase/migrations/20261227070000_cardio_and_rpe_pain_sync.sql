-- Cardio logs and programme RPE / difficulty / shoulder flags.
-- Safe to run more than once. Uses the publishable key on the site.
-- Do not put a service-role key in the repo.
-- Run after 20261128120000_community.sql.
--
-- Local programme sessions in broscience.programme.logs.v1 store:
--   difficulty  easy | good | grinder | null
--   loggedRpe   1-10 | null
--   shoulderOff true | false   ("Shoulder felt off" on pressing lifts)
-- These columns match those fields so Coach can read a full training week.

alter table public.programme_logs add column if not exists difficulty text;
alter table public.programme_logs add column if not exists logged_rpe integer;
alter table public.programme_logs add column if not exists shoulder_off boolean not null default false;

do $$
begin
    if not exists (
        select 1 from pg_constraint
        where conname = 'programme_logs_difficulty'
          and conrelid = 'public.programme_logs'::regclass
    ) then
        alter table public.programme_logs
            add constraint programme_logs_difficulty
            check (difficulty is null or difficulty in ('easy', 'good', 'grinder'));
    end if;
    if not exists (
        select 1 from pg_constraint
        where conname = 'programme_logs_logged_rpe'
          and conrelid = 'public.programme_logs'::regclass
    ) then
        alter table public.programme_logs
            add constraint programme_logs_logged_rpe
            check (logged_rpe is null or (logged_rpe >= 1 and logged_rpe <= 10));
    end if;
end $$;

create table if not exists public.cardio_logs (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.profiles (id) on delete cascade,
    session_date date not null default current_date,
    week integer,
    activity_type text not null,
    duration_min integer not null,
    distance_km numeric(6, 2),
    rpe numeric(3, 1),
    notes text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint cardio_logs_activity_type check (length(trim(activity_type)) > 0),
    constraint cardio_logs_duration_min check (duration_min > 0 and duration_min <= 1440),
    constraint cardio_logs_distance_km check (distance_km is null or (distance_km >= 0 and distance_km <= 500)),
    constraint cardio_logs_rpe check (rpe is null or (rpe >= 1 and rpe <= 10)),
    constraint cardio_logs_week check (week is null or (week >= 1 and week <= 52))
);

alter table public.cardio_logs add column if not exists week integer;
alter table public.cardio_logs add column if not exists distance_km numeric(6, 2);
alter table public.cardio_logs add column if not exists rpe numeric(3, 1);
alter table public.cardio_logs add column if not exists notes text;
alter table public.cardio_logs add column if not exists created_at timestamptz not null default now();
alter table public.cardio_logs add column if not exists updated_at timestamptz not null default now();

do $$
begin
    if not exists (
        select 1 from pg_constraint
        where conname = 'cardio_logs_activity_type'
          and conrelid = 'public.cardio_logs'::regclass
    ) then
        alter table public.cardio_logs
            add constraint cardio_logs_activity_type
            check (length(trim(activity_type)) > 0);
    end if;
    if not exists (
        select 1 from pg_constraint
        where conname = 'cardio_logs_duration_min'
          and conrelid = 'public.cardio_logs'::regclass
    ) then
        alter table public.cardio_logs
            add constraint cardio_logs_duration_min
            check (duration_min > 0 and duration_min <= 1440);
    end if;
    if not exists (
        select 1 from pg_constraint
        where conname = 'cardio_logs_distance_km'
          and conrelid = 'public.cardio_logs'::regclass
    ) then
        alter table public.cardio_logs
            add constraint cardio_logs_distance_km
            check (distance_km is null or (distance_km >= 0 and distance_km <= 500));
    end if;
    if not exists (
        select 1 from pg_constraint
        where conname = 'cardio_logs_rpe'
          and conrelid = 'public.cardio_logs'::regclass
    ) then
        alter table public.cardio_logs
            add constraint cardio_logs_rpe
            check (rpe is null or (rpe >= 1 and rpe <= 10));
    end if;
    if not exists (
        select 1 from pg_constraint
        where conname = 'cardio_logs_week'
          and conrelid = 'public.cardio_logs'::regclass
    ) then
        alter table public.cardio_logs
            add constraint cardio_logs_week
            check (week is null or (week >= 1 and week <= 52));
    end if;
end $$;

create index if not exists cardio_logs_user_date_idx
    on public.cardio_logs (user_id, session_date desc);

alter table public.cardio_logs enable row level security;

revoke all on public.cardio_logs from public, anon;
grant select, insert, update, delete on public.cardio_logs to authenticated;

drop policy if exists "cardio logs read own" on public.cardio_logs;
create policy "cardio logs read own"
    on public.cardio_logs for select
    to authenticated
    using ((select auth.uid()) = user_id);

drop policy if exists "cardio logs insert own" on public.cardio_logs;
create policy "cardio logs insert own"
    on public.cardio_logs for insert
    to authenticated
    with check ((select auth.uid()) = user_id);

drop policy if exists "cardio logs update own" on public.cardio_logs;
create policy "cardio logs update own"
    on public.cardio_logs for update
    to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

drop policy if exists "cardio logs delete own" on public.cardio_logs;
create policy "cardio logs delete own"
    on public.cardio_logs for delete
    to authenticated
    using ((select auth.uid()) = user_id);

create or replace function public.touch_cardio_log()
returns trigger
language plpgsql
set search_path = public
as $$
begin
    new.updated_at = now();
    new.activity_type = trim(new.activity_type);
    return new;
end;
$$;

drop trigger if exists cardio_logs_touch on public.cardio_logs;
create trigger cardio_logs_touch
    before insert or update on public.cardio_logs
    for each row execute function public.touch_cardio_log();

revoke all on function public.touch_cardio_log() from public, anon;
grant execute on function public.touch_cardio_log() to authenticated;
