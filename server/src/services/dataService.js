import { db, nowIso } from '../db.js';
import { nbaAdapter, nflAdapter, oddsAdapter } from '../adapters/index.js';

const sportAdapter = (sport) => sport === 'NBA' ? nbaAdapter() : nflAdapter();

// simple in-memory cache (serverless lambdas are cold on every invocation, so
// cache upstream data in memory to avoid re-fetching everything from ESPN each call)
const memCache = new Map();
async function memGet(key, ttlMs, producer) {
  const hit = memCache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.val;
  const val = await producer();
  memCache.set(key, { at: Date.now(), val });
  if (memCache.size > 300) {
    const now = Date.now();
    for (const [k, v] of memCache) if (now - v.at > 120000) memCache.delete(k);
  }
  return val;
}

export async function listPlayers(sport, q='') {
  const cacheKey = 'pl:' + sport + ':' + (q || '');
  return memGet(cacheKey, 1000*60*30, async () => {
    const a = sportAdapter(sport);
    let players = null;
    try { players = await a.listPlayers(q); } catch { players = null; }
    if (!players || players.length === 0) { const m = sport==='NBA' ? (await import('../adapters/nba/mockNbaAdapter.js')).nbaMockAdapter : (await import('../adapters/nfl/mockNflAdapter.js')).nflMockAdapter; players = await m.listPlayers(q); }
    if (!players) return [];
    // remove stale players for this sport when doing a full (unfiltered) fetch
    if (!q) {
      const ids = new Set(players.map(p=>p.id));
      const existing = db.prepare('SELECT id FROM players WHERE sport=?').all(sport);
      for (const r of existing) {
        if (!ids.has(r.id)) {
          db.prepare('DELETE FROM player_game_stats WHERE player_id=?').run(r.id);
          db.prepare('DELETE FROM players WHERE id=?').run(r.id);
        }
      }
    }
    for (const p of players) {
      db.prepare(`INSERT INTO players(id,sport,name,team,position,headshot,active) VALUES(?,?,?,?,?,?,1)
        ON CONFLICT(id) DO UPDATE SET name=excluded.name, team=excluded.team, position=excluded.position, headshot=excluded.headshot`)
        .run(p.id, sport, p.name, p.team, p.position, p.headshot || null);
    }
    if (q) {
      return players.filter(p => p.name.toLowerCase().includes(q.toLowerCase()) || (p.team||'').toLowerCase().includes(q.toLowerCase()));
    }
    return players;
  });
}

export async function getPlayer(sport, id) {
  const a = sportAdapter(sport);
  let p = null;
  try { p = await a.getPlayer(id); } catch { p = null; }
  if (!p) { const m = sport==='NBA' ? (await import('../adapters/nba/mockNbaAdapter.js')).nbaMockAdapter : (await import('../adapters/nfl/mockNflAdapter.js')).nflMockAdapter; p = await m.getPlayer(id); }
  if (p) {
    db.prepare(`INSERT INTO players(id,sport,name,team,position,headshot,active) VALUES(?,?,?,?,?,?,1)
      ON CONFLICT(id) DO UPDATE SET name=excluded.name, team=excluded.team, position=excluded.position, headshot=excluded.headshot`)
      .run(p.id, sport, p.name, p.team, p.position, p.headshot || null);
  }
  const row = db.prepare('SELECT * FROM players WHERE id=?').get(id);
  return row ? {id:row.id, sport:row.sport, name:row.name, team:row.team, position:row.position, headshot:row.headshot} : p;
}

