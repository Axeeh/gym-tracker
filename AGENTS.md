# Rep (gym tracker)

## Scope

Open-source, offline-first gym log PWA built for the phone — replacing handwritten notes and
usable by anyone from the same static link, with each device keeping its own local data.
First launch asks where to start (ready-made Push / Pull / Legs plan, build your own from
the exercise catalog, or restore a backup). Then sets of weight + reps, full session history,
progress charts, progression hints, vector PDF export, link-based plan sharing, and an in-app
plan editor. Bilingual UI (**Italian** default for now, switchable to **English** in
Plan → Settings and on Welcome), calm tone, no jargon. No accounts, no backend, no analytics.

Code, comments, tests, documentation, commits, and PRs are written in **English**.

Stack: Vite 8 + React 19 + TypeScript, hand-written CSS with OKLCH tokens (`src/styles.css`
for tokens, shared components, and secondary screens; `src/workout.css` for Home and
Workout), `lucide-react` icons, Vitest for the logic. npm, not pnpm.

## Commands (run from this folder)

- `npm run dev`: dev server on port 5180 (launch config `gym-tracker` at workspace root)
- `npm run build`: typecheck + production build into `dist/`
- `npm run preview`: serve the build on 5181 (launch config `gym-tracker-build`); the only
  way to test the service worker, which is registered in production builds only
- `npm test`: Vitest on `src/logic.test.ts`
- `npm run icons`: regenerate `public/` icons with Pillow (`scripts/icons.py`)

## Architecture

- `src/i18n.ts`: type-safe Italian / English localization store (`localStorage` key
  `scheda.lang`, defaults to `'it'`), exposed through `useI18n()` / `useLang()` / `setLang()`.
  Stored separately from `scheda.v1` so importing a backup never overrides the device language.
- `src/types.ts`: data model. `src/seed.ts`: `freshState()` (empty, `onboarded: false`,
  shows the Welcome screen), `templateDays` / `templateDaysFor(lang)` (Push / Pull / Legs plan
  **without** weights; rep ranges like "6–8" became a single target, the upper bound), and
  `noteSessions()`.
- Personal starting weights are **not** in the app: gitignored local scripts/backups
  (`dati/`, `scripts/scheda-alessio.ts`) remain local only. Keep all personal numbers out of
  `src/`, as the repository and bundle are public.
- `src/catalog.ts`: bilingual exercise catalog (id, Italian + English names, muscle group,
  icon, default sets / target / rest / step, search aliases). `fromCatalog` keeps the catalog
  id as exercise id when free, so a rebuilt plan reconnects to its history. `suggestedGroups`
  maps day names (Push, Pull, Legs, Upper, Lower...) to muscle groups for the picker's
  "Suggested" / "Consigliati" filter.
- `src/screens/Welcome.tsx` (first launch, includes compact `IT` / `EN` switch),
  `Builder.tsx` (`#/crea`: days, then exercises per day, then summary; replaces the plan,
  keeps history, reuses day ids by name), `AddExercises.tsx` (`#/scheda/aggiungi/<dayId>`),
  both built on `Picker.tsx`.
- `src/logic.ts`: pure functions (prefill from the last session, progression hint, next
  day in rotation, records, chart series, backup validation). Covered by tests.
- `src/store.ts`: one `AppState` in `localStorage` key `scheda.v1`, exposed through
  `useSyncExternalStore`. Every action writes immediately; the in-progress workout
  (`drafts[dayId]`) survives closing the app mid-session. A draft opened but never touched
  does not count as started (`isStarted`): Home ignores it.
- `src/icons.ts`: the exercise pictograms, original line drawings on a 48×48 grid (data
  only: `d`, thin cable strokes, head circles, Italian + English labels), `guessIcon` picks
  one from the exercise name, `iconFor` prefers the icon chosen in the editor. To review them
  as an image, write a small sheet SVG from `ICONS` and render it with `rsvg-convert`.
- `src/screens/Plan.tsx`: `Plan` (`#/scheda`) lists the days as full-width `.plate` blocks
  stacked vertically (name, count, pictograms of its exercises), followed by plan actions,
  **Your data** (backup export/import, copy as text), and **Settings** (language switcher);
  `PlanDay` (`#/scheda/<dayId>`) holds that day's exercises and day editor.
- `src/screens/`: Home, Workout, History, Progress, Plan. Hash routing (`#/allenamento/push`,
  with English aliases also accepted in `parseHash`) so it works on any static host.
- `vite.config.ts` emits `dist/sw.js` with the precache list of the build (offline in
  the gym). The cache name changes with every build. Never write the page into the cache at
  runtime: new HTML without its assets opens blank offline.

## Rules

- **Data lives only on the phone** (`localStorage`). Never change the storage key (`scheda.v1`)
  or the `v: 1` shape without a migration in `normalizeState`. Keep persisted keys (`ColorKey`,
  `IconKey`, existing `CatalogItem.id`) and share-link wire format `v1` stable.
  Backup = export/import JSON from the Plan tab.
