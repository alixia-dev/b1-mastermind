# Mastermind — standalone multi-level app (A1–B2; A2 + B1 live)

Static web app (zero build). Supabase Auth + Postgres with RLS for per-user
progress / streak / attempts / errors / vocab / resume. Design = Final v1
Liquid Glass (dark bg, magnetic dots, teal `#2DD4BF`, orange `#FF7A18`,
serif headings, clear glass blur + bevel, PC dock, mobile bottom nav).

- Supabase project: `b1-mastermind`, ref `goiedamkziqcjavwrjom`,
  URL `https://goiedamkziqcjavwrjom.supabase.co`
- Publishable (anon) key is embedded in `assets/app.js` — public client key,
  safe in frontend. **Never** put the service_role key or DB password in code.
- GitHub owner: `alixia-dev`. Content: 80 roadmap titles from locked Roadmap
  V4; Days 2-8 are full lectures (standalone parent-topic intro, deep theory,
  exactly 10 vocab, hand-authored 16-question arena 4 types x4, Confusion
  Gate, theory PDF). Day 9+ are locked placeholders ("full lecture tayyar ho
  raha hai", no arena) until authored. Mid-arena progress is saved after
  every answered question (localStorage backup keyed user+day, plus the
  Supabase `arena_progress` table once `supabase/schema.sql` is re-run;
  the app works before that migration via localStorage alone).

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

## Live AI assistant (all users, no Muse needed)

The in-app Assistant / Any Doubt calls the Supabase Edge Function
`assistant` (`supabase/functions/assistant/index.ts`) via
`supabase.functions.invoke`. The function verifies the learner's JWT
(anonymous calls rejected), reads `GEMINI_API_KEY` from Supabase
secrets, and calls Gemini (`gemini-3.1-flash-lite` first,
`gemini-3.5-flash` fallback) with the ELI5 system prompt, level +
day/title context, and the last 2 exchanges. Basic per-user rate limit
30/hour (in-memory, best-effort). If the live call fails for any
reason, the app answers with the built-in ELI5 fallback + a note.
"Ask Muse (optional)" remains as a copy-to-clipboard extra; nobody
needs Muse for the assistant to work.

**One-time setup (required before live answers work):**

Option A — Supabase Dashboard (no CLI):
1. Dashboard → project `b1-mastermind` → **Edge Functions** → Deploy a
   new function → name it exactly `assistant` → paste the contents of
   `supabase/functions/assistant/index.ts` → Deploy. Keep **Verify JWT**
   ON (the function also verifies the user itself).
2. Edge Functions → **Secrets** (or Project Settings → Edge Functions
   → Secrets) → add secret: name `GEMINI_API_KEY`, value = the Gemini
   API key (from Google AI Studio). Save. The key goes ONLY here —
   never in the repo, frontend, or APK.
3. Test: log in to https://b1-mastermind.vercel.app → Assistant → ask
   a question → live ELI5 answer with no "unavailable" note. Function
   logs: Edge Functions → `assistant` → Logs.

Option B — Supabase CLI (from this folder):
```bash
supabase link --project-ref goiedamkziqcjavwrjom
supabase secrets set GEMINI_API_KEY=<paste-key-here>
supabase functions deploy assistant
```
(`supabase/config.toml` already sets `verify_jwt = true`.)

Until the function + secret exist, the app still works — assistant
answers come from the built-in ELI5 fallback with an "unavailable"
note. CORS allows `https://b1-mastermind.vercel.app` + localhost:8000.

## Pending / next
- Author remaining lectures from Day 9 (deep theory + 10 vocab + 16 arena
  per day) into `assets/content.js` `AUTHORED` map; keep the next day ready
  before it is needed. Re-run `supabase/schema.sql` once to add the
  `arena_progress` table (idempotent).
- Hören player + Schreiben checker from the Muse-hosted version are not yet
  ported; Exam view currently shows official format + phrase banks.

## Multi-level (2026-12-16)

- After login, new users choose level A1/A2/B1/B2 (A2+B1 live; A1+B2
  cards are tappable and show a "coming soon hai — filhaal A2 ya B1
  choose karo" notification, staying on the select screen), then one-by-one onboarding (start date, target/duration,
  daily minutes, days/week, rest day, goal) generates a personal dated
  schedule shown in Roadmap; editable in Profile, level switcher there too.
- A2 = Hamza's 65-day Master Roadmap; Days 1-5 full lectures, Day 6+
  locked placeholders until authored (rolling rule). B1 = 80 days,
  Days 2-8 full. Progress is separated per level in Supabase (`level`
  column, default 'B1' for existing rows) — re-run `supabase/schema.sql`
  for the multi-level migration; app falls back to localStorage profile
  + level-less writes before that.
- Existing B1 users keep B1 with 11 Dec 2026 → 28 Feb 2027 schedule,
  no forced onboarding.

## Date-based unlocking + per-user isolation (2026-12-16)

- Every lecture unlocks on **its date in the learner's own schedule**
  (chosen at onboarding, stored per level in `profiles.schedule`).
  Today/past = open; falling behind never re-locks — past-due lectures
  stay open for catch-up and the schedule does not shift on its own
  (reschedule is a Profile choice). Future lectures show title +
  "Unlocks on <date>" + parent-topic preview only (no theory/vocab/
  arena/PDF), unless already completed/in-progress, or the learner
  explicitly taps **Unlock early — study ahead** (confirm dialog;
  saved as `earlyUnlocks` in their own schedule). This applies to
  everyone, Hamza's B1 included (Day 7 unlocks 17 Dec 2026 unless he
  early-unlocks it).
