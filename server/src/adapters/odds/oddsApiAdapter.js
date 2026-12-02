// Real The Odds API adapter. Fetches real player props from sportsbooks.
import { config } from '../../config.js';

const MARKET_MAP = {
  NBA: { points:'player_points', rebounds:'player_rebounds', assists:'player_assists', pra:'player_points_rebounds_assists' },
  NFL: { passYards:'player_pass_yds', rushYards:'player_rush_yds', recYards:'player_reception_yds' },
};
const REVERSE_MARKET = {
  player_points:'points', player_rebounds:'rebounds', player_assists:'assists',
  player_points_rebounds_assists:'pra', player_pass_yds:'passYards',
  player_rush_yds:'rushYards', player_reception_yds:'recYards',
};

function norm(s) { return (s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z ]/g,'').replace(/\b(jr|sr|ii|iii|iv)\b/g,'').replace(/\s+/g,' ').trim(); }

export const oddsApiAdapter = {
  sport: 'ALL',
  async getProps(sport, date) {
    const key = process.env.ODDS_API_KEY || config.oddsApiKey;
    if (!key) return null;
    const sportKey = sport==='NBA' ? 'basketball_nba' : 'americanfootball_nfl';
    const markets = Object.values(MARKET_MAP[sport]||{}).join(',');
    if (!markets) return null;
    try {
      // 1. get events
      const evRes = await fetch(`${config.oddsBase}/sports/${sportKey}/events/?apiKey=${key}`, { signal: AbortSignal.timeout(15000) });
      if (!evRes.ok) return null;
      const events = await evRes.json();
      if (!Array.isArray(events) || events.length === 0) return null;

      // 2. fetch player props for each event (limit to first 12 events to save quota)
      const props = [];
      const evList = events.slice(0, 12);
      for (const ev of evList) {
        try {
          const url = `${config.oddsBase}/sports/${sportKey}/events/${ev.id}/odds?apiKey=${key}&regions=us&markets=${markets}&oddsFormat=american`;
          const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
          if (!res.ok) continue;
          const data = await res.json();
          const home = data.home_team, away = data.away_team;
          for (const bk of (data.bookmakers||[])) {
            for (const m of (bk.markets||[])) {
              const statKey = REVERSE_MARKET[m.key];
              if (!statKey) continue;
              // pair Over/Under by description
              const byPlayer = {};
              for (const o of (m.outcomes||[])) {
                const name = o.description;
                if (!byPlayer[name]) byPlayer[name] = {};
                if (o.name === 'Over') { byPlayer[name].over = o; }
                else if (o.name === 'Under') { byPlayer[name].under = o; }
              }
              for (const [pname, pair] of Object.entries(byPlayer)) {
                if (!pair.over) continue;
                props.push({
                  sport, gameId: ev.id, date: (ev.commence_time||date).slice(0,10),
                  playerId: null, playerName: pname, team: null,
                  market: statKey, line: pair.over.point,
                  overOdds: pair.over.price, underOdds: pair.under ? pair.under.price : null,
                  book: bk.key || bk.title, generated: false,
                  homeTeam: home, awayTeam: away,
                });
              }
            }
          }
        } catch (e) { console.error('odds event err:', e.message); }
      }
      return props.length ? props : null;
    } catch (e) {
      console.error('oddsApiAdapter err:', e.message);
      return null;
    }
  },
};