-- Hall of Fame for bench, squat, and deadlift.
-- Safe to run more than once. Uses the publishable key on the site.
-- Do not put a service-role key in the repo.
-- Run after 20261128120000_community.sql and 20261213160000_programmes.sql.

-- Bro / brodette lives on the profile so the boards can filter.
-- It is optional. People with no division still show under All.
alter table public.profiles
    add column if not exists division text;

do $$
begin
    if not exists (
        select 1 from pg_constraint
        where conname = 'profiles_division'
          and conrelid = 'public.profiles'::regclass
    ) then
        alter table public.profiles
            add constraint profiles_division
            check (division is null or division in ('bro', 'brodette'));
    end if;
end $$;

grant update (division) on public.profiles to authenticated;

-- Reports already cover messages and memes. Lift entries use the same table.
alter table public.reports drop constraint if exists reports_target_type;
alter table public.reports
    add constraint reports_target_type
    check (target_type in ('message', 'meme', 'lift_entry'));

create table if not exists public.lift_entries (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.profiles (id) on delete cascade,
    lift text not null,
    weight_kg numeric(6, 2) not null,
    bodyweight_kg numeric(5, 2) not null,
    lifted_on date not null,
    video_url text not null,
    note text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint lift_entries_lift check (lift in ('bench', 'squat', 'deadlift')),
    constraint lift_entries_weight check (weight_kg >= 1 and weight_kg <= 600),
    constraint lift_entries_bodyweight check (bodyweight_kg >= 30 and bodyweight_kg <= 300),
    constraint lift_entries_date check (lifted_on >= date '1990-01-01'),
    constraint lift_entries_video_len check (char_length(video_url) between 12 and 500),
    constraint lift_entries_video_https check (video_url ~ '^https://[^[:space:]]+$'),
    constraint lift_entries_note_len check (char_length(note) <= 200)
);

create index if not exists lift_entries_user_idx
    on public.lift_entries (user_id);

create index if not exists lift_entries_lift_weight_idx
    on public.lift_entries (lift, weight_kg desc);

create index if not exists lift_entries_created_idx
    on public.lift_entries (created_at desc);

alter table public.lift_entries enable row level security;

grant select on public.lift_entries to anon, authenticated;
grant insert, update, delete on public.lift_entries to authenticated;

drop policy if exists "lifts read" on public.lift_entries;
create policy "lifts read"
    on public.lift_entries for select
    to anon, authenticated
    using (true);

drop policy if exists "lifts insert own" on public.lift_entries;
create policy "lifts insert own"
    on public.lift_entries for insert
    to authenticated
    with check (user_id = (select auth.uid()));

drop policy if exists "lifts update own" on public.lift_entries;
create policy "lifts update own"
    on public.lift_entries for update
    to authenticated
    using (user_id = (select auth.uid()))
    with check (user_id = (select auth.uid()));

drop policy if exists "lifts delete own" on public.lift_entries;
create policy "lifts delete own"
    on public.lift_entries for delete
    to authenticated
    using (user_id = (select auth.uid()));

create or replace function public.touch_lift_entry()
returns trigger
language plpgsql
set search_path = public
as $$
begin
    if new.lifted_on > (current_date + 1) then
        raise exception 'The lift date cannot be in the future.';
    end if;
    new.updated_at = now();
    new.note = coalesce(new.note, '');
    new.video_url = btrim(new.video_url);
    return new;
end;
$$;

drop trigger if exists lift_entries_touch on public.lift_entries;
create trigger lift_entries_touch
    before insert or update on public.lift_entries
    for each row execute function public.touch_lift_entry();

revoke all on function public.touch_lift_entry() from public, anon;
grant execute on function public.touch_lift_entry() to authenticated;

create or replace function public.limit_lift_rate()
returns trigger
language plpgsql
set search_path = public
as $$
begin
    if (
        select count(*) from public.lift_entries
        where user_id = new.user_id
          and created_at > now() - interval '1 hour'
    ) >= 12 then
        raise exception 'That is enough lifts for one hour.';
    end if;
    return new;
end;
$$;

drop trigger if exists lift_entries_rate_limit on public.lift_entries;
create trigger lift_entries_rate_limit
    before insert on public.lift_entries
    for each row execute function public.limit_lift_rate();

revoke all on function public.limit_lift_rate() from public, anon;
grant execute on function public.limit_lift_rate() to authenticated;

-- Public board rows. security_invoker is off on purpose: anon cannot read
-- profiles in general, and this view returns only username, display_name,
-- and division. No emails, no real-name fields.
create or replace view public.hall_of_fame_entries
with (security_invoker = false, security_barrier = true)
as
select
    e.id,
    e.user_id,
    p.username,
    p.display_name,
    p.division,
    e.lift,
    e.weight_kg,
    e.bodyweight_kg,
    e.lifted_on,
    e.video_url,
    e.note,
    e.created_at,
    e.updated_at
from public.lift_entries as e
join public.profiles as p on p.id = e.user_id
where e.video_url is not null
  and char_length(btrim(e.video_url)) > 0;

revoke all on public.hall_of_fame_entries from public, anon, authenticated;
grant select on public.hall_of_fame_entries to anon, authenticated;

