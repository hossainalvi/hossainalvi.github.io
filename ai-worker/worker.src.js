/* The small server between the portfolio and the AI (Cloudflare Workers AI, free plan).
   It holds no passwords or keys. It accepts four requests only, builds the AI instructions itself,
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

/* ---------- voice mode ---------- */
const HEAR = '@cf/openai/whisper-large-v3-turbo', VOICE = '@cf/deepgram/aura-1', SPEAKER = 'arcas';   /* a man's voice, American accent */
const MAX_SOUND = 600000, MAX_SPEECH = 440;
/* New speech uses the free daily allowance that the typed bots share. This stops voice at about half of it. */
const DAY_LETTERS = 4000;
const b64 = u => { if (u.toBase64) return u.toBase64(); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };

/* Sound in, words out. The sound is used once and never saved. */
async function listen(request, env, origin, project) {
  const p = PROJECTS.find(x => x.id === project), sound = new Uint8Array(await request.arrayBuffer());
  if (!p || sound.length < 2000) return json({ error: 'bad_request' }, 400, origin);
  if (sound.length > MAX_SOUND) return json({ error: 'too_long' }, 413, origin);
  const out = await env.AI.run(HEAR, { audio: b64(sound), language: 'en', initial_prompt: `A visitor asks about Hossain Alvi's data project, ${p.title}. ${p.short}` });
  const said = (out?.segments || []).filter(s => !(s.no_speech_prob > 0.6 && s.avg_logprob < -0.7)), text = clean(said.length || out?.segments?.length ? said.map(s => s.text).join(' ') : out?.text);
  return json({ text: /^[\W_]*$/.test(text) || /^(thanks for watching|you)[.!]*$/i.test(text) ? '' : text }, 200, origin);
}

/* Words in, a voice out. Every answer is kept once it has been spoken, so repeats are free and quick. */
async function speak(request, env, origin, ctx) {
  let body; try { const raw = await request.text(); if (raw.length > 2000) throw 0; body = JSON.parse(raw); } catch { return json({ error: 'bad_request' }, 400, origin); }
  const text = typeof body?.text === 'string' ? body.text.replace(/[\u0000-\u001f\u007f<>]+/g, ' ').replace(/\s+/g, ' ').trim() : '';
  if (!text || text.length > MAX_SPEECH) return json({ error: 'bad_request' }, 400, origin);
  const head = { 'content-type': 'audio/mpeg', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'vary': 'Origin', 'access-control-allow-origin': origin };
  const hash = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(SPEAKER + text)))), key = 'say:' + hash, day = 'used:' + new Date().toISOString().slice(0, 10);
  const kept = await env.SAID.get(key, 'arrayBuffer'); if (kept) return new Response(kept, { headers: head });
  const used = +(await env.SAID.get(day)) || 0; if (used + text.length > DAY_LETTERS) return json({ error: 'voice_used_up' }, 429, origin);
  const out = await env.AI.run(VOICE, { text, speaker: SPEAKER, encoding: 'mp3' }), sound = await new Response(out?.body || out).arrayBuffer();
  ctx.waitUntil(Promise.all([env.SAID.put(key, sound, { expirationTtl: 7776000 }), env.SAID.put(day, String(used + text.length), { expirationTtl: 172800 })]));
  return new Response(sound, { headers: head });
}

const app = {
  async fetch(request, env, ctx) {
    const from = request.headers.get('origin'), origin = SITES.includes(from) ? from : null;
    if (!origin) return json({ error: 'not_allowed' }, 403);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: {
      'access-control-allow-origin': origin, 'access-control-allow-methods': 'POST',
      'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400', 'vary': 'Origin' } });
    if (request.method !== 'POST') return json({ error: 'not_found' }, 404, origin);

    const url = new URL(request.url), path = url.pathname;
    if (path === '/listen' || path === '/speak') {
      if (!(await env.VOICE_LIMITER.limit({ key: request.headers.get('cf-connecting-ip') || 'unknown' })).success) return json({ error: 'rate_limited' }, 429, origin);
      try { return path === '/listen' ? await listen(request, env, origin, url.searchParams.get('project')) : await speak(request, env, origin, ctx); }
      catch (e) { console.error(JSON.stringify({ step: path, message: String(e?.message).slice(0, 200) })); return json({ error: /neuron|allocation/i.test(String(e?.message)) ? 'voice_used_up' : 'unavailable' }, 503, origin); }
    }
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
      const before = clean(body.before);   /* voice mode only: the question before this one, so a follow-up makes sense */
      p = { system: askRules(def, PROJECTS, SKILLS), user: before ? `Earlier question, for context only: "${before}"\nNew question to answer: "${text}"\nIf the new question is a follow-up, such as "what about 2025?" or "and the lowest?", read it together with the earlier one. Otherwise ignore the earlier one.` : text };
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
