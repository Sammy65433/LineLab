import { config } from '../../config.js';
import { nbaMockAdapter } from './mockNbaAdapter.js';

const BASE = process.env.PYTHON_NBA_URL || config.pythonNbaUrl || 'http://localhost:5001';

async function getJson(path) {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch(BASE + path, { signal: ctrl.signal });
    clearTimeout(t);
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; }
}

const TEAMS = (await (async () => {
  const d = await getJson('/teams');
  if (d?.data) return d.data.map(t => ({ id: t.abbreviation, name: t.full_name, abbr: t.abbreviation }));
  return null;
})()) || null;

export const pythonNbaAdapter = {
  sport: 'NBA',
  async getTeams() {
    const d = await getJson('/teams');
    if (d?.data) return d.data.map(t => ({ id: t.abbreviation, name: t.full_name, abbr: t.abbreviation }));
    return config.useMock ? nbaMockAdapter.getTeams() : null;
  },
  async listPlayers(query = '') {
    const team = query && query.length <= 3 ? query.toUpperCase() : null;
    // if query looks like team abbr, fetch roster
    if (team) {
      const d = await getJson(`/players?team=${team}`);
      if (d?.data) {
        return d.data.map(p => ({ id: `nba-py-${p.id}`, name: p.name, team, position: p.position }));
      }
    }
    if (query.trim()) {
      const d = await getJson(`/players?name=${encodeURIComponent(query)}`);
      if (d?.data) {
        return d.data.map(p => ({ id: `nba-py-${p.id}`, name: p.name, team: 'NBA', position: '' }));
      }
    }
    return config.useMock ? nbaMockAdapter.listPlayers(query) : null;
  },
  async getPlayer(id) {
    const pid = id.replace('nba-py-', '');
    const d = await getJson(`/players?name=${encodeURIComponent(pid)}`);
    if (d?.data && d.data.length) {
      const p = d.data[0];
      return { id, name: p.name, team: p.team || 'NBA', position: p.position || '', sport: 'NBA' };
    }
    return config.useMock ? nbaMockAdapter.getPlayer(id) : null;
  },
  async getGameLogs(playerId) {
    const pid = playerId.replace('nba-py-', '');
    const d = await getJson(`/gamelog?player_id=${pid}&season=2025-26`);
    if (d?.data) {
      return d.data.map(g => ({
        gameId: g.gameId, date: g.date, opponent: g.opponent, homeAway: g.homeAway,
        minutes: g.minutes, points: g.points, rebounds: g.rebounds, assists: g.assists, pra: g.pra,
        dnp: g.dnp,
      }));
    }
    return config.useMock ? nbaMockAdapter.getGameLogs(playerId) : null;
  },
  async getSchedule(date) {
    const d = await getJson(`/schedule?date=${date}`);
    if (d?.data && d.data.length) return d.data;
    return config.useMock ? nbaMockAdapter.getSchedule(date) : null;
  },
  async getRoster(team) {
    const d = await getJson(`/players?team=${team}`);
    if (d?.data) return d.data.map(p => ({ id: `nba-py-${p.id}`, name: p.name, team, position: p.position }));
    return config.useMock ? nbaMockAdapter.getRoster(team) : null;
  },
  getDefenseStrength() { return {}; },
};
