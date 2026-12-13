// SharpAPI adapter (free tier: odds + schedule; EV/arb require paid plans)
import { config } from '../../config.js';

// SharpAPI market_type uses '+' separators, e.g. 'player_points_+_rebounds_+_assists'.
// Normalize to alphanumerics and match exactly the markets LineLab models.
const MARKET_MAP = {
  playerpoints: 'points',
  playerrebounds: 'rebounds',
  playerassists: 'assists',
  playerpointsreboundsassists: 'pra',
  playerpassyds: 'passYards',
  playerrushyds: 'rushYards',
  playerreceptionyds: 'recYards',
  playerreceivingyds: 'recYards',
  playerpassrushyds: 'passRushYards',
  anytimetouchdownscorer: 'anytimeTD',
};

function mapMarket(mt) {
  const m = String(mt || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (m.includes('touchdown')) return 'anytimeTD';
  return MARKET_MAP[m] || null;
}

const etDate = (iso) => iso ? new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) : null;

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
      // Over and Under arrive as separate rows — group them into one prop.
      const grouped = new Map();
      for (const r of rows) {
        if (!r.is_player_prop || r.line == null) continue;
        const statKey = mapMarket(r.market_type || '');
        if (!statKey) continue;
        const sel = String(r.selection || '').toLowerCase();
        if (sel !== 'over' && sel !== 'under') continue;
        const name = r.player_name;
        if (!name) continue;
        const key2 = [r.event_id, name, statKey, r.line].join('|');
        let g = grouped.get(key2);
        if (!g) {
          g = {
            sport,
            gameId: r.event_id,
            date: etDate(r.event_start_time) || date,
            playerId: r.player_id || null,
            playerName: name,
            team: null,
            market: statKey,
            line: r.line,
            overOdds: null,
            underOdds: null,
            book: r.sportsbook,
            generated: false,
            homeTeam: r.home_team,
            awayTeam: r.away_team,
          };
          grouped.set(key2, g);
        }
        if (sel === 'over') g.overOdds = r.odds_american;
        else g.underOdds = r.odds_american;
      }
      const props = [...grouped.values()];
      return props.length ? props : null;
    } catch (e) {
      console.error('sharpApiAdapter err:', e.message);
      return null;
    }
  },
};
