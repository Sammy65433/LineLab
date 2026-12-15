import { statValue, eligibleGames, windowAvg, stdDev } from './stats.js';

function erf(x) {
  // Abramowitz and Stegun approximation
  const sign = x >= 0 ? 1 : -1;
  const a1=0.254829592, a2=-0.284496736, a3=1.421413741, a4=-1.453152027, a5=1.061405429;
  const p=0.3275911;
  const t = 1/(1+p*Math.abs(x));
  const y = 1 - (((((a5*t + a4)*t + a3)*t + a2)*t + a1)*t)*Math.exp(-x*x);
  return sign*y;
}

export function normalCdf(x, mean, sd) {
  if (sd <= 0) return x < mean ? 0 : 1;
  return 0.5 * (1 + erf((x - mean) / (sd * Math.sqrt(2))));
}

export function overProbability(projected, line, sd) {
  const pOver = 1 - normalCdf(line, projected, sd);
  return Math.max(0.01, Math.min(0.99, pOver));
}

export function impliedProbability(odds) {
  // American odds
  const o = Number(odds);
  if (!isFinite(o)) return null;
  if (o > 0) return 100 / (o + 100);
  return (-o) / (-o + 100);
}

export function predictOver({
  games,
  stat,
  line,
  minThreshold,
  opponentRank,
  totalTeams,
  oppPosRank,
  oppPosTotal,
  homeAway,
  h2hGamesList,
  marketProb,
  restFactor = 1,
  paceFactor = 1,
  usageBoost = 1,
  lineMoveFactor = 1,
  extras = null,
}) {
  const elig = eligibleGames(games, minThreshold);
  const l5 = elig.slice(0, 5);
  const l10 = elig.slice(0, 10);
  const l15 = elig.slice(0, 15);
  const avg5 = windowAvg(l5, stat, l5.length) ?? 0;
  const avg10 = windowAvg(l10, stat, l10.length) ?? 0;
  const avg15 = windowAvg(l15, stat, l15.length) ?? 0;
  const seasonAvg = elig.length ? elig.map(g=>statValue(g,stat)).reduce((a,b)=>a+b,0)/elig.length : 0;

  // weighted recent form L5 > L10 > L15
  let wRecent = 0.5*avg5 + 0.3*avg10 + 0.2*avg15;
  if (!l5.length) wRecent = avg10 || avg15 || seasonAvg;

  // h2h — reliability grows with sample size (needs ~3+ games to matter,
  // matching the "fewer than 3 games" warning shown in the splits panel)
  const h2h = (h2hGamesList || []).filter(g => true);
  const h2hElig = eligibleGames(h2h, minThreshold);
  const h2hN = h2hElig.length;
  const h2hAvg = h2hN ? h2hElig.map(g=>statValue(g,stat)).reduce((a,b)=>a+b,0)/h2hN : null;
  const h2hMinVals = h2hElig.map(g=>minutesOf(g));
  const h2hMinAvg = h2hMinVals.length ? h2hMinVals.reduce((a,b)=>a+b,0)/h2hMinVals.length : null;
  const h2hWeight = h2hN >= 3 ? 0.25 : h2hN > 0 ? 0.08 : 0;

  // components with renormalized weights
  const comps = [];
  comps.push({ name: 'weightedRecentForm', value: wRecent, weight: 0.45 });
  comps.push({ name: 'seasonAverage', value: seasonAvg, weight: 0.25 });
  if (h2hAvg !== null) comps.push({ name: 'headToHeadAvg', value: h2hAvg, weight: h2hWeight });

  const totalW = comps.reduce((a,c)=>a+c.weight,0);
  let base = comps.reduce((a,c)=> a + (c.value * (c.weight/totalW)), 0);

  // opponent defense adjustment — overall rank + rank vs this player's position
  let oppFactor = 1.0;
  if (opponentRank && totalTeams) {
    const norm = (opponentRank - 1) / Math.max(1, totalTeams - 1); // 0 best defense ... 1 worst
    oppFactor = 0.9 + norm * 0.2;
  }
  let posFactor = 1.0;
  if (oppPosRank && oppPosTotal) {
    const normP = (oppPosRank - 1) / Math.max(1, oppPosTotal - 1);
    posFactor = 0.92 + normP * 0.16;
  }

  // home/away
  let haFactor = 1.0;
  if (homeAway === 'home') haFactor = 1.02;
  else if (homeAway === 'away') haFactor = 0.98;

  // minutes/snaps trend
  const minVals5 = l5.map(g=>minutesOf(g));
  const minAvg5 = minVals5.length ? minVals5.reduce((a,b)=>a+b,0)/minVals5.length : 0;
  const minAll = elig.map(g=>minutesOf(g));
  const minAvgAll = minAll.length ? minAll.reduce((a,b)=>a+b,0)/minAll.length : minAvg5 || 1;
  let minFactor = 1.0;
  if (minAvgAll > 0) {
    const ratio = minAvg5 / minAvgAll;
    minFactor = 1 + (ratio - 1) * 0.5;
    minFactor = Math.max(0.85, Math.min(1.15, minFactor));
  }
  // if the player historically gets different minutes vs this opponent, nudge for it
  let h2hMinFactor = 1.0;
  if (h2hMinAvg != null && minAvgAll > 0 && h2hN >= 2) {
    const r = h2hMinAvg / minAvgAll;
    h2hMinFactor = Math.max(0.9, Math.min(1.1, 1 + (r - 1) * 0.4));
    minFactor = Math.max(0.85, Math.min(1.15, minFactor * h2hMinFactor));
  }

  const projected = base * oppFactor * posFactor * haFactor * minFactor * restFactor * paceFactor * usageBoost * lineMoveFactor;

  const sd = stdDev(elig, stat);
  const sdUse = sd > 0 ? sd : Math.max(0.1 * (seasonAvg || 1), 0.5);
  let prob = overProbability(projected, line, sdUse);

  // blend toward the market price when odds are provided — the book's implied
  // probability is the strongest single signal, so give it real weight
  let market = null;
  if (marketProb != null && marketProb > 0 && marketProb < 1) {
    market = { implied: Number(marketProb.toFixed(4)), model: Number(prob.toFixed(4)) };
    prob = 0.65 * prob + 0.35 * marketProb;
    market.blended = Number(prob.toFixed(4));
  }

  // advanced / next-gen style metrics
  const minsTotal = elig.reduce((a,g)=>a+minutesOf(g),0);
  const per36Factor = 36;
  const perSnap = elig.length && minsTotal>0 ? Number((elig.reduce((a,g)=>a+statValue(g,stat),0)/minsTotal*100).toFixed(2)) : null;
  const per36 = {
    stat: elig.length && minsTotal>0 ? Number((elig.reduce((a,g)=>a+statValue(g,stat),0)/minsTotal*per36Factor).toFixed(2)) : null,
    points: elig.length && minsTotal>0 ? Number((elig.reduce((a,g)=>a+statValue(g,'points'),0)/minsTotal*per36Factor).toFixed(2)) : null,
    rebounds: elig.length && minsTotal>0 ? Number((elig.reduce((a,g)=>a+statValue(g,'rebounds'),0)/minsTotal*per36Factor).toFixed(2)) : null,
    assists: elig.length && minsTotal>0 ? Number((elig.reduce((a,g)=>a+statValue(g,'assists'),0)/minsTotal*per36Factor).toFixed(2)) : null,
    pra: elig.length && minsTotal>0 ? Number((elig.reduce((a,g)=>a+statValue(g,'pra'),0)/minsTotal*per36Factor).toFixed(2)) : null,
  };
  const vals = elig.map(g=>statValue(g,stat));
  const mean = vals.length? vals.reduce((a,b)=>a+b,0)/vals.length : 0;
  const cv = mean>0 ? Number((stdDev(elig,stat)/mean).toFixed(3)) : null; // coefficient of variation (consistency inverse)
  const trend = l5.length && l15.length ? Number(( (l5.reduce((a,g)=>a+statValue(g,stat),0)/l5.length) - (l15.reduce((a,g)=>a+statValue(g,stat),0)/l15.length) ).toFixed(2)) : 0;

  return {
    projected: Number(projected.toFixed(2)),
    probability: Number(prob.toFixed(4)),
    sd: Number(sdUse.toFixed(2)),
    windows: {
      l5: { avg: Number(avg5.toFixed(2)), n: l5.length },
      l10: { avg: Number(avg10.toFixed(2)), n: l10.length },
      l15: { avg: Number(avg15.toFixed(2)), n: l15.length },
      season: { avg: Number(seasonAvg.toFixed(2)), n: elig.length },
    },
    components: comps.map(c => ({ name: c.name, value: Number(c.value.toFixed(2)), weight: c.weight })),
    factors: {
      opponentDefense: Number(oppFactor.toFixed(3)),
      opponentPosition: Number(posFactor.toFixed(3)),
      homeAway: Number(haFactor.toFixed(3)),
      minutesTrend: Number(minFactor.toFixed(3)),
      h2hMinutes: Number(h2hMinFactor.toFixed(3)),
    },
    h2h: { n: h2hN, avg: h2hAvg !== null ? Number(h2hAvg.toFixed(2)) : null, avgMinutes: h2hMinAvg !== null ? Number(h2hMinAvg.toFixed(1)) : null, weight: h2hWeight },
    market,
    extras,
    advanced: { per36, perSnap, consistencyCV: cv, trendL5vsL15: trend, minutesPerGame: elig.length ? Number((minsTotal/elig.length).toFixed(1)) : null },
    disclaimer: 'Estimated, not guaranteed',
  };
}

// helper
function minutesOf(g) { return Number(g?.minutes ?? g?.snaps ?? 0); }
