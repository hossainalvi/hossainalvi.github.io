/* "What are you hiring for?" The roles below have fixed answers, so they open at once and never use the AI.
   A typed role goes to the small Cloudflare server (ai-worker). Everything shown comes from ai/content.js. */
import { PROJECTS, SKILLS } from './content.js?v=1';

const SERVER = 'https://portfolio-ai.hossainalvi.workers.dev/match';
/* role: projects as id:proof line, skills, background */
const ROLES = {
  'Data Analyst': ['rewards:1 kmart:0 commbank:0 netflix:0', 'Python,SQL,Excel,Power BI,Tableau,Pandas,Data Wrangling,Statistics', 'tdai mba'],
  'Business Analyst': ['commbank:0 rewards:1 darkstore:0 cochlear:0', 'Excel,SQL,Power BI,Data storytelling,draw.io,Jira,Confluence', 'tdai mba'],
  'Insights Analyst': ['rewards:1 webmkt:0 netflix:1 kmart:1', 'Power BI,Tableau,SQL,Excel,Statistics,Data storytelling', 'tdai mba'],
  'Technology Consultant': ['commbank:2 rewards:3 darkstore:1', 'Azure,Microsoft Fabric,SQL,Power BI,JavaScript,draw.io,Jira', 'tdai freelance bit mba'],
  'Power BI Analyst': ['rewards:0 webmkt:1', 'Power BI,SQL,Excel,Microsoft Fabric,Data storytelling', 'tdai mba'],
  'Reporting Analyst': ['rewards:2 target:0 kmart:2 webmkt:1', 'Power BI,Excel,SQL,Tableau,Data storytelling', 'tdai mba'],
  'Marketing Analyst': ['webmkt:0 rewards:1 youtube:0', 'Power BI,Excel,Statistics,K-means clustering,Data storytelling', 'tdai mba'],
  'Retail Analyst': ['rewards:1 kmart:1 target:0 darkstore:0', 'Excel,Power BI,Python,SQL,Statistics', 'tdai mba'],
  'Financial Analyst': ['cochlear:0 commbank:0 kmart:1', 'Excel,Power BI,SQL,Statistics,Data storytelling', 'mba tdai'],
  'Operations Analyst': ['darkstore:0 commbank:0 target:0', 'Excel,SQL,Power BI,Statistics,Data Wrangling', 'tdai mba'],
  'Junior Data Scientist': ['youtube:0 showmatch:0 darkstore:0', 'Python,Pandas,KNIME,K-means clustering,Statistics,Jupyter,SQL', 'tdai mba bit'],
  'Web Developer': ['commbank:2 kmart:2 target:0', 'HTML,CSS,JavaScript,PHP,Java,MySQL,Git', 'freelance bit tdai']
};
/* Taken from the Experience and Education sections */
const BACKGROUND = {
  tdai: { logo: 'tdai.png', name: 'Full Stack Data Professional Intern', where: 'TDAI', when: 'October 2026 to present', what: 'Analysing data in Excel, SQL and Python, and building practice dashboards in Power BI and Tableau.' },
  freelance: { logo: 'upwork.png', name: 'Freelance Web Designer & Developer', where: 'Upwork & Fiverr', when: '2019 to 2022', what: 'Built client websites from brief to launch using HTML, CSS, JavaScript and PHP.' },
  mba: { degree: true, logo: 'imc.jpg', name: 'MBA (Business Analytics)', where: 'IMC, Hobart', when: 'February 2026 to November 2027', what: 'Data analytics, coding for data analysis and data storytelling, alongside finance, accounting and marketing.' },
  bit: { degree: true, logo: 'cihe.png', name: 'Bachelor of Information Technology', where: 'Crown Institute of Higher Education', when: 'February 2023 to November 2025', what: 'A face recognition attendance system as the capstone, plus databases, web and mobile applications.' }
};
const BOT = '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M24 12V6.5"/><circle cx="24" cy="5" r="1.8" fill="currentColor" stroke="none"/><rect x="8" y="12" width="32" height="25" rx="9"/><path d="M4 22v6M44 22v6M19.5 30.5c2.6 2 6.4 2 9 0"/><g class="ask-eyes" fill="currentColor" stroke="none"><circle cx="18" cy="23" r="2.7"/><circle cx="30" cy="23" r="2.7"/></g><path d="M17 37v5l6-5"/></svg>';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const add = (p, ...kids) => { p.append(...kids.filter(Boolean)); return p; };
const byId = Object.fromEntries(PROJECTS.map(p => [p.id, p]));
const button = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; };