- Supersets are exercises with `parts: [A, B]`; every set holds one entry per part.
  Keep that invariant in any new feature (charts, text export, PDFs, records).
- A set is saved only when ticked; ticking with empty reps fills in the target.
- **Auto-close.** Two hours after the last ticked set (`STALE_MS`, `staleSessions` in
  `logic.ts`), a forgotten workout is saved automatically. A closed PWA cannot run timers, so
  `useAutoClose` in `App.tsx` checks on open, on return to the foreground, and every minute.
  The session is dated at the last ticked set (`draft.lastDoneAt`), including on manual Finish.
  Reopening sets `reopenedAt`, which delays the next auto-close and preserves the date.
  Without ticked sets, nothing is saved and the draft stays open.
- Changing a weight carries it to following unticked sets that had the same weight
  (`applyEntry` in `logic.ts`); reps never propagate.
- **Workout screen.** One exercise is open at a time (`ExerciseBlock`); the others are
  full-width rows. Inside it, the cells pick a set and the solid day-colored block
  (`.plate.current`) edits it. The block has a fixed height and the opened exercise scrolls
  under the top bar so the primary CTA stays at the same point on screen (supersets are
  taller): keep it that way. Nothing opens or scrolls by itself; the next exercise opens on
  tap. A second tap within 450 ms is ignored. Cells show only real values; an empty rep target
  is a lighter placeholder in the block.
- "Remove set" / "Togli serie" (`dropSet` in `logic.ts`) removes the last unticked set so a
  logged set is never lost; only when all are ticked does it remove the last one. At least one
  set stays.
- **Progress** opens on the whole day ("All exercises" / "Tutti gli esercizi", first entry of
  the select; no `exId`): average % progress plus one row per exercise; tapping opens its
  detail, tapping the day goes back.
  - Combined progress (`strengthSeries` in `logic.ts`) counts weight and reps together
    (Epley), each set against the same set slot of earlier workouts, so one more rep at the
    same weight is an improvement. Only planned sets count; bodyweight uses a fixed 75 kg plus
    added load; weight and reps each start from the first time they were logged (imported notes
    have no reps).
  - `dayProgress`: every exercise weighs the same, a skipped one holds its last value, one
    added later starts at 0, and one done only once is left out. Never sum kg across exercises
    there: a skipped leg press would look like a loss.
  - Never stack two grey `Seg` bars under the chart: period and superset part are `quiet`
    (no bar).
  - Period (`inRange`): the comparison baseline is the last workout **before** the period,
    otherwise "1 wk" would almost always hold a single workout. The PDF export ignores the
    period filter.
- Day colors: `[data-color]` tokens in `styles.css`, validated with the dataviz palette
  script (dark L 0.67, light L 0.62). Chart marks use `--day`; text never uses it.
- **Look.** Lists sit on the ground with thin dividers, no cards (only exception: the days in
  Plan, solid color blocks); pictograms have no tile; buttons are neutral. The day color
  appears only as the solid block (`.plate`: day to start on Home, days in Plan, current set
  in Workout), the dots, the week strip, and the chart line. No helper text that restates a
  label, no badges, never two sheets open.
- On macOS with iCloud, `node_modules` may be a symlink to `node_modules.nosync/`. `npm install`
  replaces the symlink with a real folder: afterwards run
  `mv node_modules node_modules.nosync && ln -s node_modules.nosync node_modules`.
  `resolve.preserveSymlinks` in `vite.config.ts` makes the dev server work with it.
- **Public** git repo: `github.com/Axeeh/gym-tracker` (own `.git` in this folder, ignored by
  any parent workspace repo). MIT licensed (`LICENSE`, `CONTRIBUTING.md`). Personal backups
  (`dati/`, `scripts/scheda-alessio.ts`) are gitignored on purpose: never commit personal data.
- Live at **https://la-mia-scheda-gym.netlify.app** (Netlify site `la-mia-scheda-gym`,
  team "Axeeh's team"). Hosting headers and build settings live in `netlify.toml`.
  Update = push to `main` on GitHub: Netlify runs `npm test && npm run build` (Node 22) and
  publishes `dist/`; a failing test stops the deploy and keeps the previous version online.
  Manual fallback: `npm run build` then `netlify deploy --prod --dir dist` from this folder
  (the site link lives in gitignored `.netlify/`). **Never change the site address**: every
  phone's data is tied to it, and a new address means starting from zero. On iOS the home
  screen app has storage separate from Safari, which is why Welcome tells people to install
  first.
- In some Chromium builds, `window.scrollTo()` returns a Promise: never return it from a
  `useEffect` arrow without braces (React treats it as a broken cleanup and the screen goes
  blank).

## Verify before done

`npm test`, `npm run build`, then check the dev server at mobile width (375) in dark and
light modes (in both Italian and English): first launch (clear `localStorage` key
`scheda.v1`), the builder, home, a workout with a ticked set, a superset, the progress chart,
and the plan editor (days list + Settings language switch, then one day).
