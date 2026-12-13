-- Import the built-in plan as a shared programme you own.
-- Replace PASTE_USER_ID_HERE with your auth.users id (the same id as profiles.id), then run this once.
-- While the placeholder is still here, the block does nothing.

do $$
declare
    owner_text text := 'PASTE_USER_ID_HERE';
    owner uuid;
    programme uuid;
    day_id uuid;
begin
    if owner_text = 'PASTE_USER_ID_HERE' then
        raise notice 'Seed skipped. Replace PASTE_USER_ID_HERE with your user id.';
        return;
    end if;
    owner := owner_text::uuid;
    if not exists (select 1 from public.profiles where id = owner) then
        raise exception 'No profile for that user id.';
    end if;
    if exists (
        select 1 from public.programmes
        where owner_id = owner and name = 'Tewie''s program'
    ) then
        raise notice 'Tewie''s program is already there. Seed skipped.';
        return;
    end if;
    insert into public.programmes (owner_id, name, description, shared, is_active)
    values (
        owner,
        'Tewie''s program',
        'Built-in 5-day template. Copy it if you want your own version.',
        true,
        false
    )
    returning id into programme;
    insert into public.programme_days (id, programme_id, owner_id, name, position)
      values (gen_random_uuid(), programme, owner, 'Mon · Upper', 0)
      returning id into day_id;
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Chest-supported or seated cable row', 3, '6-8', 'Neutral grip, pull to ribs', 0);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Barbell bench press', 3, '6-8', 'Moderate grip, hands just outside shoulders, lower under control, light touch, no bounce', 1);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Neutral-grip lat pulldown', 3, '8-10', 'Never behind the neck', 2);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Landmine press', 3, '8-10', '', 3);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Face pulls', 2, '10-15', 'Never to failure', 4);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Hammer curl', 2, '10-15', '', 5);
    insert into public.programme_days (id, programme_id, owner_id, name, position)
      values (gen_random_uuid(), programme, owner, 'Tue · Lower (squat)', 1)
      returning id into day_id;
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Back squat', 3, '5-8', '', 0);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Romanian deadlift', 3, '6-8', 'Soft knees, push hips back', 1);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Walking lunge or leg press', 3, '8-12', '', 2);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Leg curl', 3, '10-12', '', 3);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Standing calf raise', 2, '8-12', 'Optional: skip if clock is tight', 4);
    insert into public.programme_days (id, programme_id, owner_id, name, position)
      values (gen_random_uuid(), programme, owner, 'Thu · Push', 2)
      returning id into day_id;
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Incline dumbbell press', 3, '6-8', '~30 degree bench, not steep', 0);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Machine chest press', 3, '8-10', 'Avoid deep dips', 1);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Lateral raise', 3, '10-15', 'Stop short of a shrug', 2);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Triceps pushdown', 3, '10-15', 'Prefer over overhead extensions', 3);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Cable external rotation', 2, '12-15', 'Elbow tucked', 4);
    insert into public.programme_days (id, programme_id, owner_id, name, position)
      values (gen_random_uuid(), programme, owner, 'Fri · Pull', 3)
      returning id into day_id;
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Pull-ups', 4, '2-3', 'Neutral or shoulder-width grip, no kip, never behind the neck', 0);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Lat pulldown or assisted pull-up', 3, '8-10', '', 1);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Chest-supported or barbell row', 3, '6-8', '', 2);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Face pulls', 3, '12-15', 'Never to failure', 3);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'EZ-bar curl', 3, '8-12', '', 4);
    insert into public.programme_days (id, programme_id, owner_id, name, position)
      values (gen_random_uuid(), programme, owner, 'Sun · Legs (hinge)', 4)
      returning id into day_id;
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Trap-bar deadlift', 3, '5-8', 'Neutral handles', 0);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Bulgarian split squat', 3, '8-10 each leg', 'Dumbbells at sides', 1);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Hip thrust', 3, '8-12', '', 2);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Leg extension', 3, '10-15', '', 3);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Seated calf raise', 2, '10-15', 'Optional: skip if clock is tight', 4);
end $$;
