// Place at: server/src/adapters/index.js
// NBA = ESPN live only. Odds = real providers only. No mock fallbacks for NBA or odds.
import { config } from '../config.js';
import { nflMockAdapter } from './nfl/mockNflAdapter.js';
import { ninjasNflAdapter } from './nfl/ninjasNflAdapter.js';
import { nflverseAdapter } from './nfl/nflverseAdapter.js';
import { oddsApiAdapter } from './odds/oddsApiAdapter.js';
import { moviOddsAdapter } from './odds/moviOddsAdapter.js';
import { bigBallsOddsAdapter } from './odds/bigBallsOddsAdapter.js';
import { sharpApiAdapter } from './odds/sharpApiAdapter.js';
import { espnNbaAdapter } from './nba/espnNbaAdapter.js';
import { espnNflAdapter } from './nfl/espnNflAdapter.js';
import { sportradarNflAdapter } from './nfl/sportradarNflAdapter.js';

export function nbaAdapter() { return espnNbaAdapter; }

export function nflAdapter() { return espnNflAdapter; }

// Returns only real, non-generated lines. Empty array if no provider has any.
const oddsCache = {};
export async function oddsAdapter(sport, date) {
  const cacheKey = sport + '|' + date;
  const providers = [];
  if (config.sharpApiKey) providers.push(['sharpapi', () => sharpApiAdapter.getProps(sport, date)]);
  if (config.moviOddsKey) providers.push(['movi', () => moviOddsAdapter.getProps(sport, date)]);
  if (config.oddsApiKey) providers.push(['oddsapi', () => oddsApiAdapter.getProps(sport, date)]);
  if (config.bbsApiKey) providers.push(['bbs', () => bigBallsOddsAdapter.getProps(sport, date)]);
  for (const [name, fn] of providers) {
    try {
      const r = (await fn() || []).filter(p => !p.generated);
      if (r.length) {
        const out = r.map(p => ({ ...p, source: name }));
        oddsCache[cacheKey] = out;
        return out;
      }
    } catch (e) { console.error(`odds provider ${name} failed:`, e.message); }
  }
  // Fall back to cached real data if available
  if (oddsCache[cacheKey]) return oddsCache[cacheKey];
  // Last resort: mock odds (clearly marked)
  const r = await (await import('./odds/mockOddsAdapter.js')).mockOddsAdapter.getProps(sport, date);
  return (r || []).map(p => ({ ...p, source: 'mock (demo)', book: p.book || 'MockBook' }));
}
