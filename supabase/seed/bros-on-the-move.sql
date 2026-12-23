-- Import the built-in hotel bodyweight plan as a shared programme you own.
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
        where owner_id = owner and name = 'Bros on the Move — Hotel Room Bodyweight'
    ) then
        raise notice 'Bros on the Move — Hotel Room Bodyweight is already there. Seed skipped.';
        return;
    end if;
    insert into public.programmes (owner_id, name, description, shared, is_active)
    values (
        owner,
        'Bros on the Move — Hotel Room Bodyweight',
        'Travellers, hotel rooms, zero equipment, quiet (no jumping). 3 days, 25-30 min. Credit: Tewie / Coach.',
        true,
        false
    )
    returning id into programme;
    insert into public.programme_days (id, programme_id, owner_id, name, position)
      values (gen_random_uuid(), programme, owner, 'Day 1 · Upper Push & Core', 0)
      returning id into day_id;
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Tempo push-ups', 4, '8-15', '3 s down, 1 s pause near floor, drive up. Rest 90 s. RPE 8. Swap: Hands elevated on desk or bed if shoulder feels tight', 0);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Pike push-ups', 3, '8-12', 'Hips high, lower head between hands for shoulders. Rest 90 s. RPE 8. Swap: Elevated push-ups; Wall-facing shoulder taps', 1);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Close-grip push-ups (or desk triceps extensions)', 3, '10-15', 'Elbows tucked close to ribs, avoid dips if shoulder-sensitive. Rest 60 s. RPE 8-9. Swap: Hands-elevated close-grip push-ups', 2);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Prone towel lat pull-downs', 3, '12-15', 'Lie face down, pull bath towel taut toward chest, 2 s squeeze. Rest 60 s. RPE 8. Swap: Doorway towel isometric rows (3 x 25 s hard pull)', 3);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Hollow-body hold', 3, '30-40 s', 'Lower back glued to floor; superset with slow mountain climbers. Rest 0 s. RPE 8. Superset A. Swap: Dead bugs (10/side)', 4);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Slow mountain climbers', 3, '20 total', 'Controlled knee drive, hips level. Rest 45 s. RPE 8. Superset A', 5);
    insert into public.programme_days (id, programme_id, owner_id, name, position)
      values (gen_random_uuid(), programme, owner, 'Day 2 · Lower Body & Engine', 1)
      returning id into day_id;
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Bulgarian split squats', 4, '10-12 each leg', 'Back foot on bed or chair, 3 s lower, upright torso. Rest 90 s. RPE 8. Swap: Split squats on floor', 0);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Single-leg glute bridge (or bed hip thrust)', 4, '12-15 each leg', 'Pause 1 s at top, squeeze glute. Rest 60 s. RPE 8-9. Swap: Two-leg feet-elevated hip thrust (4 x 20)', 1);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Tempo air squats', 3, '15-20', '3 s down, 2 s pause at bottom, explode up (no jump). Rest 60 s. RPE 8-9', 2);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Reverse lunges', 3, '12 each leg', 'Controlled step back, soft knee touch. Rest 60 s. RPE 8', 3);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Single-leg calf raises', 3, '15-20 each side', 'Hold wall for balance, full pause at top. Rest 45 s. RPE 8-9', 4);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Quiet hotel finisher: wall sit + high-knee march', 3, '45 s wall sit + 45 s march', 'Plan: 45 s wall sit + 45 s brisk march/shadowbox. Zero jumping so you stay quiet for the room below. Rest 45 s. RPE 8', 5);
    insert into public.programme_days (id, programme_id, owner_id, name, position)
      values (gen_random_uuid(), programme, owner, 'Day 3 · Full Body, Back & Conditioning', 2)
      returning id into day_id;
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Prone towel lat pull-downs', 4, '12-15', 'Pull towel apart while rowing to chest, 2 s squeeze. Rest 60 s. RPE 8. Swap: Doorway towel rows', 0);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Push-up to shoulder tap', 4, '10-12', 'One push-up, tap each shoulder without twisting hips. Rest 75 s. RPE 8. Swap: Hands-elevated push-up to shoulder tap', 1);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Lunge + squat complex', 3, '10 lunges + 10 squats', 'Plan: 10 alternating reverse lunges + 10 squats. Non-stop leg burn, smooth reps. Rest 90 s. RPE 8-9', 2);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, 'Prone Y-T-W raises', 3, '8 each letter', 'Thumbs up, slow and controlled for upper back and shoulder health. Rest 60 s. RPE 7-8', 3);
    insert into public.programme_exercises (day_id, programme_id, owner_id, name, sets, reps, notes, position)
      values (day_id, programme, owner, '8-minute quiet EMOM', 8, 'EMOM: burpees / plank', 'Plan: Odd min: 10 step-back burpees (no jump); Even min: 40 s plank. Steady pace, no slamming feet on the floor. Rest Remainder of each minute. RPE 8. Swap: Side plank alternating on even minutes', 4);
end $$;
