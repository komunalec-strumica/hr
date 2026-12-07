# HR · ЈПКД Комуналец Струмица

Management's HR app at `hr.komunalec-strumica.com.mk`. For now it holds one module, **Работно време**: attendance from Infogater's card readers, with indicative hours that are not for payroll.

**This repo holds code only.** Names, ЕМБГ, swipes and exports never go in git. The `.gitignore` denies by default, so only `frontend/` and a few listed files can be staged.

The plan, the source tables, the calculation rules and the import live in the parent repo (`komunalec-strumica`): `directives/infogater-integration.md`, `execution/infogater_export.ps1`, `execution/infogater_import.py`, and the migrations `125_infogater.sql` to `132_infogater_origin_margin.sql` under `products/system/supabase/migrations/`.

## How it works

- **Login:** the app's own form, signing in on the server against System's Supabase project, the same login as Map and Structure. It never uses Adiva's login or `system.komunalec-strumica.com.mk/login`.
- **Password reset:** `/forgot-password` sends System's recovery email, which returns to `/auth/reset-password`. The same password also opens Map and Structure.
- **Access:** a System login alone opens nothing. Only people on `infogater.viewers` get in, and every other System user is signed straight back out. `app/attendance/layout.tsx` checks again on every page, for anyone removed since they signed in.
- **Session:** its own host-only, httpOnly cookie (`hr-auth`), separate from the parent-domain cookie Map uses. Signing in to Map doesn't sign you in here, and the session is never sent to other Komunalec sites.
- **Enforcement:** the site reads with the signed-in person's own token and holds no service role key. The database decides what each token can read: RLS on every table, and swipes only through `infogater.swipes_between()`, which checks the list.
- **Audit:** every read of swipes or of their change history, and every Excel download, writes a row to `infogater.access_log` (who, when, what range). Viewers can read the log.
- **Data flow:** the pages call the app's own routes under `/api/attendance/` (`reference`, `swipes`, `recent`, `changes`, `export`), which call the database with the person's token. The browser computes the days and totals with `lib/attendance.ts`.
- **Freshness:** the sync job on SERVERFIN reads the two card readers every 5 minutes, so `swipes_between()` returns Infogater's swipes plus the reader swipes Infogater hasn't downloaded yet (fifth element `"pending"`), and "data up to" is when the readers were last read (`infogater.readers_until()`). Swipes typed into Infogater rather than read from a reader carry `"typed"`. The pages mark both with a dot (`SwipeTime` in `components/attendance/format.tsx`).
- **Language:** Macedonian by default, English in parallel. Every label is in `lib/strings.ts`, and the choice is kept in the `hr-lang` cookie.

## Pages

Every page has the same frame (`components/attendance/AttendanceShell.tsx`): title and freshness on the left, the page's day or month picker centered in the header, the tabs on the right; under it a toolbar with search and filters on the left and counters on the right (`Toolbar` and `Chip` in `components/attendance/format.tsx`). Ден and Месец share one choice between "По оддели" and "Сите заедно" (kept in the browser); grouped, they are one table with a heading row per department, so the columns line up across departments.

| Path | What it shows |
|---|---|
| `/attendance?date=` | Who came in and when, and who swiped in the last 30 days but not that day; by department or all together |
| `/attendance/month?month=` | Indicative monthly totals per employee, by department or all together, with an Excel download |
| `/attendance/flags?month=` | Days to check in Infogater: a missing swipe, a pair too long to count, an unknown code |
| `/attendance/employees/[id]?month=` | One employee's month: every swipe, the rounded pairs, the status of each day |
| `/attendance/changes?month=` | Swipes someone edited, deleted or restored in Infogater, as the nightly sync found them, with the values before and after; swipes typed into Infogater; reader swipes that never reached Infogater (`infogater.swipe_changes_between()`) |

## The calculation

`frontend/lib/attendance.ts` holds the rules, as pure functions with no I/O. They must match "Calculation rules" and "As built" in `directives/infogater-integration.md`; change both together. The hours are indicative until they are checked against Infogater's own monthly report (phase 6 of the plan).

## Access list

Add a person (they need a System login; public sign-ups are off, so create one in the Supabase dashboard if needed):

```sql
insert into infogater.viewers (user_id, note)
select id, '<who, date>' from auth.users where email = '<their System login>';
```

Remove a person with `delete from infogater.viewers where user_id = (select id from auth.users where email = '...')`.

## Run it locally

```
cd frontend
npm install
npm run dev
```

`frontend/.env.local` needs the two variables in `.env.example`. Use the values from the parent repo's `products/system/frontend/.env.local`, where they're called `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

## Setting it up again

1. Apply `125_infogater.sql` and `126_infogater_pages.sql` to System's project. Always run `npx supabase db push --remote --dry-run` first: any pending migration goes with a push.
2. Add `infogater` to the project's exposed schemas, after `public`.
3. Add `https://hr.komunalec-strumica.com.mk/auth/reset-password` to Supabase's redirect allow list.
4. On Vercel, in the `komunalec` team with Root Directory `frontend`, set the two variables from `.env.example` and add the domain.

Notes:

- **Never put the service role key on Vercel.** The site must only read what the signed-in person may read.
- **The Management API's PostgREST and auth settings include secrets** (the JWT secret, SMTP). Print only the fields you need.
- **`vercel link` writes a `frontend/.gitignore`.** Delete it; the repo's own `.gitignore` covers `.vercel/`.
