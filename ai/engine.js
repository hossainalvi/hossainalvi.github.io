/* Everyday Rewards query engine. The AI only chooses a plan (measure, split, filters).
   Every number a visitor sees from the data is calculated here. */
(function (root) {
  const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  const BANDS = ['1 to 5 visits','6 to 8 visits','9 to 11 visits','12 to 14 visits','15 or more visits'];
  const band = n => n <= 5 ? 0 : n <= 8 ? 1 : n <= 11 ? 2 : n <= 14 ? 3 : 4;

  const MEASURES = {
    points_earned:        { label: 'points earned', kind: 'int' },
    points_redeemed:      { label: 'points redeemed', kind: 'int', typed: true },
    points_unused:        { label: 'unused points', kind: 'int' },
    redemption_rate:      { label: 'redemption rate', kind: 'pct', ratio: true },
    transactions:         { label: 'visits', kind: 'int' },
    redemptions:          { label: 'visits with a redemption', kind: 'int', typed: true },
    redemption_visit_rate:{ label: 'share of visits with a redemption', kind: 'pct', ratio: true },
    average_points_earned:{ label: 'average points per visit', kind: 'dec', ratio: true },
    members:              { label: 'members who shopped', kind: 'int', people: true },
    never_redeemed:       { label: 'members who never redeemed', kind: 'int', people: true },
    never_redeemed_rate:  { label: 'share of members who never redeemed', kind: 'pct', ratio: true, people: true }
  };
  const SPLITS = {
    store: 'store', year: 'year', month_of_year: 'calendar month', month: 'month', weekday: 'day of the week',
    reward_type: 'reward type', member_status: 'membership status', visit_band: 'how often members shopped in two years'
  };
  const TIME = ['month', 'month_of_year', 'year', 'weekday'];
  const ORDERED = [...TIME, 'visit_band'];

  let D, N, Y, M, W, B;
  function load(json) {
    D = json; const T = D.T; N = T.c.length;
    Y = new Uint16Array(N); M = new Uint8Array(N); W = new Uint8Array(N);
    const visits = new Uint16Array(D.C.st.length), t0 = Date.UTC(2024, 0, 1);
    for (let i = 0; i < N; i++) {
      const d = new Date(t0 + T.d[i] * 864e5);
      Y[i] = d.getUTCFullYear(); M[i] = d.getUTCMonth(); W[i] = (d.getUTCDay() + 6) % 7; visits[T.c[i]]++;
    }
    B = Uint8Array.from(visits, band);
  }

  function labels(split) {
    return { store: D.stores, year: ['2024', '2025'], month_of_year: MONTHS, weekday: DAYS, reward_type: D.types,
      member_status: D.status, visit_band: BANDS,
      month: [2024, 2025].flatMap(y => MONTHS.map(m => m.slice(0, 3) + ' ' + y)) }[split];
  }
  function keyOf(split, i) {
    const T = D.T;
    switch (split) {
      case 'store': return T.s[i];
      case 'year': return Y[i] - 2024;
      case 'month_of_year': return M[i];
      case 'month': return (Y[i] - 2024) * 12 + M[i];
      case 'weekday': return W[i];
      case 'reward_type': return T.ty[i];
      case 'member_status': return D.C.st[T.c[i]];
      case 'visit_band': return B[T.c[i]];
    }
    return 0;
  }

  /* Turns whatever the AI sent into a safe plan, or says why it can't run. */
  function check(q) {
    if (!q || !Object.hasOwn(MEASURES, q.measure)) return { error: 'I could not match that question to something this dataset measures.' };
    const split = q.split && q.split !== 'none' ? q.split : null;
    if (split && !Object.hasOwn(SPLITS, split)) return { error: 'This dataset cannot be split that way.' };
    const f = q.filters || {}, filters = {};
    for (const k of Object.keys(f)) {
      if (f[k] == null || (Array.isArray(f[k]) && !f[k].length)) continue;
      if (!Object.hasOwn(SPLITS, k)) return { error: 'This dataset has no "' + String(k).slice(0, 30) + '" to filter by.' };
      const list = labels(k), ids = [];
      for (const v of [].concat(f[k])) {
        const at = list.findIndex(l => l.toLowerCase() === String(v).trim().toLowerCase());
        if (at < 0) return { error: '"' + String(v).slice(0, 40) + '" is not in this dataset. ' + (k === 'store' ? 'It covers 11 Sydney stores: ' + D.stores.join(', ') + '.' : 'It runs from January 2024 to December 2025.') };
        ids.push(at);
      }
      filters[k] = ids;
    }
    const m = MEASURES[q.measure];
    if ((split === 'reward_type' || filters.reward_type) && !m.typed)
      return { error: 'Reward type is only recorded when points are redeemed, so ' + m.label + ' can’t be split by it.' };
    return { measure: q.measure, split, filters, order: q.order === 'lowest' ? 'lowest' : 'highest' };
  }

  function value(name, a) {
    switch (name) {
      case 'points_earned': return a.pe;
      case 'points_redeemed': return a.pr;
      case 'points_unused': return a.pe - a.pr;
      case 'redemption_rate': return a.pr / a.pe;
      case 'transactions': return a.n;
      case 'redemptions': return a.r;
      case 'redemption_visit_rate': return a.r / a.n;
      case 'average_points_earned': return a.pe / a.n;
      case 'members': return a.m;
      case 'never_redeemed': return a.m - a.mr;
      case 'never_redeemed_rate': return (a.m - a.mr) / a.m;
    }
  }

  function run(raw) {
    const p = check(raw); if (p.error) return p;
    const T = D.T, names = p.split ? labels(p.split) : ['All'], tests = Object.entries(p.filters);
    const blank = () => ({ n: 0, pe: 0, pr: 0, r: 0, seen: new Uint8Array(D.C.st.length), m: 0, mr: 0 });
    const groups = names.map(blank), all = blank();
    const add = (a, i) => {
      const c = T.c[i], red = T.pr[i] > 0;
      a.n++; a.pe += T.pe[i]; a.pr += T.pr[i]; if (red) a.r++;
      if (!a.seen[c]) { a.seen[c] = 1; a.m++; }
      if (red && a.seen[c] === 1) { a.seen[c] = 2; a.mr++; }
    };
    outer: for (let i = 0; i < N; i++) {
      for (const [k, ids] of tests) if (!ids.includes(keyOf(k, i))) continue outer;
      const g = p.split ? keyOf(p.split, i) : 0;
      if (g < 0) continue;
      add(groups[g], i); add(all, i);
    }
    if (!all.n) return { error: 'No transactions match those filters.' };
    let rows = groups.map((g, i) => ({ label: names[i], value: g.n ? value(p.measure, g) : null, at: i })).filter(r => r.value !== null);
    const ranked = [...rows].sort((a, b) => b.value - a.value);
    if (p.split && !ORDERED.includes(p.split)) rows = p.order === 'lowest' ? [...ranked].reverse() : ranked;
    const out = { plan: p, rows, ranked, total: value(p.measure, all), meta: MEASURES[p.measure], splitLabel: SPLITS[p.split] };
    out.text = sentence(out); out.note = note(out);
    return out;
  }

  const nf = new Intl.NumberFormat('en-AU');
  function fmt(kind, v) {
    if (kind === 'pct') return (v * 100).toFixed(v < 0.1 ? 2 : 1) + '%';
    if (kind === 'dec') return v.toFixed(1);
    return nf.format(Math.round(v));
  }
  const and = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  function scope(p) {
    const bits = [];
    for (const [k, ids] of Object.entries(p.filters)) {
      const l = and(ids.map(i => labels(k)[i]));
      bits.push({ store: 'at ' + l, year: 'in ' + l, month: 'in ' + l, month_of_year: 'in ' + l, weekday: 'on ' + l + 's',
        reward_type: 'for ' + l, member_status: 'for ' + l.toLowerCase() + ' members', visit_band: 'for members with ' + l }[k]);
    }
    return bits.join(' ');
  }
  function sentence(o) {
    const { plan: p, ranked, meta } = o, s = scope(p), F = v => fmt(meta.kind, v), tail = s ? ' ' + s : '';
    const cap = x => x[0].toUpperCase() + x.slice(1);
    if (!p.split) return cap(meta.label) + tail + ': ' + F(o.total) + '.';
    const hi = ranked[0], lo = ranked[ranked.length - 1];
    if (ranked.length === 1) return cap(meta.label) + tail + ' for ' + hi.label + ': ' + F(hi.value) + '.';
    const same = v => and(ranked.filter(r => r.value === v).map(r => r.label));
    if (hi.value === lo.value) return cap(meta.label) + tail + ' is ' + F(hi.value) + ' in every group.';
    const big = meta.ratio ? 'the highest ' : 'the most ', small = meta.ratio ? 'the lowest ' : 'the fewest ';
    const who = v => (p.split === 'visit_band' ? 'Members with ' : '') + same(v) + (p.split === 'member_status' ? ' members' : '');
    const top = [who(hi.value), big, F(hi.value)], low = [who(lo.value), small, F(lo.value)];
    const [x, y] = p.order === 'lowest' ? [low, top] : [top, low];
    return x[0] + ' had ' + x[1] + meta.label + tail + ', at ' + x[2] + '. ' + y[0] + ' had ' + y[1].trim() + ', at ' + y[2] + '.';
  }
  function note(o) {
    const { plan: p, meta } = o, n = [];
    if (meta.people && p.measure !== 'members' && (p.filters.store || p.filters.year || p.filters.month || p.filters.month_of_year || p.filters.weekday || ['store', ...TIME].includes(p.split)))
      n.push('“Never redeemed” here means within the store or period shown, so some of these members redeemed elsewhere or at another time.');
    if (meta.people && p.split && !['member_status', 'visit_band'].includes(p.split)) n.push('One member can appear in more than one group.');
    if (p.split === 'visit_band' || p.filters.visit_band) n.push('Visit groups use each member’s transactions across the full two years.');
    return n.join(' ');
  }
  function chips(p) {
    const c = [['Measure', MEASURES[p.measure].label]];
    if (p.split) c.push(['Split by', SPLITS[p.split]]);
    for (const [k, ids] of Object.entries(p.filters)) c.push([SPLITS[k][0].toUpperCase() + SPLITS[k].slice(1), and(ids.map(i => labels(k)[i]))]);
    return c;
  }
  /* Where the real dashboard should go to show the same slice (it filters by year and store). */
  function dashHash(p) {
    const ys = (p.filters.year || []).map(i => i + 2024);
    if (!ys.length && p.filters.month) ys.push(...new Set(p.filters.month.map(i => 2024 + Math.floor(i / 12))));
    const y = ys.length ? '?y=' + ys.sort().join(',') : '', st = p.filters.store;
    return (st && st.length === 1 ? '#store/' + encodeURIComponent(D.stores[st[0]]) : '#overview') + y;
  }
  root.Engine = { load, run, check, fmt, chips, dashHash, MEASURES, SPLITS, isTime: s => s === 'month' };
})(typeof window === 'undefined' ? globalThis : window);
