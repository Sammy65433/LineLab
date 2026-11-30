import fs from 'node:fs';
import path from 'node:path';

function loadEnv() {
  const envPath = path.resolve(process.cwd(), '.env');
  // also check parent
  const candidates = [envPath, path.resolve(process.cwd(), '..', '.env')];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const lines = fs.readFileSync(p, 'utf8').split(/\n/);
      for (const line of lines) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
        if (m && process.env[m[1]] === undefined) {
          process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
        }
      }
    }
  }
}
loadEnv();

export const config = {
  port: Number(process.env.PORT || 4000),
  dbPath: process.env.DB_PATH || (process.env.VERCEL ? '/tmp/linelab.db' : '../data/linelab.db'),
  minMinutesNba: Number(process.env.MIN_MINUTES_NBA || 15),
  minSnapsNfl: Number(process.env.MIN_MINUTES_NFL_SNAPS || 10),
  refreshMinutes: Number(process.env.REFRESH_INTERVAL_MINUTES || 360),
  ballDontLieKey: process.env.BALLDONTLIE_API_KEY || '',
  oddsApiKey: process.env.ODDS_API_KEY || '',
  moviOddsKey: process.env.MOVIODDS_API_KEY || '',
  bbsApiKey: process.env.BBS_API_KEY || '',
  bbsNflApiKey: process.env.BBS_NFL_API_KEY || '',
  ninjasApiKey: process.env.NINJAS_API_KEY || '',
  sportradarNflKey: process.env.SPORTRADAR_NFL_API_KEY || process.env.SPORTradar_NFL_API_KEY || '',
  kashiApiKey: process.env.KASHI_API_KEY || '',
  sharpApiKey: process.env.SHARP_API_KEY || process.env.SHARPAPI_KEY || '',
  pythonNbaUrl: process.env.PYTHON_NBA_URL || 'http://localhost:5001',
  moviOddsGroups: process.env.MOVIODDS_GROUPS || '',
  oddsBase: process.env.ODDS_API_BASE || 'https://api.the-odds-api.com/v4',
  useMock: (process.env.USE_MOCK_DATA || 'true').toLowerCase() !== 'false',
};
