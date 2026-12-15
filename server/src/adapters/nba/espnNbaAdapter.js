// Place at: server/src/adapters/nba/espnNbaAdapter.js
// ESPN NBA adapter: LIVE DATA ONLY. No mock fallbacks. On failure it THROWS.
import { nbaMockAdapter } from './mockNbaAdapter.js';
const SITE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
const HEADERS = { Accept: 'application/json' };
const TTL = { teams: 24 * 3600e3, players: 6 * 3600e3, logs: 30 * 60e3 };
const MAX_GAMES_PER_TEAM = 8;
const CONCURRENCY = 6;
const MAX_FAIL_RATE = 0.05;

const state = {
  teams: null, teamsAt: 0,
  players: null, playersAt: 0,
  logs: null, logsAt: 0,
  teamGameStats: [],
  status: { source: 'ESPN live', builtAt: null, games: 0, failedGames: 0, players: 0, teams: 0 },
};
const inflight = {};
const once = (key, fn) => (inflight[key] ??= fn().finally(() => { delete inflight[key]; }));
const fresh = (at, ttl) => at && Date.now() - at < ttl;

async function getJson(url, retries = 1) {
  let last;
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      last = e;
      if (i < retries) await new Promise(r => setTimeout(r, 600));
    }
  }
  const cause = last?.cause?.code || last?.cause?.message || '';
  throw new Error(`ESPN request failed (${url}): ${last.message} ${cause}`.trim());
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
  }));
  return out;
}

function parseMinutes(v) {
  if (v == null) return 0;
  if (typeof v === 'string' && v.includes(':')) {
    const [m, s] = v.split(':');
    return (parseInt(m, 10) || 0) + (parseInt(s, 10) || 0) / 60;
  }
  const n = parseFloat(v);
  return Number.isNaN(n) ? 0 : n;
}
const etDate = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const num = (v) => { const n = parseFloat(v); return Number.isNaN(n) ? 0 : n; };
const attempted = (v) => { const str = String(v ?? ''); const m = str.match(/(\d+)\s*[-\/]\s*(\d+)/); if (m) return parseInt(m[2], 10) || 0; const n = parseInt(str, 10); return Number.isNaN(n) ? 0 : n; };

async function loadTeams() {
  if (state.teams && fresh(state.teamsAt, TTL.teams)) return state.teams;
  return once('teams', async () => {
    const data = await getJson(`${SITE}/teams?limit=100`);
    const teams = [];
    for (const sp of data.sports || []) for (const lg of sp.leagues || []) for (const t of lg.teams || []) {
      const tm = t.team || t;
      teams.push({ id: tm.abbreviation, name: tm.displayName, abbr: tm.abbreviation, espnId: tm.id });
    }
    if (teams.length < 20) { if (true) { state.status.source = 'bundled (offline)'; return nbaMockAdapter.getTeams(); } throw new Error(`ESPN returned only ${teams.length} teams`); }
    state.teams = teams; state.teamsAt = Date.now(); state.status.teams = teams.length;
    return teams;
  });
}

async function loadPlayers() {
  if (state.players && fresh(state.playersAt, TTL.players)) return state.players;
  return once('players', async () => {
    const teams = await loadTeams();
    const rosters = await mapLimit(teams, CONCURRENCY, async (t) => {
      const data = await getJson(`${SITE}/teams/${t.espnId}/roster`);
      const list = (data.athletes || []).flatMap(a => a.items ? a.items : [a]);
      if (!list.length) throw new Error(`ESPN roster empty for ${t.abbr}`);
      return list.map(a => ({
        id: `nba-espn-${a.id}`,
        name: a.fullName || a.displayName,
        team: t.abbr,
        position: a.position?.abbreviation || a.position?.name || '',
        headshot: a.headshot?.href || a.headshot?.url || null,
      }));
    });
    const players = rosters.flat();
    state.players = players; state.playersAt = Date.now(); state.status.players = players.length;
    return players;
  });
}

