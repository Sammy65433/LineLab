const BASE = import.meta.env.VITE_API_BASE ? import.meta.env.VITE_API_BASE.replace(/\/$/, '') + '/api' : '/api';
async function get(path) {
  const r = await fetch(BASE + path);
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}
export const api = {
  health: () => get('/health'),
  players: (sport, q='') => get(`/players?sport=${sport}&q=${encodeURIComponent(q)}`),
  player: (sport, id) => get(`/players/${sport}/${encodeURIComponent(id)}`),
  logs: (sport, id, minMinutes) => get(`/players/${sport}/${encodeURIComponent(id)}/logs?minMinutes=${minMinutes}`),
  hitrates: (sport, id, stat, lines, windows, minMinutes) => get(`/players/${sport}/${encodeURIComponent(id)}/hitrates?stat=${stat}&lines=${lines.join(',')}&windows=${windows.join(',')}&minMinutes=${minMinutes}`),
  splits: (sport, id, stat, line, minMinutes, opponent) => get(`/players/${sport}/${encodeURIComponent(id)}/splits?stat=${stat}&line=${line}&minMinutes=${minMinutes}${opponent?`&opponent=${opponent}`:''}`),
  prediction: (sport, id, stat, line, minMinutes, homeAway, opponent, odds, date) => get(`/players/${sport}/${encodeURIComponent(id)}/prediction?stat=${stat}&line=${line}&minMinutes=${minMinutes}&homeAway=${homeAway}${opponent?`&opponent=${opponent}`:''}${odds?`&odds=${odds}`:''}${date?`&date=${date}`:''}`),
  games: (sport, date) => get(`/games?sport=${sport}&date=${date}`),
  board: (params) => {
    const qs = new URLSearchParams(params).toString();
    return get(`/board?${qs}`);
  },
  teams: (sport) => get(`/teams?sport=${sport}`),
  roster: (sport, team, stat, minMinutes, limit=6) => get(`/teams/${sport}/${encodeURIComponent(team)}/roster?stat=${stat}&minMinutes=${minMinutes}&limit=${limit}`),
  ranks: (sport, stat, minMinutes) => get(`/teams/${sport}/ranks?stat=${stat}&minMinutes=${minMinutes}`),
  positionRanks: (sport, stat, minMinutes) => get(`/position-ranks?sport=${sport}&stat=${stat}&minMinutes=${minMinutes}`),
  recommendedPra: (sport, period, minMinutes) => get(`/recommended-pra?sport=${sport}&period=${period}&minMinutes=${minMinutes}`),
  recommendedNfl: (minMinutes) => get(`/recommended-nfl?minMinutes=${minMinutes}`),
  parlay: (sport, n) => get(`/parlay?sport=${sport}&n=${n}`),
  trending: (sport, stat, minMinutes) => get(`/trending?sport=${sport}&stat=${stat}&minMinutes=${minMinutes}`),
  nextGame: (sport, team, date) => get(`/teams/${sport}/${encodeURIComponent(team)}/next?date=${date}`),
};
