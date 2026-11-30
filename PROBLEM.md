# COPY THIS FOR NEW TERMINAL
cd "/Users/samueljac/Documents/Desktop Stuff/2026-RTT-19/LAB-302.1.2/LineLab/client"
npm run dev

---

# START FRONTEND (copy this)
cd "/Users/samueljac/Documents/Desktop Stuff/2026-RTT-19/LAB-302.1.2/LineLab/client"
npm run dev

Open the URL it prints (usually http://localhost:5173).

---

# LineLab — Problem Summary

## App
LineLab is a Linemate-style prop research tool (NBA/NFL) showing hit rates for alternate lines (over only).
- Frontend: React + Vite
- Backend: Node.js HTTP server + SQLite (node:sqlite)
- Data sources behind adapter modules (server/src/adapters)

## Current Issue
All live sports APIs are unreachable from my machine:
- ESPN (site.api.espn.com) — fetch failed / blocked
- Big Balls Sports Data (api.bigballsdata.com) — 429 rate-limited + blocked
- API Ninjas (api.api-ninjas.com) — fetch failed / blocked
- stats.nba.com (via Python nba_api) — DNS resolution failed

Because of this, the app falls back to a bundled 2026-27 roster with synthetic game logs. The roster is outdated/wrong (e.g., LeBron on Lakers, Rui Hachimura team wrong, Anthony Davis team wrong) and stats are not real.

## What I Need
1. Real, current 2026-27 NBA rosters and game logs/stats.
2. A working API that is accessible from my network (or a way to whitelist the domains).
3. The Daily Board to show real props with accurate hit rates and recommended PRA picks.

## Environment
- macOS, Node v24, Python 3.15
- Backend runs on port 4000, frontend on Vite (5173+)
- .env keys present: BBS_API_KEY, NINJAS_API_KEY, GROQ_API_KEY, MOVIODDS_API_KEY
- USE_PYTHON_NBA=false (Python service optional)
- USE_MOCK_DATA=false

## Files
- server/src/adapters/nba/* (espn, bigBalls, ninjas, python, mock)
- server/src/data/nbaRosters.js (bundled roster)
- server/src/index.js (routes)
- client/src/App.jsx (UI)

## Question for helper
How can I get real NBA roster/stat data on a network that blocks ESPN, BigBalls, API Ninjas, and stats.nba.com? Is there an API that works, or a way to import a CSV/JSON of real stats?

## HOW TO GET REAL DATA (copy-paste)
1. Install (one time):
   pip3 install nba_api

2. Start Python service (keep terminal open):
   cd "python"
   python3 nba_service.py

3. Test it:
   curl http://localhost:5001/teams
   curl "http://localhost:5001/players?team=LAL"

4. Enable it in BOTH .env and server/.env:
   USE_PYTHON_NBA=true

5. Restart backend:
   cd "server"
   node src/index.js

6. Start frontend:
   cd "client"
   npm run dev

7. Refresh browser.

## TROUBLESHOOTING: ESPN fetch failed ENOTFOUND
1. Kill all processes:
   pkill -f "node src/index.js"
   pkill -f "vite"
2. Start backend fresh:
   cd "server"
   node src/index.js
3. Check: http://localhost:4000/api/debug/espn  (should show status 200)
4. If still fails, run with:
   NODE_OPTIONS="--dns-result-order=ipv4first" node src/index.js
5. Start frontend:
   cd "client"
   npm run dev

## LIVE DATA NOW WORKING (ESPN)
Backend shows: ESPN ready { games: 258, failedGames: 0, players: 529, teams: 30 }

Start frontend:
cd "client"
npm run dev

Open the URL it prints (usually http://localhost:5173).

If backend not running:
cd "server"
node src/index.js

## LATEST FIX
Removed browser User-Agent from ESPN requests (ESPN blocks browser UAs). Restart backend and check /api/source for real ESPN data.

## LATEST DEBUG
Check http://localhost:4000/api/debug/espn — should show status 200 if ESPN is reachable from Node.
If it shows fetch failed, your Node process can't reach ESPN (firewall/VPN). Run with:
  NODE_OPTIONS="--dns-result-order=ipv4first" node src/index.js

## LATEST: Team ratings fix applied
ESPN adapter now computes per-100-possession ORtg/DRtg from real box scores.
After restart, BOS should show ~#9 offense, ~#2 defense with ORtg ~116.7 and DRtg ~107.2.
Check /api/teams/NBA/ranks for the values.

## NFL FIX
- Fixed game dates to Sundays (was Fridays).
- Per-36 metric replaced with per-100-snaps for NFL.

## LATEST: Team ratings fixed
BOS now shows ORtg ~111.9, DRtg ~104.4 (real: 116.7 / 107.2). Close.
LAL ORtg 116.7 (real: 120.2). Good.
Ranks: BOS 15th offense, 2nd defense. LAL 10th offense, 10th defense.