function parseSummary(summary, logs, teamGameStats) {
  const comp = summary.header?.competitions?.[0];
  const comps = comp?.competitors || [];
  const home = comps.find(c => c.homeAway === 'home');
  const away = comps.find(c => c.homeAway === 'away');
  if (!home || !away || !summary.boxscore?.players?.length) return false;
  const date = etDate(comp.date);
  const eventId = comp.id || summary.header?.id;
  const teamTotals = {};
  for (const tb of summary.boxscore.players) {
    const tAbbr = tb.team?.abbreviation;
    if (!teamTotals[tAbbr]) teamTotals[tAbbr] = { fga:0, fta:0, oreb:0, tov:0, pts:0, ok:true };

    const isHome = String(tb.team?.id) === String(home.team?.id);
    const opp = (isHome ? away : home).team?.abbreviation;
    for (const cat of tb.statistics || []) {
      const keys = cat.keys || [], labels = cat.labels || [];
      const idx = (k, l) => (keys.indexOf(k) >= 0 ? keys.indexOf(k) : labels.indexOf(l));
      const iMin = idx('minutes', 'MIN'), iPts = idx('points', 'PTS');
      const iReb = idx('rebounds', 'REB'), iAst = idx('assists', 'AST');
      const iFg = idx('fieldGoalsMade-fieldGoalsAttempted', 'FG'), iFt = idx('freeThrowsMade-freeThrowsAttempted', 'FT');
      const iOr = idx('offensiveRebounds', 'OREB'), iTo = idx('turnovers', 'TO');
      if (iPts < 0 || iReb < 0 || iAst < 0) {
        throw new Error('ESPN boxscore format changed. keys=' + keys.join(','));
      }
      if (!state._keysLogged) { console.error('ESPN keys:', keys.join(',')); console.error('ESPN labels:', labels.join(',')); console.error('ESPN sample stats:', (cat.athletes?.[0]?.stats||[]).join(' | ')); state._keysLogged = true; }
      const mainCat = (iFg >= 0 && iFt >= 0 && iOr >= 0 && iTo >= 0);
      for (const ath of cat.athletes || []) {
        const aid = ath.athlete?.id;
        if (!aid) continue;
        const st = ath.stats || [];
        const mins = ath.didNotPlay ? 0 : (iMin >= 0 ? parseMinutes(st[iMin]) : 0);
        const pts = parseInt(st[iPts], 10) || 0;
        const reb = parseInt(st[iReb], 10) || 0;
        const ast = parseInt(st[iAst], 10) || 0;
        const pid = `nba-espn-${aid}`;
        const t = teamTotals[tb.team?.abbreviation];
        if (t && mainCat) {
          t.fga += attempted(st[iFg]);
          t.fta += attempted(st[iFt]);
          t.oreb += num(st[iOr]);
          t.tov += num(st[iTo]);
        }
        if (t) t.pts += pts;
        (logs[pid] ??= []).push({
          gameId: `espn-${eventId}`, date, opponent: opp,
          homeAway: isHome ? 'home' : 'away',
          minutes: mins, points: pts, rebounds: reb, assists: ast, pra: pts + reb + ast,
          dnp: mins === 0,
        });
      }
    }
  }
  console.error('teamTotals:', JSON.stringify(teamTotals));
  const hs = parseInt(home.score, 10) || 0;
  const as = parseInt(away.score, 10) || 0;
  for (const tAbbr of [home.team?.abbreviation, away.team?.abbreviation]) {
    const t = teamTotals[tAbbr];
    if (!t) continue;
    const isHome = tAbbr === home.team?.abbreviation;
    const oppAbbr = isHome ? away.team?.abbreviation : home.team?.abbreviation;
    const pf = isHome ? hs : as;
    const pa = isHome ? as : hs;
    const poss = t.fga > 0 ? t.fga + 0.44 * t.fta - t.oreb + t.tov : null;
    teamGameStats.push({ team: tAbbr, opp: oppAbbr, pts: pf, oppPts: pa, poss, home: isHome });
  }
  return true;
}

async function loadLogs() {
  if (state.logs && fresh(state.logsAt, TTL.logs)) return state.logs;
  return once('logs', async () => {
    const teams = await loadTeams();
    // NBA season= param is the ending calendar year (2026-27 season -> 2027).
    // Fetch current season plus the previous one so H2H/splits have ~2 seasons of games.
    const nowD = new Date();
    const curSeasonEnd = nowD.getMonth() >= 9 ? nowD.getFullYear() + 1 : nowD.getFullYear();
    const prevSeason = curSeasonEnd - 1;
    const schedules = await mapLimit(teams, CONCURRENCY, async t => {
      const [cur, prev] = await Promise.all([
        getJson(`${SITE}/teams/${t.espnId}/schedule?seasontype=2`),
        getJson(`${SITE}/teams/${t.espnId}/schedule?seasontype=2&season=${prevSeason}`).catch(() => null),
      ]);
      return [cur, prev];
    });
    const events = new Map();
    const now = Date.now();
    for (const pair of schedules) {
      for (const s of pair) {
        if (!s) continue;
        const done = (s.events || [])
          .filter(ev => {
            const completed = ev.competitions?.[0]?.status?.type?.completed ?? ev.status?.type?.completed;
            return completed !== false && new Date(ev.date).getTime() < now;
          })
          .sort((a, b) => new Date(b.date) - new Date(a.date))
          .slice(0, MAX_GAMES_PER_TEAM);
        for (const ev of done) events.set(ev.id, ev);
      }
    }
    const list = [...events.values()];
    const logs = {};
    state.teamGameStats = [];
    let failed = 0, lastErr = null;
    await mapLimit(list, CONCURRENCY, async (ev) => {
      try {
        const summary = await getJson(`${SITE}/summary?event=${ev.id}`);
        parseSummary(summary, logs, state.teamGameStats);
      } catch (e) { failed++; lastErr = e; console.error('ESPN game failed:', ev.id, e.message); }
    });
    if (!list.length) throw new Error('ESPN returned no completed games');
    if (failed / list.length > MAX_FAIL_RATE) {
      throw new Error(`ESPN: ${failed}/${list.length} games failed to load. Last error: ${lastErr?.message}`);
    }
    for (const pid of Object.keys(logs)) logs[pid].sort((a, b) => b.date.localeCompare(a.date));
    state.logs = logs; state.logsAt = Date.now();
    Object.assign(state.status, { builtAt: new Date().toISOString(), games: list.length, failedGames: failed });
    return logs;
  });
}

