# Programme library

Run `migrations/20261213160000_programmes.sql` in the Supabase SQL editor after the community migration. It adds `programmes`, `programme_days`, and `programme_exercises`.

Hall of Fame: run `migrations/20261223100000_hall_of_fame.sql` after that. Anyone can read lift entries and boards. Only the owner can insert, update, or delete their own lifts. Author names on the boards come from the `hall_of_fame_entries` view (`username`, `display_name`, `division` only).

Questionnaire: run `migrations/20261223120000_onboarding_and_checkins.sql` after the community file. `user_intake` and `weekly_checkins` are private to the signed-in owner.

Cardio and ratings: run `migrations/20261227070000_cardio_and_rpe_pain_sync.sql` after the community file. `programme_logs` gains `difficulty`, `logged_rpe`, and `shoulder_off`. `cardio_logs` is private to the signed-in owner.

Until that SQL has been run, the site still loads. The library shows the built-in template and a "Library coming soon" note. Programmes built while the tables are missing stay on that phone.

## Access

- A person can insert, update, and delete only their own programmes, days, and exercises.
- Anyone, including logged-out visitors, can read a programme when `shared` is true.
- The owner can always read their own rows, shared or not.
- New programmes are private. Sharing is a switch on the programme.
- Only one programme per person can be active. That is the plan the training page logs against.
- Logged-out visitors can read `username` and `display_name` only for people who have a shared programme. Emails are not in these tables.

## Tewie's program

`seed/tewie-program.sql` copies the built-in plan into a shared programme. Replace `PASTE_USER_ID_HERE` with your `auth.users` id first. Leave the placeholder and the file does nothing. The site shows the same plan from `data/programme.json` even before you run the seed.

## Bros on the Move

`seed/bros-on-the-move.sql` copies the built-in hotel room bodyweight plan into a shared programme. Replace `PASTE_USER_ID_HERE` with your `auth.users` id first. Leave the placeholder and the file does nothing. If that owner already has a programme with the same name, the seed skips. The library shows the same plan from `data/hotel-programme.json` even before you run the seed, and it hides the built-in card when a shared programme with that name is already there. Credit stays **Tewie / Coach**.

## Brodette Built

`seed/brodette-built.sql` copies the built-in 4-day athletic strength and core sculpt plan into a shared programme. Replace `PASTE_USER_ID_HERE` with your `auth.users` id first. Leave the placeholder and the file does nothing. If that owner already has a programme with the same name, the seed skips. The library shows the same plan from `data/brodette-built.json` even before you run the seed, and it hides the built-in card when a shared programme with that name is already there. Credit stays **Brodette / Coach**.
