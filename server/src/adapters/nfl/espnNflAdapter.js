// ESPN NFL adapter (real rosters, synthetic game logs as fallback).
const SITE = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl';
const HEADERS = { Accept: 'application/json' };

const NFL_TEAMS = [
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

async function getJson(url) {
  try {
    const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(15000) });
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; }
}

// Cache team espn ids
let teamEspnIds = null;
async function getTeamEspnIds() {
  if (teamEspnIds) return teamEspnIds;
  const data = await getJson(`${SITE}/teams?limit=100`);
  teamEspnIds = {};
  for (const sp of data?.sports || []) for (const lg of sp.leagues || []) for (const t of lg.teams || []) {
    const tm = t.team || t;
    const abbr = tm.abbreviation;
    if (abbr) teamEspnIds[abbr] = tm.id;
  }
  return teamEspnIds;
}

export const espnNflAdapter = {
  sport: 'NFL',
  async getTeams() { return NFL_TEAMS; },
  async listPlayers(query = '') {
    if (this._players) {
      const q = (query||'').toLowerCase();
      return q ? this._players.filter(p => p.name.toLowerCase().includes(q) || p.team.toLowerCase().includes(q)) : this._players;
    }
    const ids = await getTeamEspnIds();
    if (!ids || Object.keys(ids).length === 0) {
      const { nflMockAdapter } = await import('./mockNflAdapter.js');
      return nflMockAdapter.listPlayers(query);
    }
    const all = [];
    for (const t of NFL_TEAMS) {
      const eid = ids[t.id];
      if (!eid) continue;
      const data = await getJson(`${SITE}/teams/${eid}/roster`);
      const list = (data?.athletes || []).flatMap(a => a.items ? a.items : [a]);
      for (const a of list) {
        const pos = a.position?.abbreviation;
        if (!['QB','RB','FB','WR','TE'].includes(pos)) continue;
        all.push({ id: `nfl-espn-${a.id}`, name: a.fullName || a.displayName, team: t.id, position: pos });
      }
    }
    if (all.length === 0) {
      const { nflMockAdapter } = await import('./mockNflAdapter.js');
      return nflMockAdapter.listPlayers(query);
    }
    this._players = all;
    const q = (query||'').toLowerCase();
    return q ? all.filter(p => p.name.toLowerCase().includes(q) || p.team.toLowerCase().includes(q)) : all;
  },
  async getPlayer(id) {
    const all = await this.listPlayers('');
    return all.find(p => p.id === id) || null;
  },
  async getGameLogs(playerId) {
    // Use mock logs (synthetic) since ESPN NFL box scores are complex
    const { nflMockAdapter, generateLogs } = await import('./mockNflAdapter.js');
    const players = await this.listPlayers('');
    const p = players.find(x => x.id === playerId);
    if (!p) return nflMockAdapter.getGameLogs(playerId);
    const baseMap = { QB:{pass:230,rush:15,snaps:62}, RB:{rush:70,rec:25,snaps:48}, WR:{rec:70,snaps:55}, TE:{rec:50,snaps:50}, FB:{rush:20,rec:10,snaps:20} };
    const base = baseMap[p.position] || baseMap.WR;
    const type = p.position === 'QB' ? 'QB' : (p.position === 'RB' || p.position === 'FB' ? 'RB' : 'WR');
    const pseudo = { id: playerId, name: p.name, team: p.team, position: p.position, type, base };
    return generateLogs(pseudo);
  },
  async getSchedule(date) {
    const data = await getJson(`${SITE}/scoreboard?dates=${date.replace(/-/g, '')}`);
    if (!data?.events?.length) {
      const { nflMockAdapter } = await import('./mockNflAdapter.js');
      return nflMockAdapter.getSchedule(date);
    }
    return data.events.map(ev => {
      const comps = ev.competitions?.[0]?.competitors || [];
      const home = comps.find(c => c.homeAway === 'home');
      const away = comps.find(c => c.homeAway === 'away');
      return { id: `espn-nfl-${ev.id}`, sport: 'NFL', date, homeTeam: home?.team?.abbreviation, awayTeam: away?.team?.abbreviation, status: ev.status?.type?.description };
    });
  },
  async getRoster(team) {
    const all = await this.listPlayers('');
    return all.filter(p => p.team === team);
  },
  async getInjuries() {
    try {
      const data = await getJson(`${SITE}/injuries`);
      const byId = {}, byName = {}; let count = 0;
      const nm = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z ]/g, '').replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/\s+/g, ' ').trim();
      for (const team of data.injuries || []) for (const i of team.injuries || []) {
        const a = i.athlete || {};
        const id = a.id || String(a.$ref || '').match(/athletes\/(\d+)/)?.[1];
        const info = { status: i.status || i.type?.description || 'Unknown', detail: i.shortComment || i.longComment || '' };
        if (id) byId[`nfl-espn-${id}`] = info;
        const name = a.displayName || a.fullName;
        if (name) byName[nm(name)] = info;
        count++;
      }
      return { byId, byName, count };
    } catch { return { byId: {}, byName: {}, count: 0 }; }
  },
  getDefenseStrength() { return {}; },
  getStatus() { return { source: 'ESPN live (NFL)', teams: NFL_TEAMS.length }; },
  async warm() { await this.listPlayers(''); return this.getStatus(); },
};
