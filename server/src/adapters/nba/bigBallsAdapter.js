// Big Balls Sports Data NBA adapter (free tier: 1000 req/day).
import { config } from '../../config.js';
import { nbaMockAdapter } from './mockNbaAdapter.js';

const BASE = 'https://api.bigballsdata.com/v1';
const key = () => process.env.BBS_API_KEY || config.bbsApiKey || '';

function headers() { return { 'Authorization': `Bearer ${key()}`, 'x-api-key': key() }; }

const _cache = {};
async function getJson(path) {
  if (!key()) return null;
  if (_cache[path]) return _cache[path];
  try {
    const res = await fetch(BASE + path, { headers: headers() });
    if (res.status === 429) return null;
    if (!res.ok) return null;
    const data = await res.json();
    _cache[path] = data;
    return data;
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

export const bigBallsAdapter = {
  sport: 'NBA',
  async getTeams() { return TEAMS; },
  async listPlayers(query = '') {
    const q = query.trim();
    if (!q) {
      // avoid fetching entire league (rate limit); use mock roster
      return nbaMockAdapter.listPlayers('');
    }
    const cacheKey = 'listPlayers:' + q;
    if (_cache[cacheKey]) return _cache[cacheKey];
    const path = `/players?sport=basketball&league=nba&name=${encodeURIComponent(q)}`;
    const data = await getJson(path);
    if (!data) { const r = nbaMockAdapter.listPlayers(query); _cache[cacheKey] = r; return r; }
    const arr = data.data || data.players || data;
    if (!Array.isArray(arr)) { const r = nbaMockAdapter.listPlayers(query); _cache[cacheKey] = r; return r; }
    const r = arr.map(p => ({
      id: `nba-bbs-${p.id || p.player_id}`,
      name: p.name || p.full_name || `${p.first_name || ''} ${p.last_name || ''}`.trim(),
      team: p.team || p.team_abbreviation || p.abbr,
      position: p.position || p.pos,
      _bbsId: p.id || p.player_id,
    }));
    _cache[cacheKey] = r;
    return r;
  },
  async getPlayer(id) {
    const bbsId = id.replace('nba-bbs-', '');
    const data = await getJson(`/players/${bbsId}`);
    if (!data) return nbaMockAdapter.getGameLogs(playerId);
    const p = data.data || data.player || data;
    return {
      id,
      name: p.name || p.full_name || `${p.first_name || ''} ${p.last_name || ''}`.trim(),
      team: p.team || p.team_abbreviation,
      position: p.position || p.pos,
      sport: 'NBA',
      _bbsId: bbsId,
    };
  },
  async getGameLogs(playerId) {
    const bbsId = playerId.replace('nba-bbs-', '');
    const data = await getJson(`/players/${bbsId}/gamelog?season=2025`);
    if (!data) return nbaMockAdapter.getGameLogs(playerId);
    const arr = data.data || data.gamelog || data.games || [];
    if (!Array.isArray(arr)) return config.useMock ? nbaMockAdapter.getGameLogs(playerId) : null;
    if (arr.length === 0) return config.useMock ? nbaMockAdapter.getGameLogs(playerId) : null;
    return arr.map(g => {
      const pts = g.pts ?? g.points ?? 0;
      const reb = g.reb ?? g.rebounds ?? 0;
      const ast = g.ast ?? g.assists ?? 0;
      const mins = g.minutes ?? g.min ?? 0;
      const opp = g.opponent || g.opp || g.opponent_abbr;
      return {
        gameId: `bbs-${g.game_id || g.id}`,
        date: (g.date || g.game_date || '').slice(0, 10),
        opponent: opp,
        homeAway: g.home_away === 'home' || g.is_home ? 'home' : 'away',
        minutes: typeof mins === 'string' ? (mins.includes(':') ? parseInt(mins,10) : parseFloat(mins)) : mins,
        points: pts, rebounds: reb, assists: ast, pra: pts + reb + ast,
        dnp: (mins === 0 || mins === '0'),
      };
    }).sort((a, b) => b.date.localeCompare(a.date));
  },
  async getSchedule(date) {
    const data = await getJson(`/matches?sport=basketball&league=nba`);
    if (!data) return nbaMockAdapter.getGameLogs(playerId);
    const arr = data.data || data.matches || [];
    if (!Array.isArray(arr)) return config.useMock ? nbaMockAdapter.getGameLogs(playerId) : null;
    return arr.filter(m => (m.date || m.start_time || '').slice(0, 10) === date).map(m => ({
      id: `bbs-game-${m.id || m.match_id}`,
      sport: 'NBA', date: (m.date || m.start_time || '').slice(0, 10),
      homeTeam: m.home_team || m.home,
      awayTeam: m.away_team || m.away,
      status: m.status,
    }));
  },
  async getRoster(team) { const ps = await this.listPlayers(''); return (ps||[]).filter(p => p.team === team); },
  getDefenseStrength() { return {}; },
};

export { };
