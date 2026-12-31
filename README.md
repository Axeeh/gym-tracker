# Rep

A calm, offline-first gym log built for your phone. Open today's workout, find every set pre-filled with your last weights and reps, adjust only what changed, and check sets off with one thumb.

Live at **[la-mia-scheda-gym.netlify.app](https://la-mia-scheda-gym.netlify.app)**.

- **iPhone (Safari):** open the link, tap **Share → Add to Home Screen**, then launch Rep from the home screen icon.
- **Android (Chrome):** open the browser menu and tap **Install app** or **Add to Home screen**.

> [!NOTE]
> On iOS, a home-screen PWA keeps its own storage separate from Safari. Install the app before logging your first workout.

## Features

- **Flexible workout plans** — Start from the built-in Push / Pull / Legs template, build your own split from a 130+ exercise catalog with muscle-group filters and custom exercises, or restore a backup.
- **Fast one-handed logging** — Sets are pre-filled from your previous session. Weight changes propagate to following unticked sets (preserving pyramids), and checking a set with empty reps automatically fills your rep target.
- **Supersets & bodyweight** — Native support for paired exercises (two entries per set) and bodyweight movements with optional added load.
- **Double-progression hints** — Suggests when to bump the weight once you hit your rep target across all sets or repeat the same load for two sessions in a row.
- **Auto-saving forgotten sessions** — Workouts left open for 2 hours after the last checked set are saved automatically at that timestamp, with an option to reopen them.
- **Progress tracking** — Whole-day percentage progress (equal-weighted Epley score combining weight and reps), individual exercise charts (progress, max weight, total reps), and selectable time windows (`1 wk`, `1 mo`, `3 mo`, `All`).
- **Workout corrections** — Open a saved workout in History and tap the pencil beside an exercise to fix weights or reps, add a missed set, or remove an extra one. Changes apply on Save and leave the plan and workouts in progress intact.
- **Session history & vector PDF exports** — Browse past sessions grouped by month and export clean A4 vector PDFs for individual workouts or full-day progress charts — generated entirely on device with zero external PDF libraries.
- **Share plans via link** — Generate a compact, compressed URL that imports days and exercises onto another phone without ever exposing your weights or workout history.
- **Bilingual UI (Italian & English)** — Switch language anytime in **Plan → Settings** (and on the Welcome screen).
- **Offline & private by design** — No accounts, no backend, no analytics. Everything is stored locally on your phone (`localStorage`) and precached via a build-generated service worker.

## Privacy & Data Storage

Rep runs 100% client-side. Your workout plans, drafts, and session history never leave your phone unless you explicitly export a JSON backup, export a PDF, or share your plan structure via link (shared links never contain weights or history).

Because browser storage can be cleared if you uninstall the app or reset browser data, export a JSON backup periodically from **Plan → Your data → Export backup**.

## Tech Stack

- **Vite 8** + **React 19** + **TypeScript**
- Hand-written CSS using **OKLCH** color tokens with automatic dark and light themes (`src/styles.css`, `src/workout.css`)
- **Lucide** icons + 27 original 48×48 SVG exercise pictograms (`src/icons.ts`)
- Custom zero-dependency PDF 1.4 writer (`src/pdf.ts`) and `deflate-raw` plan link codec (`src/share.ts`)
- Custom build-time precaching service worker (`vite.config.ts`)
- **Vitest** unit test suite (`src/logic.test.ts`)

## Getting Started

Requires **Node.js 22+** and **npm**.

```bash
git clone https://github.com/Axeeh/gym-tracker.git
cd gym-tracker
npm install
npm run dev
```

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite dev server on `http://localhost:5180` |
| `npm test` | Run the Vitest unit test suite |
| `npm run build` | Run TypeScript typechecking and build production assets into `dist/` |
| `npm run preview` | Serve the production build on `http://localhost:5181` (required to test the service worker) |
| `npm run icons` | Regenerate `public/` PWA icons from `scripts/icon-master.png` (requires Python 3 + Pillow) |

## Project Structure

```text
├── public/                 # Web manifest and generated PWA icons
├── scripts/
│   ├── icon-master.svg     # Master vector icon artwork
│   ├── icon-master.png     # Rasterized master icon
│   └── icons.py            # Regenerates public/ icons with Pillow
├── src/
│   ├── App.tsx             # Root shell, tab bar, auto-close hook, import & summary sheets
│   ├── i18n.ts             # Type-safe Italian / English localization store
│   ├── types.ts            # Persisted data model (AppState v1)
│   ├── store.ts            # localStorage-backed state store (useSyncExternalStore)
│   ├── logic.ts            # Pure workout, progression, auto-close, and progress-chart logic
│   ├── catalog.ts          # Bilingual exercise catalog, search, and day-name suggestions
│   ├── seed.ts             # Empty initial state and Push / Pull / Legs template
│   ├── icons.ts            # Original 48x48 exercise pictograms and name-matching rules
│   ├── format.ts           # Locale-aware number, date, set, and plain-text formatting
│   ├── backup.ts           # JSON backup export and validation
│   ├── share.ts            # Compressed URL plan encoder/decoder and history re-linker
│   ├── pdf.ts              # Zero-dependency A4 vector PDF generator (workouts & progress)
│   ├── device.ts           # Hash router, Screen Wake Lock hook, and PWA install detection
│   ├── flash.ts            # Transient UI stores (toasts, result sheet, import sheet)
│   ├── ui.tsx              # Shared controls (Sheet, NumberField, StepField, Seg, Stepper, Pictogram)
│   ├── styles.css          # OKLCH tokens and shared screen styles
│   ├── workout.css         # Home and Workout screen styles
│   ├── logic.test.ts       # Vitest unit tests
│   └── screens/            # Welcome, Home, Workout, Progress, History, Plan, Builder, Picker, AddExercises
├── AGENTS.md               # Architecture notes and engineering invariants
├── CONTRIBUTING.md         # Contribution guidelines
├── PRODUCT.md              # Product goals, brand personality, and accessibility bar
├── ROADMAP.md              # Open ideas under consideration
└── LICENSE                 # MIT License
```

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request, and check [ROADMAP.md](ROADMAP.md) for ideas under consideration.

## License

Released under the [MIT License](LICENSE).
