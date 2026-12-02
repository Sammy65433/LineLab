// MoviOdds adapter (bet365 odds). Free plan: main lines only; paid plans include player props.
import { config } from '../../config.js';

const BASE = 'https://moviodds.com';

function decToAmerican(dec) {
  const d = Number(dec);
  if (!d || d <= 1) return null;
  if (d >= 2) return Math.round((d - 1) * 100);
  return Math.round(-100 / (d - 1));
}

function parseLine(label) {
  const m = String(label).match(/(\d+\.?\d*)/);
  return m ? parseFloat(m[1]) : null;
}

function guessPlayer(label, players) {
  const low = String(label).toLowerCase();
  for (const p of players) {
    if (low.includes(p.name.toLowerCase())) return p;
  }
  return null;
}

export const moviOddsAdapter = {
  sport: 'ALL',
  async getProps(sport, date) {
    const key = process.env.MOVIODDS_API_KEY || config.moviOddsKey;
    if (!key) return null;
    const sportParam = sport === 'NBA' ? 'basketball' : 'american football';
    const groups = process.env.MOVIODDS_GROUPS || config.moviOddsGroups || '';
    const url = `${BASE}/odds?sport=${encodeURIComponent(sportParam)}${groups ? '&groups=' + encodeURIComponent(groups) : ''}`;
    try {
      const res = await fetch(url, { headers: { 'X-API-Key': key }, signal: AbortSignal.timeout(15000) });
      if (!res.ok) return null;
      const data = await res.json();
      const matches = data.matches || data.data || [];
      const players = await (sport === 'NBA' ? (await import('../nba/espnNbaAdapter.js')).espnNbaAdapter.listPlayers('') : (await import('../nfl/mockNflAdapter.js')).nflMockAdapter.listPlayers(''));
      // fallback players
      const plist = players || [];
      const props = [];
      for (const m of matches) {
        for (const q of m.quotes || []) {
          const label = q.label || '';
          const p = guessPlayer(label, plist);
          if (!p) continue; // only player props
          const line = parseLine(label);
          if (line === null) continue;
          props.push({
            sport, gameId: m.id, date: (m.kickoff_utc || date).slice(0, 10),
            playerId: p.id, playerName: p.name, team: p.team,
            market: 'points', // default; refine if group mapping known
            line,
            overOdds: decToAmerican(q.odds_dec),
            underOdds: null,
            book: 'bet365 (MoviOdds)',
            generated: false,
          });
        }
      }
      return props.length ? props : null;
    } catch (e) {
      return null;
    }
  },
};
