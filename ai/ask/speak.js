/* Turns a typed answer into something short that is easy to follow by ear. Same facts, same numbers, no new ones. */
const round = v => v >= 1e9 ? [+(v / 1e9).toFixed(1), ' billion'] : v >= 1e6 ? [+(v / 1e6).toFixed(2), ' million'] : v >= 1e4 ? [Math.round(v / 1e3), ' thousand'] : [v, ''];
const BIG = { k: ' thousand', m: ' million', b: ' billion' };

export function sayable(t) {
  const out = String(t)
    .replace(/[“”"]/g, '').replace(/[’]/g, "'").replace(/\s*→\s*/g, ' to ').replace(/\s*&\s*/g, ' and ').replace(/÷/g, 'divided by').replace(/−/g, 'minus')
    .replace(/\((?=[^)]*,)([^)]*)\)/g, ', $1,').replace(/\bPick Up\/Delivery\b/gi, 'pick up and delivery').replace(/\((\$?[\d.,]+%?)\)/g, ', or $1,').replace(/\(([^)]*)\)/g, '$1')
    .replace(/(\w)\/(\w)/g, '$1 and $2').replace(/\bFY(\d{4})\b/g, 'financial year $1').replace(/\bIMDb\b/g, 'I M D B').replace(/\bK-means\b/gi, 'kay means').replace(/\bUSA\b/g, 'U.S.A.').replace(/\bUK\b/g, 'U.K.').replace(/\b(\d+)g\b/g, '$1 grams')
    .replace(/(\d)\s*[–-]\s*(?=\$?\d)/g, '$1 to ')
    .replace(/\$([\d.,]+) (million|billion)/g, '$1 $2 dollars').replace(/\bk = /g, 'k equals ').replace(/ \/ /g, ' and ')
    /* money: $3.19M, $299.0m, $1,165,603 */
    .replace(/(-|minus )?\$([\d,]+(?:\.\d+)?)([kmb])?\b/gi, (_, neg, n, s) => { const v = +n.replace(/,/g, ''), m = neg ? 'minus ' : ''; if (s) return m + +v.toFixed(2) + BIG[s.toLowerCase()] + ' dollars'; if (v >= 1e4) { const [r, w] = round(v); return m + 'about ' + r + w + ' dollars'; } const [d, c] = n.replace(/,/g, '').split('.'); return m + d + ' dollars' + (+c ? ' and ' + +c.padEnd(2, '0').slice(0, 2) + ' cents' : ''); })
    .replace(/\b(\d+(?:\.\d+)?)([KM])\b/g, (_, n, s) => +n + BIG[s.toLowerCase()])
    /* counts: 148,407 becomes about 148 thousand. Under ten thousand stays exact. */
    .replace(/\b\d{1,3}(?:,\d{3})+\b/g, n => { const v = +n.replace(/,/g, ''), [r, w] = round(v); return v >= 1e4 && v % 1000 ? 'about ' + r + w : v >= 1e4 ? r + w : String(v); })
    .replace(/(\d)\.(\d*?)0+(?=%|\b)(?!\d)/g, (m, a, b) => b ? a + '.' + b : a)
    .replace(/%/g, ' percent').replace(/\br = /g, 'r equals ').replace(/\babout about\b/g, 'about').replace(/\s+([.,?!])/g, '$1').replace(/,\s*([.,:])/g, '$1').replace(/\b1 dollars\b/g, '1 dollar').replace(/\.\.+/g, '.').replace(/\s+/g, ' ').trim();
  return out.charAt(0).toUpperCase() + out.slice(1);
}

const LIMIT = 300;
function short(parts) {
  let out = ''; for (const p of parts.filter(Boolean)) { const s = sayable(p).replace(/([^.!?])$/, '$1.'); if (out && out.length + s.length > LIMIT) break; out += (out ? ' ' : '') + s; }
  if (out.length > 420) { const cut = out.slice(0, 420), at = cut.lastIndexOf('. '); out = at > 80 ? cut.slice(0, at + 1) : cut.slice(0, cut.lastIndexOf(' ')) + '.'; }
  return out;
}
const list = a => a.length < 2 ? a[0] || '' : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];

/* r is the checked reply the typed version uses. o is the worked-out data answer, when there is one. */
export function speech(def, r, o, projects) {
  if (o?.error) return short([o.error, 'You could ask about ' + list(Object.values(def.dims || {}).filter(d => !d.only).slice(0, 3).map(d => d.label)) + ' instead.']);
  if (r.kind === 'data') return short([o.answer, o.points?.[0]]);
  if (r.kind === 'project') { const s = def.case[r.section] || def.case.happening; return r.answer ? short([r.answer, ...(r.points || []).slice(0, 2)]) : short([s.lead, ...s.points.slice(0, 2)]); }
  if (r.kind === 'site') {
    const ps = (r.projects || []).map(id => projects.find(p => p.id === id)?.title).filter(Boolean), sk = (r.skills || []).slice(0, 4);
    return short([ps.length ? `Hossain also worked on ${list(ps)}.` : '', sk.length ? `His skills include ${list(sk)}.` : '', ps.length || sk.length ? 'You can find the details on his home page.' : 'You can read more about Hossain, and contact him, on his home page.']);
  }
  if (r.kind === 'not_covered') return short([r.answer || "This project's data doesn't cover that.", 'Is there something else you would like to know about it?']);
  return `Sorry, that isn't related to this project. I can help with the ${sayable(def.title)}, or with Hossain's other projects and skills.`;
}
export const LINES = {
  hello: def => `Hi. What would you like to know about the ${sayable(def.title)}?`,
  again: () => "Sorry, I didn't catch that. Could you say it again?",
  thanks: () => "You're welcome. Ask me anything else about this project.",
  bye: () => 'Thanks for stopping by. Goodbye.'
};
