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

/* 10 questions a minute per visitor, counted by Cloudflare. It is approximate. The hard stop is the free plan itself:
   when the daily allowance runs out, calls fail and nothing is charged. Questions are never saved or logged. */
const limited = async (env, request) => !(await env.LIMITER.limit({ key: request.headers.get('cf-connecting-ip') || 'unknown' })).success;

const app = {
  async fetch(request, env) {
    const from = request.headers.get('origin'), origin = SITES.includes(from) ? from : null;
    if (!origin) return json({ error: 'not_allowed' }, 403);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: {
      'access-control-allow-origin': origin, 'access-control-allow-methods': 'POST',
      'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400', 'vary': 'Origin' } });
    if (request.method !== 'POST') return json({ error: 'not_found' }, 404, origin);

    const path = new URL(request.url).pathname;
    if (path !== '/match' && path !== '/project') return json({ error: 'not_found' }, 404, origin);
    if (await limited(env, request)) return json({ error: 'rate_limited' }, 429, origin);

    let body;
    try {
      const raw = await request.text();
      if (raw.length > 2000) return json({ error: 'too_long' }, 413, origin);
      body = JSON.parse(raw);
    } catch { return json({ error: 'bad_request' }, 400, origin); }
    const text = clean(body?.text);
    if (!text) return json({ error: 'bad_request' }, 400, origin);
    let def, p;
    if (path === '/match') p = matchPrompt(text);
    else {
      if (!PROJECTS.some(x => x.id === body.project)) return json({ error: 'bad_request' }, 400, origin);
      /* What the bot knows about a project is a file on the site itself, so updating the site updates the bot. */
      try { const f = await fetch(`${SITES[0]}/ai/ask/${body.project}.json`, { cf: { cacheTtl: 300, cacheEverything: true } }); if (!f.ok) throw new Error('status ' + f.status); def = await f.json(); }
      catch (e) { console.error(JSON.stringify({ step: 'project', message: String(e?.message).slice(0, 100) })); return json({ error: 'unavailable' }, 503, origin); }
      p = { system: askRules(def, PROJECTS, SKILLS), user: text };
    }
    let out;
    try {
      out = await env.AI.run(MODEL, { messages: [{ role: 'system', content: p.system }, { role: 'user', content: p.user }], max_tokens: 700, temperature: 0.1,
        response_format: { type: 'json_object' }, chat_template_kwargs: { enable_thinking: false } });
    } catch (e) {
      console.error(JSON.stringify({ step: 'ai', message: String(e?.message).slice(0, 200) }));
      /* The free daily allowance is used up, or the AI is busy. Never send the raw error out. */
      return json({ error: /neuron|allocation|limit|429|capacity/i.test(String(e?.message)) ? 'rate_limited' : 'unavailable' }, 503, origin);
    }
    try { return json(path === '/match' ? checkMatch(parse(out)) : checkAsk(def, parse(out), PROJECTS, SKILLS), 200, origin); }
    catch { return json({ error: 'bad_reply' }, 502, origin); }
  }
};
export default app;
