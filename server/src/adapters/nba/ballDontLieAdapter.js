import { config } from '../../config.js';

const BASE = 'https://api.balldontlie.io/v1';
const headers = () => config.ballDontLieKey ? { 'Authorization': config.ballDontLieKey } : {};

async function get(path) {
  if (!config.ballDontLieKey) return null;
  const res = await fetch(BASE + path, { headers: headers() });
  if (!res.ok) return null;
  return res.json();
}

export const ballDontLieAdapter = {
  sport: 'NBA',
  async listPlayers(query='') {
    const data = await get(`/players?search=${encodeURIComponent(query)}&per_page=25`);
    if (!data) return null;
    return data.data.map(p => ({
      id: `nba-bdl-${p.id}`,
      name: `${p.first_name} ${p.last_name}`,
      team: p.team?.abbreviation,
      position: p.position,
      _bdlId: p.id,
    }));
  },
  async getPlayer(id) {
    const bdlId = id.replace('nba-bdl-','');
    const data = await get(`/players/${bdlId}`);
    if (!data) return null;
    const p = data.data || data;
    return { id, name: `${p.first_name} ${p.last_name}`, team: p.team?.abbreviation, position: p.position, sport:'NBA', _bdlId: p.id };
  },
  async getGameLogs(playerId) {
    const bdlId = playerId.replace('nba-bdl-','');
    const season = new Date().getFullYear();
    const data = await get(`/stats?player_ids[]=${bdlId}&seasons[]=${season}&per_page=100`);
    if (!data) return null;
    return data.data.map(s => {
      const g = s.game;
      const home = g.home_team?.abbreviation === s.player?.team?.abbreviation; // not reliable; use team
      const teamAbbr = s.player?.team?.abbreviation;
      const homeTeam = g.home_team?.abbreviation;
      const awayTeam = g.visitor_team?.abbreviation;
      const isHome = homeTeam === teamAbbr;
      const opp = isHome ? awayTeam : homeTeam;
      const minStr = s.min || '0';
      const mins = parseInt(minStr, 10) || 0;
      const pts = s.pts || 0;
      const reb = s.reb || 0;
      const ast = s.ast || 0;
      return {
        gameId: `bdl-${g.id}`,
        date: g.date?.slice(0,10),
        opponent: opp,
        homeAway: isHome ? 'home' : 'away',
        minutes: mins,
        points: pts, rebounds: reb, assists: ast, pra: pts+reb+ast,
        dnp: mins === 0,
      };
    }).sort((a,b)=> b.date.localeCompare(a.date));
  },
  async getTeams() {
    const data = await get('/teams');
    if (!data) return null;
    return data.data.map(t => ({ id: t.abbreviation, name: t.full_name, abbr: t.abbreviation }));
  },
  async getSchedule(date) {
    const data = await get(`/games?dates[]=${date}`);
    if (!data) return null;
    return data.data.map(g => ({
      id: `bdl-game-${g.id}`, sport:'NBA', date: g.date?.slice(0,10),
      homeTeam: g.home_team?.abbreviation, awayTeam: g.visitor_team?.abbreviation, status: g.status,
    }));
  },
  getDefenseStrength() { return {}; },
};
