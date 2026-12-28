/* "Ask my project": the calculator. The AI (or a ready-made hint) gives a plan: what to measure, how to split it, what to keep.
   Every number a visitor sees is worked out here from the project's own rows. */
const nf = new Intl.NumberFormat('en-AU');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const list = x => Array.isArray(x) ? x : x == null ? [] : [x];
export const and = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
export const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const norm = s => String(s).toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9.]+/g, ' ').trim();

export function fmt(kind, v) {
  if (v == null || !isFinite(v)) return 'n/a';
  if (Math.abs(v) < 1e-9 || (kind === 'r' && Math.abs(v) < 0.005)) v = 0;
  switch (kind) {
    case 'money': return '$' + nf.format(Math.round(v));
    case 'cents': return '$' + v.toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    case 'million': return '$' + v.toLocaleString('en-AU', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + 'm';
    case 'pct': return v === 0 ? '0%' : (v * 100).toFixed(Math.abs(v) < 0.1 ? 2 : 1) + '%';
    case 'r': return v.toFixed(2);
    case 'scaled': return v.toFixed(3);
    case 'rating': return v.toFixed(2);
    case 'dec': return v.toFixed(1);
    case 'secs': return v.toFixed(1) + ' seconds';
    default: return nf.format(Math.round(v));
  }
}
const pct = v => (v * 100).toFixed(1).replace(/^(\d+)\.0$/, '$1') + '%';

/* ---------- data files that already exist on the site are read as they are ---------- */
const ADAPT = {
  rewards(j) {
    const n = j.T.c.length, visits = new Uint16Array(j.C.st.length), month = new Uint8Array(n), weekday = new Uint8Array(n), t0 = Date.UTC(2024, 0, 1);
    for (let i = 0; i < n; i++) { const d = new Date(t0 + j.T.d[i] * 864e5); month[i] = (d.getUTCFullYear() - 2024) * 12 + d.getUTCMonth(); weekday[i] = (d.getUTCDay() + 6) % 7; visits[j.T.c[i]]++; }
    const band = Uint8Array.from(visits, v => v <= 5 ? 0 : v <= 8 ? 1 : v <= 11 ? 2 : v <= 14 ? 3 : 4);
    return { main: { n, member: j.T.c, store: j.T.s, month, weekday, reward: j.T.ty, earned: j.T.pe, redeemed: j.T.pr,
      status: Uint8Array.from(j.T.c, c => j.C.st[c]), visit_band: Uint8Array.from(j.T.c, c => band[c]) } };
  },
  webmkt(j) {
    const col = (rows, i) => rows.map(r => r[i]), t = (rows, names) => Object.fromEntries([['n', rows.length], ...names.map((k, i) => [k, col(rows, i)]).filter(x => x[0])]);
    const main = t(j.A, ['channel', 'device', 'month', 'sessions', 'bounces', 'exits', 'pageviews', 'unique', 'time', '', 'records']);
    main.month = main.month.map(m => m - 4);
    return { main, page: t(j.P, ['channel', 'device', 'page', 'unique', 'sessions', 'bounces']), country: t(j.C, ['channel', 'country', 'unique', 'sessions', 'bounces']), load: t(j.L, ['channel', 'device', 'load']) };
  }
};
const files = new Map();
export function loadData(def, base) {
  if (!def.data) return Promise.resolve({});
  if (!files.has(def.id)) files.set(def.id, fetch(new URL(def.data, base)).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(j => ADAPT[def.id] ? ADAPT[def.id](j) : j).catch(e => { files.delete(def.id); throw e; }));
  return files.get(def.id);
}

/* ---------- reading the plan ---------- */
function find(def, k, raw) {
  const d = def.dims[k], v = norm(raw), names = d.values.map(norm);
  let at = names.indexOf(v); if (at >= 0) return [at];
  const alias = Object.entries(d.alias || {}).find(([a]) => norm(a) === v); if (alias) return find(def, k, alias[1]);
  if (d.time === 'month') {                                    /* "August 2025", "2025-08" */
    const iso = String(raw).match(/^(\d{4})-(\d\d)/), m = iso ? [MONTHS[iso[2] - 1], iso[1]] : v.split(' ');
    at = names.findIndex(n => n.slice(0, 3) === norm(m[0]).slice(0, 3) && n.endsWith(' ' + m[1])); if (at >= 0) return [at];
  }
  if (v.length < 3) return [];
  const hits = names.flatMap((n, i) => (' ' + n + ' ').includes(' ' + v + ' ') ? [i] : []);
  return hits.length ? hits : names.flatMap((n, i) => n.startsWith(v) ? [i] : []);
}
const mapsTo = (table, def, k) => k in table ? null : def.dims[k]?.via && (def.dims[k].via in table) ? def.dims[k].map : undefined;
const has = (T, def, k) => mapsTo(T, def, k) !== undefined;
const code = (T, def, k) => { const m = mapsTo(T, def, k); if (m === null) return i => T[k][i]; const c = T[def.dims[k].via]; return i => m[c[i]]; };

function check(def, data, q) {
  const m = def.measures?.[q?.measure]; if (!m) return { error: 'I could not match that to something this project measures.' };
  const splits = [q.split, q.split2].filter(s => s && s !== 'none' && def.dims[s]).filter((s, i, a) => a.indexOf(s) === i);
  const keep = {}, drop = {};
  for (const [src, out] of [[q.filters, keep], [q.exclude, drop]]) for (const [k, vals] of Object.entries(src || {})) {
    if (!list(vals).length) continue;
    const d = def.dims[k]; if (!d) return { error: 'This data has no “' + String(k).replace(/_/g, ' ').slice(0, 30) + '” to filter by.' };
    const ids = new Set();
    for (const v of list(vals)) {
      const hit = find(def, k, v);
      if (!hit.length) return { error: '“' + String(v).slice(0, 40) + '” is not in this data.', have: { label: d.plural, values: d.values.slice(0, 14), more: d.values.length - 14 } };
      hit.forEach(i => ids.add(i));
    }
    if (ids.size < d.values.length) out[k] = [...ids].sort((a, b) => a - b);
  }
  if (m.not && [...splits, ...Object.keys(keep), ...Object.keys(drop)].includes(m.not)) return { error: m.cannot };
  for (let i = splits.length; i--;) if (keep[splits[i]]?.length === 1) splits.splice(i, 1);   /* nothing to compare */
  /* Two or three named things compared across a longer list: one row for each item in the list, so every pair is visible */
  if (splits.length === 2 && keep[splits[0]]?.length <= 3 && !keep[splits[1]] && def.dims[splits[1]].values.length > 3) splits.reverse();
  const needs = [...splits, ...Object.keys(keep), ...Object.keys(drop)];
  const table = m.tables.find(t => data[t] && needs.every(k => has(data[t], def, k)));
  if (!table) return { error: m.cannot || 'This data can’t split ' + m.label + ' that way.' };
  return { measure: q.measure, m, splits, keep, drop, table, order: q.order === 'lowest' ? 'lowest' : 'highest', limit: +q.limit > 2 ? Math.min(+q.limit, 50) : 0, trend: !!q.trend };
}

/* ---------- adding up ---------- */
function terms(m) { return [...list(m.num), ...list(m.den), ...(m.median ? ['list:' + m.median] : []), ...(m.max ? ['max:' + m.max] : [])]; }
function bag(m) { const b = { rows: 0, count: 0, t: {} }; for (const x of terms(m)) { const t = x.replace(/^-/, ''); b.t[t] = t.startsWith('distinct') ? new Set() : t.startsWith('list') ? [] : t.startsWith('max') ? -Infinity : 0; } return b; }
function add(b, T, i, countCol) {
  b.rows++; b.count += countCol ? T[countCol][i] : 1;
  for (const t in b.t) {
    const [op, rest = ''] = t.split(':'), [col, cond] = rest.split('?');
    if (cond && !(T[cond][i] > 0)) continue;
    if (op === 'count') b.t[t]++; else if (op === 'sum') b.t[t] += T[col][i]; else if (op === 'distinct') b.t[t].add(T[col][i]); else if (op === 'list') b.t[t].push(T[col][i]); else b.t[t] = Math.max(b.t[t], T[col][i]);
  }
}
function value(m, b) {
  if (!b.rows) return null;
  if (m.median) { const a = b.t['list:' + m.median].sort((x, y) => x - y), h = a.length >> 1; return (a.length % 2 ? a[h] : (a[h - 1] + a[h]) / 2) * (m.scale || 1); }
  if (m.max) return b.t['max:' + m.max];
  const sum = a => list(a).reduce((s, x) => { const v = b.t[x.replace(/^-/, '')]; return s + (x[0] === '-' ? -1 : 1) * (v instanceof Set ? v.size : v); }, 0);
  const d = m.den ? sum(m.den) : 1; return d ? sum(m.num) / d * (m.scale || 1) : null;
}

export function run(def, data, q) {
  if (q?.calc && def.calc) return whatIf(def, q.calc);
  const p = check(def, data, q || {}); if (p.error) return p;
  const { m, splits } = p, T = data[p.table], info = def.tables[p.table], n = T.n;
  const tests = [...Object.entries(p.keep).map(([k, ids]) => [code(T, def, k), new Set(ids), true]), ...Object.entries(p.drop).map(([k, ids]) => [code(T, def, k), new Set(ids), false])];
  const A = splits[0] && code(T, def, splits[0]), B = splits[1] && code(T, def, splits[1]);
  const all = bag(m), every = bag(m), G = new Map(); let left = 0, whole = 0;
  for (let i = 0; i < n; i++) {
    const w = info.count ? T[info.count][i] : 1; whole += w;
    if (tests.length) add(every, T, i, info.count);
    if (!tests.every(([f, ids, yes]) => ids.has(f(i)) === yes)) continue;
    left += w; const a = A ? A(i) : 0, b = B ? B(i) : 0; if (a == null || a < 0 || b == null || b < 0) continue;
    add(all, T, i, info.count); if (!A) continue;
    if (!G.has(a)) G.set(a, { at: a, b: bag(m), sub: new Map() });
    const g = G.get(a); add(g.b, T, i, info.count);
    if (B) { if (!g.sub.has(b)) g.sub.set(b, bag(m)); add(g.sub.get(b), T, i, info.count); }
  }
  if (info.whole) whole = info.whole;
  if (!all.rows) return { error: 'Nothing in the data matches those filters.' };
  const name = (k, i) => def.dims[k].values[i] ?? String(i);
  let rows = [...G.values()].map(g => ({ at: g.at, label: name(splits[0], g.at), value: value(m, g.b), count: g.b.count,
    sub: B && [...g.sub].map(([j, b]) => ({ at: j, label: name(splits[1], j), value: value(m, b), count: b.count })).filter(x => x.value != null) })).filter(r => r.value != null);
  const filtered = tests.length > 0, total = m.noTotal && !(m.den) ? null : (!filtered && m.total) || value(m, all);
  const ranked = [...rows].sort((a, b) => b.value - a.value || a.at - b.at), dim = def.dims[splits[0]], ordered = !!dim?.ordered;
  rows = ordered ? [...rows].sort((a, b) => a.at - b.at) : p.order === 'lowest' ? [...ranked].reverse() : ranked;
  const o = { def, plan: p, m, dim, dim2: def.dims[splits[1]], rows, ranked, ordered, total, grand: filtered ? m.total || value(m, every) : null, left, whole, info, count: all.count };
  o.answer = B ? sentence2(o) : sentence(o); o.points = B ? o.more : points(o); o.steps = steps(o); o.notes = notes(o, data);
  return o;
}

/* ---------- saying it in plain English ---------- */
function where(def, p, all) {
  const say = (k, ids, no) => { const d = def.dims[k], names = ids.map(i => d.values[i]), run = d.ordered && ids.length > 2 && ids[ids.length - 1] - ids[0] === ids.length - 1, t = run ? names[0] + ' to ' + names[names.length - 1] : names.length > 5 ? names.length + ' ' + d.plural : and(names); return (no ? 'outside ' : (d.prep ?? 'in') + ' ') + t + (d.after && names.length <= 5 ? ' ' + d.after : ''); };
  return [...Object.entries(p.keep).filter(([k]) => all || !p.splits.includes(k)).map(([k, ids]) => say(k, ids)), ...Object.entries(p.drop).map(([k, ids]) => say(k, ids, true))].join(' ').replace(/\s+/g, ' ');
}
const who = (o, v) => { const n = o.ranked.filter(r => r.value === v).map(r => o.dim.word ? o.dim.word.replace('*', r.label) : r.label); return n.length > 4 ? n.length + ' ' + o.dim.plural : and(n); };
function sentence(o) {
  const { m, plan: p, ranked: R } = o, F = v => fmt(m.kind, v), s = where(o.def, p), tail = s ? ' ' + s : '';
  if (!o.dim) {
    if (m.add && o.grand && o.grand !== o.total) return `${cap(m.label)}${tail}: ${F(o.total)}. That is ${pct(o.total / o.grand)} of the ${F(o.grand)} total.`;
    if (!m.add && !m.noTotal && o.grand != null && o.grand !== o.total) return `${cap(m.label)}${tail}: ${F(o.total)}, against ${F(o.grand)} overall.`;
    return `${cap(m.label)}${tail}: ${F(o.total)}.`;
  }
  const hi = R[0], lo = R[R.length - 1];
  if (R.length === 1) return `${cap(m.label)}${tail} for ${hi.label}: ${F(hi.value)}.`;
  if (hi.value === lo.value) return `${cap(m.label)}${tail} is the same in every ${o.dim.label}: ${F(hi.value)}.`;
  const share = v => m.add && !m.noShare && o.total && !o.dim.time ? `, or ${pct(v / o.total)} of ${s ? 'that' : 'the'} total` : '';
  if (R.length === 2 && o.dim.time) { const [a, b] = [...R].sort((x, y) => x.at - y.at), up = b.value > a.value, ch = ` That is ${up ? 'up' : 'down'} ${m.kind === 'pct' ? gap(m, a.value, b.value) : pct(Math.abs(b.value / a.value - 1))}.`; return `${cap(m.name || m.label)}${tail} ${m.many || m.low === 'the fewest' ? 'were' : 'was'} ${F(a.value)} in ${a.label} and ${F(b.value)} in ${b.label}.${ch}`; }
  const at = r => r.label;
  if (p.trend && o.dim.time && R.length > 2) { const [a, b] = [o.rows[0], o.rows[o.rows.length - 1]]; return `${cap(m.name || m.label)}${tail} went from ${F(a.value)} in ${at(a)} to ${F(b.value)} in ${at(b)}.`; }
  if (R.length === 2) { const [x, y, w] = p.order === 'lowest' ? [lo, hi, 'lower'] : [hi, lo, 'higher'], sh = v => m.add && !m.noShare && o.total ? ` (${pct(v / o.total)})` : ''; return `${cap(who(o, x.value))} ${m.verb || (o.dim.many ? 'have' : 'has')} ${m.add && w === 'higher' && m.high ? 'more' : m.add && m.low && w === 'lower' ? 'fewer' : (/^[aeiou]/.test(w) ? 'an ' : m.many ? '' : 'a ') + w} ${m.name || m.label}${tail} than ${who(o, y.value)}: ${F(x.value)}${sh(x.value)} against ${F(y.value)}${sh(y.value)}.`; }
  const has = v => m.verb ? ` ${m.verb} ` : R.filter(r => r.value === v).length > 1 || o.dim.many ? ' have ' : ' has ';
  if (p.order === 'lowest') return `${cap(who(o, lo.value))}${has(lo.value)}${m.low || 'the lowest'} ${m.name || m.label}${tail}: ${F(lo.value)}${share(lo.value)}.`;
  return `${cap(who(o, hi.value))}${has(hi.value)}${m.high || 'the highest'} ${m.name || m.label}${tail}: ${F(hi.value)}${share(hi.value)}.`;
}
function points(o) {
  const { m, ranked: R, dim, plan: p } = o, F = v => fmt(m.kind, v), out = [];
  if (!dim && m.kind === 'r') return [o.total >= 0.7 ? 'That is a strong link. The same people choose both.' : o.total >= 0.4 ? 'That is a moderate link.' : 'That is no real link. Choosing one says little about the other.'];
  if (!dim || R.length < 2) return out;
  const hi = R[0], lo = R[R.length - 1], low = p.order === 'lowest';
  if (m.over && p.keep.item && dim === o.def.dims.matched_with) { const yes = R.filter(r => r.value >= m.over).map(r => r.label); return [yes.length ? `The project would recommend ${and(yes)}.` : `No show reaches ${m.over.toFixed(2)}, so there is no close match.`]; }
  if (hi.value === lo.value) return out;
  if (R.length === 2) {
    if (!dim.time) out.push(m.add && lo.value > 0 && hi.value / lo.value >= 1.05 ? `${cap(who(o, hi.value))} ${dim.many ? 'are' : 'is'} ${(hi.value / lo.value).toFixed(1)} times ${who(o, lo.value)}.` : `The gap is ${gap(m, lo.value, hi.value)}.`);
    if (!m.add && !m.noTotal && o.total != null) out.push(`${o.left < o.whole ? 'Together, the figure' : 'The overall figure'} is ${F(o.total)}.`);
    return out;
  }
  if (dim.time && p.trend) { out.push(`Highest: ${who(o, hi.value)}, at ${F(hi.value)}.`, `Lowest: ${who(o, lo.value)}, at ${F(lo.value)}.`); return out; }
  if (low) out.push(`At the other end, ${who(o, hi.value)}: ${F(hi.value)}.`);
  else { const two = R.find(r => r.value < hi.value); if (two && !o.ordered && two.value !== lo.value) out.push(`Next: ${who(o, two.value)}, at ${F(two.value)}.`); if (R.length <= 30) out.push(`${m.low ? cap(m.low.replace(/^the /, '')) : 'Lowest'}: ${who(o, lo.value)}, at ${F(lo.value)}.`); }
  if (m.add && !m.noShare && !o.ordered && R.length >= 6 && o.total) out.push(`The top 3 ${dim.plural} together make up ${pct((R[0].value + R[1].value + R[2].value) / o.total)} of the total.`);
  if (!m.add && o.total != null && !m.noTotal) { const over = R.filter(r => r.value > o.total).length; out.push(`${o.left < o.whole ? 'Together, the figure' : 'The overall figure'} is ${F(o.total)}. ${over} of ${R.length} ${dim.plural} ${over === 1 ? 'is' : 'are'} above it.`); }
  return out;
}
const gap = (m, a, b) => { if (m.kind !== 'pct') return fmt(m.kind, Math.abs(b - a)); const n = Math.min(Math.abs(a), Math.abs(b)) < 0.1 ? 2 : 1; return Math.abs((b * 100).toFixed(n) - (a * 100).toFixed(n)).toFixed(n) + ' percentage points'; };
function sentence2(o) {
  const { rows, m, dim, dim2, plan: p } = o, low = p.order === 'lowest', best = rows.map(r => ({ r, b: [...r.sub].sort((x, y) => low ? x.value - y.value : y.value - x.value)[0] })).filter(x => x.b);
  rows.forEach(r => { r.best = best.find(x => x.r === r)?.b; });
  const tie = x => x.r.sub.filter(y => y.value === x.b.value).length > 1, clear = best.filter(x => !tie(x)), groups = {};
  clear.forEach(x => { (groups[x.b.label] ||= []).push(x.r.label); });
  const order = Object.entries(groups).sort((a, b) => b[1].length - a[1].length); if (!order.length) return `Every ${dim.label} is a tie.`;
  const [top, inn] = order[0], word = (low ? m.low || 'the lowest' : m.high || 'the highest') + ' ' + (m.name || m.label), s = where(o.def, p), tail = s ? ' ' + s : '', say = l => dim2.word ? dim2.word.replace('*', l) : l, v = m.verb || (dim2.many ? 'have' : 'has');
  const apart = order.length > 1 && inn.length === 1;
  o.more = order.slice(apart ? 0 : 1, apart ? 6 : 4).map(([l, w]) => `${dim.prep === 'at' ? 'At' : 'In'} ${w.length > 4 ? w.length + ' ' + dim.plural : and(w)}, the ${low ? 'lowest' : 'leader'} is ${say(l)}.`);
  const ties = best.filter(tie).map(x => x.r.label); if (ties.length) o.more.push(ties.length > 4 ? `${ties.length} ${dim.plural} are tied.` : `Tied: ${and(ties)}.`);
  if (apart) return `Each ${dim.label} has a different ${low ? 'lowest' : 'leading'} ${dim2.label}${tail}.`;
  return inn.length === best.length ? `${cap(say(top))} ${v} ${word} in every ${dim.label}${tail}.` : `${cap(say(top))} ${v} ${word} in ${inn.length} of ${best.length} ${dim.plural}${tail}.`;
}
function steps(o) {
  const { plan: p, info, def, m } = o, u = info.unit, w = where(def, p, true);
  if (info.steps) return [...info.steps, w && `Kept only the ${u} ${w}.`, o.dim && `Sorted from ${p.order === 'lowest' ? 'weakest to strongest' : 'strongest to weakest'}.`].filter(Boolean);
  const out = [`Started with all ${nf.format(o.whole)} ${u}.`], s = where(def, p, true);
  if (s) out.push(`Kept only the ${u} ${s}. That leaves ${nf.format(o.left)}.`);
  if (o.dim) out.push(`Grouped them by ${o.dim.label}${o.dim2 ? ', then by ' + o.dim2.label : ''}.`);
  out.push(cap(m.how) + (o.dim ? ` for each ${o.dim2 ? 'pair' : o.dim.label}` : '') + '.');
  if (o.dim && !o.ordered) out.push(`Sorted from ${p.order === 'lowest' ? 'lowest to highest' : 'highest to lowest'}.`);
  return out;
}
function notes(o, data) {
  const { def, plan: p, m, info } = o, out = [], used = [...p.splits, ...Object.keys(p.keep), ...Object.keys(p.drop)];
  if (info.note) out.push(info.note); if (m.note) out.push(m.note);
  for (const k of used) if (def.dims[k].note) out.push(def.dims[k].note);
  if (m.den && !m.noSmall) { const few = o.rows.filter(r => r.count < (m.small || 20)); if (few.length && few.length < 6) out.push(`${and(few.map(r => r.label))} ${few.length === 1 ? 'has' : 'have'} only a few ${info.unit}, so ${few.length === 1 ? 'that figure moves' : 'those figures move'} easily.`); else if (few.length) out.push(`${few.length} of these ${o.dim.plural} have fewer than ${m.small || 20} ${info.unit}, so their figures move easily.`); }
  return [...new Set(out)];
}

/* ---------- Cochlear: "what if" on the valuation ---------- */
function whatIf(def, c) {
  const k = def.calc, num = (v, d) => v != null && v !== '' && isFinite(+v) ? +v : d;
  const worth = (r, g) => r > g ? k.d1 / ((r - g) / 100) / k.shares : null, F = v => v == null ? 'No valid value' : fmt('cents', v);
  const g = num(c.g, k.g), base = worth(k.r, k.g), rs = list(c.r).map(Number).filter(v => v > 0 && v < 60).slice(0, 8), gs = list(c.g).length > 1 ? list(c.g).map(Number).filter(isFinite).slice(0, 8) : null;
  const r1 = rs[0] ?? k.r, rows = gs ? gs.map(x => ({ label: 'g = ' + x + '%', value: worth(r1, x) })) : (rs.length > 1 ? rs : [r1]).map(x => ({ label: 'r = ' + +x.toFixed(4) + '%', value: worth(x, g) }));
  const m = { kind: 'cents', label: 'value per share' }, one = rows.length === 1;
  const answer = one ? (rows[0].value == null ? `With r at ${r1}% and g at ${+g.toFixed(4)}%, the model gives no valid value, because r must be larger than g.` : `With r at ${r1}% and g at ${+g.toFixed(4)}%, the model values one share at ${F(rows[0].value)}, against ${F(base)} in the project.`)
    : `The value moves from ${F(rows[0].value)} at ${rows[0].label} to ${F(rows[rows.length - 1].value)} at ${rows[rows.length - 1].label}.`;
  return { def, m, plan: { splits: one ? [] : ['r'], keep: {}, drop: {} }, dim: one ? null : { label: gs ? 'growth rate' : 'required return', plural: 'rates' }, rows, ranked: rows, ordered: true, total: rows[0].value, answer,
    points: [`The market price was ${F(k.price)} on 30 June 2026.`, 'A small change in the gap between r and g changes the value a lot.'],
    steps: [`Took the forecast FY2027 free cash flow, $${k.d1.toFixed(1)}m.`, 'Divided it by r minus g to value the whole company.', `Divided that by ${k.shares} million shares.`], notes: ['This shows how the model behaves. It isn’t financial advice.'] };
}