-- Leaderboards. Bodyweight for power-to-weight is the bodyweight on the
-- user's most recent qualifying entry (latest lifted_on, then created_at).
-- Overall and P2W rank people who have all three lifts. Partial totals
-- (missing a lift) are returned on board = 'partial'.
create or replace function public.hall_of_fame_leaderboards(division_filter text default null)
returns table (
    board text,
    rank integer,
    user_id uuid,
    username text,
    display_name text,
    division text,
    total_kg numeric,
    bodyweight_kg numeric,
    ratio numeric,
    bench_kg numeric,
    squat_kg numeric,
    deadlift_kg numeric,
    bench_id uuid,
    squat_id uuid,
    deadlift_id uuid,
    entry_id uuid,
    video_url text,
    lifted_on date,
    lift text,
    weight_kg numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
    wanted text;
begin
    wanted := case
        when division_filter in ('bro', 'brodette') then division_filter
        else null
    end;

    return query
    with qualifying as (
        select *
        from public.hall_of_fame_entries as entry
        where wanted is null or entry.division = wanted
    ),
    best as (
        select distinct on (q.user_id, q.lift)
            q.user_id,
            q.username,
            q.display_name,
            q.division,
            q.lift,
            q.weight_kg,
            q.id as entry_id,
            q.video_url,
            q.lifted_on,
            q.bodyweight_kg,
            q.created_at
        from qualifying as q
        order by q.user_id, q.lift, q.weight_kg desc, q.lifted_on desc, q.created_at desc
    ),
    latest_bw as (
        select distinct on (q.user_id)
            q.user_id,
            q.bodyweight_kg
        from qualifying as q
        order by q.user_id, q.lifted_on desc, q.created_at desc
    ),
    pivoted as (
        select
            b.user_id,
            max(b.username) as username,
            max(b.display_name) as display_name,
            max(b.division) as division,
            max(b.weight_kg) filter (where b.lift = 'bench') as bench_kg,
            max(b.weight_kg) filter (where b.lift = 'squat') as squat_kg,
            max(b.weight_kg) filter (where b.lift = 'deadlift') as deadlift_kg,
            (array_agg(b.entry_id) filter (where b.lift = 'bench'))[1] as bench_id,
            (array_agg(b.entry_id) filter (where b.lift = 'squat'))[1] as squat_id,
            (array_agg(b.entry_id) filter (where b.lift = 'deadlift'))[1] as deadlift_id
        from best as b
        group by b.user_id
    ),
    totals as (
        select
            p.*,
            bw.bodyweight_kg,
            coalesce(p.bench_kg, 0) + coalesce(p.squat_kg, 0) + coalesce(p.deadlift_kg, 0) as total_kg,
            (p.bench_kg is not null and p.squat_kg is not null and p.deadlift_kg is not null) as complete
        from pivoted as p
        join latest_bw as bw on bw.user_id = p.user_id
    ),
    overall as (
        select
            'overall'::text as board,
            rank() over (order by t.total_kg desc, t.username)::integer as rank,
            t.user_id,
            t.username,
            t.display_name,
            t.division,
            t.total_kg,
            t.bodyweight_kg,
            case when t.bodyweight_kg > 0 then round(t.total_kg / t.bodyweight_kg, 2) else null end as ratio,
            t.bench_kg,
            t.squat_kg,
            t.deadlift_kg,
            t.bench_id,
            t.squat_id,
            t.deadlift_id,
            null::uuid as entry_id,
            null::text as video_url,
            null::date as lifted_on,
            null::text as lift,
            null::numeric as weight_kg
        from totals as t
        where t.complete
    ),
    p2w as (
        select
            'p2w'::text as board,
            rank() over (order by (t.total_kg / t.bodyweight_kg) desc, t.username)::integer as rank,
            t.user_id,
            t.username,
            t.display_name,
            t.division,
            t.total_kg,
            t.bodyweight_kg,
            round(t.total_kg / t.bodyweight_kg, 2) as ratio,
            t.bench_kg,
            t.squat_kg,
            t.deadlift_kg,
            t.bench_id,
            t.squat_id,
            t.deadlift_id,
            null::uuid as entry_id,
            null::text as video_url,
            null::date as lifted_on,
            null::text as lift,
            null::numeric as weight_kg
        from totals as t
        where t.complete
          and t.bodyweight_kg > 0
    ),
    partial as (
        select
            'partial'::text as board,
            rank() over (order by t.total_kg desc, t.username)::integer as rank,
            t.user_id,
            t.username,
            t.display_name,
            t.division,
            t.total_kg,
            t.bodyweight_kg,
            case when t.bodyweight_kg > 0 then round(t.total_kg / t.bodyweight_kg, 2) else null end as ratio,
            t.bench_kg,
            t.squat_kg,
            t.deadlift_kg,
            t.bench_id,
            t.squat_id,
            t.deadlift_id,
            null::uuid as entry_id,
            null::text as video_url,
            null::date as lifted_on,
            null::text as lift,
            null::numeric as weight_kg
        from totals as t
        where not t.complete
    ),
    per_lift as (
        select
            b.lift as board,
            rank() over (partition by b.lift order by b.weight_kg desc, b.username)::integer as rank,
            b.user_id,
            b.username,
            b.display_name,
            b.division,
            null::numeric as total_kg,
            b.bodyweight_kg,
            null::numeric as ratio,
            null::numeric as bench_kg,
            null::numeric as squat_kg,
            null::numeric as deadlift_kg,
            null::uuid as bench_id,
            null::uuid as squat_id,
            null::uuid as deadlift_id,
            b.entry_id,
            b.video_url,
            b.lifted_on,
            b.lift,
            b.weight_kg
        from best as b
    )
    select * from overall
    union all
    select * from p2w
    union all
    select * from partial
    union all
    select * from per_lift;
end;
$$;

revoke all on function public.hall_of_fame_leaderboards(text) from public;
grant execute on function public.hall_of_fame_leaderboards(text) to anon, authenticated;