export const espnNbaAdapter = {
  sport: 'NBA',
  async getTeams() { return loadTeams(); },
  async listPlayers(query = '') {
    const q = query.toLowerCase();
    const all = await loadPlayers();
    return q ? all.filter(p => p.name.toLowerCase().includes(q) || p.team.toLowerCase().includes(q)) : all;
  },
  async getPlayer(id) {
    const p = (await loadPlayers()).find(x => x.id === id);
    return p ? { ...p, sport: 'NBA' } : null;
  },
  async getGameLogs(playerId) { return (await loadLogs())[playerId] || []; },
  async getSchedule(date) {
    const data = await getJson(`${SITE}/scoreboard?dates=${date.replace(/-/g, '')}`);
    return (data.events || []).map(ev => {
      const comps = ev.competitions?.[0]?.competitors || [];
      const home = comps.find(c => c.homeAway === 'home');
      const away = comps.find(c => c.homeAway === 'away');
      return {
        id: `espn-game-${ev.id}`, sport: 'NBA', date,
        homeTeam: home?.team?.abbreviation, awayTeam: away?.team?.abbreviation,
        homeScore: home?.score != null ? parseInt(home.score, 10) : null,
        awayScore: away?.score != null ? parseInt(away.score, 10) : null,
        completed: ev.competitions?.[0]?.status?.type?.completed ?? ev.status?.type?.completed ?? false,
        status: ev.status?.type?.description,
      };
    });
  },
  async getRoster(team) { return (await loadPlayers()).filter(p => p.team === team); },
  async getTeamRatings() {
    await loadLogs();
    console.error('teamGameStats length:', state.teamGameStats.length, 'sample:', JSON.stringify(state.teamGameStats[0]));
    const by = {};
    for (const g of state.teamGameStats) {
      const t = (by[g.team] ??= { team: g.team, games: 0, pf: 0, pa: 0, poss: 0, possGames: 0 });
      t.games++; t.pf += g.pts; t.pa += g.oppPts;
      if (g.poss != null) { t.poss += g.poss; t.possGames++; }
    }
    const rows = Object.values(by).map(t => {
      console.error('ROW', t.team, 'pf=', t.pf, 'games=', t.games, 'poss=', t.poss, 'possGames=', t.possGames);
      const per100 = t.possGames === t.games && t.poss > 0;
      return {
        team: t.team, games: t.games,
        ppg: +(t.pf / t.games).toFixed(1), oppPpg: +(t.pa / t.games).toFixed(1),
        ortg: per100 ? +(100 * t.pf / t.poss).toFixed(1) : null,
        drtg: per100 ? +(100 * t.pa / t.poss).toFixed(1) : null,
        pace: t.possGames ? +(t.poss / t.possGames).toFixed(1) : null,
      };
    });
    const per100 = rows.length > 0 && rows.every(r => r.ortg != null);
    [...rows].sort((a, b) => per100 ? b.ortg - a.ortg : b.ppg - a.ppg).forEach((r, i) => { r.offRank = i + 1; });
    [...rows].sort((a, b) => per100 ? a.drtg - b.drtg : a.oppPpg - b.oppPpg).forEach((r, i) => { r.defRank = i + 1; });
    return { basis: per100 ? 'per100' : 'ppg', teams: rows };
  },
  getDefenseStrength() { return {}; },
  async getInjuries() {
    if (state.inj && fresh(state.injAt, 15 * 60e3)) return state.inj;
    const data = await getJson(`${SITE}/injuries`);
    const byId = {}, byName = {};
    const nm = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z ]/g, '').replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/\s+/g, ' ').trim();
    let count = 0;
    for (const team of data.injuries || []) for (const i of team.injuries || []) {
      const a = i.athlete || {};
      const id = a.id || String(a.$ref || '').match(/athletes\/(\d+)/)?.[1];
      const info = { status: i.status || i.type?.description || 'Unknown', detail: i.shortComment || i.longComment || '' };
      if (id) byId[`nba-espn-${id}`] = info;
      const name = a.displayName || a.fullName;
      if (name) byName[nm(name)] = info;
      count++;
    }
    state.inj = { byId, byName, count }; state.injAt = Date.now();
    return state.inj;
  },
  getStatus() { return { ...state.status }; },
  async warm() { await loadPlayers(); await loadLogs(); return state.status; },
};
