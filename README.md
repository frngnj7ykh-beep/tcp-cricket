# Tamarind Cricket Players (TCP) — Live Cricket Scorer

A mobile-first Progressive Web App (PWA) for live cricket scoring, ball-by-ball scorecards, season leaderboards, match-day team picking, and 3D coin toss — backed by Firebase Firestore with offline resilience.

## Features

- **Live Scoring Engine**: Runs, Wides, No-Balls (counts ball faced + triggers **Free Hit**), Byes & Leg-Byes (do **not** break maiden overs), Wickets with delivery type (Legal / Wide / No-Ball / Bye / Leg-Bye), **Run Out crossing** strike swap, **Retired Hurt** vs **Retired Out**, **Obstructing the Field**, **Last Batter Stands**, **Max Overs per Bowler**, **Powerplay Overs**, **Projected Score**, and **Super Over** for tied matches.
- **Cross-Innings Undo**: Undo safely across innings breaks and match completion while clearing stale targets.
- **1-Scorer Lock & Offline Safety**: Atomic Firestore transactions, server-clock offset calibration, safe Take Over flow (pulls latest Cloud scores before claiming), CSS + JS lock enforcement across all scoring/batter/match controls, and read-only viewer protection during network errors.
- **Scalable Split Firestore Sync**: Active/dirty matches sync individually under `tcp_cricket/state/matches/{matchId}` with automatic legacy-doc fallback under 650 KB so histories never hit Firestore's 1 MiB limit.
- **Stats & Awards (`stats.js`)**: Orange/Purple Cap, MVP Player of the Match awards (excludes live matches by default with an **Include Live** toggle), split **Catches / Stumpings / Run Outs** (including assisted `A / B` run outs), **100s / 5W / Ducks**, **Recent Form**, **Teams & Head-to-Head** standings, **Player Alias Merger**, and **CSV Export**.
- **Match-Day Tools**:
  - **Team Picker (`team-picker.js`)**: Persisted attendance draft, auto-shuffle, admin-guarded pool edits with confirmation, WhatsApp share, and clean handoff into Match Setup.
  - **3D Coin Toss (`toss.js`)**: Crypto-backed 50/50 flip with `prefers-reduced-motion` support and direct handoff into Match Setup.
  - **Hand Over Bat (`batter-fix.js`)**: Quick retire-and-replace or wrong-batter correction with undo snapshots and lock awareness.
  - **Player Tags (`players-roles.js`)**: `BAT` / `BOWL` / `AR` / `WK` badges synced across devices.
  - **Role Manager (`roles.js`)**: Super Admin vs Scorer role tiers.
- **Charts & Sharing**: Zero-dependency inline SVG **Manhattan** (runs/over + wickets) and **Worm** (cumulative comparison) charts, WhatsApp summaries (with Player of the Match), and canvas image export.
- **Offline PWA**: Service Worker (`sw.js`) caches the app shell (`index.html`, JS add-ons, icons, pinned Firebase SDKs) with raster `192px`, `512px`, and `maskable` icons plus **Screen Wake Lock** for scorers.

## File Structure

| File | Purpose |
| --- | --- |
| `index.html` | Core UI, scoring engine, split Firestore sync, charts, Wake Lock, and `__TCP_SYNC_BRIDGE__` |
| `sync-guard.js` | 1-scorer lock, server-clock offset calibration, and mobile rollback shield |
| `stats.js` | Career stats, MVP awards, H2H, alias merger, CSV export |
| `roles.js` | Super Admin / Scorer role management UI |
| `players-roles.js` | Player role badges (`BAT`/`BOWL`/`AR`/`WK`) |
| `batter-fix.js` | Hand Over Bat & wrong-batter correction |
| `team-picker.js` | Master player pool & match-day team picker |
| `toss.js` | Standalone 3D coin toss |
| `sw.js` | Offline-resilient Service Worker |
| `manifest.json` | PWA web manifest |
| `icon.svg`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` | App icons |
| `firestore.rules` | Reference server-side Firestore security rules |
| `tests/regression.test.js` | Automated Node.js unit & regression test suite |

## Running Locally

```bash
python3 -m http.server 8080
```

Open `http://localhost:8080` in your browser. Without network access to Firebase, the app automatically runs in **Local Mode** using `localStorage`.

## Running Tests

Requires Node.js 18+ (zero npm dependencies):

```bash
node --test tests/regression.test.js
```

## Deploying Firestore Rules

```bash
firebase deploy --only firestore:rules
```

When deploying changes to external `.js` files, bump both:
1. `v` in `index.html` (bottom script loader)
2. `CACHE_NAME` in `sw.js`
