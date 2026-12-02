# LineLab — Problem Summary

## App
LineLab is a Linemate-style prop research tool (NBA/NFL) showing hit rates for alternate lines (over only).
- Frontend: React + Vite (port 5173)
- Backend: Node.js HTTP server + SQLite (port 4000)
- Data sources behind adapter modules (server/src/adapters)

## Current Issues

### 1. ~~Vercel FUNCTION_INVOCATION_TIMEOUT (504 Gateway Timeout)~~ — FIXED (pending redeploy)
- Symptom: homepage + `/api/trending`, `/api/recommended-nfl`, `/api/recommended-pra`, `/api/board?sport=NFL...` all returned `FUNCTION_INVOCATION_TIMEOUT` (Vercel Hobby plan limit: 10s max).
- Root causes found & fixed in code:
  - All outbound `fetch` calls now use `AbortSignal.timeout(15s)` (SharpAPI, MoviOdds, BigBalls, The Odds API, Kalshi, kashi.io, debug routes) — some were hanging forever with no timeout.
  - Added in-memory response cache (`respCache`, 45s TTL) — read key was `/api/<path>?<query>`, write keys were logical keys → **fixed to full-URL keys** so caching actually hits (verified locally with fast repeat calls).
  - Added in-memory caches (30 min TTL) for `listPlayers`, `getGameLogs`, `getSchedule` in dataService.
  - Limited player loops (recommended-pra: 20, recommended-nfl: 40, trending: 60) to avoid long loops.
  - Board: parallelized per-player log fetch with `Promise.all`.
- Status: fixes committed (`c9e77e4`, `1be92b6`... actually `1be6c50` latest). **Must redeploy on Vercel for fixes to go live** — currently deployed build is stale.

### 2. ~~Frontend crashes~~ — FIXED (pending redeploy)
- `ReferenceError: initialTeam is not defined` — EVPage was copy-pasted from BoardPage and kept `useState(initialTeam || '')` / `useState(initialGame || '')` without declaring those props. Fixed → `useState('')`.
- `ReferenceError: teamFilter is not defined` — PlayerPage used `teamFilter`/`setTeamFilter` in JSX but never declared the state. **Fixed** this session (added `const [teamFilter, setTeamFilter] = useState('');`).
- `gameFilter`/`initialGame` — BoardPage already had proper state.

### 3. ~~Mobile UI~~ — FIXED (pending redeploy)
- Page was still "sliding" (horizontal overflow) and boxes off screen on mobile.
- Fixed via CSS: `html, body { overflow-x: hidden }`, `.app { overflow-x: hidden }`, mobile `@media (max-width: 768px)`: `table { display:block; overflow-x:auto }`, `.panel { overflow-x: auto }`, `.grid > * { min-width: 0 }`, `.card { overflow-wrap }`, `.app { display:block; width:100% }`, sidebar/main full width on mobile.

### 4. Welcome screen logo — FIXED (pending redeploy)
- Extra/too-big logo pic at top of homepage: reduced `Logo2.png` to `maxWidth: 140` and h1 to `fontSize: 34`.

### 5. `/api/props` — FIXED
- New endpoint for props based on a specific date's games (model + real odds merged).
- Live testing found `sp is not defined` (variable scoped inside loop, used in response key) → **fixed** (`1fe92b6`).

### 6. "View props for specific game" — FIXED (pending redeploy)
- Games page → "View props" now sets board date (`boardDate`) + game filter → Board shows props for that game.

### 7. Cheatsheet not working — likely fixed (pending redeploy)
- Was probably failing due to board 504s / stale build. Board backend now fixed; needs redeploy.

### 8. `/api/notes` → 401 Unauthorized
- Frontend calls `/api/notes` → backend proxies to kashi.io (`KASHI_API_KEY`). 401 is relayed from upstream — likely invalid/missing key or kashi-side auth. Frontend error only (graceful).

### 9. Known remaining backend slowness (NFL recommended)
- `/api/recommended-nfl` still returned 504 on the deployed (stale) build; with new caches/timeouts/limits it should pass now — verify after redeploy.

## Older Known Issues (still open / context)
1. NFL recommended props show backup players instead of starters (sorted by avg stat; backups with garbage-time stats rank above Mahomes/Hurts/Burrow). Need starter-only filter or composite sort.
2. NFL players have synthetic game logs (ESPN rosters real, logs synthetic — needs box-score parsing for real).
3. Team ranks for NFL show wrong values / display issues.
4. Network issues: some live APIs blocked; DNS flakiness; app falls back to bundled/mock data.
5. GitHub push protection: .env contains API keys.

## What Works
- NBA data from ESPN (real rosters, real game logs, real team ratings)
- NFL data from ESPN (real rosters, synthetic logs)
- Daily Board with props (real sportsbook odds via SharpAPI etc.)
- Weekly PRA watchlist, Player page (hit rates, splits, predictions), Team page, EV, Cheatsheet, Games, Trending, Kalshi, Notes, Learn.

## Environment
- macOS, Node v24, Python 3.15
- Backend: port 4000 · Frontend: Vite port 5173
- Data source: ESPN live (when network allows)

## Files
- server/src/adapters/nba/espnNbaAdapter.js, server/src/adapters/nfl/espnNflAdapter.js, odds/*
- server/src/index.js (routes incl. /api/board, /api/props, /api/trending, /api/recommended-*)
- server/src/services/dataService.js (caches)
- client/src/App.jsx (pages; EVPage/PlayerPage/Cheatsheet state fixes)
- client/src/styles.css (mobile overflow fixes)
