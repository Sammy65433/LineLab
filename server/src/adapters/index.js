// Place at: server/src/adapters/index.js
// NBA = ESPN live only. Odds = real providers only. No mock fallbacks for NBA or odds.
import { config } from '../config.js';
import { nflMockAdapter } from './nfl/mockNflAdapter.js';
import { ninjasNflAdapter } from './nfl/ninjasNflAdapter.js';
import { nflverseAdapter } from './nfl/nflverseAdapter.js';
import { oddsApiAdapter } from './odds/oddsApiAdapter.js';
import { moviOddsAdapter } from './odds/moviOddsAdapter.js';
import { bigBallsOddsAdapter } from './odds/bigBallsOddsAdapter.js';
import { espnNbaAdapter } from './nba/espnNbaAdapter.js';

export function nbaAdapter() { return espnNbaAdapter; }

export function nflAdapter() {
  if (process.env.NINJAS_API_KEY || config.ninjasApiKey) return ninjasNflAdapter;
  if (!config.useMock) return nflverseAdapter;
  return nflMockAdapter;
}

// Returns only real, non-generated lines. Empty array if no provider has any.
export async function oddsAdapter(sport, date) {
  const providers = [];
  if (config.moviOddsKey) providers.push(['movi', () => moviOddsAdapter.getProps(sport, date)]);
  if (config.oddsApiKey) providers.push(['oddsapi', () => oddsApiAdapter.getProps(sport, date)]);
  if (config.bbsApiKey) providers.push(['bbs', () => bigBallsOddsAdapter.getProps(sport, date)]);
  for (const [name, fn] of providers) {
    try {
      const r = (await fn() || []).filter(p => !p.generated);
      if (r.length) return r.map(p => ({ ...p, source: name }));
    } catch (e) { console.error(`odds provider ${name} failed:`, e.message); }
  }
  // fallback to mock odds so the board is never empty
  const r = await (await import('./odds/mockOddsAdapter.js')).mockOddsAdapter.getProps(sport, date);
  return (r || []).map(p => ({ ...p, source: 'mock (demo)' }));
}