/* ---------- the bot and the popup ---------- */
const bot = button('ask-bot', null, open);
bot.innerHTML = BOT; bot.setAttribute('aria-haspopup', 'dialog'); add(bot, el('span', '', 'What are you hiring for?'));
const box = el('dialog', 'ask'); box.setAttribute('aria-labelledby', 'ask-title');
box.innerHTML = `<div class="ask-top"><div class="ask-head">${BOT}<h2 id="ask-title">What are you hiring for?</h2><button class="ask-x" type="button" aria-label="Close">&times;</button></div>
<form class="ask-form"><input type="text" maxlength="200" autocomplete="off" enterkeyhint="search" placeholder="Type a job title" aria-label="Job title"><button type="submit">Search</button></form></div>
<div class="ask-body" tabindex="-1" aria-live="polite"></div>`;
document.body.append(bot, box);
const body = box.querySelector('.ask-body'), input = box.querySelector('input'), go = box.querySelector('form button');

function open() { box.showModal(); if (matchMedia('(pointer: fine)').matches) input.focus(); else body.focus({ preventScroll: true }); }
function close() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return box.close();
  box.classList.add('is-closing'); setTimeout(() => { box.classList.remove('is-closing'); box.close(); }, 160);
}
box.addEventListener('cancel', e => { e.preventDefault(); close(); });
box.querySelector('.ask-x').addEventListener('click', close);
box.addEventListener('mousedown', e => { if (e.target === box) { const r = box.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close(); } });
const fold = () => bot.classList.toggle('is-small', scrollY > 60);
addEventListener('scroll', fold, { passive: true }); fold();

/* Sits a little below the middle. If the spinning icons or the badge under the photo are in the way, it moves down until it is clear of them. */
function place() {
  const orbit = document.querySelector('.orbit-system'), badge = document.querySelector('.hero-badge');
  const small = bot.classList.contains('is-small'); bot.style.transition = 'none'; bot.classList.remove('is-small');
  const w = bot.offsetWidth, h = bot.offsetHeight, left = bot.offsetLeft, right = left + w; if (small) bot.classList.add('is-small');
  let y = innerHeight * 0.58 - h / 2;
  if (orbit) {
    const o = orbit.getBoundingClientRect(), top = o.top + scrollY, reach = o.width / 2 + 30, cx = o.left + o.width / 2, cy = top + o.height / 2;
    const dx = Math.max(left - cx, cx - right, 0);
    if (dx < reach) y = Math.max(y, cy + Math.sqrt(reach * reach - dx * dx));
  }
  if (badge) { const g = badge.getBoundingClientRect(), t = g.top + scrollY; if (left < g.right + 10 && right > g.left - 10 && y + h > t - 10 && y < t + g.height + 12) y = t + g.height + 12; }
  bot.style.setProperty('--ask-y', Math.round(Math.min(y, innerHeight - h - 12) + h / 2) + 'px');
  bot.style.setProperty('--ask-small-y', Math.round(Math.min(y + h / 2, innerHeight - 116)) + 'px');   /* folded: also clear of the back to top arrow */
  requestAnimationFrame(() => { bot.style.transition = ''; });
}
place(); addEventListener('resize', place); addEventListener('load', place); document.fonts?.ready.then(place); setTimeout(place, 1200);

/* ---------- what the popup shows ---------- */
function show(...kids) { body.classList.remove('ask-show'); body.replaceChildren(...kids.filter(Boolean)); body.scrollTop = 0; void body.offsetWidth; body.classList.add('ask-show'); }
const roleButtons = () => add(el('div', 'ask-roles'), ...Object.keys(ROLES).map(r => button('ask-role', r, () => { input.value = r; search(r); })));
function start() { call++; busy(false); input.value = ''; show(el('h3', '', 'Pick a role'), roleButtons()); }
function busy(on) { go.disabled = on; }

