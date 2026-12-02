import { config } from '../../config.js';

const BASE = 'https://api.bigballsdata.com/v1';
function key() { return process.env.BBS_API_KEY || config.bbsApiKey || ''; }
async function getJson(path) {
  if (!key()) return null;
  try {
    const res = await fetch(BASE + path, { headers: { 'Authorization': `Bearer ${key()}`, 'x-api-key': key() }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; }
}

export const bigBallsOddsAdapter = {
  sport: 'ALL',
  async getProps(sport, date) {
    if (sport !== 'NBA') return null; // NFL not supported by this adapter
    if (!key()) return null;
    // get players
    const playersRes = await getJson('/players?sport=basketball&league=nba');
    const players = playersRes?.data || playersRes?.players || [];
    if (!Array.isArray(players) || players.length === 0) return null;
    const props = [];
    for (const p of players.slice(0, 30)) {
      const pid = p.id || p.player_id;
      if (!pid) continue;
      const data = await getJson(`/nba/players/${pid}/props`);
      if (!data) continue;
      const arr = data.data?.props || data.props || data.data || [];
      if (!Array.isArray(arr)) continue;
      const name = p.name || p.full_name || `${p.first_name || ''} ${p.last_name || ''}`.trim();
      const team = p.team || p.team_abbreviation;
      for (const q of arr) {
        const market = (q.market || q.stat || 'points').toLowerCase();
        const statKey = market.includes('reb') ? 'rebounds' : market.includes('ast') ? 'assists' : market.includes('pra') ? 'pra' : 'points';
        const line = q.line ?? q.value;
        if (line === undefined || line === null) continue;
        // decimal/american odds
        let overOdds = q.over ?? q.over_odds ?? q.over_price;
        if (overOdds && overOdds > 1 && overOdds < 10) overOdds = Math.round((overOdds - 1) * 100); // decimal to american approx
        props.push({
          sport: 'NBA', gameId: q.game_id || `bbs-${pid}`, date,
          playerId: `nba-bbs-${pid}`, playerName: name, team,
          market: statKey, line: Number(line),
          overOdds: overOdds || -110,
          underOdds: q.under ?? null,
          book: q.book || 'BigBalls',
          generated: false,
        });
      }
    }
    return props.length ? props : null;
  },
};
