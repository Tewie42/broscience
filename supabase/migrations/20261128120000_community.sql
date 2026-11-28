-- Broscience community schema. Safe to run more than once in the Supabase SQL editor.
-- Uses the publishable (anon) key on the site. Do not paste a service-role key anywhere.

create table if not exists public.profiles (
    id uuid primary key references auth.users (id) on delete cascade,
    username text not null,
    display_name text,
    avatar_url text,
    created_at timestamptz not null default now(),
    constraint profiles_username_format check (username ~ '^[A-Za-z0-9_]{3,20}$'),
    constraint profiles_display_name_len check (display_name is null or char_length(display_name) between 1 and 40),
    constraint profiles_avatar_len check (avatar_url is null or char_length(avatar_url) <= 500)
);

create unique index if not exists profiles_username_lower_idx
    on public.profiles (lower(username));

create table if not exists public.messages (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.profiles (id) on delete cascade,
    body text not null,
    created_at timestamptz not null default now(),
    constraint messages_body_len check (char_length(body) <= 500 and char_length(btrim(body)) >= 1)
);

create index if not exists messages_created_at_idx
    on public.messages (created_at desc);

create table if not exists public.reports (
    id uuid primary key default gen_random_uuid(),
    reporter_id uuid not null references public.profiles (id) on delete cascade,
    target_type text not null,
    target_id uuid not null,
    reason text not null,
    created_at timestamptz not null default now(),
    constraint reports_target_type check (target_type in ('message', 'meme')),
    constraint reports_reason_len check (char_length(btrim(reason)) >= 1 and char_length(reason) <= 300),
    constraint reports_one_each unique (reporter_id, target_type, target_id)
);

create table if not exists public.memes (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.profiles (id) on delete cascade,
    caption text not null default '',
    path text not null,
    created_at timestamptz not null default now(),
    constraint memes_caption_len check (char_length(caption) <= 200),
    constraint memes_path_shape check (path ~ '^[0-9a-fA-F-]{36}/[A-Za-z0-9._-]+$')
);

create index if not exists memes_created_at_idx
    on public.memes (created_at desc);

