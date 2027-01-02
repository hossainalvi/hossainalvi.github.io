/* Formulas for the Data Lab. One small reader for two jobs:
   - formula columns, Excel style, worked out on each row:  IF(amount > 500, "High", "Low")
   - measures, DAX style, worked out on a group of rows:    CALCULATE(SUM(Sales[Amount]), Sales[Channel] = "Online")
   Only the functions listed in HELP are supported. Nothing typed here is ever run as code. */
window.Calc = (() => {
  const plain = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
  class Oops extends Error {}
  const fail = t => { throw new Oops(t); };

  /* ---------- reading ---------- */
  function tokens(text) {
    const re = /\s*(?:(\d+(?:\.\d+)?)|"((?:[^"]|"")*)"|'([^']*)'|\[([^\]]+)\]|([A-Za-z_][\w.]*)|(<=|>=|<>|!=|&&|\|\||==|[-+*/^&=<>(),]))/gy, out = []; let m, at = 0; text = text.trim();
    while (at < text.length) { re.lastIndex = at; m = re.exec(text); if (!m) fail(/^["'\[]/.test(text.slice(at).trim()) ? 'A quote or bracket is not closed.' : `“${text.slice(at).trim()[0]}” can’t be used here.`); at = re.lastIndex; out.push(m[1] ? { t: 'n', v: +m[1] } : m[2] != null ? { t: 's', v: m[2].replace(/""/g, '"') } : m[3] != null ? { t: 'q', v: m[3] } : m[4] ? { t: 'b', v: m[4].trim() } : m[5] ? { t: 'i', v: m[5] } : { t: 'o', v: m[6] === '!=' ? '<>' : m[6] === '==' ? '=' : m[6] }); if (!text.slice(at).trim()) break; } return out;
  }
  function parse(text) {
    const T = tokens(text); let p = 0; if (!T.length) fail('Write a formula first.'); const is = v => T[p]?.t === 'o' && T[p].v === v, eat = v => is(v) ? (p++, true) : false, need = v => eat(v) || fail(v === ')' ? 'A closing bracket ) is missing.' : `“${v}” is missing.`);
    const LV = [['||'], ['&&'], ['=', '<>', '<', '>', '<=', '>='], ['&'], ['+', '-'], ['*', '/'], ['^']];
    const level = n => { if (n === LV.length) return unary(); let a = level(n + 1); while (T[p]?.t === 'o' && LV[n].includes(T[p].v)) { const o = T[p++].v; a = { k: 'op', o, a, b: level(n + 1) }; } return a; };
    const unary = () => eat('-') ? { k: 'neg', a: unary() } : eat('+') ? unary() : atom();
    const atom = () => { const t = T[p++]; if (!t) fail('The formula stops too early.'); if (t.t === 'n' || t.t === 's') return { k: 'v', v: t.v }; if (t.t === 'b') return { k: 'col', name: t.v }; if (t.t === 'o' && t.v === '(') { const a = level(0); need(')'); return a; }
      if (t.t === 'i' || t.t === 'q') { if (T[p]?.t === 'b') return { k: 'col', table: t.v, name: T[p++].v }; if (t.t === 'i' && eat('(')) { const a = []; if (!is(')')) do a.push(level(0)); while (eat(',')); need(')'); return { k: 'fn', f: t.v.toUpperCase(), a }; } if (/^(true|false)$/i.test(t.v)) return { k: 'v', v: /^true$/i.test(t.v) }; return { k: t.t === 'q' ? 'quoted' : 'word', name: t.v }; } fail(`“${t.v}” is in the wrong place.`); };
    const a = level(0); if (p < T.length) fail(`Something is missing before “${T[p].v}”.`); return a;
  }
  const num = v => v == null || v === '' ? 0 : typeof v === 'boolean' ? +v : typeof v === 'number' ? v : isNaN(v) ? fail(`“${v}” is text, so it can’t be used in a sum.`) : +v;
  function op(o, a, b) {
    switch (o) { case '+': return num(a) + num(b); case '-': return num(a) - num(b); case '*': return num(a) * num(b); case '/': return num(b) === 0 ? null : num(a) / num(b); case '^': return num(a) ** num(b); case '&': return String(a ?? '') + String(b ?? ''); case '&&': return !!a && !!b; case '||': return !!a || !!b; }
    if (typeof a === 'string' && typeof b === 'string') { a = a.toLowerCase(); b = b.toLowerCase(); } else if (typeof a === 'number' && typeof b === 'string' && b !== '' && !isNaN(b)) b = +b; else if (typeof b === 'number' && typeof a === 'string' && a !== '' && !isNaN(a)) a = +a;
    switch (o) { case '=': return (a ?? '') === (b ?? ''); case '<>': return (a ?? '') !== (b ?? ''); case '<': return a < b; case '>': return a > b; case '<=': return a <= b; default: return a >= b; }
  }
  const find = (cols, name) => { const k = plain(name), i = cols.findIndex(c => plain(c) === k); return i; };
  const ROWF = { IF: 3, AND: 9, OR: 9, NOT: 1, ROUND: 2, ABS: 1, MIN: 9, MAX: 9, UPPER: 1, LOWER: 1, LEFT: 2, RIGHT: 2, LEN: 1, TRIM: 1, CONCAT: 9, CONCATENATE: 9, ISBLANK: 1 };
  const rnd = (v, d) => { const p = 10 ** num(d ?? 0); return Math.round((num(v) + Number.EPSILON) * p) / p; };

  /* ---------- a value for one row ---------- */
  function onRow(n, r, cols) {
    const go = x => onRow(x, r, cols);
    switch (n.k) {
      case 'v': return n.v; case 'neg': return -num(go(n.a)); case 'op': return op(n.o, go(n.a), go(n.b));
      case 'col': case 'word': case 'quoted': { if (n.ix == null || n.of !== cols) { n.ix = find(cols, n.name); n.of = cols; } if (n.ix < 0) { if (n.k === 'quoted') return n.name; fail(`There is no column called “${n.name}”.`); } return r[n.ix]; }
      case 'fn': { const a = n.a; switch (n.f) { case 'IF': if (a.length < 2) fail('IF needs a test and an answer.'); return go(a[0]) ? go(a[1]) : a[2] ? go(a[2]) : null; case 'AND': return a.every(x => go(x)); case 'OR': return a.some(x => go(x)); case 'NOT': return !go(a[0]); case 'ROUND': return rnd(go(a[0]), a[1] && go(a[1])); case 'ABS': return Math.abs(num(go(a[0]))); case 'MIN': return Math.min(...a.map(x => num(go(x)))); case 'MAX': return Math.max(...a.map(x => num(go(x)))); case 'UPPER': return String(go(a[0]) ?? '').toUpperCase(); case 'LOWER': return String(go(a[0]) ?? '').toLowerCase(); case 'LEFT': return String(go(a[0]) ?? '').slice(0, a[1] ? num(go(a[1])) : 1); case 'RIGHT': { const s = String(go(a[0]) ?? ''), k = a[1] ? num(go(a[1])) : 1; return k ? s.slice(-k) : ''; } case 'LEN': return String(go(a[0]) ?? '').length; case 'TRIM': return String(go(a[0]) ?? '').trim(); case 'CONCAT': case 'CONCATENATE': return a.map(x => go(x) ?? '').join(''); case 'ISBLANK': { const v = go(a[0]); return v == null || v === ''; } } fail(`${n.f} isn’t supported in a formula column.`); }
    }
  }

  /* ---------- a value for a group of rows ----------
     X = { rows, cols, all, f: {column: test}, measures, tables, deep } */
  const AGG = ['SUM', 'AVERAGE', 'MIN', 'MAX', 'COUNT', 'COUNTA', 'DISTINCTCOUNT'];
  function column(n, X) { if (n?.k !== 'col' || !n.table) fail('Write the column as Table[Column], for example Sales[Amount].'); if (!X.tables.some(t => plain(t) === plain(n.table))) fail(`There is no table called “${n.table}”.`); const i = find(X.cols, n.name); if (i < 0) fail(`“${n.name}” isn’t in your data. Check the name, or tick it in the Model.`); return i; }
  const table = (n, X) => { const t = n?.k === 'word' || n?.k === 'quoted' ? n.name : null; if (!t || !X.tables.some(x => plain(x) === plain(t))) fail('Write a table name here, for example Sales.'); return t; };
  function onRows(n, X) {
    const go = x => onRows(x, X);
    switch (n.k) {
      case 'v': return n.v; case 'neg': return -num(go(n.a)); case 'op': return op(n.o, go(n.a), go(n.b));
      case 'word': case 'quoted': fail(`“${n.name}” needs more. Try ${n.name}[Column] or [A measure].`);
      case 'col': { if (n.table) fail(`${n.table}[${n.name}] is a whole column. Put it inside something like SUM( ).`); const m = X.measures.find(m => plain(m.name) === plain(n.name)); if (!m) fail(`There is no measure called [${n.name}].`); if (X.deep > 12) fail('These measures point at each other in a circle.'); return onRows(read(m.text).body, { ...X, deep: (X.deep || 0) + 1 }); }
      case 'fn': {
        const a = n.a; if (AGG.includes(n.f)) { const i = column(a[0], X); let s = 0, c = 0, lo = Infinity, hi = -Infinity; const set = n.f === 'DISTINCTCOUNT' ? new Set() : null; for (const r of X.rows) { const v = r[i]; if (v == null || v === '') continue; if (set) { set.add(v); continue; } if (n.f === 'COUNTA') { c++; continue; } if (typeof v !== 'number') { if (n.f === 'COUNT') { c++; continue; } fail(`${n.f} needs a number column. “${a[0].name}” is text.`); } c++; s += v; if (v < lo) lo = v; if (v > hi) hi = v; } return set ? set.size : /^COUNT/.test(n.f) ? c : !c ? null : n.f === 'SUM' ? s : n.f === 'AVERAGE' ? s / c : n.f === 'MIN' ? lo : hi; }
        switch (n.f) {
          case 'COUNTROWS': table(a[0], X); return X.rows.length;
          case 'DIVIDE': { if (a.length < 2) fail('DIVIDE needs two values.'); const b = num(go(a[1])); return b === 0 ? a[2] ? go(a[2]) : null : num(go(a[0])) / b; }
          case 'ROUND': return rnd(go(a[0]), a[1] && go(a[1])); case 'ABS': return Math.abs(num(go(a[0]))); case 'IF': return go(a[0]) ? go(a[1]) : a[2] ? go(a[2]) : null; case 'AND': return !!go(a[0]) && !!go(a[1]); case 'OR': return !!go(a[0]) || !!go(a[1]); case 'NOT': return !go(a[0]); case 'BLANK': return null;
          case 'SUMX': case 'AVERAGEX': { table(a[0], X); if (!a[1]) fail(`${n.f} needs a table and a formula.`); let s = 0, c = 0; for (const r of X.rows) { const v = onRow(a[1], r, X.cols); if (v != null) { s += num(v); c++; } } return !c ? null : n.f === 'SUMX' ? s : s / c; }
          case 'CALCULATE': { if (!a.length) fail('CALCULATE needs something to work out.'); let f = { ...X.f }; for (const t of a.slice(1)) { if (t.k === 'fn' && /^(ALL|REMOVEFILTERS)$/.test(t.f)) { if (!t.a.length || t.a[0].k !== 'col') { if (t.a.length) table(t.a[0], X); f = {}; } else t.a.forEach(c => { delete f[X.cols[column(c, X)]]; }); continue; } const names = new Set(), walk = x => { if (x.k === 'col') names.add(column(x, X)); if (x.a && !Array.isArray(x.a)) walk(x.a); if (Array.isArray(x.a)) x.a.forEach(walk); if (x.b) walk(x.b); }; walk(t); if (names.size !== 1) fail('Each filter in CALCULATE should use one column, such as Sales[Channel] = "Online".'); const i = [...names][0]; f[X.cols[i]] = v => { const r = []; r[i] = v; return !!onRow(t, r, X.cols); }; }
            const ks = Object.keys(f).map(k => [X.cols.indexOf(k), f[k]]).filter(k => k[0] >= 0), rows = ks.length ? X.all.filter(r => ks.every(([i, t]) => t(r[i]))) : X.all; return onRows(a[0], { ...X, rows, f }); }
        } fail(`${n.f} isn’t supported yet. See the list of functions.`);
      }
    }
  }
  const memo = new Map();
  /* "Total Sales = SUM(Sales[Amount])" or just the part after the equals sign */
  function read(text) { if (memo.has(text)) return memo.get(text); const m = /^\s*([^=()\[\]"<>]+?)\s*=(?!=)\s*([\s\S]+)$/.exec(text), o = { name: m ? m[1].trim() : '', body: parse(m ? m[2] : text) }; if (memo.size > 200) memo.clear(); memo.set(text, o); return o; }
  const wrap = f => { try { const v = f(); return { v: typeof v === 'number' && !isFinite(v) ? null : v }; } catch (e) { return { err: e instanceof Oops ? e.message : 'That formula didn’t work. Check the brackets and commas.' }; } };
  return {
    read: t => wrap(() => read(t)), row: (t, r, cols) => wrap(() => { const v = onRow(parse(t), r, cols); return typeof v === 'boolean' ? v ? 'Yes' : 'No' : v; }),
    column(t, rows, cols) { return wrap(() => { const n = parse(t); return rows.map(r => { const v = onRow(n, r, cols); return typeof v === 'boolean' ? v ? 'Yes' : 'No' : typeof v === 'number' ? isFinite(v) ? +v.toFixed(6) : null : v; }); }); },
    measure: (t, X) => wrap(() => { const v = onRows(read(t).body, X); return typeof v === 'boolean' ? +v : v; }),
    adds: t => /^[^=]*=?\s*(SUM|COUNT|COUNTROWS|SUMX)\([^()]*\)\s*$/i.test(t),
    HELP: { measure: ['SUM', 'AVERAGE', 'MIN', 'MAX', 'COUNT', 'COUNTROWS', 'DISTINCTCOUNT', 'DIVIDE', 'CALCULATE', 'ALL', 'SUMX', 'AVERAGEX', 'IF', 'ROUND'], row: ['IF', 'AND', 'OR', 'NOT', 'ROUND', 'ABS', 'UPPER', 'LOWER', 'LEFT', 'RIGHT', 'LEN', 'TRIM', 'CONCAT', 'ISBLANK'] }
  };
})();
