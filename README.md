# TVA Archival Desk // Road to Avengers: Doomsday

An interactive, spoiler-safe guide to every movie, series, character, reality, and post-credits clue leading into **Avengers: Doomsday** (December 18, 2026) — designed with a tactile 1970s TVA detective-desk aesthetic so newcomers and longtime Marvel fans alike can catch up in minutes.

## What It Does

- **Home Desk & 60-Second Story Projector**: A 5-slide visual briefing explaining how Loki's World Tree, Monica Rambeau's X-Men rift, the Fantastic Four's Earth-828 escape, two rival Avengers teams, and Doctor Doom converge.
- **"Am I Ready for Doomsday?" TVA Clearance Ticket**: Tap the 12 core catch-up titles you have seen to stamp your TVA clearance rank (`VARIANT ROOKIE` -> `LOOM MASTER`), estimate remaining watch hours, and copy a personal catch-up ticket.
- **Watch Order (Timeline Reel)**: Browse all 99 MCU, Defenders, and pre-Phase-1 legacy releases in story chronological or release order, switch between List and Poster Wall views, or filter down to the **Beginner 12-Title Path**.
- **Multiverse Web & Path Tracer**: Explore 4 guided **Story Maps** (*4 Colliding Worlds*, *Doom's Targets*, *How X-Men Cross Over*, *Earth-616 Rival Teams*), click any node to focus on its connections, or switch to **Connect Two Dots** to trace the shortest documented link between any two entries.
- **Cast & Teams**: Flip through Polaroid mugshots with paperclipped **Variant Notes** (explaining shared actors and multiverse variants like Doctor Doom / Tony Stark or the three Spider-Men), or open **Faction Dossiers (8)**.
- **Red-String Evidence Board**: Investigate plot threads and post-credits clues pinned to a detective corkboard with red-string links from origin release to *Doomsday* impact.
- **Realities & Places Atlas**: Inspect 16 tracked multiverse planes and 12 key landmarks with custom Silver-Age comic location plates.
- **Spoiler Shield, Theory Layer & Release-Day Lockdown**: Redact plots for titles you have not watched yet (`REDACT UNWATCHED`), keep unconfirmed speculation separated (`THEORY LAYER`, off by default), and automatically enable a *Doomsday* spoiler lockdown on December 18, 2026 until you unlock it.

## Data Sourcing & Verification

- Written continuity, cast confirmations, and release dates are stored statically in TypeScript under `src/data/` and verified against automated tests in `tests/facts.test.ts`.
- External dossier citations link strictly to Tier-1 official and trade sources (`marvel.com`, `disneyplus.com`, `variety.com`, `hollywoodreporter.com`, `deadline.com`, `ew.com`) — never community-editable wikis.
- Movie posters and actor portraits are fetched client-side via the Wikimedia API (or an optional user-supplied TMDB v3 key stored locally in browser `localStorage`).

## Local Development & Verification

```bash
npm ci
npm run dev            # Start local dev server
npm run typecheck      # TypeScript check
npm test               # Run integrity, facts, logic, and a11y test suites
npm run verify:sources # Verify Tier-1 citation URLs return HTTP 200
npm audit --audit-level=high
npm run build          # Production Vite build into dist/
npm run preview        # Preview the production bundle locally
```

## Security & Publishing

- Built as a 100% static client-side app (no backend database, no tracking analytics, no server-side API secrets) ready for **GitHub Pages** via `.github/workflows/deploy.yml`.
- Includes a strict `<meta http-equiv="Content-Security-Policy">` policy in `index.html`, `https://`-only citation link validation, 100 KB JSON backup import size caps, `robots.txt`, and a custom `404.html` fallback.