create table if not exists public.meme_likes (
    meme_id uuid not null references public.memes (id) on delete cascade,
    user_id uuid not null references public.profiles (id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (meme_id, user_id)
);

create table if not exists public.programme_logs (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.profiles (id) on delete cascade,
    exercise_key text not null,
    session_date date not null,
    week integer not null,
    sets jsonb not null,
    updated_at timestamptz not null default now(),
    constraint programme_logs_key_len check (char_length(exercise_key) between 1 and 200),
    constraint programme_logs_week check (week >= 1 and week <= 52)
);

create unique index if not exists programme_logs_user_session_idx
    on public.programme_logs (user_id, exercise_key, session_date, week);

alter table public.profiles enable row level security;
alter table public.messages enable row level security;
alter table public.reports enable row level security;
alter table public.memes enable row level security;
alter table public.meme_likes enable row level security;
alter table public.programme_logs enable row level security;

grant usage on schema public to anon, authenticated;

grant select on public.profiles to authenticated;
grant update (username, display_name, avatar_url) on public.profiles to authenticated;

grant select, insert, delete on public.messages to authenticated;

grant select, insert on public.reports to authenticated;

grant select on public.memes to anon, authenticated;
grant insert, delete on public.memes to authenticated;

grant select on public.meme_likes to anon, authenticated;
grant insert, delete on public.meme_likes to authenticated;

grant select, insert, update, delete on public.programme_logs to authenticated;

drop policy if exists "profiles read" on public.profiles;
create policy "profiles read"
    on public.profiles for select
    to authenticated
    using (true);

drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own"
    on public.profiles for update
    to authenticated
    using (id = auth.uid())
    with check (id = auth.uid());

drop policy if exists "messages read" on public.messages;
create policy "messages read"
    on public.messages for select
    to authenticated
    using (true);

drop policy if exists "messages insert own" on public.messages;
create policy "messages insert own"
    on public.messages for insert
    to authenticated
    with check (user_id = auth.uid());

drop policy if exists "messages delete own" on public.messages;
create policy "messages delete own"
    on public.messages for delete
    to authenticated
    using (user_id = auth.uid());

drop policy if exists "reports insert own" on public.reports;
create policy "reports insert own"
    on public.reports for insert
    to authenticated
    with check (reporter_id = auth.uid());

drop policy if exists "reports read own" on public.reports;
create policy "reports read own"
    on public.reports for select
    to authenticated
    using (reporter_id = auth.uid());

drop policy if exists "memes read" on public.memes;
create policy "memes read"
    on public.memes for select
    to anon, authenticated
    using (true);

drop policy if exists "memes insert own" on public.memes;
create policy "memes insert own"
    on public.memes for insert
    to authenticated
    with check (
        user_id = auth.uid()
        and path like auth.uid()::text || '/%'
    );

drop policy if exists "memes delete own" on public.memes;
create policy "memes delete own"
    on public.memes for delete
    to authenticated
    using (user_id = auth.uid());

drop policy if exists "likes read" on public.meme_likes;
create policy "likes read"
    on public.meme_likes for select
    to anon, authenticated
    using (true);

drop policy if exists "likes insert own" on public.meme_likes;
create policy "likes insert own"
    on public.meme_likes for insert
    to authenticated
    with check (user_id = auth.uid());

drop policy if exists "likes delete own" on public.meme_likes;
create policy "likes delete own"
    on public.meme_likes for delete
    to authenticated
    using (user_id = auth.uid());

drop policy if exists "logs own" on public.programme_logs;
create policy "logs own"
    on public.programme_logs for all
    to authenticated
    using (user_id = auth.uid())
    with check (user_id = auth.uid());

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    base text;
    candidate text;
    n integer := 0;
begin
    base := lower(regexp_replace(
        coalesce(
            nullif(trim(new.raw_user_meta_data->>'username'), ''),
            nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
            'bro'
        ),
        '[^a-zA-Z0-9_]',
        '',
        'g'
    ));
    if length(base) < 3 then
        base := 'bro' || substr(replace(new.id::text, '-', ''), 1, 6);
    end if;
    base := substr(base, 1, 20);
    candidate := base;
    while exists (select 1 from public.profiles where lower(username) = candidate) loop
        n := n + 1;
        candidate := substr(base, 1, 16) || n::text;
    end loop;
    insert into public.profiles (id, username, display_name)
    values (
        new.id,
        candidate,
        substr(coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'), ''), candidate), 1, 40)
    )
    on conflict (id) do nothing;
    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
    after insert on auth.users
    for each row execute function public.handle_new_user();

revoke all on function public.handle_new_user() from public, anon, authenticated;
do $$
begin
    if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
        grant execute on function public.handle_new_user() to supabase_auth_admin;
    end if;
end $$;

create or replace function public.username_available(candidate text)
returns boolean
language sql
security definer
set search_path = public
as $$
    select not exists (
        select 1 from public.profiles
        where lower(username) = lower(coalesce(candidate, ''))
    );
$$;

revoke all on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;

create or replace function public.limit_message_rate()
returns trigger
language plpgsql
set search_path = public
as $$
begin
    if exists (
        select 1 from public.messages
        where user_id = new.user_id
          and created_at > now() - interval '2 seconds'
    ) then
        raise exception 'Wait a couple of seconds before sending another message.';
    end if;
    if (
        select count(*) from public.messages
        where user_id = new.user_id
          and created_at > now() - interval '1 minute'
    ) >= 8 then
        raise exception 'Slow down for a minute.';
    end if;
    return new;
end;
$$;

drop trigger if exists messages_rate_limit on public.messages;
create trigger messages_rate_limit
    before insert on public.messages
    for each row execute function public.limit_message_rate();

revoke all on function public.limit_message_rate() from public, anon;
grant execute on function public.limit_message_rate() to authenticated;

create or replace function public.touch_programme_log()
returns trigger
language plpgsql
set search_path = public
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

drop trigger if exists programme_logs_touch on public.programme_logs;
create trigger programme_logs_touch
    before insert or update on public.programme_logs
    for each row execute function public.touch_programme_log();

revoke all on function public.touch_programme_log() from public, anon;
grant execute on function public.touch_programme_log() to authenticated;

do $$
begin
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
       and not exists (
            select 1 from pg_publication_tables
            where pubname = 'supabase_realtime'
              and schemaname = 'public'
              and tablename = 'messages'
       ) then
        alter publication supabase_realtime add table public.messages;
    end if;
end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
    'memes',
    'memes',
    true,
    2097152,
    array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "memes public read" on storage.objects;
create policy "memes public read"
    on storage.objects for select
    to anon, authenticated
    using (bucket_id = 'memes');

drop policy if exists "memes upload own folder" on storage.objects;
create policy "memes upload own folder"
    on storage.objects for insert
    to authenticated
    with check (
        bucket_id = 'memes'
        and (storage.foldername(name))[1] = auth.uid()::text
    );

drop policy if exists "memes update own folder" on storage.objects;
create policy "memes update own folder"
    on storage.objects for update
    to authenticated
    using (
        bucket_id = 'memes'
        and (storage.foldername(name))[1] = auth.uid()::text
    )
    with check (
        bucket_id = 'memes'
        and (storage.foldername(name))[1] = auth.uid()::text
    );

drop policy if exists "memes delete own folder" on storage.objects;
create policy "memes delete own folder"
    on storage.objects for delete
    to authenticated
    using (
        bucket_id = 'memes'
        and (storage.foldername(name))[1] = auth.uid()::text
    );

do $$
begin
    grant select on storage.objects to anon, authenticated;
    grant insert, update, delete on storage.objects to authenticated;
exception
    when insufficient_privilege then
        null;
end $$;
