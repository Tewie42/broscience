-- Import the built-in Brodette Built plan as a shared programme you own.
-- Replace PASTE_USER_ID_HERE with your auth.users id (the same id as profiles.id), then run this once.
-- While the placeholder is still here, the block does nothing.
-- Safe to run again: if this owner already has the same programme name, the seed skips.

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
        where owner_id = owner and name = 'Brodette Built — 4-Day Athletic Strength & Core Sculpt'
    ) then
        raise notice 'Brodette Built — 4-Day Athletic Strength & Core Sculpt is already there. Seed skipped.';
        return;
    end if;
    insert into public.programmes (owner_id, name, description, shared, is_active)
    values (
        owner,
        'Brodette Built — 4-Day Athletic Strength & Core Sculpt',
        'Athletic women building lean muscle, glutes, shoulders, and defined progressive abs. 4 days, 45-55 min, 8-week block. Credit: Brodette / Coach.',
        true,
        false
    )
    returning id into programme;
    insert into public.programme_days (id, programme_id, owner_id, name, position)
      values (gen_random_uuid(), programme, owner, 'Mon · Lower Body (Glutes & Quads) + Core A', 0)
      returning id into day_id;
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Barbell hip thrust', 4, '8-10', 'Pause 1 s at top, chin tucked, drive through heels. Rest 2 min. RPE 8. Swap: Machine hip thrust; Smith machine hip thrust', 0);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Back squat', 3, '6-8', 'Controlled descent, full depth. Rest 2 min. RPE 7-8. Swap: Hack squat; Goblet squat', 1);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Bulgarian split squat', 3, '10 each leg', 'Slight forward lean for glute bias. Rest 90 s. RPE 8. Swap: Reverse lunge', 2);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Seated or lying leg curl', 3, '10-12', 'Full stretch, controlled negative. Rest 75 s. RPE 8-9. Swap: Swiss ball hamstring curl', 3);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Hanging leg raises', 3, '10-15', 'Curl pelvis up toward ribs, no swinging. Rest 60 s. RPE 8-9. Swap: Gymnastic ring knee-to-chest raises', 4);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Weighted cable crunch', 3, '10-15', 'Round spine to crunch ribs toward hips; progress weight over time. Rest 60 s. RPE 8-9. Swap: Weighted decline sit-up', 5);
    insert into public.programme_days (id, programme_id, owner_id, name, position)
      values (gen_random_uuid(), programme, owner, 'Tue · Upper Body (Back, Shoulders & Arms)', 1)
      returning id into day_id;
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Pull-ups (bodyweight or assisted)', 4, '6-10', 'Full control, chest to bar. Rest 90 s. RPE 8. Swap: Lat pulldown', 0);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Incline dumbbell press', 3, '8-10', '30-degree bench, controlled lower. Rest 90 s. RPE 8. Swap: Push-ups (regular or ring push-ups)', 1);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Chest-supported or seated cable row', 3, '8-12', 'Pull elbows to ribs, squeeze shoulder blades. Rest 90 s. RPE 8. Swap: Gymnastic ring rows', 2);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Dumbbell lateral raises', 3, '12-15', 'Lead with elbows, slight lean; superset with face pulls. Rest 0 s. RPE 8-9. Superset A. Swap: Cable lateral raises', 3);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Cable face pulls', 3, '15', 'Pull to forehead, external rotation at end. Rest 60 s. RPE 7-8. Superset A. Swap: Band face pulls', 4);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Cable triceps pushdown', 3, '10-12', 'Superset with hammer curls. Rest 0 s. RPE 8-9. Superset B. Swap: Overhead cable triceps extension', 5);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Dumbbell hammer curls', 3, '10-12', 'Controlled, no body swing. Rest 60 s. RPE 8-9. Superset B. Swap: Cable curls', 6);
    insert into public.programme_days (id, programme_id, owner_id, name, position)
      values (gen_random_uuid(), programme, owner, 'Thu · Lower Body (Posterior Chain & Glutes) + Core B', 2)
      returning id into day_id;
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Romanian deadlift (barbell or dumbbell)', 4, '8-10', 'Soft knees, push hips back until deep hamstring stretch. Rest 2 min. RPE 7-8. Swap: Single-leg dumbbell RDL', 0);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Walking lunges', 3, '10-12 each leg', 'Long stride for glutes, stay tall. Rest 90 s. RPE 8. Swap: High step-ups', 1);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, '45-degree back extension (glute-biased)', 3, '12-15', 'Slight upper-back round, squeeze glutes at top; hold plate to progress. Rest 75 s. RPE 8-9. Swap: Cable glute kickbacks', 2);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Hip abduction machine', 3, '15-20', 'Pause 1 s open, slow return. Rest 60 s. RPE 8-9. Swap: Banded lateral walks', 3);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Gymnastic ring rollouts', 3, '8-12', 'Ribs tucked, glutes squeezed, never sag lower back. Rest 60 s. RPE 8. Swap: Ab wheel rollouts', 4);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Cable Pallof press', 3, '12 each side', 'Resist rotation, 1 s hold extended. Rest 45 s. RPE 8. Swap: Band Pallof press', 5);
    insert into public.programme_days (id, programme_id, owner_id, name, position)
      values (gen_random_uuid(), programme, owner, 'Fri · Full Body Athletic & Core C', 3)
      returning id into day_id;
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Dumbbell push press (or seated overhead press)', 3, '8-10', 'Strong overhead lockout, brace core. Rest 90 s. RPE 8. Swap: Landmine press', 0);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Gymnastic ring rows (or single-arm DB row)', 3, '10-12', 'Body straight, pull chest to rings. Rest 75 s. RPE 8. Swap: Single-arm dumbbell row', 1);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Kettlebell or dumbbell goblet squat', 3, '12-15', 'Smooth tempo, keep chest proud. Rest 75 s. RPE 8. Swap: Leg press', 2);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Lateral raises + rear delt flyes', 3, '12-15 each', 'Back-to-back shoulder sculpt superset. Rest 60 s. RPE 8-9', 3);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Hanging leg raises', 3, '10-15', 'Pelvis curl up, controlled lower. Rest 60 s. RPE 8-9. Swap: Ring knee-to-chest raises', 4);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Weighted cable crunch', 3, '10-15', 'Add weight gradually across the 8 weeks. Rest 60 s. RPE 8-9. Swap: Weighted decline sit-up', 5);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Side plank', 2, '40 s each side', 'Hips high, straight line. Rest 45 s. RPE 8', 6);
end $$;