export async function getGameLogs(sport, playerId) {
  const a = sportAdapter(sport);
  return memGet('lg:' + playerId, 1000*60*30, async () => {
    // cache check: if enough rows exist and recent, use db; else fetch
    const count = db.prepare('SELECT COUNT(*) c FROM player_game_stats WHERE player_id=?').get(playerId).c;
    const meta = db.prepare("SELECT updated_at FROM cache_meta WHERE key=?").get(`logs:${playerId}`);
    const stale = !meta || (Date.now() - new Date(meta.updated_at).getTime()) > 1000*60*60*6; // 6h
    if (count === 0 || stale) {
      const logs = await (async () => { try { const r = await a.getGameLogs(playerId); if (r && r.length) return r; } catch {} const m = sport==='NBA' ? (await import('../adapters/nba/mockNbaAdapter.js')).nbaMockAdapter : (await import('../adapters/nfl/mockNflAdapter.js')).nflMockAdapter; return await m.getGameLogs(playerId); })();
      if (logs) {
        db.prepare('INSERT OR IGNORE INTO players(id,sport,name,active) VALUES(?,?,?,1)').run(playerId, sport, playerId);
        if (logs.length) db.prepare('DELETE FROM player_game_stats WHERE player_id=?').run(playerId);
        for (const g of logs) {
          const existing = db.prepare('SELECT id FROM player_game_stats WHERE player_id=? AND game_id=?').get(playerId, g.gameId);
          const vals = {
            player_id: playerId, game_id: g.gameId, sport, date: g.date, opponent: g.opponent, home_away: g.homeAway, minutes: g.minutes ?? g.snaps ?? null, snaps: g.snaps ?? null,
            points: g.points ?? null, rebounds: g.rebounds ?? null, assists: g.assists ?? null, pra: g.pra ?? null,
            pass_yards: g.passYards ?? null, rush_yards: g.rushYards ?? null, rec_yards: g.recYards ?? null, pass_rush_yards: g.passRushYards ?? null,
            rush_rec_yards: g.rushRecYards ?? null, pass_td: g.passTD ?? null, rush_td: g.rushTD ?? null, rec_td: g.recTD ?? null,
          };
          if (existing) {
            db.prepare(`UPDATE player_game_stats SET date=@date, opponent=@opponent, home_away=@home_away, minutes=@minutes, snaps=@snaps,
              points=@points, rebounds=@rebounds, assists=@assists, pra=@pra, pass_yards=@pass_yards, rush_yards=@rush_yards,
              rec_yards=@rec_yards, pass_rush_yards=@pass_rush_yards, rush_rec_yards=@rush_rec_yards,
              pass_td=@pass_td, rush_td=@rush_td, rec_td=@rec_td WHERE id=@id`)
              .run({...vals, id: existing.id});
          } else {
            db.prepare(`INSERT INTO player_game_stats(player_id,game_id,sport,date,opponent,home_away,minutes,snaps,points,rebounds,assists,pra,pass_yards,rush_yards,rec_yards,pass_rush_yards,rush_rec_yards,pass_td,rush_td,rec_td)
              VALUES(@player_id,@game_id,@sport,@date,@opponent,@home_away,@minutes,@snaps,@points,@rebounds,@assists,@pra,@pass_yards,@rush_yards,@rec_yards,@pass_rush_yards,@rush_rec_yards,@pass_td,@rush_td,@rec_td)`)
              .run(vals);
          }
        }
        db.prepare('INSERT INTO cache_meta(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at')
          .run(`logs:${playerId}`, JSON.stringify({count:logs.length}), nowIso());
      }
    }
    const rows = db.prepare('SELECT * FROM player_game_stats WHERE player_id=? ORDER BY date DESC').all(playerId);
    return rows.map(r => ({
      gameId: r.game_id, date: r.date, opponent: r.opponent, homeAway: r.home_away,
      minutes: r.minutes, snaps: r.snaps, dnp: (r.minutes===0 && r.points===0 && r.pass_yards===0 && r.rec_yards===0 && r.rush_yards===0 && r.pass_rush_yards===0) ? (r.minutes===0) : false,
      points: r.points, rebounds: r.rebounds, assists: r.assists, pra: r.pra,
      passYards: r.pass_yards, rushYards: r.rush_yards, recYards: r.rec_yards, passRushYards: r.pass_rush_yards,
      rushRecYards: r.rush_rec_yards, passTD: r.pass_td, rushTD: r.rush_td, recTD: r.rec_td,
    }));
  });
}

export async function getSchedule(sport, date) {
  const a = sportAdapter(sport);
  return memGet('sch:' + sport + ':' + date, 1000*60*30, async () => {
    let games = null;
    try { games = await a.getSchedule(date); } catch { games = null; }
    if (games && games.length) {
      for (const g of games) {
        db.prepare(`INSERT INTO games(id,sport,date,home_team,away_team,status) VALUES(?,?,?,?,?,?)
          ON CONFLICT(id) DO UPDATE SET status=excluded.status`)
          .run(g.id, sport, g.date, g.homeTeam, g.awayTeam, g.status);
      }
    }
    return games || [];
  });
}

export async function getTeams(sport) {
  const a = sportAdapter(sport);
  let t = null;
  try { t = await a.getTeams(); } catch { t = null; }
  if (!t || t.length === 0) { const m = sport==='NBA' ? (await import('../adapters/nba/mockNbaAdapter.js')).nbaMockAdapter : (await import('../adapters/nfl/mockNflAdapter.js')).nflMockAdapter; t = await m.getTeams(); }
  if (t) {
    for (const x of t) {
      db.prepare(`INSERT INTO teams(id,sport,name,abbr) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name`)
        .run(x.id, sport, x.name, x.abbr);
    }
  }
  return t || [];
}

export async function getOddsProps(sport, date) {
  const props = await oddsAdapter(sport, date);
  if (props) {
    for (const p of props) {
      db.prepare(`INSERT INTO odds_lines(sport,game_id,player_id,market,line,over_odds,under_odds,book,fetched_at)
        VALUES(?,?,?,?,?,?,?,?,?)`)
        .run(p.sport, p.gameId, p.playerId, p.market, p.line, p.overOdds, p.underOdds, p.book, nowIso());
    }
  }
  return props || [];
}

export function getDefenseStrength(sport) {
  const a = sportAdapter(sport);
  return a.getDefenseStrength ? a.getDefenseStrength() : {};
}
