import { nbaMockAdapter, NBA_PLAYERS } from '../nba/mockNbaAdapter.js';
import { nflMockAdapter, NFL_PLAYERS } from '../nfl/mockNflAdapter.js';

const NBA_MARKETS = ['points','rebounds','assists','pra'];
const NFL_MARKETS = {
  QB: ['passYards','rushYards','passRushYards'],
  RB: ['rushYards','recYards'],
  WR: ['recYards'],
};

function rng(seed){let s=seed>>>0;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};}

function linesForPlayer(sport, player) {
  const r = rng(player.id.split('').reduce((a,c)=>a+c.charCodeAt(0),0));
  const markets = sport==='NBA' ? NBA_MARKETS : (NFL_MARKETS[player.position]||['recYards']);
  const out = [];
  for (const m of markets) {
    // base line around player average-ish
    const base = sport==='NBA'
      ? ({points:25,rebounds:7,assists:6,pra:38}[m])
      : ({passYards:260,rushYards:40,recYards:75,passRushYards:280}[m]);
    const line = Math.round(base + (r()-0.5)*6);
    // odds around -110
    const overOdds = -110 + Math.round((r()-0.5)*30);
    out.push({market:m, line, overOdds, underOdds: -110, book:'MockBook'});
  }
  return out;
}

export const mockOddsAdapter = {
  sport: 'ALL',
  async getProps(sport, date) {
    const players = sport==='NBA' ? NBA_PLAYERS : (sport==='NFL' ? NFL_PLAYERS : []);
    const games = sport==='NBA' ? await nbaMockAdapter.getSchedule(date) : await nflMockAdapter.getSchedule(date);
    const props = [];
    // pick players whose team is in this game
    for (const g of games) {
      const gamePlayers = players.filter(p => p.team === g.homeTeam || p.team === g.awayTeam);
      const ps = gamePlayers.length ? gamePlayers.slice(0,8) : players.slice(0,8);
      for (const p of ps) {
        for (const l of linesForPlayer(sport, p)) {
          props.push({
            sport, gameId: g.id, date,
            playerId: p.id, playerName: p.name, team: p.team,
            market: l.market, line: l.line,
            overOdds: l.overOdds, underOdds: l.underOdds, book: l.book,
            generated: false,
          });
        }
      }
    }
    return props;
  },
};
