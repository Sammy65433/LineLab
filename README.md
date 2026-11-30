# LineLab

Linemate-style prop research tool showing hit rates for alternate lines (over only), for NBA and NFL.

## Stack
- Frontend: React + Vite
- Backend: Node.js HTTP server (Express-style routing)
- Database: SQLite via Node's built-in `node:sqlite`
- Data sources behind adapter modules (`server/src/adapters`)

## Setup
1. Copy env:
   ```bash
   cp .env.example .env
   cp .env server/.env
   ```
2. (Optional) Add API keys to `.env`:
   - `BALLDONTLIE_API_KEY` for NBA
   - `ODDS_API_KEY` for The Odds API
   - Set `USE_MOCK_DATA=false` to use real providers
3. Start backend:
   ```bash
   cd server && node src/index.js
   ```
4. Start frontend:
   ```bash
   cd client && npm install && npm run dev
   ```
5. Open http://localhost:5173

## LIVE DATA (real, current rosters & stats) — recommended
Your network blocks ESPN/BigBalls, so use the free Python microservice (no key, no rate limit).

1. Install:
```bash
pip3 install nba_api
```
2. Start the Python service (keep terminal open):
```bash
cd "python"
python3 nba_service.py
```
3. Enable it: in `LineLab/.env` AND `LineLab/server/.env` set:
```
USE_PYTHON_NBA=true
```
4. Restart the Node backend:
```bash
cd "server"
node src/index.js
```
5. Refresh the frontend.

## Tests
```bash
cd server && npm test
```

## Data adapters
- `adapters/nba/espnNbaAdapter.js` (default, free, no key) / `ballDontLieAdapter.js` / `mockNbaAdapter.js`
- `adapters/nfl/mockNflAdapter.js` (default) / `nflverseAdapter.js`
- `adapters/odds/mockOddsAdapter.js` (default) / `oddsApiAdapter.js`

Swap providers by changing `adapters/index.js`.

## Features
1. Player page: stat selector + alternate line table with L15/L10/L5 hit rates.
2. Game log bar chart with selected line.
3. Opponent ranking splits (top-10/middle/bottom-10 defenses) + team toggle.
4. Versus same opponent with sample size warning.
5. Predictions with transparent model + "Estimated, not guaranteed".
6. Value flag comparing model prob to implied prob.
7. Daily board with filters and sorting.

## Notes
- Mock data is generated deterministically for offline use.
- Low-minute games (under configurable threshold) are excluded.
- Sample sizes are always displayed.


















## Optional: Python NBA microservice (real stats, no API key)
1. Install: `pip3 install nba_api`
2. Start: `cd python && python3 nba_service.py` (runs on port 5001)
3. Set `USE_PYTHON_NBA=true` in `.env` and restart the Node backend.

## Troubleshooting: live data blocked
If `/api/debug/espn`, `/api/debug/bbs`, or `/api/debug/ninjas` return "fetch failed" but `curl` works, Node.js is using a different DNS resolver than your system. The app now sets DNS servers to 1.1.1.1/8.8.8.8 on startup. If it still fails, run the backend with:
```bash
NODE_OPTIONS=--dns-result-order=ipv4first node src/index.js
```
or check your firewall/VPN.
