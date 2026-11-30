// Sportradar NFL adapter (requires API key).
import { config } from '../../config.js';
import { nflMockAdapter } from './mockNflAdapter.js';

const BASE = 'https://api.sportradar.com/nfl/official/trial/v7/en';
function key() { return process.env.SPORTRADAR_NFL_API_KEY || process.env.SPORTradar_NFL_API_KEY || config.sportradarNflKey || ''; }
async function getJson(path) {
  if (!key()) return null;
  try {
    const res = await fetch(BASE + path, { headers: { 'x-api-key': key() }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; }
}

const TEAMS = [
  {id:'ARI',name:'Arizona Cardinals',abbr:'ARI'},{id:'ATL',name:'Atlanta Falcons',abbr:'ATL'},
  {id:'BAL',name:'Baltimore Ravens',abbr:'BAL'},{id:'BUF',name:'Buffalo Bills',abbr:'BUF'},
  {id:'CAR',name:'Carolina Panthers',abbr:'CAR'},{id:'CHI',name:'Chicago Bears',abbr:'CHI'},
  {id:'CIN',name:'Cincinnati Bengals',abbr:'CIN'},{id:'CLE',name:'Cleveland Browns',abbr:'CLE'},
  {id:'DAL',name:'Dallas Cowboys',abbr:'DAL'},{id:'DEN',name:'Denver Broncos',abbr:'DEN'},
  {id:'DET',name:'Detroit Lions',abbr:'DET'},{id:'GB',name:'Green Bay Packers',abbr:'GB'},
  {id:'HOU',name:'Houston Texans',abbr:'HOU'},{id:'IND',name:'Indianapolis Colts',abbr:'IND'},
  {id:'JAX',name:'Jacksonville Jaguars',abbr:'JAX'},{id:'KC',name:'Kansas City Chiefs',abbr:'KC'},
  {id:'LV',name:'Las Vegas Raiders',abbr:'LV'},{id:'LAC',name:'Los Angeles Chargers',abbr:'LAC'},
  {id:'LAR',name:'Los Angeles Rams',abbr:'LAR'},{id:'MIA',name:'Miami Dolphins',abbr:'MIA'},
  {id:'MIN',name:'Minnesota Vikings',abbr:'MIN'},{id:'NE',name:'New England Patriots',abbr:'NE'},
  {id:'NO',name:'New Orleans Saints',abbr:'NO'},{id:'NYG',name:'New York Giants',abbr:'NYG'},
  {id:'NYJ',name:'New York Jets',abbr:'NYJ'},{id:'PHI',name:'Philadelphia Eagles',abbr:'PHI'},
  {id:'PIT',name:'Pittsburgh Steelers',abbr:'PIT'},{id:'SF',name:'San Francisco 49ers',abbr:'SF'},
  {id:'SEA',name:'Seattle Seahawks',abbr:'SEA'},{id:'TB',name:'Tampa Bay Buccaneers',abbr:'TB'},
  {id:'TEN',name:'Tennessee Titans',abbr:'TEN'},{id:'WAS',name:'Washington Commanders',abbr:'WAS'},
];

export const sportradarNflAdapter = {
  sport: 'NFL',
  async getTeams() { return TEAMS; },
  async listPlayers(query = '') {
    // Sportradar doesn't have a simple all-players endpoint; use mock rosters (real names from bundled)
    const { nflMockAdapter } = await import('./mockNflAdapter.js');
    return nflMockAdapter.listPlayers(query);
  },
  async getRoster(team) {
    const { nflMockAdapter } = await import('./mockNflAdapter.js');
    return nflMockAdapter.getRoster(team);
  },
  async getPlayer(id) {
    const { nflMockAdapter } = await import('./mockNflAdapter.js');
    return nflMockAdapter.getPlayer(id);
  },
  async getGameLogs(playerId) {
    const { nflMockAdapter } = await import('./mockNflAdapter.js');
    return nflMockAdapter.getGameLogs(playerId);
  },
  async getSchedule(date) {
    // Try Sportradar daily schedule
    const d = date.replace(/-/g, '');
    const data = await getJson(`/schedules/${date}/schedule.json`);
    if (data?.games?.length) {
      return data.games.map(g => ({
        id: `sr-nfl-${g.id}`, sport: 'NFL', date,
        homeTeam: g.home?.alias, awayTeam: g.away?.alias, status: g.status,
      }));
    }
    const { nflMockAdapter } = await import('./mockNflAdapter.js');
    return nflMockAdapter.getSchedule(date);
  },
  async getInjuries() { return { byId: {}, byName: {}, count: 0 }; },
  getDefenseStrength() { return {}; },
  getStatus() { return { source: 'Sportradar (NFL)', teams: TEAMS.length }; },
  async warm() { return this.getStatus(); },
};
