// SharpAPI adapter (free tier: odds + schedule; EV/arb require paid plans)
import { config } from '../../config.js';

const MARKET_MAP = {
  player_points: 'points',
  player_rebounds: 'rebounds',
  player_assists: 'assists',
  player_points_rebounds_assists: 'pra',
  player_pass_yds: 'passYards',
  player_rush_yds: 'rushYards',
  player_reception_yds: 'recYards',
};

function mapMarket(mt) {
  if (mt.includes('touchdown_scorer') || mt.includes('anytime_touchdown')) return 'anytimeTD';
  for (const k of Object.keys(MARKET_MAP)) {
    if (mt.includes(k)) return MARKET_MAP[k];
  }
  return null;
}

export const sharpApiAdapter = {
  sport: 'ALL',
  async getProps(sport, date) {
    const key = process.env.SHARP_API_KEY || process.env.SHARPAPI_KEY || config.sharpApiKey;
    if (!key) return null;
    const sportParam = sport === 'NBA' ? 'basketball' : 'football';
    const league = sport === 'NBA' ? 'nba' : 'nfl';
    try {
      const url = `https://api.sharpapi.io/api/v1/odds?sport=${sportParam}&league=${league}&limit=200`;
      const res = await fetch(url, { headers: { 'X-API-Key': key }, signal: AbortSignal.timeout(15000) });
      if (!res.ok) return null;
      const data = await res.json();
      const rows = data.data || [];
      const props = [];
      for (const r of rows) {
        const statKey = mapMarket(r.market_type || '');
        if (!statKey) continue;
        if (!r.is_player_prop) continue;
        const name = r.player_name || r.selection?.replace(/\s+(Over|Under)$/i, '');
        if (!name) continue;
        props.push({
          sport,
          gameId: r.event_id,
          date: (r.event_start_time || date).slice(0, 10),
          playerId: r.player_id || null,
          playerName: name,
          team: null,
          market: statKey,
          line: r.line != null ? r.line : 0.5,
          overOdds: r.odds_american,
          underOdds: null,
          book: r.sportsbook,
          generated: false,
          homeTeam: r.home_team,
          awayTeam: r.away_team,
        });
      }
      return props.length ? props : null;
    } catch (e) {
      console.error('sharpApiAdapter err:', e.message);
      return null;
    }
  },
};