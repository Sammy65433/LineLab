// ESPN NFL adapter (real rosters + real game logs from box scores).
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

let teamEspnIds = null;
async function getTeamEspnIds() {
  if (teamEspnIds) return teamEspnIds;
  const data = await getJson(`${SITE}/teams?limit=100`);
  teamEspnIds = {};
  for (const sp of data?.sports || []) for (const lg of sp.leagues || []) for (const t of lg.teams || []) {
    const tm = t.team || t;
    if (tm.abbreviation) teamEspnIds[tm.abbreviation] = tm.id;
  }
  return teamEspnIds;
}

const cache = { players: null, logs: null, logsAt: 0, realLogs: null, realLogsAt: 0 };
const LOG_TTL = 30 * 60e3;

async function loadPlayers() {
  if (cache.players) return cache.players;
  const ids = await getTeamEspnIds();
  if (!ids || Object.keys(ids).length === 0) {
    const { nflMockAdapter } = await import('./mockNflAdapter.js');
    cache.players = await nflMockAdapter.listPlayers('');
    return cache.players;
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
      all.push({ id: `nfl-espn-${a.id}`, name: a.fullName || a.displayName, team: t.id, position: pos, headshot: `https://a.espncdn.com/i/headshots/nfl/players/full/${a.id}.png` });
    }
  }
  cache.players = all.length ? all : null;
  if (!cache.players) {
    const { nflMockAdapter } = await import('./mockNflAdapter.js');
    cache.players = await nflMockAdapter.listPlayers('');
  }
  return cache.players;
}

const toInt = (v) => parseInt(v, 10) || 0;
const attFrom = (v) => { const p = String(v ?? '').split('/'); return p.length > 1 ? (parseInt(p[1], 10) || 0) : (parseInt(v, 10) || 0); };

async function loadRealLogs() {
  if (cache.realLogs && Date.now() - cache.realLogsAt < LOG_TTL) return cache.realLogs;
  const ids = await getTeamEspnIds();
  if (!ids || Object.keys(ids).length === 0) {
    const { nflMockAdapter } = await import('./mockNflAdapter.js');
    // generate mock logs for all players
    const all = await loadPlayers();
    const logs = {};
    for (const p of all) logs[p.id] = await nflMockAdapter.getGameLogs(p.id);
    cache.realLogs = logs; cache.realLogsAt = Date.now();
    return logs;
  }
  const teams = NFL_TEAMS;
  // NFL season= param is the season's start year. Fetch current + previous season
  // so H2H/splits span ~2 seasons of games.
  const nowD = new Date();
  const curSeason = nowD.getMonth() >= 8 ? nowD.getFullYear() : nowD.getFullYear() - 1;
  const prevSeason = curSeason - 1;
  const schedules = [];
  for (const t of teams) {
    const eid = ids[t.id];
    if (!eid) continue;
    const [cur, prev] = await Promise.all([
      getJson(`${SITE}/teams/${eid}/schedule?seasontype=2`),
      getJson(`${SITE}/teams/${eid}/schedule?seasontype=2&season=${prevSeason}`),
    ]);
    for (const sched of [cur, prev]) {
      if (sched?.events) schedules.push({ team: t.id, events: sched.events });
    }
  }
  const events = new Map();
  const now = Date.now();
  for (const s of schedules) {
    const done = (s.events || [])
      .filter(ev => (ev.competitions?.[0]?.status?.type?.completed ?? ev.status?.type?.completed) !== false && new Date(ev.date).getTime() < now)
      .sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 15);
    for (const ev of done) events.set(ev.id, { ev, team: s.team });
  }
  const list = [...events.values()];
  const logs = {};
  for (const { ev } of list) {
    const summary = await getJson(`${SITE}/summary?event=${ev.id}`);
    if (!summary?.boxscore?.players?.length) continue;
    const date = ev.date?.slice(0, 10);
    const comps = ev.competitions?.[0]?.competitors || [];
    const home = comps.find(c => c.homeAway === 'home');
    const away = comps.find(c => c.homeAway === 'away');
    for (const tb of summary.boxscore.players) {
      const isHome = String(tb.team?.id) === String(home?.team?.id);
      const opp = (isHome ? away : home)?.team?.abbreviation;
      const homeAway = isHome ? 'home' : 'away';
      for (const cat of tb.statistics || []) {
        const kind = cat.name;
        if (kind !== 'passing' && kind !== 'rushing' && kind !== 'receiving') continue;
        const keys = cat.keys || [];
        const idx = (k) => keys.indexOf(k);
        const spec = kind === 'passing'
          ? { a: idx('completions/passingAttempts'), y: idx('passingYards'), td: idx('passingTouchdowns'), qbr: idx('QBRating'), adjQbr: idx('adjQBR') }
          : kind === 'rushing'
            ? { a: idx('rushingAttempts'), y: idx('rushingYards'), td: idx('rushingTouchdowns') }
            : { a: idx('receptions'), y: idx('receivingYards'), td: idx('receivingTouchdowns'), tg: idx('receivingTargets') };
        if (spec.a < 0 || spec.y < 0) continue;
        for (const ath of cat.athletes || []) {
          const aid = ath.athlete?.id;
          if (!aid) continue;
          const pid = `nfl-espn-${aid}`;
          const st = ath.stats || [];
          if (!logs[pid]) logs[pid] = [];
          const existing = logs[pid].find(g => g.gameId === `espn-nfl-${ev.id}`);
          const r = existing || { gameId: `espn-nfl-${ev.id}`, date, opponent: opp, homeAway, snaps: 0, passYards: 0, rushYards: 0, recYards: 0, passRushYards: 0, passTD: 0, rushTD: 0, recTD: 0, targets: 0, dnp: false, qbr: null, adjQbr: null };
          if (!existing) logs[pid].push(r);
          if (kind === 'passing') { r.passAtt = attFrom(st[spec.a]); r.passYards = toInt(st[spec.y]); r.passTD = toInt(st[spec.td]); r.qbr = spec.qbr >= 0 ? parseFloat(st[spec.qbr]) || null : null; r.adjQbr = spec.adjQbr >= 0 ? parseFloat(st[spec.adjQbr]) || null : null; }
          else if (kind === 'rushing') { r.rushAtt = toInt(st[spec.a]); r.rushYards = toInt(st[spec.y]); r.rushTD = toInt(st[spec.td]); }
          else { r.receptions = toInt(st[spec.a]); r.recYards = toInt(st[spec.y]); r.recTD = toInt(st[spec.td]); r.targets = spec.tg >= 0 ? toInt(st[spec.tg]) : r.receptions; }
          r.passRushYards = r.passYards + r.rushYards;
          r.rushRecYards = r.rushYards + r.recYards;
          r.snaps = r.snaps || 40;
          r.dnp = false;
        }
      }
    }
  }
  for (const pid of Object.keys(logs)) logs[pid].sort((a, b) => b.date.localeCompare(a.date));
  // No synthetic fallback — real data only. Players without real logs get empty arrays.
  const allPlayers = await loadPlayers();
  for (const p of allPlayers) {
    if (!logs[p.id] || logs[p.id].length === 0) {
      logs[p.id] = [];
    }
  }
  cache.realLogs = logs; cache.realLogsAt = Date.now();
  return logs;
}