- Progress, attempts, errors, vocab, arena resume, streak
  (`activity_days`) and resume state are all filtered/written by
  **user_id + level** in the app and protected by own-rows RLS in
  Supabase. An A2 learner's progress/streak/schedule is entirely
  separate from Hamza's B1. Logout/user-switch clears all in-memory
  state so nothing leaks between accounts on one device.
- Deploy: re-run `supabase/schema.sql` (adds `activity_days.level`,
  level-aware PKs for `activity_days`/`resume_state`) together with
  the app upload. Before that migration the app falls back to legacy
  writes for activity/resume and localStorage for schedule/early
  unlocks.

- Intro/login are universal before login/onboarding showing ALL levels
  (STUDENT, Gate A1 · A2 · B1 · B2, Boarding · Goethe A1–B2, Journey
  Your Pace, "A1–B2 Mastermind" copy/title/meta/manifest; Hamza's photo
  stays). After login +
  level choice the boarding card/Mission ID personalize to that learner's
  display name, gate = level, journey = 65/80 Tage.

## Colour theory + phone parity (2026-12-16)
- Cards everywhere: title orange only; date eyebrow / unlock line / meta soft white; icons teal. Roadmap teal side line + orange day circles unchanged.
- Phone (coarse pointer): opaque smoked cards/buttons/chips, no per-card backdrop blur; real blur only on fixed chrome (header pill, bottom nav, Any Doubt). No infinite shadow pulses on phone.

## Professional polish pass (2026-12-16)
Spacing/radius/shadow tokens, typography hierarchy, button/input states (incl. loading spinner), skeleton loading, icon+copy+CTA empty states, toast/sheet transitions, segmented onboarding progress, dashboard stat alignment, theory measure, arena selected/right/wrong marks, nav active states, profile grouping, 44px tap targets, focus-visible, safe-area, reduced-motion. Final v1 identity and colour theory unchanged; no feature/data changes.

## See Translation in arena (2026-12-16)
Every arena question has a small "See Translation" button under the
question: tap shows the English translation (`en` field on each question
in `assets/content.js` — B1 Days 2–8, A2 Days 1–5, plus the B1 Day 1
diagnostic), tap again hides it. No marks penalty; state resets on each
new question. Translations explain the sentence/instruction and key
words but deliberately do not gloss answer-bearing options (relative
pronouns, connectors, verb forms), so the grammar choice stays the
learner's. Future questions authored without `en` get a word-help gloss
fallback in `questionTranslation()` — still author `en` for new lectures.
Standalone only for now; Muse Space port later.
