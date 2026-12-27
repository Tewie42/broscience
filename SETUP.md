# Supabase setup for Broscience

The site stays static. Accounts, chat, and memes talk to the Supabase project `irxpmisvqfcbtrzrwhka`. The publishable key is missing on purpose. Until it is pasted in, every community page says **Community features not set up yet.**

Do not put the service-role key in the repo, in GitHub, or in any file the site loads.

## 1. Paste the publishable key

In the Supabase dashboard open **Project Settings → API Keys**. Copy the **publishable** key (the anon key). Open `js/supabase-config.js` and replace only this value:

```js
export const SUPABASE_PUBLISHABLE_KEY = "PASTE_PUBLISHABLE_KEY_HERE";
```

Leave `SUPABASE_URL` as `https://irxpmisvqfcbtrzrwhka.supabase.co`. Commit that change if you want GitHub Pages to pick it up. The publishable key is meant to be public. Row Level Security is what keeps data private.

## 2. Run the SQL

In the dashboard open **SQL Editor → New query**. Paste the entire file `supabase/migrations/20261128120000_community.sql` and run it. It is safe to run again.

That file creates:

- `profiles`, filled by a trigger when someone signs up
- `messages` (500 character limit, one general room, realtime, rate limit)
- `reports`
- `memes`, `meme_likes`, and the public `memes` storage bucket (2 MB, images, each user uploads only into their own folder)
- `programme_logs` for optional set-log sync
- RLS policies and grants for `anon` and `authenticated`

Confirm **Data API** is on, and that new tables keep **RLS enabled**. This project should keep automatic grants off; the SQL grants the roles it needs.

## 3. Auth settings

**Authentication → Sign In / Providers → Email**

- Email provider: on
- Confirm email: on
- Minimum password length: 8

**Authentication → URL Configuration**

Confirmation and password-reset links are built in the browser from `window.location.origin` plus the directory the page was opened from, then `login.html`. On https://broscience.fit/ that is `https://broscience.fit/login.html`. On the GitHub Pages address it stays under `/broscience/`. Supabase rejects the link unless that host is in the allow list.

- Site URL: `https://broscience.fit/`
- Redirect URLs:
  - `https://broscience.fit/**`
  - `https://www.broscience.fit/**`
  - `https://tewie42.github.io/broscience/**`

Open confirmation and password-reset links in the same browser you used to sign up. The client stores a short-lived code there.

## 4. Programme library

Run `supabase/migrations/20261213160000_programmes.sql`, then optionally `supabase/seed/tewie-program.sql`, `supabase/seed/bros-on-the-move.sql`, and `supabase/seed/brodette-built.sql` after you replace `PASTE_USER_ID_HERE` with your user id. Details are in `supabase/README.md`. The site keeps working if you have not run it yet.

## 5. Hall of Fame

Run `supabase/migrations/20261223100000_hall_of_fame.sql` after the community and programme files. It adds `lift_entries`, the public `hall_of_fame_entries` view, the `hall_of_fame_leaderboards` function, a `division` field on profiles (`bro` / `brodette`), and lets reports target a lift entry.

Until that SQL has been run, the Hall of Fame page says **Hall of Fame coming soon**. Local preview with sample boards: `hall-of-fame.html?demo=1`.

Weights and bodyweight are stored in kilograms. Only rows with an https video URL appear on the boards. Overall and power-to-weight need all three lifts. Power-to-weight uses bodyweight from the lifter's most recent qualifying entry.

## 6. Questionnaire and weekly check-in

Run `supabase/migrations/20261223120000_onboarding_and_checkins.sql` after the community file. It adds private `user_intake` and `weekly_checkins` tables. Only the signed-in owner can read or write those rows.

Until that SQL has been run, the questionnaire still works and keeps answers on that phone.

## 7. Cardio logs and programme ratings

Run `supabase/migrations/20261227070000_cardio_and_rpe_pain_sync.sql` after the community file. It adds `difficulty`, `logged_rpe`, and `shoulder_off` on `programme_logs`, matching `difficulty`, `loggedRpe`, and `shoulderOff` in `broscience.programme.logs.v1`. It also adds private `cardio_logs` for sessions saved in `broscience.cardio.logs.v1`. Only the signed-in owner can read or write those rows.

Until that SQL has been run, set logs and cardio still save on that phone. Rating sync and cardio sync wait until the columns and table exist.

## 8. What you do by hand after that

Reports show up in **Table Editor → reports**. There is no admin screen. Delete a user's auth account from **Authentication → Users** if you need to remove them; their profile, messages, memes, lifts, intake, check-ins, programme logs, and cardio logs go with them.

Realtime for chat is turned on by the SQL (the `messages` table is added to the `supabase_realtime` publication). If live updates never arrive, open **Database → Publications → supabase_realtime** and make sure `messages` is listed.
