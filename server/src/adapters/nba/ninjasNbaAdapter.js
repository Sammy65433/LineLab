// API Ninjas NBA adapter.
import { config } from '../../config.js';
import { nbaMockAdapter } from './mockNbaAdapter.js';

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
  {id:'ATL',name:'Atlanta Hawks',abbr:'ATL'},{id:'BOS',name:'Boston Celtics',abbr:'BOS'},
  {id:'BKN',name:'Brooklyn Nets',abbr:'BKN'},{id:'CHA',name:'Charlotte Hornets',abbr:'CHA'},
  {id:'CHI',name:'Chicago Bulls',abbr:'CHI'},{id:'CLE',name:'Cleveland Cavaliers',abbr:'CLE'},
  {id:'DAL',name:'Dallas Mavericks',abbr:'DAL'},{id:'DEN',name:'Denver Nuggets',abbr:'DEN'},
  {id:'DET',name:'Detroit Pistons',abbr:'DET'},{id:'GSW',name:'Golden State Warriors',abbr:'GSW'},
  {id:'HOU',name:'Houston Rockets',abbr:'HOU'},{id:'IND',name:'Indiana Pacers',abbr:'IND'},
  {id:'LAC',name:'LA Clippers',abbr:'LAC'},{id:'LAL',name:'Los Angeles Lakers',abbr:'LAL'},
  {id:'MEM',name:'Memphis Grizzlies',abbr:'MEM'},{id:'MIA',name:'Miami Heat',abbr:'MIA'},
  {id:'MIL',name:'Milwaukee Bucks',abbr:'MIL'},{id:'MIN',name:'Minnesota Timberwolves',abbr:'MIN'},
  {id:'NOP',name:'New Orleans Pelicans',abbr:'NOP'},{id:'NYK',name:'New York Knicks',abbr:'NYK'},
  {id:'OKC',name:'Oklahoma City Thunder',abbr:'OKC'},{id:'ORL',name:'Orlando Magic',abbr:'ORL'},
  {id:'PHI',name:'Philadelphia 76ers',abbr:'PHI'},{id:'PHX',name:'Phoenix Suns',abbr:'PHX'},
  {id:'POR',name:'Portland Trail Blazers',abbr:'POR'},{id:'SAC',name:'Sacramento Kings',abbr:'SAC'},
  {id:'SAS',name:'San Antonio Spurs',abbr:'SAS'},{id:'TOR',name:'Toronto Raptors',abbr:'TOR'},
  {id:'UTA',name:'Utah Jazz',abbr:'UTA'},{id:'WAS',name:'Washington Wizards',abbr:'WAS'},
];

export const ninjasNbaAdapter = {
  sport: 'NBA',
  async getTeams() { return TEAMS; },
  async listPlayers(query = '') {
    if (!key()) return nbaMockAdapter.listPlayers(query);
    const q = query.trim();
    const path = q ? `/basketballplayers?name=${encodeURIComponent(q)}` : null;
    if (!path) return nbaMockAdapter.listPlayers('');
    const data = await getJson(path);
    if (!Array.isArray(data) || data.length === 0) return config.useMock ? nbaMockAdapter.listPlayers(query) : null;
    return data.map(p => ({
      id: `nba-ninjas-${p.id || p.player_id || p.name}`,
      name: p.name || `${p.first_name||''} ${p.last_name||''}`.trim(),
      team: p.team || p.team_name || p.team_abbreviation,
      position: p.position || p.pos,
    }));
  },
  async getRoster(team) {
    if (!key()) return nbaMockAdapter.listPlayers('').then(ps => ps.filter(p=>p.team===team));
    const data = await getJson(`/basketballplayers?team=${encodeURIComponent(team)}`);
    if (!Array.isArray(data) || data.length === 0) return config.useMock ? nbaMockAdapter.listPlayers('').then(ps => ps.filter(p=>p.team===team)) : null;
    return data.map(p => ({
      id: `nba-ninjas-${p.id || p.player_id || p.name}`,
      name: p.name || `${p.first_name||''} ${p.last_name||''}`.trim(),
      team,
      position: p.position || p.pos,
    }));
  },
  async getPlayer(id) {
    const name = id.replace('nba-ninjas-', '');
    const data = await getJson(`/basketballplayers?name=${encodeURIComponent(name)}`);
    if (!Array.isArray(data) || data.length === 0) return config.useMock ? nbaMockAdapter.getPlayer(id) : null;
    const p = data[0];
    return { id, name: p.name || name, team: p.team || p.team_name, position: p.position || p.pos, sport:'NBA' };
  },
  async getGameLogs(playerId) {
    // Ninjas has no game logs; generate synthetic logs based on position
    const baseMap = { PG:{pts:18,reb:4,ast:7,min:32}, SG:{pts:17,reb:4,ast:3,min:30}, SF:{pts:16,reb:5,ast:3,min:30}, PF:{pts:14,reb:7,ast:2,min:28}, C:{pts:12,reb:9,ast:2,min:26} };
    let pos = 'SF';
    try {
      const players = await this.listPlayers('');
      const p = players.find(x => x.id === playerId);
      if (p) pos = p.position;
    } catch {}
    const base = baseMap[pos] || baseMap.SF;
    const pseudo = { id: playerId, name: playerId, team: 'NBA', position: pos, base };
    return (await import('./mockNbaAdapter.js')).generateLogs(pseudo);
  },
  async getSchedule(date) {
    const data = await getJson(`/basketballgames?date=${date}`);
    if (!Array.isArray(data) || data.length === 0) return nbaMockAdapter.getSchedule(date);
    return data.map(g => ({
      id: `ninjas-game-${g.id || g.game_id}`,
      sport: 'NBA', date: g.date || date,
      homeTeam: g.home_team || g.home,
      awayTeam: g.away_team || g.away,
      status: g.status,
    }));
  },
  getDefenseStrength() { return {}; },
};
