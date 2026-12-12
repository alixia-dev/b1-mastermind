# B1 Mastermind — standalone multi-user app

Static web app (zero build). Supabase Auth + Postgres with RLS for per-user
progress / streak / attempts / errors / vocab / resume. Design = Final v1
Liquid Glass (dark bg, magnetic dots, teal `#2DD4BF`, orange `#FF7A18`,
serif headings, clear glass blur + bevel, PC dock, mobile bottom nav).

- Supabase project: `b1-mastermind`, ref `goiedamkziqcjavwrjom`,
  URL `https://goiedamkziqcjavwrjom.supabase.co`
- Publishable (anon) key is embedded in `assets/app.js` — public client key,
  safe in frontend. **Never** put the service_role key or DB password in code.
- GitHub owner: `alixia-dev`. Content: 80 roadmap titles from locked Roadmap
  V4; Day 2 theory/vocab recovered from the offline copy, Day 3 authored to
  the same standard (20 vocab, 16-question arena each); other lectures show
  standalone parent-topic intros until authored.

## Deploy checklist (for Muse to execute)

1. **Supabase schema** — Dashboard → SQL Editor → paste `supabase/schema.sql`
   → Run. Verify RLS:
   `select tablename, rowsecurity from pg_tables where schemaname='public';`
   (all true). Until this runs, login works but data reads/writes fail and
   the app shows a sync-issue notice.
2. **Supabase Auth settings** — Authentication → URL Configuration:
   - Site URL: the production Vercel URL (e.g. `https://b1-mastermind.vercel.app`)
   - Redirect URLs: production URL + `http://localhost:8000/**` for local test
   - Email confirmations: keep ON (app handles the check-your-email flow).
3. **GitHub** — create repo `b1-mastermind` under `alixia-dev`, push this
   folder's contents (not the parent `workspace/`). No secrets in repo.
4. **Vercel** — Import the GitHub repo. Framework preset: **Other**. Build
   command: none. Output directory: root (`.`). Deploy → production URL.
5. **Close the loop** — put the Vercel URL into Supabase Site URL + Redirect
   URLs (step 2), then test: sign up → confirmation email → login → Day 2
   arena → check `day_progress`/`attempts` rows in Supabase Table Editor;
   second account must see empty progress (RLS isolation test).
6. **PWA** — `manifest.webmanifest` + icon included; Chrome Android →
   "Add to Home screen" installs it. (No service worker yet — add one if
   offline support is wanted.)

## Local test

```bash
cd ~/workspace/b1-mastermind-app
python3 -m http.server 8000
# open http://localhost:8000
```

Auth against the real Supabase project works locally once
`http://localhost:8000/**` is in Redirect URLs; data needs step 1 done.

## Pending / next

- Gemini assistant: currently Ask-Muse copy placeholder. Wire via a Supabase
  Edge Function holding the Gemini key server-side; never ship the key.
- Author remaining lectures (deep theory + 20 vocab + 16 arena per day) into
  `assets/content.js` `AUTHORED` map.
- Hören player + Schreiben checker from the Muse-hosted version are not yet
  ported; Exam view currently shows official format + phrase banks.