const project = ({ id, proof }) => {
  const p = byId[id], a = el('a', 'ask-item'), img = el('img'); a.href = 'projects/' + p.page; img.src = 'images/ask/' + id + '.webp'; img.alt = ''; img.width = 92; img.height = 64;
  return add(el('li'), add(a, img, add(el('div'), el('b', '', p.title), el('span', '', p.proof[proof]))));
};
const history = k => {
  const b = BACKGROUND[k], img = el('img'); img.src = 'images/logos/' + b.logo; img.alt = '';
  return add(el('li'), add(el('div', 'ask-item ask-item--bg'), img, add(el('div'), el('b', '', b.name), el('span', 'ask-when', b.where + ', ' + b.when), el('span', '', b.what))));
};
const listOf = (cls, items) => add(el('ul', cls), ...items);
function result(m, note) {
  if (m.match === 'none') return show(el('h3', '', 'No direct match'), el('p', 'ask-note', 'Hossain’s work is in data, business and web. These roles fit it best.'), add(el('div'), el('h3', '', 'Pick a role'), roleButtons()));
  /* The internship and a degree always show. The best fit comes first. */
  const bg = [...new Set(m.background)]; if (!bg.includes('tdai')) bg.push('tdai'); if (!bg.some(k => BACKGROUND[k].degree)) bg.push('mba');
  const work = bg.filter(k => !BACKGROUND[k].degree), study = bg.filter(k => BACKGROUND[k].degree);
  show(add(el('div', 'ask-fit'), el('p', '', m.role), button('ask-back', 'All roles', () => { start(); body.focus({ preventScroll: true }); })),
    el('p', 'ask-note', note || (m.match === 'partial' ? 'A partial match. This is the closest work and study.' : 'The projects, skills and background that fit this role.')),
    el('h3', '', 'Projects'), listOf('ask-list', m.picks.map(project)),
    m.skills.length && el('h3', '', 'Skills'), m.skills.length && listOf('ask-skills', m.skills.map(s => el('li', '', s))),
    el('h3', '', work.length > 1 ? 'Internship and experience' : 'Internship'), listOf('ask-list', work.map(history)),
    el('h3', '', study.length > 1 ? 'Degrees' : 'Degree'), listOf('ask-list', study.map(history)));
}
const fixed = role => { const [p, s, b] = ROLES[role]; return { match: 'strong', role, picks: p.split(' ').map(x => { const [id, n] = x.split(':'); return { id, proof: +n }; }), skills: s.split(','), background: b.split(' ') }; };

/* Used only when the AI is slow, busy or offline */
function basic(text) {
  const words = text.toLowerCase().match(/[a-z+#]{2,}/g) || [];
  const picks = PROJECTS.map(p => ({ id: p.id, proof: 0, n: words.filter(w => (' ' + p.tags + ' ').includes(' ' + w + ' ')).length })).filter(x => x.n).sort((a, b) => b.n - a.n).slice(0, 4);
  return { match: picks.length ? 'partial' : 'none', role: text, picks, skills: SKILLS.filter(k => words.includes(k.toLowerCase())), background: [] };
}
async function askServer(text, signal) {
  if (window.hirePreview) return window.hirePreview(text, signal);      /* preview pages only */
  const r = await fetch(SERVER, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }), signal });
  if (!r.ok) throw new Error(r.status); return r.json();
}
const seen = new Map(); let call = 0;
async function search(text) {
  text = text.replace(/\s+/g, ' ').trim(); if (!text) return input.focus();
  const me = ++call, key = text.toLowerCase(), role = Object.keys(ROLES).find(r => r.toLowerCase() === key);
  if (role) { busy(false); return result(fixed(role)); }
  if (seen.has(key)) return result(seen.get(key));
  busy(true); const wait = el('p', 'ask-wait'); wait.innerHTML = BOT; show(add(wait, el('span', '', 'Finding the work that fits')));
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), window.hirePreview ? 45000 : 12000);
  try {
    const m = await askServer(text, stop.signal); if (me !== call) return;
    if (!m.role) m.role = text; seen.set(key, m); result(m);
  } catch { if (me === call) { const m = basic(text); result(m, m.match === 'none' ? '' : 'The AI is busy, so this is a simple word match.'); } }
  finally { clearTimeout(timer); if (me === call) busy(false); }
}
box.querySelector('form').addEventListener('submit', e => { e.preventDefault(); search(input.value); });
start();
