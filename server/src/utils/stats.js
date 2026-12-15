export const STAT_FIELDS = {
  NBA: { points:'points', rebounds:'rebounds', assists:'assists', pra:'pra' },
  NFL: { passYards:'passYards', rushYards:'rushYards', recYards:'recYards', passRushYards:'passRushYards', rushRecYards:'rushRecYards', anytimeTD:'anytimeTD' },
};

export function statValue(game, stat) {
  const direct = {
    points:'points', rebounds:'rebounds', assists:'assists', pra:'pra',
    passYards:'passYards', rushYards:'rushYards', recYards:'recYards', passRushYards:'passRushYards', rushRecYards:'rushRecYards', anytimeTD:'anytimeTD',
  };
  const key = direct[stat] || stat;
  if (stat === 'anytimeTD') return (game?.passTD||0)+(game?.rushTD||0)+(game?.recTD||0) >= 1 ? 1 : 0;
  if (stat === 'passRushYards') {
    const v = game?.passRushYards;
    return v != null ? Number(v) : (Number(game?.passYards)||0)+(Number(game?.rushYards)||0);
  }
  if (stat === 'rushRecYards') {
    const v = game?.rushRecYards;
    return v != null ? Number(v) : (Number(game?.rushYards)||0)+(Number(game?.recYards)||0);
  }
  if (game && game[key] !== undefined && game[key] !== null) return Number(game[key]);
  const snake = String(stat).replace(/([A-Z])/g, '_$1').toLowerCase();
  if (game && game[snake] !== undefined && game[snake] !== null) return Number(game[snake]);
  return 0;
}

export function minutesOf(game) {
  return Number(game?.minutes ?? game?.snaps ?? 0);
}

export function isDnp(game) {
  return minutesOf(game) === 0;
}

export function eligibleGames(games, minThreshold) {
  const thr = Number(minThreshold || 0);
  return (games || []).filter(g => !isDnp(g) && minutesOf(g) >= thr);
}

export function windowAvg(games, stat, n) {
  const slice = (games || []).slice(0, n);
  if (!slice.length) return null;
  const vals = slice.map(g => statValue(g, stat));
  return vals.reduce((a,b)=>a+b,0) / vals.length;
}

export function hitRate(games, stat, line, windowSize, minThreshold) {
  const elig = eligibleGames(games, minThreshold);
  const slice = elig.slice(0, windowSize);
  const hitCount = slice.filter(g => statValue(g, stat) >= line).length;
  return { hits: hitCount, games: slice.length, pct: slice.length ? hitCount / slice.length : 0 };
}

export function stdDev(games, stat) {
  const vals = (games || []).map(g => statValue(g, stat));
  if (vals.length < 2) return 0;
  const mean = vals.reduce((a,b)=>a+b,0)/vals.length;
  const variance = vals.reduce((a,b)=>a+(b-mean)**2,0)/(vals.length-1);
  return Math.sqrt(variance);
}

// Defense rankings: given all game logs (array) for a sport, compute per-team average stat allowed.
// gamesAll: [{opponent, ...stat fields}]
export function computeDefenseRanks(gamesAll, stat) {
  const byTeam = {};
  for (const g of gamesAll || []) {
    const opp = g.opponent;
    if (!opp) continue;
    if (!byTeam[opp]) byTeam[opp] = [];
    byTeam[opp].push(statValue(g, stat));
  }
  const entries = Object.entries(byTeam).map(([team, vals]) => ({
    team,
    avg: vals.reduce((a,b)=>a+b,0)/vals.length,
    n: vals.length,
  }));
  entries.sort((a,b) => a.avg - b.avg); // lower avg allowed = better defense
  const ranks = {};
  entries.forEach((e, i) => { ranks[e.team] = i + 1; });
  return { ranks, entries, total: entries.length };
}

export function defenseBucket(rank, total) {
  if (rank == null) return 'middle';
  const edge = total >= 20 ? 10 : Math.max(1, Math.floor(total / 3));
  if (rank <= edge) return 'top10';
  if (rank > total - edge) return 'bottom10';
  return 'middle';
}


export function h2hGames(games, opponent) {
  if (!opponent) return [];
  return (games || []).filter(g => g.opponent === opponent);
}

// Normalize roster position strings into buckets for position-based defensive rankings.
export function positionBucket(pos, sport) {
  const p = String(pos || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (!p) return null;
  if (sport === 'NFL') {
    if (p.includes('QB')) return 'QB';
    if (p.includes('RB') || p === 'FB') return 'RB';
    if (p.includes('WR')) return 'WR';
    if (p.includes('TE')) return 'TE';
    return null;
  }
  if (p.includes('PG')) return 'PG';
  if (p.includes('SG')) return 'SG';
  if (p.includes('SF')) return 'SF';
  if (p.includes('PF')) return 'PF';
  if (p === 'C' || p.includes('FC') || p.includes('CF')) return 'C';
  if (p === 'G') return 'G';
  if (p === 'F') return 'F';
  return null;
}
