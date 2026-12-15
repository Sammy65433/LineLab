import http from 'node:http';
import { URL } from 'node:url';
import { config } from './config.js';
import { db } from './db.js';
import { listPlayers, getPlayer, getGameLogs, getSchedule, getTeams, getOddsProps } from './services/dataService.js';
import { computeDefenseRanks, defenseBucket, eligibleGames, hitRate, h2hGames, positionBucket, statValue, minutesOf } from './utils/stats.js';
import { predictOver, impliedProbability } from './utils/prediction.js';
import { nbaAdapter, nflAdapter } from './adapters/index.js';
import { espnNbaAdapter } from './adapters/nba/espnNbaAdapter.js';
import { generateReason } from './services/llmService.js';

function send(res, status, body) {
  const json = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(json);
}

const respCache = new Map();
function sendCached(res, status, body, key) {
  if (status === 200 && key) {
    respCache.set(key, { at: Date.now(), body });
    if (respCache.size > 120) { const now = Date.now(); for (const [k, v] of respCache) if (now - v.at > 120000) respCache.delete(k); }
  }
  send(res, status, body);
}

function parseBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', c => data += c);
    req.on('end', () => {
      try { resolve(data ? JSON.parse(data) : {}); } catch { resolve({}); }
    });
  });
}

const appHandler = async (req, res) => {
  if (req.method === 'OPTIONS') { send(res, 204, {}); return; }
  const url = new URL(req.url, `http://localhost:${config.port}`);
  const path = url.pathname;
  const q = Object.fromEntries(url.searchParams);
  if (req.method === 'GET' && path.startsWith('/api/')) {
    const ck = path + '|' + (url.search || '');
    const hit = respCache.get(ck);
    if (hit && Date.now() - hit.at < 45000) { send(res, 200, hit.body); return; }
  }

  try {
    if (path === '/api/debug/espn') {
      const urls = [
        'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard',
        'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams?limit=1',
      ];
      const results = [];
      for (const u of urls) {
        try {
          const r = await fetch(u, { signal: AbortSignal.timeout(12000) });
          const txt = await r.text();
          results.push({ url: u, status: r.status, ok: r.ok, body: txt.slice(0,100) });
        } catch (e) { results.push({ url: u, error: String(e), cause: String(e.cause) }); }
      }
      send(res, 200, { node: process.version, results, env_proxy: process.env.HTTPS_PROXY || process.env.HTTP_PROXY || 'none' });
      return;
    }
    if (path === '/api/debug/bbs') {
      try {
        const r = await fetch('https://api.bigballsdata.com/v1/players?sport=basketball&league=nba&name=luka', { headers: { 'Authorization': 'Bearer ' + (process.env.BBS_API_KEY||''), 'x-api-key': process.env.BBS_API_KEY||'' }, signal: AbortSignal.timeout(12000) });
        const txt = await r.text();
        send(res, 200, { status: r.status, ok: r.ok, body: txt.slice(0,500) });
      } catch (e) { send(res, 200, { error: String(e) }); }
      return;
    }
    if (path === '/api/debug/ninjas') {
      try {
        const ctrl = new AbortController(); setTimeout(()=>ctrl.abort(),8000);
        const r = await fetch('https://api.api-ninjas.com/v1/basketballplayers?team=LAL', { headers: { 'X-Api-Key': process.env.NINJAS_API_KEY||'' }, signal: ctrl.signal });
        const txt = await r.text();
        send(res, 200, { status: r.status, ok: r.ok, body: txt.slice(0,500) });
      } catch (e) { send(res, 200, { error: String(e) }); }
      return;
    }
    if (path === '/api/debug/python') {
      try {
        const r = await fetch((process.env.PYTHON_NBA_URL||'http://localhost:5001') + '/teams', { signal: AbortSignal.timeout(12000) });
        const txt = await r.text();
        send(res, 200, { status: r.status, ok: r.ok, body: txt.slice(0,300) });
      } catch (e) { send(res, 200, { error: String(e) }); }
      return;
    }
    if (path === '/api/health') {
      send(res, 200, { ok: true, time: new Date().toISOString() });
      return;
    }
    if (path === '/api/source') { send(res, 200, { nba: 'ESPN live', ...espnNbaAdapter.getStatus() }); return; }

    // players
    if (path === '/api/players') {
      const sport = (q.sport || 'NBA').toUpperCase();
      const players = await listPlayers(sport, q.q || '');
      send(res, 200, { sport, players });
      return;
    }
    const mPlayer = path.match(/^\/api\/players\/(NBA|NFL)\/([^/]+)$/);
    if (mPlayer) {
      const sport = mPlayer[1];
      const id = decodeURIComponent(mPlayer[2]);
      const p = await getPlayer(sport, id);
      send(res, 200, { player: p });
      return;
    }
    const mLogs = path.match(/^\/api\/players\/(NBA|NFL)\/([^/]+)\/logs$/);
    if (mLogs) {
      const sport = mLogs[1];
      const id = decodeURIComponent(mLogs[2]);
      const minMinutes = Number(q.minMinutes || (sport==='NBA'?config.minMinutesNba:config.minSnapsNfl));
      const logs = await getGameLogs(sport, id);
      send(res, 200, { sport, playerId: id, minMinutes, logs });
      return;
    }

    // hit rates
    const mHr = path.match(/^\/api\/players\/(NBA|NFL)\/([^/]+)\/hitrates$/);
    if (mHr) {
      const sport = mHr[1];
      const id = decodeURIComponent(mHr[2]);
      const stat = q.stat || (sport==='NBA'?'points':'recYards');
      const minMinutes = Number(q.minMinutes || (sport==='NBA'?config.minMinutesNba:config.minSnapsNfl));
      const lines = (q.lines || '').split(',').filter(Boolean).map(Number);
      const windows = (q.windows || '15,10,5').split(',').map(Number);
      const logs = await getGameLogs(sport, id);
      const result = {};
      for (const line of lines) {
        result[line] = {};
        for (const w of windows) {
          result[line][`L${w}`] = hitRate(logs, stat, line, w, minMinutes);
        }
      }
      send(res, 200, { sport, playerId: id, stat, minMinutes, lines, windows, hitRates: result, totalGames: logs.length });
      return;
    }

    // splits: opponent rank + h2h
    const mSplit = path.match(/^\/api\/players\/(NBA|NFL)\/([^/]+)\/splits$/);
    if (mSplit) {
      const sport = mSplit[1];
      const id = decodeURIComponent(mSplit[2]);
      const stat = q.stat || (sport==='NBA'?'points':'recYards');
      const minMinutes = Number(q.minMinutes || (sport==='NBA'?config.minMinutesNba:config.minSnapsNfl));
      const line = q.line ? Number(q.line) : null;
      const opp = q.opponent || null;
      const logs = await getGameLogs(sport, id);

      // defense ranks from all players in sport? Use cached logs of this player's opponents only is insufficient.
      // Compute from all seeded players' logs for better ranking.
      const players = await listPlayers(sport, '');
      let allLogs = [];
      for (const p of players) {
        const gl = await getGameLogs(sport, p.id);
        allLogs = allLogs.concat(gl.map(g => ({...g, playerId: p.id})));
      }
      const { ranks, total } = computeDefenseRanks(allLogs, stat);

      // bucket hit rates for this player
      const buckets = { top10: [], middle: [], bottom10: [] };
      for (const g of eligibleGames(logs, minMinutes)) {
        const r = ranks[g.opponent];
        const b = defenseBucket(r, total);
        buckets[b].push(g);
      }
      const bucketRates = {};
      if (line !== null) {
        for (const b of ['top10','middle','bottom10']) {
          const hr = hitRate(buckets[b], stat, line, buckets[b].length || 1, 0); // already eligible
          // recompute properly without min filter double
          const hits = buckets[b].filter(g=>statValue(g,stat)>=line).length;
          bucketRates[b] = { hits, games: buckets[b].length, pct: buckets[b].length? hits/buckets[b].length : 0, avgRank: null };
        }
      }
      // h2h
      const targetOpp = opp || (logs[0]?.opponent);
      const hh = h2hGames(logs, targetOpp);
      const hhElig = eligibleGames(hh, minMinutes);
      const hhHits = line !== null ? hhElig.filter(g=>statValue(g,stat)>=line).length : 0;
      const hhAvg = hhElig.length ? hhElig.map(g=>statValue(g,stat)).reduce((a,b)=>a+b,0)/hhElig.length : null;

      // team defense/offense perspective: team's defense performance vs ranked opponents (allowed)
      const player = await getPlayer(sport, id);
      const team = player?.team;
      // offense: team players' stats vs defense ranks (same as player above but aggregated) - reuse allLogs filtered by team
      const teamOffenseGames = allLogs.filter(g => {
        // need player's team; map
        return true;
      });
      // We'll provide team-level summary: for this team's games (as opponent? defense), allowed avg by bucket
      // Defense perspective: when this team is the opponent, how much stat they allow, grouped by opponent offense rank (not computed here) -> skip detailed.

      send(res, 200, {
        sport, playerId: id, stat, minMinutes, line, totalTeams: total,
        defenseRanks: ranks,
        buckets: Object.fromEntries(Object.entries(buckets).map(([k,v])=>[k, v.length])),
        bucketRates,
        h2h: { opponent: targetOpp, games: hh.length, eligibleGames: hhElig.length, avg: hhAvg, hits: hhHits, hitRate: hhElig.length && line!==null ? hhHits/hhElig.length : null, warn: hhElig.length < 3, gameLog: hh.slice(0,15).map(g => ({ date: g.date, value: statValue(g, stat), minutes: minutesOf(g), homeAway: g.homeAway, eligible: (minutesOf(g) >= minMinutes) })) },
        team,
      });
      return;
    }

    // prediction
    const mPred = path.match(/^\/api\/players\/(NBA|NFL)\/([^/]+)\/prediction$/);
    if (mPred) {
      const sport = mPred[1];
      const id = decodeURIComponent(mPred[2]);
      const stat = q.stat || (sport==='NBA'?'points':'recYards');
      const line = Number(q.line);
      const minMinutes = Number(q.minMinutes || (sport==='NBA'?config.minMinutesNba:config.minSnapsNfl));
      const homeAway = q.homeAway || 'home';
      const opponent = q.opponent || null;
      const logs = await getGameLogs(sport, id);
      // defense ranks
      const players = await listPlayers(sport, '');
      const posById = {};
      for (const p of players) posById[p.id] = positionBucket(p.position, sport);
      const pBucket = posById[id] || null;
      const myTeam = players.find(p => p.id === id)?.team || null;
      let allLogs = [];
      const posAgg = {}; // 'POS|TEAM' -> {sum, n} of stat allowed to that position
      const minSum = {}, minCount = {}; // per-player minutes totals (for injury weighting)
      for (const p of players) {
        const gl = await getGameLogs(sport, p.id);
        const pb = posById[p.id];
        for (const g of gl) {
          const mins = g.minutes ?? g.snaps ?? 0;
          if (mins) { minSum[p.id] = (minSum[p.id] || 0) + mins; minCount[p.id] = (minCount[p.id] || 0) + 1; }
          if (pb && mins && mins >= minMinutes && g.opponent) {
            const t = (posAgg[pb + '|' + g.opponent] ??= { sum: 0, n: 0 });
            t.sum += statValue(g, stat);
            t.n += 1;
          }
        }
        allLogs = allLogs.concat(gl.map(g => ({...g})));
      }
      const { ranks, total } = computeDefenseRanks(allLogs, stat);
      const opponentRank = opponent ? ranks[opponent] : null;
      // opponent's defensive rank vs this player's position bucket
      let oppPosRank = null, oppPosTotal = 0;
      if (pBucket && opponent) {
        const entries = Object.entries(posAgg)
          .filter(([k]) => k.startsWith(pBucket + '|'))
          .map(([k, t]) => ({ team: k.slice(pBucket.length + 1), avg: t.sum / t.n }));
        entries.sort((a, b) => a.avg - b.avg);
        oppPosTotal = entries.length;
        const idx = entries.findIndex(e => e.team === opponent);
        oppPosRank = idx >= 0 ? idx + 1 : null;
      }
      const hh = opponent ? h2hGames(logs, opponent) : [];
      const imp = q.odds ? impliedProbability(Number(q.odds)) : null;

      // --- rest / back-to-back (days since player's last logged game vs game date) ---
      let restFactor = 1, restInfo = null;
      if (q.date && logs.length) {
        const gameTs = new Date(q.date + 'T12:00:00Z').getTime();
        const last = logs.map(g => g.date).filter(Boolean).sort().reverse()[0];
        if (last) {
          const restDays = Math.round((gameTs - new Date(last + 'T12:00:00Z').getTime()) / 86400000);
          if (sport === 'NBA') restFactor = restDays <= 1 ? 0.96 : restDays === 2 ? 0.99 : 1;
          else restFactor = restDays <= 4 ? 0.97 : restDays >= 8 ? 1.01 : 1;
          restInfo = { gameDate: q.date, lastGameDate: last, days: restDays, factor: Number(restFactor.toFixed(3)) };
        }
      }

      // --- pace matchup (NBA only; NFL has no possession data) ---
      let paceFactor = 1, paceInfo = null;
      if (sport === 'NBA' && myTeam && opponent) {
        try {
          const a = nbaAdapter();
          if (typeof a.getTeamRatings === 'function') {
            const ratings = await a.getTeamRatings();
            const rt = (ratings.teams || []).find(t => t.team === myTeam);
            const ro = (ratings.teams || []).find(t => t.team === opponent);
            if (rt?.pace != null && ro?.pace != null) {
              const avgPace = (rt.pace + ro.pace) / 2;
              paceFactor = Math.max(0.95, Math.min(1.05, avgPace / 100));
              paceInfo = { teamPace: rt.pace, oppPace: ro.pace, avg: Number(avgPace.toFixed(1)), factor: Number(paceFactor.toFixed(3)) };
            }
          }
        } catch {}
      }

      // --- teammate injuries: out/doubtful teammates boost usage, weighted by their avg minutes ---
      let usageBoost = 1, injuryInfo = null;
      try {
        const a = sport === 'NBA' ? nbaAdapter() : nflAdapter();
        const injuries = typeof a.getInjuries === 'function' ? await a.getInjuries() : null;
        if (injuries && myTeam) {
          const out = [];
          for (const p of players) {
            if (p.team !== myTeam || p.id === id) continue;
            const inj = injuries.byId?.[p.id] || injuries.byName?.[p.name?.toLowerCase()];
            if (!inj || !/out|ir|doubtful|reserve/i.test(inj.status || '')) continue;
            const avgMin = minCount[p.id] ? minSum[p.id] / minCount[p.id] : 0;
            out.push({ name: p.name, status: inj.status, weight: Math.min(1.2, avgMin / 30 || 0.3) });
          }
          if (out.length) {
            const w = out.reduce((a2, x) => a2 + x.weight, 0);
            usageBoost = 1 + Math.min(0.06, 0.025 * w);
            out.sort((x, y) => y.weight - x.weight);
            injuryInfo = { count: out.length, boostPct: Number(((usageBoost - 1) * 100).toFixed(1)), top: out.slice(0, 3).map(x => ({ name: x.name, status: x.status })) };
          }
        }
      } catch {}

      // --- line movement: compare newest vs oldest book line in last 72h ---
      let lineMoveFactor = 1, lineMoveInfo = null;
      try {
        const rows = db.prepare('SELECT line, fetched_at FROM odds_lines WHERE player_id=? AND market=? AND sport=? ORDER BY fetched_at ASC').all(id, stat, sport);
        const recent = rows.filter(r => Date.now() - new Date(r.fetched_at).getTime() < 72 * 3600e3);
        if (recent.length >= 2) {
          const delta = recent[recent.length - 1].line - recent[0].line;
          const base = Math.abs(recent[recent.length - 1].line) || 1;
          const pct = (delta / base) * 100;
          lineMoveFactor = 1 + Math.max(-0.02, Math.min(0.02, pct * 0.004));
          lineMoveInfo = { from: recent[0].line, to: recent[recent.length - 1].line, delta: Number(delta.toFixed(1)), samples: recent.length, factor: Number(lineMoveFactor.toFixed(3)) };
        }
      } catch {}

      const pred = predictOver({
        games: logs, stat, line, minThreshold: minMinutes,
        opponentRank, totalTeams: total, oppPosRank, oppPosTotal,
        homeAway, h2hGamesList: hh, marketProb: imp,
        restFactor, paceFactor, usageBoost, lineMoveFactor,
        extras: { rest: restInfo, pace: paceInfo, teammateInjuries: injuryInfo, lineMovement: lineMoveInfo },
      });
      // value flag if odds provided
      let value = null;
      if (imp !== null) {
        value = { impliedProb: Number(imp.toFixed(4)), edge: Number((pred.probability - imp).toFixed(4)), positive: pred.probability > imp };
      }
      send(res, 200, { sport, playerId: id, stat, line, minMinutes, opponent, homeAway, prediction: pred, value, disclaimer: 'Estimated, not guaranteed' });
      return;
    }

    // games
    if (path === '/api/games') {
      const sport = (q.sport || 'NBA').toUpperCase();
      const todayET = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
      const date = q.date || todayET();
      const games = await getSchedule(sport, date);
      send(res, 200, { sport, date, games });
      return;
    }

    // board
    if (path === '/api/board') {
      const sport = (q.sport || 'ALL').toUpperCase();
      const todayET = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
      const date = q.date || todayET();
      const stat = (q.stat && q.stat !== 'undefined') ? q.stat : null;
      const gameId = q.gameId || null;
      let minHitRate = Number(q.minHitRate || 0);
      if (minHitRate >= 1) minHitRate = minHitRate / 100;
      const window = Number(q.window || 10);
      const sort = q.sort || 'hitRate';
      const sports = sport === 'ALL' ? ['NBA','NFL'] : [sport];
      const entries = [];
      for (const sp of sports) {
        const props = await getOddsProps(sp, date);
        const players = await listPlayers(sp, '');
        const norm = s => (s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z ]/g,'').replace(/\b(jr|sr|ii|iii|iv)\b/g,'').replace(/\s+/g,' ').trim();
        const idByName = Object.fromEntries(players.map(p => [norm(p.name), p.id]));
        const teamsList = await getTeams(sp);
        const fullToAbbr = {}, nickToAbbr = {}, nickSeen = {};
        for (const t of teamsList) {
          const abbr = t.abbr || t.id;
          const nm = norm(t.name);
          if (nm) fullToAbbr[nm] = abbr;
          const nick = nm.split(' ').pop();
          if (nick) { nickSeen[nick] = (nickSeen[nick] || 0) + 1; nickToAbbr[nick] = abbr; }
        }
        const toAbbr = (name) => {
          const n = norm(name);
          if (!n) return null;
          if (fullToAbbr[n]) return fullToAbbr[n];
          const nick = n.split(' ').pop();
          return nickSeen[nick] === 1 ? nickToAbbr[nick] : null;
        };
        const logsByPlayer = {};
        await Promise.all(players.map(async (p) => { logsByPlayer[p.id] = await getGameLogs(sp, p.id); }));
        for (const prop of props) {
          if (gameId && prop.gameId !== gameId) continue;
          const pid = logsByPlayer[prop.playerId] ? prop.playerId : idByName[norm(prop.playerName)];
          const logs = logsByPlayer[pid] || [];
          const playerObj = players.find(p => p.id === pid);
          if (prop.team == null && playerObj) prop.team = playerObj.team;
          if (!logs || !logs.length) continue;
          const propHome = toAbbr(prop.homeTeam);
          const propAway = toAbbr(prop.awayTeam);
          const oppAbbr = prop.team === propHome ? propAway : prop.team === propAway ? propHome : null;
          const matchup = propHome && propAway ? [propHome, propAway].sort().join('|') : null;
          const marketToStat = { points:'points', rebounds:'rebounds', assists:'assists', pra:'pra', passYards:'passYards', rushYards:'rushYards', recYards:'recYards', passRushYards:'passRushYards' };
          const statKey = marketToStat[prop.market] || (stat || prop.market);
          if (stat && statKey !== stat) continue;
          const minMinutes = sp==='NBA'?config.minMinutesNba:config.minSnapsNfl;
          const hr = hitRate(logs, statKey, prop.line, window, minMinutes);
          if (hr.pct < minHitRate) continue;
          const midRank = 15;
          const total = 30;
          const pred = predictOver({ games: logs, stat: statKey, line: prop.line, minThreshold: minMinutes, opponentRank: midRank, totalTeams: total, homeAway: 'home', h2hGamesList: [] });
          const imp = impliedProbability(prop.overOdds);
          const edge = imp !== null ? pred.probability - imp : null;
          // EV per $100 stake
          let ev = null, evRoi = null;
          if (imp !== null && pred) {
            const decOdds = prop.overOdds > 0 ? (prop.overOdds/100 + 1) : (100/Math.abs(prop.overOdds) + 1);
            const stake = 100;
            const amountWon = stake * (decOdds - 1);
            const amountLost = stake;
            ev = pred.probability * amountWon - (1 - pred.probability) * amountLost;
            evRoi = ev / stake;
          }
          entries.push({
            sport: sp, date, gameId: prop.gameId, playerId: prop.playerId, playerName: prop.playerName,
            team: prop.team, market: prop.market, stat: statKey, line: prop.line, overOdds: prop.overOdds, book: prop.book || prop.source || 'sportsbook', headshot: (playerObj && playerObj.headshot) || null,
            homeTeam: propHome, awayTeam: propAway, matchup,
            matchupLabel: propAway && propHome ? `${propAway} @ ${propHome}` : null,
            opponent: oppAbbr || prop.opponent || null,
            generated: prop.generated || false,
            hitRate: hr, window: `L${window}`,
            prediction: pred, edge, impliedProb: imp, ev, evRoi,
            reason: null,
          });
        }
      }
      // dedup by player+stat+line
      const seen = new Set();
      const deduped = entries.filter(e => { const k = e.playerId+'|'+e.stat+'|'+e.line; if (seen.has(k)) return false; seen.add(k); return true; });
      entries.length = 0; entries.push(...deduped);
      if (sort === 'edge') entries.sort((a,b) => (b.edge||-99) - (a.edge||-99));
      else entries.sort((a,b) => b.hitRate.pct - a.hitRate.pct);
      const bestSet = new Set(entries.slice(0, 5));
      for (const e of entries) {
        const useLLM = bestSet.has(e);
        e.reason = await generateReason({
          player: e.playerName, stat: e.stat, line: e.line,
          hitRate: e.hitRate, projected: e.prediction.projected,
          prob: e.prediction.probability, edge: e.edge,
          opponent: null,
        }, useLLM);
      }
      const seen2 = new Set();
      const unique = entries.filter(e => { const k = e.playerId + '|' + e.stat; if (seen2.has(k)) return false; seen2.add(k); return true; });
      const praEntries = unique.filter(e => e.stat === 'pra');
      const pool = praEntries.length >= 3 ? praEntries : unique;
      const bestPicks = pool.slice(0, 5).map(e => ({ playerName: e.playerName, sport: e.sport, stat: e.stat, line: e.line, edge: e.edge, hitRate: e.hitRate, reason: e.reason }));
      const praPool = entries.filter(e => e.stat === 'pra');
      const recommendedPRA = (praPool.length ? praPool : entries).slice(0, 5).map(e => ({ playerName: e.playerName, sport: e.sport, stat: e.stat, line: e.line, edge: e.edge, hitRate: e.hitRate, projected: e.prediction.projected, reason: e.reason }));
      sendCached(res, 200, { date, sport, stat, minHitRate, window, sort, count: entries.length, entries, bestPicks, recommendedPRA }, '/api/board?sport=' + sport + '&date=' + date + '&stat=' + (stat || '') + '&minHitRate=' + minHitRate + '&window=' + window + '&sort=' + sort + '&gameId=' + (gameId || ''));
      return;
    }

    // props for a given date's games (model-generated from matchup history, real odds merged)
    if (path === '/api/props') {
      const sport = (q.sport || 'NBA').toUpperCase();
      const pDate = q.date || new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
      const gameId = q.gameId || null;
      const team = q.team || null;
      const opponent = q.opponent || null;
      const stat = q.stat || null;
      const limit = Number(q.limit || 25);
      const minMinutes = Number(q.minMinutes || (sport==='NBA'?config.minMinutesNba:config.minSnapsNfl));
      const window = Number(q.window || 10);
      const sports = sport === 'ALL' ? ['NBA','NFL'] : [sport];
      const entries = [];
      const seen = new Set();
      const norm = (s) => (s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z ]/g,'').replace(/\b(jr|sr|ii|iii|iv)\b/g,'').replace(/\s+/g,' ').trim();
      const defaultLines = { points: 22, rebounds: 8, assists: 6, pra: 30, passYards: 250, rushYards: 45, recYards: 70, passRushYards: 35, rushRecYards: 60, anytimeTD: 1 };
      for (const sp of sports) {
        const props = await getOddsProps(sp, pDate);
        // Props carry provider-specific gameIds/team names — index them by
        // ET date + sorted team abbreviations + player + market instead.
        const teamsList = await getTeams(sp);
        const fullToAbbr = {}, nickToAbbr = {}, nickSeen = {};
        for (const t of teamsList) {
          const abbr = t.abbr || t.id;
          const nm = norm(t.name);
          if (nm) fullToAbbr[nm] = abbr;
          const nick = nm.split(' ').pop();
          if (nick) { nickSeen[nick] = (nickSeen[nick] || 0) + 1; nickToAbbr[nick] = abbr; }
        }
        const toAbbr = (name) => {
          const n = norm(name);
          if (!n) return null;
          if (fullToAbbr[n]) return fullToAbbr[n];
          const nick = n.split(' ').pop();
          return nickSeen[nick] === 1 ? nickToAbbr[nick] : null;
        };
        const propIndex = new Map();
        for (const p of (props || [])) {
          const ha = toAbbr(p.homeTeam), aa = toAbbr(p.awayTeam);
          if (!ha || !aa) continue;
          if (p.date && p.date !== pDate) continue;
          const matchup = [ha, aa].sort().join('|');
          const k = `${matchup}|${p.date || pDate}|${norm(p.playerName)}|${p.market}`;
          if (!propIndex.has(k)) propIndex.set(k, p);
        }
        let games = (await getSchedule(sp, pDate)).filter(g => !gameId);
        if (gameId) games = (await getSchedule(sp, pDate)).filter(g => g.id === gameId);
        else if (team) games = (await getSchedule(sp, pDate)).filter(g => g.homeTeam === team || g.awayTeam === team);
        for (const g of games) {
          const teamMates = [g.homeTeam, g.awayTeam].filter(Boolean);
          for (const tm of teamMates) {
            const players = (await listPlayers(sp, '')).filter(p => (p.team || '') === tm);
            for (const p of players) {
              const logs = await getGameLogs(sp, p.id);
              const elig = eligibleGames(logs, minMinutes);
              if (!elig.length) continue;
              const opp = g.awayTeam === tm ? g.homeTeam : g.awayTeam;
              const statKey = stat || ((sp === 'NBA') ? 'pra' : ((p.position||'').toUpperCase().includes('QB') ? 'passYards' : (p.position||'').toUpperCase().includes('RB') ? 'rushYards' : 'recYards'));
              const propKey = `${[g.homeTeam, g.awayTeam].filter(Boolean).sort().join('|')}|${pDate}|${norm(p.name)}|${statKey}`;
              const prop = propIndex.get(propKey) || null;
              const realLine = prop && prop.line != null ? prop.line : (defaultLines[statKey] ?? 0.5);
              const realOverOdds = prop ? prop.overOdds : null;
              const hr = hitRate(elig, statKey, realLine, window, 0);
              const pred = predictOver({ games: elig, stat: statKey, line: realLine, minThreshold: 0, opponentRank: null, totalTeams: 30, homeAway: (elig[0]?.homeAway || 'home'), h2hGamesList: opponent ? h2hGames(elig, opponent) : [] });
              const key = sp + '|' + (p.id || p.name) + '|' + statKey + '|' + realLine;
              if (seen.has(key)) continue;
              seen.add(key);
              const imp = realOverOdds != null ? impliedProbability(realOverOdds) : null;
              const edge = imp !== null && pred ? (pred.probability - imp) : null;
              let ev = null, evRoi = null;
              if (imp !== null && pred) {
                const decOdds = realOverOdds > 0 ? (realOverOdds/100 + 1) : (100/Math.abs(realOverOdds) + 1);
                const stake = 100;
                const amountWon = stake * (decOdds - 1);
                const amountLost = stake;
                ev = pred.probability * amountWon - (1 - pred.probability) * amountLost;
                evRoi = ev / stake;
              }
              entries.push({
                sport: sp, date: pDate, gameId: g.id, playerId: p.id, playerName: p.name,
                team: tm, market: statKey, stat: statKey, line: realLine, overOdds: realOverOdds,
                book: prop?.book || null, headshot: p.headshot || null, opponent: opp, homeAway: g.homeTeam === tm ? 'home' : 'away',
                generated: false, hitRate: hr, window: 'L' + window, prediction: pred, edge, impliedProb: imp, ev, evRoi,
                reason: null,
              });
            }
          }
        }
      }
      entries.sort((a,b) => (b.edge ?? -99) - (a.edge ?? -99));
      const out = entries.slice(0, limit);
      sendCached(res, 200, { sport, date: pDate, count: entries.length, entries: out }, '/api/props?sport=' + sport + '&date=' + pDate + '&gameId=' + (gameId || '') + '&team=' + (team || '') + '&stat=' + (stat || ''));
      return;
    }

    const mRoster = path.match(/^\/api\/teams\/(NBA|NFL)\/([^/]+)\/roster$/);
    if (mRoster) {
      const sport = mRoster[1];
      const team = decodeURIComponent(mRoster[2]);
      const stat = q.stat || (sport==='NBA'?'pra':'recYards');
      const minMinutes = Number(q.minMinutes || (sport==='NBA'?config.minMinutesNba:config.minSnapsNfl));
      const a = sport === 'NBA' ? nbaAdapter() : nflAdapter();
      let players = null;
      if (typeof a.getRoster === 'function') { try { players = await a.getRoster(team); console.error('ROSTER DEBUG:', sport, team, 'players:', players?.length); } catch(e) { console.error('ROSTER ERR:', e.message); players = null; } }
      if (!players) players = (await listPlayers(sport, '')).filter(p => p.team === team);
      for (const p of players) {
        db.prepare(`INSERT INTO players(id,sport,name,team,position,active) VALUES(?,?,?,?,?,1) ON CONFLICT(id) DO UPDATE SET name=excluded.name, team=excluded.team, position=excluded.position`).run(p.id, sport, p.name, p.team, p.position);
      }
      let injuries = null;
      try { if (typeof a.getInjuries === 'function') injuries = await a.getInjuries(); } catch {}
      const rows = [];
      for (const p of players) {
        const logs = await getGameLogs(sport, p.id);
        const elig = eligibleGames(logs, minMinutes);
        if (!elig.length) continue;
        const avgMin = elig.reduce((a,g)=>a+minutesOf(g),0)/elig.length;
        const avgSnaps = elig.reduce((a,g)=>a+Number(g.snaps||g.minutes||0),0)/elig.length;
        const avgPts = elig.reduce((a,g)=>a+statValue(g,'points'),0)/elig.length;
        const avgReb = elig.reduce((a,g)=>a+statValue(g,'rebounds'),0)/elig.length;
        const avgAst = elig.reduce((a,g)=>a+statValue(g,'assists'),0)/elig.length;
        const avgPra = elig.reduce((a,g)=>a+statValue(g,'pra'),0)/elig.length;
        const avgPass = elig.reduce((a,g)=>a+statValue(g,'passYards'),0)/elig.length;
        const avgRush = elig.reduce((a,g)=>a+statValue(g,'rushYards'),0)/elig.length;
        const avgRec = elig.reduce((a,g)=>a+statValue(g,'recYards'),0)/elig.length;
        const avgPR = elig.reduce((a,g)=>a+statValue(g,'passRushYards'),0)/elig.length;
        const qbrVals = elig.map(g=>g.qbr).filter(v=>v!=null);
        const avgQbr = qbrVals.length ? qbrVals.reduce((a,b)=>a+b,0)/qbrVals.length : null;
        const avgStat = elig.reduce((a,g)=>a+statValue(g,stat),0)/elig.length;
        const inj = injuries ? (injuries.byId?.[p.id] || injuries.byName?.[p.name?.toLowerCase()]) : null;
        rows.push({
          playerId: p.id, name: p.name, position: p.position, injury: inj,
          games: logs.length, eligibleGames: elig.length,
          avgMinutes: Number(avgMin.toFixed(1)),
          avgSnaps: Number(avgSnaps.toFixed(1)),
          avgPoints: Number(avgPts.toFixed(1)),
          avgRebounds: Number(avgReb.toFixed(1)),
          avgAssists: Number(avgAst.toFixed(1)),
          avgPra: Number(avgPra.toFixed(1)),
          avgPassYards: Number(avgPass.toFixed(1)),
          avgRushYards: Number(avgRush.toFixed(1)),
          avgRecYards: Number(avgRec.toFixed(1)),
          avgPassRushYards: Number(avgPR.toFixed(1)),
          avgQbr: avgQbr !== null ? Number(avgQbr.toFixed(1)) : null,
          avgStat: Number(avgStat.toFixed(1)),
        });
      }
      rows.sort((a,b) => b.avgMinutes - a.avgMinutes);
      const top = rows.slice(0, Number(q.limit || 6));
      send(res, 200, { sport, team, stat, minMinutes, players: rows, top });
      return;
    }

    const mRanks = path.match(/^\/api\/teams\/(NBA|NFL)\/ranks$/);
    if (mRanks) {
      const sport = mRanks[1];
      if (sport === 'NFL') {
        const a = nflAdapter();
        const standings = (typeof a.getTeamStandings === 'function') ? await a.getTeamStandings() : null;
        if (standings && standings.length) {
          const teams = standings.map(t => ({
            team: t.team, wins: t.wins, losses: t.losses, ties: t.ties,
            pointsFor: t.pointsFor, pointsAgainst: t.pointsAgainst,
            offensiveRank: null, defensiveRank: null,
          }));
          // rank by points for (offense) and points against (defense)
          const offSorted = [...teams].sort((a,b) => b.pointsFor - a.pointsFor);
          const defSorted = [...teams].sort((a,b) => a.pointsAgainst - b.pointsAgainst);
          offSorted.forEach((t,i) => { const x = teams.find(y=>y.team===t.team); if(x) x.offensiveRank = i+1; });
          defSorted.forEach((t,i) => { const x = teams.find(y=>y.team===t.team); if(x) x.defensiveRank = i+1; });
          send(res, 200, { sport, basis: 'points', teams });
          return;
        }
      }
      if (sport === 'NBA') {
        const r = await espnNbaAdapter.getTeamRatings();
        console.error('ROUTE ranks r:', JSON.stringify(r.teams[0]));
        const teams = r.teams.map(t => ({
          team: t.team, offensiveRank: t.offRank, defensiveRank: t.defRank,
          offAvg: t.ortg ?? t.ppg, defAvgAllowed: t.drtg ?? t.oppPpg,
          ppg: t.ppg, oppPpg: t.oppPpg, ortg: t.ortg, drtg: t.drtg, games: t.games,
        })).sort((a,b) => a.offensiveRank - b.offensiveRank);
        send(res, 200, { sport, basis: r.basis, teams });
        return;
      }
      const stat = q.stat || (sport==='NBA'?'points':'passRushYards');
      const minMinutes = Number(q.minMinutes || (sport==='NBA'?config.minMinutesNba:config.minSnapsNfl));
      const players = await listPlayers(sport, '');
      const offSum = {}, offN = {}, defSum = {}, defN = {};
      for (const p of players) {
        const logs = await getGameLogs(sport, p.id);
        for (const g of logs) {
          const elig = (g.minutes ?? g.snaps ?? 0) >= minMinutes && !((g.minutes??g.snaps??0)===0);
          if (!elig) continue;
          const v = statValue(g, stat);
          offSum[p.team] = (offSum[p.team]||0)+v;
          offN[p.team] = (offN[p.team]||0)+1;
          const opp = g.opponent;
          if (opp) {
            defSum[opp] = (defSum[opp]||0)+v;
            defN[opp] = (defN[opp]||0)+1;
          }
        }
      }
      const offEntries = Object.keys(offSum).map(t => ({team:t, avg: offN[t]? offSum[t]/offN[t]:0}));
      const defEntries = Object.keys(defSum).map(t => ({team:t, avg: defN[t]? defSum[t]/defN[t]:0}));
      offEntries.sort((a,b)=>b.avg-a.avg);
      defEntries.sort((a,b)=>a.avg-b.avg);
      const offRank = {}; offEntries.forEach((e,i)=>{offRank[e.team]=i+1;});
      const defRank = {}; defEntries.forEach((e,i)=>{defRank[e.team]=i+1;});
      const allTeams = [...new Set([...Object.keys(offSum),...Object.keys(defSum)])];
      const result = allTeams.map(t => ({
        team: t,
        offensiveRank: offRank[t] || null,
        defensiveRank: defRank[t] || null,
        offAvg: offSum[t] && offN[t] ? Number((offSum[t]/offN[t]).toFixed(1)) : null,
        defAvgAllowed: defSum[t] && defN[t] ? Number((defSum[t]/defN[t]).toFixed(1)) : null,
      })).sort((a,b)=> (a.offensiveRank||99)-(b.offensiveRank||99));
      send(res, 200, { sport, stat, minMinutes, teams: result });
      return;
    }

    // Defensive ranks broken down by the position of the player being defended.
    if (path === '/api/position-ranks') {
      const sport = (q.sport || 'NBA').toUpperCase();
      const stat = q.stat || (sport==='NBA'?'points':'passRushYards');
      const minMinutes = Number(q.minMinutes || (sport==='NBA'?config.minMinutesNba:config.minSnapsNfl));
      const players = await listPlayers(sport, '');
      const agg = {}; // pos -> defTeam -> {sum, n}
      for (const p of players) {
        const pos = positionBucket(p.position, sport);
        if (!pos) continue;
        const logs = await getGameLogs(sport, p.id);
        for (const g of logs) {
          const mins = g.minutes ?? g.snaps ?? 0;
          if (!mins || mins < minMinutes || !g.opponent) continue;
          const t = ((agg[pos] ??= {})[g.opponent] ??= { sum: 0, n: 0 });
          t.sum += statValue(g, stat);
          t.n += 1;
        }
      }
      const positions = {};
      for (const [pos, teams] of Object.entries(agg)) {
        const arr = Object.entries(teams).map(([team, t]) => ({
          team, avgAllowed: Number((t.sum / t.n).toFixed(1)), games: t.n,
        }));
        arr.sort((a, b) => a.avgAllowed - b.avgAllowed);
        arr.forEach((t, i) => { t.rank = i + 1; });
        positions[pos] = arr;
      }
      send(res, 200, { sport, stat, minMinutes, positions });
      return;
    }

    const mNext = path.match(/^\/api\/teams\/(NBA|NFL)\/([^/]+)\/next$/);
    if (mNext) {
      const sport = mNext[1];
      const team = decodeURIComponent(mNext[2]);
      const todayET = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
      const startDate = q.date || todayET();
      let game = null, gameDate = startDate;
      for (let i = 0; i < 8; i++) {
        const d = new Date(startDate + 'T12:00:00Z');
        d.setUTCDate(d.getUTCDate() + i);
        const dt = d.toISOString().slice(0,10);
        const games = await getSchedule(sport, dt);
        const g = (games||[]).find(x => x.homeTeam === team || x.awayTeam === team);
        if (g) { game = g; gameDate = dt; break; }
      }
      if (!game) { send(res, 200, { sport, team, date: startDate, game: null }); return; }
      const opponent = game.homeTeam === team ? game.awayTeam : game.homeTeam;
      const homeAway = game.homeTeam === team ? 'home' : 'away';
      send(res, 200, { sport, team, date: gameDate, game, opponent, homeAway });
      return;
    }

    if (path === '/api/recommended-pra') {
      const sport = (q.sport || 'NBA').toUpperCase();
      const period = q.period || 'week';
      const minMinutes = Number(q.minMinutes || (sport==='NBA'?config.minMinutesNba:config.minSnapsNfl));
      const players = (await listPlayers(sport, '')).slice(0, 20);
      let rows = [];
      for (const p of players) {
        const logs = await getGameLogs(sport, p.id);
        const hasReal = logs.some(g => String(g.gameId||'').startsWith('espn-'));
        if (!hasReal) continue;
        const elig = eligibleGames(logs, minMinutes);
        if (elig.length < 5) continue;
        const avgPra = elig.reduce((a,g)=>a+statValue(g,'pra'),0)/elig.length;
        const avgMin = elig.reduce((a,g)=>a+minutesOf(g),0)/elig.length;
        const line = Math.max(5, Math.round(avgPra - 2));
        const hr = hitRate(logs, 'pra', line, 5, minMinutes);
        // opponent
        let opp = null, homeAway = null;
        try {
          const sched = await getSchedule(sport, new Date().toISOString().slice(0,10));
          const g = (sched||[]).find(x => x.homeTeam === p.team || x.awayTeam === p.team);
          if (g) { opp = g.homeTeam === p.team ? g.awayTeam : g.homeTeam; homeAway = g.homeTeam === p.team ? 'home' : 'away'; }
        } catch {}
        rows.push({ playerId: p.id, playerName: p.name, team: p.team, period, avgPra: Number(avgPra.toFixed(1)), avgMinutes: Number(avgMin.toFixed(1)), line, hitRate: hr, opponent: opp, homeAway });
      }
      rows.sort((a,b) => b.avgPra - a.avgPra);
      // injury filter
      let injuries = null;
      try { const a = nbaAdapter(); if (typeof a.getInjuries === 'function') injuries = await a.getInjuries(); } catch {}
      if (injuries && injuries.count > 0) {
        rows = rows.filter(r => {
          const inf = injuries.byId?.[r.playerId] || injuries.byName?.[r.playerName?.toLowerCase()];
          return !(inf && /out|ir|doubtful/i.test(inf.status));
        });
      }
      const top = rows.slice(0, 10).map(r => ({
        ...r,
        reason: `${r.playerName} averages ${r.avgPra} PRA in ${r.avgMinutes} MPG; over ${r.line}+ hit ${(r.hitRate.pct*100).toFixed(0)}% L5.${r.opponent ? ' vs ' + r.opponent + (r.homeAway === 'home' ? ' (home)' : ' (away)') + '.' : ''}`,
        injury: injuries ? (injuries.byId?.[r.playerId] || injuries.byName?.[r.playerName?.toLowerCase()]) : null,
      }));
      sendCached(res, 200, { sport, period, minMinutes, recommended: top }, '/api/recommended-pra?sport=' + sport + '&period=' + period + '&minMinutes=' + minMinutes);
      return;
    }

    if (path === '/api/recommended-nfl') {
      const sport = 'NFL';
      const minMinutes = Number(q.minMinutes || config.minSnapsNfl);
      // Only process players on teams with upcoming games (next 7 days)
      const dates = Array.from({length:7}, (_,i) => { const d = new Date(); d.setDate(d.getDate()+i); return d.toISOString().slice(0,10); });
      const allGames = [];
      for (const dt of dates) { const sched = await getSchedule(sport, dt); if (sched) allGames.push(...sched); }
      const teamsPlaying = new Set(allGames.flatMap(g => [g.homeTeam, g.awayTeam]));
      let players = (await listPlayers(sport, '')).slice(0, 40);
      if (teamsPlaying.size > 0) players = players.filter(p => teamsPlaying.has(p.team));
      if (players.length < 20) players = (await listPlayers(sport, '')).slice(0, 100);
      const injuredSet = new Set(['jalen hurts']); // manual exclusions
      console.error('teamsPlaying has KC:', teamsPlaying.has('KC'), 'size:', teamsPlaying.size);
      // injury filter
      let injuries = null;
      try { const a = nflAdapter(); if (typeof a.getInjuries === 'function') injuries = await a.getInjuries(); } catch {}
      const markets = ['passYards','rushYards','recYards','passRushYards','rushRecYards','anytimeTD'];
      const rows = [];
      for (const p of players) {
        if (p.name.includes('Mahomes')) console.error('MAHOMES in loop, team:', p.team);
        if (p.name.includes('Mahomes')) { const _logs = await getGameLogs(sport, p.id); const _elig = eligibleGames(_logs, minMinutes); console.error('MAHOMES elig:', _elig.length, 'passYards avg:', _elig.reduce((a,g)=>a+g.passYards,0)/_elig.length); }
        if (injuredSet.has((p.name||'').toLowerCase())) continue;
        if (injuries) { const inf = injuries.byId?.[p.id] || injuries.byName?.[p.name?.toLowerCase()]; if (inf && /out|ir|doubtful/i.test(inf.status)) continue; }
        const logs = await getGameLogs(sport, p.id);
        const hasReal = logs.some(g => String(g.gameId||'').startsWith('espn-'));
        if (!hasReal) continue;
        const elig = eligibleGames(logs, minMinutes);
        if (elig.length < 5) continue;
        const avgSnaps = elig.reduce((a,g)=>a+(g.snaps||g.minutes||0),0)/elig.length;
        if (avgSnaps < 40) continue;
        for (const stat of markets) {
          let vals;
          if (stat === 'anytimeTD') vals = elig.map(g => (g.passTD||0)+(g.rushTD||0)+(g.recTD||0) >= 1 ? 1 : 0);
          else vals = elig.map(g => statValue(g, stat));
          const avg = vals.reduce((a,b)=>a+b,0)/vals.length;
          if (stat === 'anytimeTD') { if (avg < 0.3) continue; }
          else if (stat === 'passYards' || stat === 'passRushYards') { if (avg < 150) continue; }
          else if (stat === 'rushRecYards') { if (avg < 50) continue; }
          else { if (avg < 40) continue; }
          const line = stat === 'anytimeTD' ? 0.5 : Math.max(5, Math.round(avg - 5));
          let hr;
          if (stat === 'anytimeTD') { const tdGames = elig.filter(g => (g.passTD||0)+(g.rushTD||0)+(g.recTD||0) >= 1).length; hr = { hits: tdGames, games: elig.length, pct: tdGames/elig.length }; }
          else hr = hitRate(logs, stat, line, 5, minMinutes);
          if (hr.pct < 0.4) continue;
          // opponent
          let opp = null, homeAway = null;
          try {
            const g = allGames.find(x => x.homeTeam === p.team || x.awayTeam === p.team);
            if (g) { opp = g.homeTeam === p.team ? g.awayTeam : g.homeTeam; homeAway = g.homeTeam === p.team ? 'home' : 'away'; }
          } catch {}
          const avgSnaps = elig.reduce((a,g)=>a+(g.snaps||g.minutes||0),0)/elig.length;
          rows.push({ playerId: p.id, playerName: p.name, team: p.team, position: p.position, stat, avg: Number(avg.toFixed(1)), avgSnaps: Number(avgSnaps.toFixed(1)), line, hitRate: hr, opponent: opp, homeAway });
        }
      }
      // keep only the best player per team per stat (starters)
      const bestByTeamStat = {};
      for (const r of rows) { const k = r.team + '|' + r.stat; if (!bestByTeamStat[k] || r.avg > bestByTeamStat[k].avg) bestByTeamStat[k] = r; }
      const deduped = Object.values(bestByTeamStat);
      deduped.sort((a,b) => b.avg - a.avg);
      const top = deduped.slice(0, 20).map(r => ({
        ...r,
        reason: `${r.playerName} (${r.position}) averages ${r.avg} ${r.stat} in ${r.homeAway==='home'?'home':'away'} vs ${r.opponent||'TBD'}.`,
      }));
      sendCached(res, 200, { sport, minMinutes, recommended: top }, '/api/recommended-nfl?minMinutes=' + minMinutes);
      return;
    }

    if (path === '/api/trending') {
      const sport = (q.sport || 'NBA').toUpperCase();
      const stat = q.stat || (sport==='NBA'?'points':'passYards');
      const minMinutes = Number(q.minMinutes || (sport==='NBA'?config.minMinutesNba:config.minSnapsNfl));
      const players = await listPlayers(sport, '');
      // injury filter
      let injuries = null;
      try { const a = sport==='NBA'?nbaAdapter():nflAdapter(); if (typeof a.getInjuries === 'function') injuries = await a.getInjuries(); } catch {}
      const rows = [];
      for (const p of players.slice(0, 60)) {
        if (injuries) { const inf = injuries.byId?.[p.id] || injuries.byName?.[p.name?.toLowerCase()]; if (inf && /out|ir|doubtful/i.test(inf.status)) continue; }
        const logs = await getGameLogs(sport, p.id);
        const elig = eligibleGames(logs, minMinutes);
        if (elig.length < 6) continue;
        const l5 = elig.slice(0,5);
        const l15 = elig.slice(0,15);
        const avg5 = l5.reduce((a,g)=>a+statValue(g,stat),0)/l5.length;
        const avg15 = l15.reduce((a,g)=>a+statValue(g,stat),0)/l15.length;
        const delta = avg5 - avg15;
        rows.push({ playerId: p.id, playerName: p.name, team: p.team, stat, avg5: Number(avg5.toFixed(1)), avg15: Number(avg15.toFixed(1)), delta: Number(delta.toFixed(1)) });
      }
      const hot = rows.filter(r => r.delta > 0).sort((a,b) => b.delta - a.delta).slice(0,5);
      const cool = rows.filter(r => r.delta < 0).sort((a,b) => a.delta - b.delta).slice(0,5);
      // if no hot/cool (all deltas 0), just take top/bottom by avg5
      if (hot.length === 0) { rows.sort((a,b) => b.avg5 - a.avg5); hot.push(...rows.slice(0,5)); }
      if (cool.length === 0) { rows.sort((a,b) => a.avg5 - b.avg5); cool.push(...rows.slice(0,5)); }
      sendCached(res, 200, { sport, stat, hot, cool }, '/api/trending?sport=' + sport + '&stat=' + stat + '&minMinutes=' + minMinutes);
      return;
    }

    if (path === '/api/parlay') {
      const sport = (q.sport || 'NBA').toUpperCase();
      const date = new Date().toISOString().slice(0,10);
      const n = Number(q.n || 6);
      const props = await getOddsProps(sport, date);
      const players = await listPlayers(sport, '');
      const norm = s => (s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z ]/g,'').replace(/\b(jr|sr|ii|iii|iv)\b/g,'').replace(/\s+/g,' ').trim();
      const idByName = Object.fromEntries(players.map(p => [norm(p.name), p.id]));
      const logsByPlayer = {};
      for (const p of players) { logsByPlayer[p.id] = await getGameLogs(sport, p.id); }
      let allLogs = [];
      for (const p of players) allLogs = allLogs.concat(logsByPlayer[p.id] || []);
      const { total } = computeDefenseRanks(allLogs, 'points');
      const entries = [];
      for (const prop of (props||[])) {
        const pid = logsByPlayer[prop.playerId] ? prop.playerId : idByName[norm(prop.playerName)];
        const logs = logsByPlayer[pid] || [];
        if (!logs || !logs.length) continue;
        const minMinutes = sport==='NBA'?config.minMinutesNba:config.minSnapsNfl;
        const marketToStat = { points:'points', rebounds:'rebounds', assists:'assists', pra:'pra', passYards:'passYards', rushYards:'rushYards', recYards:'recYards', passRushYards:'passRushYards' };
        const statKey = marketToStat[prop.market] || prop.market;
        const hr = hitRate(logs, statKey, prop.line, 10, minMinutes);
        const pred = predictOver({ games: logs, stat: statKey, line: prop.line, minThreshold: minMinutes, opponentRank: Math.round(total/2), totalTeams: total, homeAway: 'home', h2hGamesList: [] });
        const imp = impliedProbability(prop.overOdds);
        const edge = imp !== null ? pred.probability - imp : 0;
        entries.push({ ...prop, playerId: pid, playerName: prop.playerName, stat: statKey, hitRate: hr, prediction: pred, edge, impliedProb: imp });
      }
      entries.sort((a,b) => (b.edge||0) - (a.edge||0));
      const legs = entries.slice(0, n);
      const combinedProb = legs.reduce((a,e) => a * (e.prediction?.probability || 0.5), 1);
      const combinedOdds = legs.reduce((a,e) => a * (e.overOdds > 0 ? (e.overOdds/100+1) : (100/Math.abs(e.overOdds)+1)), 1);
      sendCached(res, 200, { sport, date, n, legs, combinedProb: Number(combinedProb.toFixed(4)), combinedDecimalOdds: Number(combinedOdds.toFixed(2)), disclaimer: 'Estimated, not guaranteed' }, '/api/parlay?sport=' + sport + '&n=' + n);
      return;
    }

    // Kashi notes proxy
    if (path === '/api/notes' && req.method === 'GET') {
      const key = process.env.KASHI_API_KEY || config.kashiApiKey;
      try {
        const r = await fetch('https://www.kashi.io/api/notes.php', { headers: { 'X-API-Key': key }, signal: AbortSignal.timeout(12000) });
        const data = await r.json();
        send(res, r.status, data);
      } catch (e) { send(res, 500, { error: String(e) }); }
      return;
    }
    if (path === '/api/notes' && req.method === 'POST') {
      const body = await parseBody(req);
      const key = process.env.KASHI_API_KEY || config.kashiApiKey;
      try {
        const r = await fetch('https://www.kashi.io/api/notes.php', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-API-Key': key }, body: JSON.stringify(body), signal: AbortSignal.timeout(12000) });
        const data = await r.json();
        send(res, r.status, data);
      } catch (e) { send(res, 500, { error: String(e) }); }
      return;
    }

    // Kalshi prediction markets (public, no auth)
    if (path === '/api/kalshi') {
      const sport = (q.sport || 'ALL').toUpperCase();
      const series = sport === 'NFL' ? ['KXNFLGAME'] : sport === 'NBA' ? ['KXNBAGAME'] : ['KXNBAGAME','KXNFLGAME'];
      const out = [];
      for (const st of series) {
        try {
          const r = await fetch(`https://api.elections.kalshi.com/trade-api/v2/markets?series_ticker=${st}&status=open&limit=60`, { signal: AbortSignal.timeout(12000) });
          const d = await r.json();
          for (const m of (d.markets || [])) {
            out.push({
              sport: st.includes('NFL') ? 'NFL' : 'NBA',
              ticker: m.ticker,
              title: m.title,
              yesBid: m.yes_bid_dollars,
              yesAsk: m.yes_ask_dollars,
              lastPrice: m.last_price_dollars,
              closeTime: m.close_time,
              volume: m.volume,
            });
          }
        } catch (e) { console.error('kalshi err', e.message); }
      }
      sendCached(res, 200, { sport, count: out.length, markets: out }, '/api/kalshi?sport=' + sport);
      return;
    }

    // teams
    if (path === '/api/teams') {
      const sport = (q.sport || 'NBA').toUpperCase();
      const teams = await getTeams(sport);
      sendCached(res, 200, { sport, teams }, '/api/teams?sport=' + sport);
      return;
    }

    send(res, 404, { error: 'not found' });
  } catch (e) {
    console.error('ROUTE ERROR:', e);
    send(res, 500, { error: String(e && e.message || e) });
  }
};

// Export handler for Vercel serverless / local server
export default async function handler(req, res) {
  // Reuse the existing request handler logic by calling the internal server callback
  // For local dev, we still call listen below
  return appHandler(req, res);
}

// Local dev server
if (process.env.VERCEL !== '1') {
  const server = http.createServer(appHandler);
  server.listen(config.port, () => {
    console.log(`LineLab server listening on http://localhost:${config.port}`);
    if (process.env.VERCEL !== '1') espnNbaAdapter.warm().then(st => console.log('ESPN ready', st)).catch(e => console.error('ESPN WARM FAILED:', e.message));
  });
}

// scheduler: refresh cache periodically
setInterval(async () => {
  try {
    // touch players to refresh logs
    for (const sport of ['NBA','NFL']) {
      const players = await listPlayers(sport, '');
      for (const p of players.slice(0,3)) await getGameLogs(sport, p.id);
    }
    console.log('scheduled refresh done', new Date().toISOString());
  } catch (e) { console.error('refresh err', e); }
}, config.refreshMinutes * 60 * 1000);
