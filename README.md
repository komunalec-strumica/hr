# HR · ЈПКД Комуналец Струмица

Management's HR app at `hr.komunalec-strumica.com.mk`. For now it holds one module, **Работно време**: attendance from Infogater's card readers, with indicative hours that are not for payroll, and analytics over them.

**This repo holds code only.** Names, ЕМБГ, swipes and exports never go in git. The `.gitignore` denies by default, so only `frontend/` and a few listed files can be staged.

The plan, the source tables, the calculation rules and the import live in the parent repo (`komunalec-strumica`): `directives/infogater-integration.md`, `execution/infogater_export.ps1`, `execution/infogater_import.py`, and the migrations `125_infogater.sql` to `134_infogater_access.sql` under `products/system/supabase/migrations/`.

## How it works

- **Login:** the app's own form, signing in on the server against System's Supabase project, the same login as Map and Structure. It never uses Adiva's login or `system.komunalec-strumica.com.mk/login`.
- **Password reset:** `/forgot-password` sends System's recovery email, which returns to `/auth/reset-password`. The same password also opens Map and Structure.
- **Access:** a System login alone opens nothing. Only people on `infogater.viewers` get in, and every other System user is signed straight back out. `app/(app)/layout.tsx` checks again on every page, for anyone removed since they signed in. The list is kept on the app's own Пристап page (see "Access list").
- **Session:** its own host-only, httpOnly cookie (`hr-auth`), separate from the parent-domain cookie Map uses. Signing in to Map doesn't sign you in here, and the session is never sent to other Komunalec sites.
- **Enforcement:** the site reads with the signed-in person's own token and holds no service role key. The database decides what each token can read: RLS on every table, and swipes only through `infogater.swipes_between()`, which checks the list.
- **Audit:** every read of swipes or of their change history, every Excel download, and every change to the access list writes a row to `infogater.access_log` (who, when, what). Viewers can read the log.
- **Data flow:** the pages call the app's own routes under `/api/attendance/` (`reference`, `swipes`, `recent`, `changes`, `export`) and `/api/access`, which call the database with the person's token. The browser computes the days and totals with `lib/attendance.ts`, and the figures on Преглед and Аналитика with `lib/analytics.ts`.
- **Freshness:** the sync job on SERVERFIN reads the two card readers every 5 minutes, so `swipes_between()` returns Infogater's swipes plus the reader swipes Infogater hasn't downloaded yet (fifth element `"pending"`), and "data up to" is when the readers were last read (`infogater.readers_until()`). Swipes typed into Infogater rather than read from a reader carry `"typed"`. The pages mark both with a dot (`SwipeTime` in `components/attendance/format.tsx`).
- **Language:** Macedonian by default, English in parallel. Every label is in `lib/strings.ts`, and the choice is kept in the `hr-lang` cookie.

## Pages

The app looks like the Structure app (`products/structure/frontend/shell`): the same colours, a brand header with the menu in it, tiles, panels and tables, and it follows the device's light or dark setting. The tokens and the shared classes are in `app/globals.css`; pages use them through Tailwind names such as `bg-surface` and `text-ink-2`, never fixed grays.

Every page has the same frame. The header (`components/AppHeader.tsx`) holds the title and when the data was taken, the menu, and the page's day or month picker in line with the menu; under 1400px the menu and the picker take a row of their own, still side by side. The menu keeps the period between pages of the same kind. Under the header, a toolbar has search and filters on the left and counters on the right; on Означени денови, Промени and Аналитика's weeks the counters are the filter. Tables scroll inside their card under sticky headings. Charts are plain HTML and CSS (`components/charts.tsx`): every mark has a tooltip (`components/TipLayer.tsx`), and each chart repeats its figures in a table for screen readers.

| Path | What it shows |
|---|---|
| `/overview?date=` | **Преглед**, where the app opens. One day at a glance: present, at work, no swipe, hours, the month so far, last week against the norm, flagged days; attendance by department; headcount over the last 14 days; arrivals by quarter hour; a department × day heat table |
| `/analytics?month=` | **Аналитика.** The month against the same stretch of the month before; headcount and hours by day; arrivals and departures by quarter hour; departments side by side; every week against the 40-hour norm for each person, with an Excel download; who clocked the most hours; who most often has no exit |
| `/attendance?date=` | **Ден.** Who came in and when, each day drawn as a strip from 04:00 to midnight, and who swiped in the last 30 days but not that day; by department or all together. `&dept=` opens it on one department |
| `/attendance/month?month=` | **Месец.** Indicative monthly totals per employee, by department or all together, with an Excel download |
| `/attendance/flags?month=` | **Означени денови.** Days to check in Infogater: a missing swipe, a pair too long to count, an unknown code |
| `/attendance/employees/[id]?month=` | One employee's month: every swipe, the rounded pairs, the status of each day |
| `/attendance/changes?month=` | **Промени.** Swipes someone edited, deleted or restored in Infogater, as the nightly sync found them, with the values before and after; swipes typed into Infogater; reader swipes that never reached Infogater (`infogater.swipe_changes_between()`) |
| `/access` | **Пристап.** Which System logins may use the app. Only for people who keep the list |

## The calculation

`frontend/lib/attendance.ts` holds the rules, as pure functions with no I/O. They must match "Calculation rules" and "As built" in `directives/infogater-integration.md`; change both together. The hours are indicative until they are checked against Infogater's own monthly report.

`frontend/lib/analytics.ts` builds the figures on Преглед and Аналитика from those days, also as pure functions. Its rules are in the directive's "Analytics" section: the weekly norm is 8 hours for each working day that has passed, a week within 1 hour of 40 counts as met, and a week under the norm is listed as "incomplete data", not "under the norm", when a day has no exit or no swipe.

## Access list

People who keep the list (`infogater.viewers.can_manage`) see **Пристап** in the menu. It lists every System login with a switch; switching one on or off takes effect at once and is logged in `infogater.access_log` (`grant`, `revoke`). The page works through `infogater.access_list()` and `infogater.access_set()` with the person's own token (migration `134_infogater_access.sql`).

The page can't create logins: public sign-ups are off, so a new person first gets a System login in the Supabase dashboard. It also can't appoint or remove someone who keeps the list. That stays in SQL:

```sql
update infogater.viewers set can_manage = true
 where user_id = (select id from auth.users where email = '<their System login>');
```

## Run it locally

```
cd frontend
npm install
npm run dev
```

`frontend/.env.local` needs the two variables in `.env.example`. Use the values from the parent repo's `products/system/frontend/.env.local`, where they're called `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

## Setting it up again

1. Apply the `infogater` migrations (`125` to `134`) to System's project. Always run `npx supabase db push --remote --dry-run` first: any pending migration goes with a push.
2. Add `infogater` to the project's exposed schemas, after `public`.
3. Add `https://hr.komunalec-strumica.com.mk/auth/reset-password` to Supabase's redirect allow list.
4. On Vercel, in the `komunalec` team with Root Directory `frontend`, set the two variables from `.env.example` and add the domain.

Notes:

- **Never put the service role key on Vercel.** The site must only read what the signed-in person may read.
- **The Management API's PostgREST and auth settings include secrets** (the JWT secret, SMTP). Print only the fields you need.
- **`vercel link` writes a `frontend/.gitignore`.** Delete it; the repo's own `.gitignore` covers `.vercel/`.
