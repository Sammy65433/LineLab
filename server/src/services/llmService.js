import { config } from '../config.js';

async function fetchWithTimeout(url, opts, ms = 8000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { ...opts, signal: ctrl.signal });
    return res;
  } finally {
    clearTimeout(t);
  }
}

async function callOpenAICompat(base, key, model, prompt) {
  try {
    const res = await fetchWithTimeout(base + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` },
      body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }], temperature: 0.4, max_tokens: 120 }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.choices?.[0]?.message?.content?.trim() || null;
  } catch { return null; }
}

async function callAnthropic(key, model, prompt) {
  try {
    const res = await fetchWithTimeout('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: 120, messages: [{ role: 'user', content: prompt }] }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.content?.[0]?.text?.trim() || null;
  } catch { return null; }
}

export async function generateReason(ctx, useLLM = false) {
  const prompt = `You are a sports prop analyst. In 2 short sentences, explain why this prop is a good/bad pick. Be specific with numbers. Context: ${JSON.stringify(ctx)}`;

  if (useLLM) {
    if (process.env.GROQ_API_KEY) {
      const r = await callOpenAICompat('https://api.groq.com/openai/v1', process.env.GROQ_API_KEY, process.env.GROQ_MODEL || 'llama-3.3-70b-versatile', prompt);
      if (r) return r;
    }
    if (process.env.OPENAI_API_KEY) {
      const r = await callOpenAICompat('https://api.openai.com/v1', process.env.OPENAI_API_KEY, process.env.OPENAI_MODEL || 'gpt-4o-mini', prompt);
      if (r) return r;
    }
    if (process.env.ANTHROPIC_API_KEY) {
      const r = await callAnthropic(process.env.ANTHROPIC_API_KEY, process.env.ANTHROPIC_MODEL || 'claude-3-5-sonnet-latest', prompt);
      if (r) return r;
    }
  }
  // fallback template
  const { player, stat, line, hitRate, projected, prob, edge, opponent } = ctx;
  const hr = hitRate ? `${hitRate.hits}/${hitRate.games} (${(hitRate.pct * 100).toFixed(0)}%)` : 'n/a';
  const edgeStr = edge !== null && edge !== undefined ? `Edge ${edge > 0 ? '+' : ''}${(edge * 100).toFixed(1)}%.` : '';
  return `${player} ${stat} over ${line}: hit rate ${hr} over recent window; model projects ${projected} (${(prob * 100).toFixed(0)}% over). ${opponent ? `vs ${opponent}.` : ''} ${edgeStr}`.trim();
}
