// Real The Odds API adapter skeleton. Returns null on failure so caller falls back to mock/generated.
import { config } from '../../config.js';

const MARKET_MAP = {
  NBA: { points:'player_points', rebounds:'player_rebounds', assists:'player_assists', pra:'player_points_rebounds_assists' },
  NFL: { passYards:'player_pass_yds', rushYards:'player_rush_yds', recYards:'player_reception_yds', passRushYards:'player_pass_rush_yds' },
};

export const oddsApiAdapter = {
  async getProps(sport, date) {
    if (!config.oddsApiKey) return null;
    try {
      const sportKey = sport==='NBA' ? 'basketball_nba' : 'americanfootball_nfl';
      const markets = Object.values(MARKET_MAP[sport]).join(',');
      const url = `${config.oddsBase}/sports/${sportKey}/odds/?apiKey=${config.oddsApiKey}&regions=us&markets=${markets}&oddsFormat=american&dateFormat=iso`;
      const res = await fetch(url);
      if (!res.ok) return null;
      const data = await res.json();
      // Normalize minimally; real parsing would be more involved.
      const props = [];
      for (const ev of data) {
        for (const bk of ev.bookmakers||[]) {
          for (const m of bk.markets||[]) {
            for (const o of m.outcomes||[]) {
              if (o.name !== 'Over') continue;
              props.push({
                sport, gameId: ev.id, date: (ev.commence_time||date).slice(0,10),
                playerId: null, playerName: o.description || o.name,
                team: null, market: m.key, line: o.point,
                overOdds: o.price, underOdds: null, book: bk.key,
                generated: false,
              });
            }
          }
        }
      }
      return props.length ? props : null;
    } catch (e) {
      return null;
    }
  },
};