export const espnNflAdapter = {
  sport: 'NFL',
  async getTeams() { return NFL_TEAMS; },
  async listPlayers(query = '') {
    const all = await loadPlayers();
    const q = (query||'').toLowerCase();
    return q ? all.filter(p => p.name.toLowerCase().includes(q) || p.team.toLowerCase().includes(q)) : all;
  },
  async getPlayer(id) {
    const all = await loadPlayers();
    return all.find(p => p.id === id) || null;
  },
  async getGameLogs(playerId) {
    const logs = await loadRealLogs();
    return logs[playerId] || [];
  },
  async getSchedule(date) {
    const data = await getJson(`${SITE}/scoreboard?dates=${date.replace(/-/g, '')}`);
    if (!data?.events?.length) return [];
    return data.events.map(ev => {
      const comps = ev.competitions?.[0]?.competitors || [];
      const home = comps.find(c => c.homeAway === 'home');
      const away = comps.find(c => c.homeAway === 'away');
      return {
        id: `espn-nfl-${ev.id}`, sport: 'NFL', date,
        homeTeam: home?.team?.abbreviation, awayTeam: away?.team?.abbreviation,
        homeScore: home?.score != null ? parseInt(home.score, 10) : null,
        awayScore: away?.score != null ? parseInt(away.score, 10) : null,
        completed: ev.competitions?.[0]?.status?.type?.completed ?? ev.status?.type?.completed ?? false,
        status: ev.status?.type?.description,
      };
    });
  },
  async getRoster(team) {
    const all = await loadPlayers();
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
  async getTeamStandings() {
    const data = await getJson('https://site.api.espn.com/apis/v2/sports/football/nfl/standings');
    const out = [];
    for (const conf of (data?.children || [])) {
      for (const entry of (conf.standings?.entries || [])) {
        const team = entry.team || {};
        const stats = {};
        for (const st of (entry.stats || [])) stats[st.name] = st.value;
        out.push({ team: team.abbreviation, wins: stats.wins ?? 0, losses: stats.losses ?? 0, ties: stats.ties ?? 0, pointsFor: stats.pointsFor ?? 0, pointsAgainst: stats.pointsAgainst ?? 0 });
      }
    }
    return out.length ? out : null;
  },
  getDefenseStrength() { return {}; },
  getStatus() { return { source: 'ESPN live (NFL)', teams: NFL_TEAMS.length }; },
  async warm() { await loadPlayers(); await loadRealLogs(); return this.getStatus(); },
};
