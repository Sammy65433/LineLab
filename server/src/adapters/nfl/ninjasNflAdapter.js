import { config } from '../../config.js';
import { nflMockAdapter } from './mockNflAdapter.js';

const BASE = 'https://api.api-ninjas.com/v1';
function key() { return process.env.NINJAS_API_KEY || config.ninjasApiKey || ''; }
async function getJson(path) {
  if (!key()) return null;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(()=>ctrl.abort(), 8000);
    try {
      const res = await fetch(BASE + path, { headers: { 'X-Api-Key': key() }, signal: ctrl.signal });
      if (!res.ok) return null;
      return await res.json();
    } catch { return null; }
    finally { clearTimeout(t); }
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

export const ninjasNflAdapter = {
  sport: 'NFL',
  async getTeams() { return TEAMS; },
  async listPlayers(query = '') {
    if (!key()) return nflMockAdapter.listPlayers(query);
    const q = query.trim();
    const path = q ? `/americanfootballplayers?name=${encodeURIComponent(q)}` : null;
    if (!path) return nflMockAdapter.listPlayers('');
    const data = await getJson(path);
    if (!Array.isArray(data) || data.length === 0) return nflMockAdapter.listPlayers(query);
    return data.map(p => ({
      id: `nfl-ninjas-${p.player_id || p.id || p.name}`,
      name: p.name || `${p.first_name||''} ${p.last_name||''}`.trim(),
      team: p.team?.abbreviation || p.team,
      position: p.position,
    }));
  },
  async getRoster(team) {
    if (!key()) return nflMockAdapter.listPlayers('').then(ps => ps.filter(p=>p.team===team));
    const data = await getJson(`/americanfootballplayers?team=${encodeURIComponent(team)}`);
    if (!Array.isArray(data) || data.length === 0) return nflMockAdapter.listPlayers('').then(ps => ps.filter(p=>p.team===team));
    return data.map(p => ({
      id: `nfl-ninjas-${p.player_id || p.id || p.name}`,
      name: p.name || `${p.first_name||''} ${p.last_name||''}`.trim(),
      team,
      position: p.position,
    }));
  },
  async getPlayer(id) {
    const name = id.replace('nfl-ninjas-', '');
    const data = await getJson(`/americanfootballplayers?name=${encodeURIComponent(name)}`);
    if (!Array.isArray(data) || data.length === 0) return nflMockAdapter.getPlayer(id);
    const p = data[0];
    return { id, name: p.name || name, team: p.team?.abbreviation || p.team, position: p.position, sport:'NFL' };
  },
  async getGameLogs(playerId) {
    // Ninjas has no game logs; generate synthetic logs based on position
    const baseMap = {
      QB: {pass:230, rush:15, snaps:62},
      RB: {rush:70, rec:25, snaps:48},
      WR: {rec:70, snaps:55},
      TE: {rec:50, snaps:50},
      FB: {rush:20, rec:10, snaps:20},
    };
    // find player
    let pos = 'WR';
    try {
      const players = await this.listPlayers('');
      const p = players.find(x => x.id === playerId);
      if (p) pos = p.position;
    } catch {}
    const base = baseMap[pos] || baseMap.WR;
    const type = pos === 'QB' ? 'QB' : (pos === 'RB' || pos === 'FB' ? 'RB' : 'WR');
    const pseudo = { id: playerId, name: playerId, team: 'NFL', position: pos, type, base };
    return (await import('./mockNflAdapter.js')).generateLogs(pseudo);
  },
  async getSchedule(date) {
    const data = await getJson(`/americanfootballgames?date=${date}`);
    if (!Array.isArray(data) || data.length === 0) return nflMockAdapter.getSchedule(date);
    return data.map(g => ({
      id: `ninjas-game-${g.game_id}`,
      sport: 'NFL', date: g.date || date,
      homeTeam: g.home_team?.abbreviation || g.home_team,
      awayTeam: g.away_team?.abbreviation || g.away_team,
      status: g.status,
    }));
  },
  getDefenseStrength() { return {}; },
};
