# Contributing to Rep

Thank you for your interest in contributing to **Rep**! Whether you are fixing a bug, improving accessibility, expanding the exercise catalog, or proposing a new feature, this guide will help you get started smoothly.

## Project Philosophy

Before writing code, please read [PRODUCT.md](PRODUCT.md) and [AGENTS.md](AGENTS.md). Rep is intentionally minimal and opinionated:

- **Calm, focused UI** — Clean typography, generous spacing, no cards around ordinary lists, no badges, and no gamification noise.
- **One thumb at the gym** — The Workout screen is the heart of the app. Primary actions must remain predictable and fixed in place across sets; nothing should jump, auto-open, or auto-scroll unexpectedly.
- **Privacy and offline first** — No accounts, no backend, no third-party trackers. Everything works offline with local storage.
- **Accessibility matters** — Maintain WCAG AA contrast in both dark and light themes, minimum 44px tap targets (50px for inputs), accessible labels, keyboard support on charts, and `prefers-reduced-motion` support.

## Getting Started

1. Fork the repository on GitHub and clone your fork locally.
2. Make sure you have **Node.js 22+** and **npm** installed (this project uses `npm`, not `pnpm` or `yarn`).
3. Install dependencies and start the development server:

```bash
npm install
npm run dev
```

4. Run the test suite and production build to confirm everything passes:

```bash
npm test
npm run build
```

To test the production service worker locally, build first and serve with preview:

```bash
npm run build && npm run preview
```

## Conventions

### Language & Localization

- **Code, comments, tests, documentation, commits, and pull requests must be written in English.**
- The app UI is **bilingual (Italian and English)**, managed in `src/i18n.ts`. Any PR that adds or changes user-visible UI copy must update **both** `it` and `en` dictionaries. TypeScript enforces key parity at build time.
- Any PR that adds exercises to `src/catalog.ts` must provide both `name` (Italian) and `nameEn` (English), verify unique IDs and names in both languages, and assign a valid `Group` and `IconKey`.

### Data Compatibility Guardrails

User workout history lives strictly in `localStorage` on each person's phone, so backward compatibility is non-negotiable:

- **Never change the storage key (`scheda.v1`) or break the `AppState` `v: 1` shape** without adding a safe migration in `normalizeState` (`src/logic.ts`).
- **Keep persisted string keys stable:** `ColorKey` values (`corallo`, `blu`, `verde`, `viola`, `giallo`, `rosa`), `IconKey` names in `src/icons.ts`, and existing `CatalogItem.id` values in `src/catalog.ts`.
- **Keep share-link compatibility:** existing `#/importa/<token>` links and wire format `v1` in `src/share.ts` must continue decoding cleanly.
- **Preserve the superset invariant:** superset exercises store `parts: [A, B]` and every logged/draft set holds one `Entry` per part. Any new feature touching sets (charts, records, exports, summaries) must handle both single exercises and supersets.
- **Never commit personal data:** personal backups or local seed files belong outside git (see `.gitignore`).

### Code Style

- Keep pure domain logic in `src/logic.ts` (and cover new behavior with unit tests in `src/logic.test.ts`).
- Avoid adding runtime dependencies unless clearly justified — the bundle is downloaded and cached on mobile devices.
- Never return `window.scrollTo()` directly from a concise arrow function inside `useEffect` (some browsers return a Promise, which React treats as a broken cleanup function). Always use braces: `useEffect(() => { window.scrollTo(0, 0) }, [...])`.

## Verification Checklist

Before opening a pull request, please verify:

1. `npm test` passes with zero failures.
2. `npm run build` succeeds cleanly (TypeScript typecheck + Vite production build).
3. Test in a mobile viewport (~375px width) in **both dark and light color schemes** and **both Italian and English** across the screens you touched:
   - First launch (`localStorage.removeItem('scheda.v1')`)
   - Plan builder
   - Home screen
   - Active workout (including checking a set and a superset)
   - Progress screen (whole day and single exercise)
   - Plan editor (days list, single day, and Settings language switch)

## Submitting Changes

- **Bug reports:** Open a GitHub issue with clear steps to reproduce, device/browser info, and screenshots if relevant.
- **Feature proposals:** For larger changes, open an issue first to discuss the design and check [ROADMAP.md](ROADMAP.md) to avoid duplicated effort.
- **Pull requests:** Keep PRs focused on a single change, explain *why* the change is needed, and include screenshots for visual changes (dark and light mode).

## License

By contributing to Rep, you agree that your contributions will be licensed under the [MIT License](LICENSE).
