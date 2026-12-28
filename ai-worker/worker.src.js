/* The small server between the portfolio and the AI (Cloudflare Workers AI, free plan).
   It holds no passwords or keys. It accepts two requests only, builds the AI instructions itself,
   and sends back only answers it has checked. */

const SITES = ['https://hossainalvi.github.io'];
const MODEL = '@cf/google/gemma-4-26b-a4b-it';
const MAX_TEXT = 200;

//#CONTENT

const json = (data, status, origin) => new Response(JSON.stringify(data), {
  status,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'vary': 'Origin',
    ...(origin ? { 'access-control-allow-origin': origin } : {})
  }
});

/* Removes control characters, collapses spaces, limits the length. */
const clean = t => typeof t === 'string' ? t.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT) : '';

function parse(out) {
  const r = out?.response ?? out?.choices?.[0]?.message?.content;
  if (r && typeof r === 'object') return r;
  const s = String(r ?? ''), a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('no json');
  return JSON.parse(s.slice(a, b + 1));
}

/* 10 questions a minute per visitor. Uses Cloudflare's limiter when it is set up, or a simple in-memory count.
   Both are approximate. The hard stop is the free plan itself: when the daily allowance runs out, calls fail and nothing is charged. */
const hits = new Map();
async function limited(env, request) {
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  if (!env.LIMITER) {
    const now = Date.now(), recent = (hits.get(ip) || []).filter(t => now - t < 60000);
    if (hits.size > 5000) hits.clear();
    if (recent.length < 10) recent.push(now), hits.set(ip, recent); else return true;
    return false;
  }
  return !(await env.LIMITER.limit({ key: ip })).success;
}

export default {
  async fetch(request, env) {
    const from = request.headers.get('origin'), origin = SITES.includes(from) ? from : null;
    if (!origin) return json({ error: 'not_allowed' }, 403);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: {
      'access-control-allow-origin': origin, 'access-control-allow-methods': 'POST',
      'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400', 'vary': 'Origin' } });
    if (request.method !== 'POST') return json({ error: 'not_found' }, 404, origin);

    const path = new URL(request.url).pathname;
    if (path !== '/match' && path !== '/ask') return json({ error: 'not_found' }, 404, origin);
    if (await limited(env, request)) return json({ error: 'rate_limited' }, 429, origin);

    let body;
    try {
      const raw = await request.text();
      if (raw.length > 2000) return json({ error: 'too_long' }, 413, origin);
      body = JSON.parse(raw);
    } catch { return json({ error: 'bad_request' }, 400, origin); }
    const text = clean(body?.text);
    if (!text) return json({ error: 'bad_request' }, 400, origin);
    if (path === '/ask' && body.project !== 'everyday-rewards') return json({ error: 'bad_request' }, 400, origin);

    const p = path === '/match' ? matchPrompt(text) : askPrompt(text);
    let out;
    try {
      out = await env.AI.run(MODEL, { messages: [{ role: 'system', content: p.system }, { role: 'user', content: p.user }], max_tokens: 500, temperature: 0.1 });
    } catch (e) {
      /* The free daily allowance is used up, or the AI is busy. Never send the raw error out. */
      return json({ error: /neuron|allocation|limit|429|capacity/i.test(String(e?.message)) ? 'rate_limited' : 'unavailable' }, 503, origin);
    }
    try { return json(path === '/match' ? checkMatch(parse(out)) : checkAnswer(parse(out)), 200, origin); }
    catch { return json({ error: 'bad_reply' }, 502, origin); }
  }
};
