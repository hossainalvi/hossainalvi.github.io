/* "Ask my project" on every project page. Same bot and popup as the home page (ai/hire.css), different content.
   The questions under the box have ready-made plans, so they open at once and never use the AI.
   A typed question goes to the small Cloudflare server (ai-worker), which returns a plan. engine.js works out every number. */
import { PROJECTS, SKILLS } from '../content.js?v=1';
import { loadData, run, fmt, cap } from './engine.js?v=2';

const SERVER = 'https://portfolio-ai.hossainalvi.workers.dev';
const here = location.pathname.split('/').pop().replace(/\.html$/, ''), me = PROJECTS.find(p => p.page.replace('.html', '') === (document.documentElement.dataset.project || here));
if (me) start();

async function start() {
  const BOT = '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 11V8M24 11V3.5M31 11V6"/><rect x="7" y="11" width="34" height="30" rx="8"/><g class="ask-eyes" fill="currentColor" stroke="none"><circle cx="17" cy="21" r="2.6"/><circle cx="31" cy="21" r="2.6"/></g><path d="M15 34.5v-2.5M21 34.5v-5M27 34.5v-3.5M33 34.5v-7"/></svg>';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const add = (p, ...kids) => { p.append(...kids.filter(Boolean)); return p; };
  const button = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const listOf = (tag, cls, items) => add(el(tag, cls), ...items);

  /* ---------- the bot and the popup ---------- */
  const bot = button('ask-bot', null, open);
  bot.innerHTML = BOT; bot.setAttribute('aria-haspopup', 'dialog'); bot.title = 'Ask my project'; add(bot, el('span', '', 'Ask my project'));
  const box = el('dialog', 'ask ask--project'); box.setAttribute('aria-labelledby', 'ask-title');
  box.innerHTML = `<div class="ask-top"><div class="ask-head">${BOT}<h2 id="ask-title">Ask my project</h2><button class="ask-mic" type="button" aria-label="Talk instead of typing" title="Voice mode"></button><button class="ask-x" type="button" aria-label="Close">&times;</button></div>
<form class="ask-form"><input type="text" maxlength="200" autocomplete="off" enterkeyhint="search" placeholder="Ask about this project" aria-label="Your question"><button type="submit">Ask</button></form></div>
<div class="ask-body" tabindex="-1" aria-live="polite"></div>`;
  document.body.append(bot, box);
  const body = box.querySelector('.ask-body'), input = box.querySelector('input'), go = box.querySelector('form button');
  let def, ready;
  const prepare = () => ready ||= fetch(new URL(me.id + '.json?v=1', import.meta.url)).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => { def = d; loadData(d, import.meta.url).catch(() => {}); return d; }).catch(e => { ready = null; throw e; });

  /* ---------- voice mode: the code for it loads only when the microphone is clicked ---------- */
  const MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3z"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg>', KEYS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M7 10h.01M10.3 10h.01M13.7 10h.01M17 10h.01M8 14h8"/></svg>';
  const mic = box.querySelector('.ask-mic'); let voice = null, starting = false;
  const micLook = on => { mic.innerHTML = on ? KEYS : MIC; mic.title = on ? 'Back to typing' : 'Voice mode'; mic.setAttribute('aria-label', on ? 'Back to typing' : 'Talk instead of typing'); }; micLook(false);
  mic.addEventListener('click', async () => {
    if (voice) return voice.stop(true); if (starting) return; starting = true;
    try {
      const [{ startVoice }] = await Promise.all([import('./voice.js?v=1'), prepare()]); if (!box.open) return;
      micLook(true); home(); voice = startVoice({ box, def, bot: BOT, server: SERVER, askServer: (q, signal, before) => askServer(q, signal, before), onEnd: back => { voice = null; micLook(false); if (back) mic.focus({ preventScroll: true }); } });
    } catch (e) { console.warn('Voice mode:', e?.message); show(el('p', 'ask-answer', 'Voice mode didn’t load.'), el('p', 'ask-note', 'Check your internet and try again, or type your question above.'), def && hintButtons(about())); }
    finally { starting = false; }
  });
  box.addEventListener('close', () => voice?.stop());

  async function open() {
    if (def && (atHome || !body.childElementCount)) home();   /* already loaded, for example while the mouse was over the bot */
    box.showModal(); if (matchMedia('(pointer: fine)').matches) input.focus(); else body.focus({ preventScroll: true });
    if (!def) { waiting('Getting the project ready'); try { await prepare(); home(); } catch { show(el('p', 'ask-note', 'The project details didn’t load. Please close this and try again.')); } }
  }
  function close() {
    voice?.stop();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return box.close();
    box.classList.add('is-closing'); setTimeout(() => { box.classList.remove('is-closing'); box.close(); }, 160);
  }
  box.addEventListener('cancel', e => { e.preventDefault(); close(); });
  box.querySelector('.ask-x').addEventListener('click', close);
  box.addEventListener('mousedown', e => { if (e.target === box) { const r = box.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close(); } });
  bot.addEventListener('pointerenter', () => prepare().catch(() => {}), { once: true });
  let tight = false;
  const fold = () => bot.classList.toggle('is-small', tight || scrollY > 60);
  addEventListener('scroll', fold, { passive: true });
  /* Sits a little below the middle, like the home page. On smaller screens it takes the nearest clear spot, so it doesn't cover the opening text. */
  function place() {
    const hero = document.querySelector('.cs-hero'), blocks = [], H = innerHeight; bot.style.transition = 'none';
    if (hero) {
      const w = document.createTreeWalker(hero, NodeFilter.SHOW_TEXT), r = document.createRange();
      while (w.nextNode()) if (w.currentNode.data.trim()) { r.selectNodeContents(w.currentNode); blocks.push(...r.getClientRects()); }
      hero.querySelectorAll('a, button, img').forEach(e => blocks.push(e.getBoundingClientRect()));
    }
    const spot = small => {
      bot.classList.toggle('is-small', small); const h = bot.offsetHeight, x = bot.offsetLeft - 6, want = H * 0.58 - h / 2;
      const hit = blocks.filter(b => b.width && b.right > x).map(b => [b.top + scrollY - h - 6, b.bottom + scrollY + 6]), free = y => y >= 72 && y <= H - h - 12 && !hit.some(([a, b]) => y > a && y < b);
      for (let d = 0; d < H; d += 4) { if (free(want + d)) return want + d + h / 2; if (free(want - d)) return want - d + h / 2; }
    };
    const near = y => y && Math.abs(y - H * 0.58) < H * (innerWidth > 1000 ? 0.36 : 0.3) ? y : 0, full = near(spot(false)); tight = !full && innerWidth < 1440;
    const y = full || near(spot(true)) || H * 0.58;
    bot.style.setProperty('--ask-y', Math.round(y) + 'px'); bot.style.setProperty('--ask-small-y', Math.round(tight ? y : H * 0.58) + 'px'); fold();
    requestAnimationFrame(() => { bot.style.transition = ''; });
  }
  place(); addEventListener('resize', place); addEventListener('load', place); document.fonts?.ready.then(place);

  /* ---------- what the popup shows ---------- */
  let call = 0, atHome = false;
  function show(...kids) { atHome = false; body.classList.remove('ask-show'); body.replaceChildren(...kids.filter(Boolean)); body.scrollTop = 0; void body.offsetWidth; body.classList.add('ask-show'); }
  function waiting(t) { const w = el('p', 'ask-wait'); w.innerHTML = BOT; show(add(w, el('span', '', t))); }
  const hintButtons = hs => listOf('div', 'ask-hints', hs.map(h => button('ask-hint', h.q, () => { input.value = h.q; ask(h.q); })));
  const about = () => def.hints.slice(0, 3), data = () => def.hints.slice(3);
  /* Closed until it is clicked */
  function popular() {
    const list = hintButtons(data()), b = button('ask-pop', 'Popular questions', () => { const on = list.hidden; list.hidden = !on; b.setAttribute('aria-expanded', on); if (on) list.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
    list.hidden = true; list.id = 'ask-popular'; b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', list.id);
    b.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 7.5l5 5 5-5"/></svg>');
    return add(el('div'), b, list);
  }
  function home() { call++; go.disabled = false; input.value = ''; show(el('h3', '', 'About the project'), hintButtons(about()), popular()); atHome = true; }
  const top = q => add(el('div', 'ask-fit'), el('p', '', q), button('ask-back', 'All questions', () => { home(); body.focus({ preventScroll: true }); }));

  function sectionView(q, id, answer, points) {
    const s = def.case[id] || def.case.happening, own = !!answer;
    show(top(q), el('p', 'ask-answer', answer || s.lead), (own ? points : s.points).length > 0 && listOf('ul', 'ask-points', (own ? points : s.points).map(t => el('li', '', t))),
      id !== 'limits' && el('p', 'ask-note', def.case.limits.lead));
  }
  function bars(o) {
    const many = o.dim.time && o.rows.length > 12, max = Math.max(...o.rows.map(r => Math.abs(r.value ?? 0)), 1e-9), F = v => v == null ? 'No valid value' : fmt(o.m.kind, v), wrap = el('div');
    if (many) {
      const best = Math.max(...o.rows.map(r => r.value)), c = el('div', 'ask-cols'); c.setAttribute('aria-hidden', 'true');
      o.rows.forEach(r => { const u = el('i', r.value === best ? 'is-top' : ''); u.style.height = Math.max(2, r.value / max * 100) + '%'; u.title = r.label + ': ' + F(r.value); c.append(u); });
      add(wrap, c, add(el('p', 'ask-ends'), el('span', '', o.rows[0].label), el('span', '', o.rows[o.rows.length - 1].label)));
    }
    const first = o.plan.limit || (many ? 0 : o.rows.length <= 12 ? 12 : 8), share = o.m.add && !o.m.noShare && o.total && !o.dim.time;
    const line = r => { const li = el('li'), u = el('i'); u.style.width = Math.max(r.value ? 1.5 : 0, Math.abs(r.value ?? 0) / max * 100) + '%'; if (r.value < 0) u.className = 'is-minus'; if (r === o.ranked[0] && !o.dim.param) li.className = 'is-top';
      return add(li, el('span', '', cap(r.label)), add(el('b', '', F(r.value)), share && el('small', '', (r.value / o.total * 100).toFixed(1) + '%')), add(el('u'), u)); };
    const ul = listOf('ul', 'ask-bars', o.rows.slice(0, first).map(line)); add(wrap, ul);
    if (o.rows.length > first && !o.plan.limit) { const more = button('ask-more', many ? 'Show every ' + o.dim.label : 'Show all ' + o.rows.length, () => { ul.append(...o.rows.slice(first, first + 200).map(line)); more.remove(); }); add(wrap, more); }
    return wrap;
  }
  function table(o) {
    const F = v => v == null ? '' : fmt(o.m.kind, v), cols = [...new Map(o.rows.flatMap(r => r.sub.map(s => [s.at, s.label])))].sort((a, b) => a[0] - b[0]), wide = cols.length <= 3, t = el('table', 'ask-table');
    const head = wide ? [cap(o.dim.label), ...cols.map(c => cap(c[1]))] : [cap(o.dim.label), cap((o.plan.order === 'lowest' ? 'lowest ' : 'leading ') + o.dim2.label), cap(o.m.short || (o.m.kind === 'money' ? 'amount' : 'figure'))];
    add(t, add(el('thead'), listOf('tr', '', head.map(h => { const x = el('th', '', h); x.scope = 'col'; return x; }))));
    const tb = el('tbody'); for (const r of o.rows.slice(0, 30)) add(tb, listOf('tr', '', [el('td', '', cap(r.label)), ...(wide ? cols.map(c => { const s = r.sub.find(x => x.at === c[0]); return el('td', s && r.best && s.value === r.best.value ? 'is-top' : '', s ? F(s.value) : '–'); }) : [el('td', '', cap(r.best?.label || '')), el('td', '', F(r.best?.value))])]));
    return add(el('div', 'ask-scroll'), add(t, tb));
  }
  function dataView(q, o) {
    if (o.error) return missing(q, o.error, o.have);
    show(top(q), el('p', 'ask-answer', o.answer), o.dim && el('h3', '', 'The numbers'), o.dim && (o.dim2 ? table(o) : bars(o)),
      o.points.length > 0 && el('h3', '', 'What it shows'), o.points.length > 0 && listOf('ul', 'ask-points', o.points.map(t => el('li', '', t))),
      el('h3', '', 'Step by step'), listOf('ol', 'ask-steps', o.steps.map(s => el('li', '', s))),
      o.notes.length > 0 && el('p', 'ask-note', o.notes.join(' ')));
  }
  const tryThese = () => [el('h3', '', 'Try one of these'), hintButtons([about()[0], ...data().slice(0, 3)])];
  function missing(q, why, have) {
    show(top(q), el('p', 'ask-answer', why || 'This project’s data doesn’t cover that.'), have && el('p', 'ask-note', `The ${have.label} in it: ${have.values.join(', ')}${have.more > 0 ? `, and ${have.more} more` : ''}.`), !have && el('p', 'ask-note', 'It covers: ' + def.about), ...tryThese());
  }
  function unrelated(q) { show(top(q), el('p', 'ask-answer', 'Sorry, that isn’t related to this project.'), el('p', 'ask-note', `I can help with the ${def.title}, its data, and Hossain’s other projects and skills.`), ...tryThese()); }
  function siteView(q, r) {
    const card = id => { const p = PROJECTS.find(x => x.id === id), a = el('a', 'ask-item'), img = el('img'); a.href = p.page; img.src = new URL('../../images/ask/' + id + '.webp', import.meta.url); img.alt = ''; img.width = 92; img.height = 64; return add(el('li'), add(a, img, add(el('div'), el('b', '', p.title), el('span', '', p.short)))); };
    const link = (t, h) => { const a = el('a', 'ask-link', t); a.href = h; return a; }, mail = document.querySelector('.cs-foot a[href^="mailto:"]')?.href, li = document.querySelector('.cs-foot a[href*="linkedin"]')?.href;
    show(top(q), el('p', 'ask-answer', r.projects.length || r.skills.length ? 'Here is what Hossain’s site has on that.' : 'You can read more about Hossain on his home page.'),
      r.projects.length > 0 && el('h3', '', 'Projects'), r.projects.length > 0 && listOf('ul', 'ask-list', r.projects.map(card)),
      r.skills.length > 0 && el('h3', '', 'Skills'), r.skills.length > 0 && listOf('ul', 'ask-skills', r.skills.map(s => el('li', '', s))),
      el('h3', '', 'More about Hossain'), listOf('div', 'ask-links', [link('Home page', '../index.html'), mail && link('Email', mail), li && link('LinkedIn', li)].filter(Boolean)));
  }

  /* ---------- asking ---------- */
  const seen = new Map();
  async function answer(q, r) {
    if (r.kind === 'data') return dataView(q, run(def, r.plan.calc ? {} : await loadData(def, import.meta.url), r.plan));
    if (r.kind === 'project') return sectionView(q, r.section, r.answer, r.points);
    if (r.kind === 'site') return siteView(q, r);
    if (r.kind === 'not_covered') return missing(q, r.answer);
    return unrelated(q);
  }
  async function askServer(text, signal, before) {
    if (window.askPreview) return window.askPreview(def, text, signal);      /* preview pages only */
    const r = await fetch(SERVER + '/project', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: me.id, text, ...(before && { before }) }), signal });
    if (!r.ok) throw new Error(r.status); return r.json();
  }
  async function ask(text) {
    text = text.replace(/\s+/g, ' ').trim(); if (!text) return input.focus();
    const mine = ++call, key = text.toLowerCase().replace(/[?.!]+$/, ''), stop = new AbortController(); let timer;
    try {
      go.disabled = true; if (!def) { waiting('Getting the project ready'); await prepare(); }
      const h = def.hints.find(x => x.q.toLowerCase().replace(/\?$/, '') === key);
      if (h?.section) return sectionView(text, h.section);
      waiting(h ? 'Working out the numbers' : 'Reading your question');
      let r = h ? { kind: 'data', plan: h.plan } : seen.get(key);
      if (!r) { timer = setTimeout(() => stop.abort(), window.askPreview ? 45000 : 20000); r = await askServer(text, stop.signal); seen.set(key, r); }
      if (mine === call) await answer(text, r);
    } catch (e) {
      console.warn('Ask my project:', e?.message);
      if (mine === call) show(top(text), el('p', 'ask-answer', 'The AI is busy right now.'), el('p', 'ask-note', 'Please try again in a minute. These questions work without it.'), def && hintButtons([...about(), ...data()]));
    } finally { clearTimeout(timer); if (mine === call) go.disabled = false; }
  }
  box.querySelector('form').addEventListener('submit', e => { e.preventDefault(); ask(input.value); });
}
