# LineLab — Problem Summary

## App
LineLab is a Linemate-style prop research tool (NBA/NFL) showing hit rates for alternate lines (over only).
- Frontend: React + Vite
- Backend: Node.js HTTP server + SQLite (node:sqlite)
- Data sources behind adapter modules (server/src/adapters)

## Current Issues

### 1. NFL recommended props show backup players instead of starters
The recommended-nfl endpoint sorts by average stat, so backup QBs (Stidham, Minshew, Bagent) with inflated garbage-time stats rank above starters (Mahomes, Hurts, Burrow). Need to filter to starters only or sort by a composite that favors real starters.

### 2. Team ranks for NFL show wrong values
The NFL ranks use ESPN standings (PF/PA) which works, but the display shows wrong labels. Need to verify W-L and PF/PA display correctly.

### 3. Data is from ESPN (live) but some endpoints are slow
- The recommended-nfl endpoint processes 766 players, which takes ~30s. Need to optimize.
- The board endpoint returns many duplicate props (deduped but still noisy).

### 4. NFL players have synthetic game logs
The espnNflAdapter fetches real rosters from ESPN but generates synthetic game logs. Real NFL stats would require parsing ESPN box scores (complex). The user wants real stats.

### 5. Network issues
- All live APIs (ESPN, BigBalls, API Ninjas, stats.nba.com) are sometimes blocked on the user's machine.
- The app falls back to bundled/mock data when APIs fail.
- The user's Node process sometimes can't resolve DNS (ENOTFOUND) even though curl works.

### 6. UI issues
- The Daily Board shows too many props (grouped by sport then team, but still noisy).
- The Player page default lines are sport/stat-aware but may not match real player averages.
- The "Min hit rate" filter was removed but the user still sees it (cached build).

### 7. Vercel deployment
- Deployed on Vercel but the serverless function has issues (ESM require error — fixed).
- SQLite DB is ephemeral on Vercel.
- First request may take 30-60s (ESPN warm-up).

### 8. GitHub push protection
- .env contains API keys (Groq, etc.) that trigger GitHub secret scanning.
- Need to ensure .env is in .gitignore and not committed.

## What Works
- NBA data from ESPN (real rosters, real game logs, real team ratings)
- NFL data from ESPN (real rosters, synthetic game logs)
- Daily Board with props (mock odds fallback)
- Weekly PRA watchlist with opponents
- Player page with hit rates, game log chart, opponent splits, predictions
- Team page with top players by minutes and W-L/PF/PA

## What Needs Fixing
1. Filter NFL recommended props to starters only (not backups).
2. Add real NFL game logs from ESPN box scores (or Sportradar).
3. Optimize recommended-nfl endpoint (too slow).
4. Clean up .env from git history (already done via orphan branch).
5. Add injury-based roster updates (ESPN injury report integration started).

## Environment
- macOS, Node v24, Python 3.15
- Backend: port 4000
- Frontend: Vite on port 5173
- Data source: ESPN live (when network allows)

## Files
- server/src/adapters/nba/espnNbaAdapter.js (live NBA data)
- server/src/adapters/nfl/espnNflAdapter.js (live NFL rosters, synthetic logs)
- server/src/index.js (routes)
- client/src/App.jsx (UI)
- server/src/data/nbaRosters.js, nflRosters.js (bundled fallback)
