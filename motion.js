/* Page motion. Runs before the main script. Does nothing when the visitor asks for less motion. */
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const root = document.documentElement, $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  root.classList.add('mo');

  /* ---------- Headings: letters or words rise into place ---------- */
  // The real text stays for screen readers; the moving copy is hidden from them.
  const split = (el, by) => {
    let n = 0;
    const walk = (node, out) => node.childNodes.forEach(c => {
      if (c.nodeType === 1) { const k = c.cloneNode(false); out.append(k); walk(c, k); return; }
      c.textContent.split(/(\s+)/).forEach(w => {
        if (!w) return;
        if (/^\s+$/.test(w)) { out.append(' '); return; }
        const word = document.createElement('mo-word');
        (by === 'letter' ? [...w] : [w]).forEach(t => {
          const s = document.createElement('mo-part'); s.textContent = t; s.style.setProperty('--i', n++); word.append(s);
        });
        out.append(word);
      });
    });
    const show = document.createElement('mo-text'); show.setAttribute('aria-hidden', 'true'); walk(el, show);
    const read = document.createElement('span'); read.className = 'sr-only'; read.textContent = el.textContent;
    el.replaceChildren(read, show);
  };
  $$('.hero h1').forEach(h => split(h, 'letter'));
  $$('.section-head h2').forEach(h => split(h, 'word'));
  $$('.contact h2').forEach(h => split(h, 'letter'));

  /* ---------- Project cards: thumbnails open one after another, cards lean toward the pointer ---------- */
  const moveCards = (cards, feature = []) => {
  cards.forEach((c, i) => {
    c.style.setProperty('--col', i % 3);
    c.querySelector('.win-media').addEventListener('animationend', () => c.classList.add('mo-open'), { once: true });
  });
  if (fine) cards.concat(feature).forEach(card => {
    const max = card.classList.contains('featured') ? 2 : 6, win = card.querySelector('.win-media');
    const glare = document.createElement('span'); glare.className = 'mo-glare'; glare.setAttribute('aria-hidden', 'true'); win.append(glare);
    let box = null;
    card.addEventListener('pointerenter', () => { box = card.getBoundingClientRect(); card.classList.add('mo-lean'); });
    card.addEventListener('pointermove', e => {
      if (!box) return;
      const x = clamp((e.clientX - box.left) / box.width, 0, 1) - 0.5, y = clamp((e.clientY - box.top) / box.height, 0, 1) - 0.5;
      const len = Math.hypot(x, y);
      card.style.rotate = len < 0.01 ? 'none' : `${(-y / len).toFixed(3)} ${(x / len).toFixed(3)} 0 ${(len * 2 * max).toFixed(2)}deg`;
      glare.style.translate = `${(x * 100).toFixed(1)}% ${(y * 100).toFixed(1)}%`;
    });
    card.addEventListener('pointerleave', () => { box = null; card.style.rotate = ''; card.classList.remove('mo-lean'); });
  });
  };
  window.moveCards = moveCards;                       // projects.html calls this once its cards are in
  moveCards($$('.project'), $$('.featured'));
  if (!document.querySelector('.hero')) return;       // the rest belongs to the home page

  /* ---------- Tied to scroll: the featured dashboard stands up, the timelines fill ---------- */
  const feat = document.querySelector('.featured .win');
  const lines = $$('.timeline').map(t => {
    const fill = document.createElement('span'); fill.className = 'mo-fill'; fill.setAttribute('aria-hidden', 'true'); t.prepend(fill);
    return { t, fill, items: $$('.tl-item', t) };
  });
  $$('.tl-item ul').forEach(ul => [...ul.children].forEach((li, i) => li.style.setProperty('--i', i)));
  $$('.sk-list').forEach(ul => [...ul.children].forEach((li, i) => li.style.setProperty('--i', i)));
  let queued = false;
  const onScroll = () => {
    queued = false;
    const vh = innerHeight;
    if (feat && feat.offsetParent) {
      const r = feat.parentElement.getBoundingClientRect(), p = clamp((vh - r.top) / (vh * 0.62), 0, 1), k = (1 - p) ** 2;
      feat.style.transform = k < 0.001 ? '' : `perspective(1100px) rotateX(${(k * 34).toFixed(2)}deg) scale(${(1 - k * 0.1).toFixed(4)})`;
    }
    lines.forEach(({ t, fill, items }) => {
      const r = t.getBoundingClientRect();
      if (r.bottom < -200 || r.top > vh + 200) return;
      const y = vh * 0.68 - r.top;
      fill.style.scale = `1 ${clamp(y / (r.height - 12), 0, 1).toFixed(4)}`;
      items.forEach(it => { if (it.offsetTop + 30 < y) it.classList.add('mo-reached'); });
    });
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(onScroll); } };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  onScroll();

  /* ---------- Hero: loose points gather into a chart, then into bars ---------- */
  // The shapes are the real monthly sessions of the Web Marketing project, Jan-Aug 2018 then Jan-Aug 2019.
  const DATA = [11448, 11313, 15393, 13638, 12219, 12855, 16716, 17637, 20031, 21927, 21834, 24534, 21885, 22839, 25638, 30141];
  const look = getComputedStyle(root), ink = look.getPropertyValue('--accent').trim(), inkRGB = look.getPropertyValue('--accent-rgb').trim();
  const TOP = 30141, hero = document.querySelector('.hero');
  const cv = document.createElement('canvas'), ctx = cv.getContext('2d');
  cv.className = 'mo-points'; cv.setAttribute('aria-hidden', 'true'); hero.prepend(cv);
  let W = 0, H = 0, base = 0, tall = 0, barA = 0, dots = [], shape = 'loose', next = 1500, lineA = 0, mouse = null, seen = true, last = 0, raf = 0;
  const X = i => W * (0.05 + 0.9 * i / (DATA.length - 1)), Y = v => base - (v / TOP) * tall;
  const visual = hero.querySelector('.hero-visual');

  function size() {
    const w = hero.clientWidth, h = hero.clientHeight;
    if (w === W && Math.abs(h - H) < 90) return;       // the phone address bar changes the height a little: ignore it
    const d = Math.min(devicePixelRatio || 1, 2);
    W = w; H = h; cv.width = W * d; cv.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0);
    const stacked = W <= 860;                        // photo above the text: keep the points up there, off the words
    base = stacked ? visual.offsetTop + visual.offsetHeight + 6 : H * 0.95;
    tall = stacked ? visual.offsetHeight * 0.92 : H * 0.42;
    const n = W < 700 ? 112 : 224;
    dots = Array.from({ length: n }, (_, k) => {
      const x = Math.random() * W, y = Math.random() * (stacked ? base : H);
      return { k, x, y, vx: 0, vy: 0, hx: x, hy: y, ph: Math.random() * 6.3, r: 1 + Math.random() * 1.1, big: k % (n / 16) === 0 };
    });
    aim();
  }
  function aim() {
    const per = dots.length / 16;
    dots.forEach(p => {
      const col = Math.floor(p.k / per), j = p.k % per;
      p.wait = shape === 'loose' ? Math.random() * 300 : col * 45 + Math.random() * 120;
      if (shape === 'line') {
        const f = clamp(col + j / per, 0, 15), a = Math.floor(f), b = Math.min(15, a + 1);
        p.tx = X(f); p.ty = Y(DATA[a] + (DATA[b] - DATA[a]) * (f - a));
      } else if (shape === 'bars') {
        const w = W * 0.012, rows = per / 2;
        p.tx = X(col) + (j % 2 ? w : -w); p.ty = base - (Math.floor(j / 2) + 0.5) / rows * (base - Y(DATA[col]));
      }
    });
  }
  const ORDER = { loose: ['line', 6200], line: ['bars', 6200], bars: ['loose', 2600] };
  function frame(now) {
    raf = 0;
    const dt = Math.min(now - last, 40) / 1000; last = now;
    next -= dt * 1000;
    if (next < 0) { const [s, t] = ORDER[shape]; shape = s; next = t; aim(); }
    ctx.clearRect(0, 0, W, H);
    lineA += ((shape === 'line' && next < 4600 ? 1 : 0) - lineA) * Math.min(1, dt * 4);
    barA += ((shape === 'bars' && next < 5000 ? 1 : 0) - barA) * Math.min(1, dt * 4);
    if (barA > 0.01) {
      const w = Math.min(W * 0.012 + 7, W * 0.022);
      DATA.forEach((v, i) => {
        const h = (base - Y(v)) * barA, g = ctx.createLinearGradient(0, base - h, 0, base);
        g.addColorStop(0, `rgba(${inkRGB},0.34)`); g.addColorStop(1, `rgba(${inkRGB},0.04)`);
        ctx.globalAlpha = barA; ctx.fillStyle = g; ctx.fillRect(X(i) - w, base - h, w * 2, h);
      });
    }
    const t = now / 1000;
    ctx.fillStyle = ink;
    dots.forEach(p => {
      const loose = shape === 'loose';
      if ((p.wait -= dt * 1000) < 0) {
        const gx = loose ? p.hx + Math.sin(t * 0.4 + p.ph) * 14 : p.tx, gy = loose ? p.hy + Math.cos(t * 0.35 + p.ph) * 14 : p.ty;
        const k = loose ? 9 : 26, c = loose ? 5 : 8.6;
        p.vx += ((gx - p.x) * k - p.vx * c) * dt; p.vy += ((gy - p.y) * k - p.vy * c) * dt;
      }
      if (mouse) {
        const dx = p.x - mouse[0], dy = p.y - mouse[1], d = Math.hypot(dx, dy) || 1;
        if (d < 110) { const f = (1 - d / 110) * 2600 * dt; p.vx += dx / d * f; p.vy += dy / d * f; }
      }
      p.x += p.vx * dt; p.y += p.vy * dt;
      ctx.globalAlpha = p.big ? 0.95 : 0.55;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.big ? 2.8 : p.r, 0, 6.3); ctx.fill();
    });
    if (lineA > 0.01) {
      ctx.globalAlpha = lineA * 0.55; ctx.strokeStyle = ink; ctx.lineWidth = 1.5; ctx.beginPath();
      dots.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
    }
    if (seen) raf = requestAnimationFrame(frame);
  }
  const play = () => { if (!raf && seen) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  new IntersectionObserver(es => { seen = es[0].isIntersecting; play(); }).observe(hero);
  new ResizeObserver(size).observe(hero);
  size(); play();

  if (fine) {
    const orbit = document.getElementById('orbit');
    hero.addEventListener('pointermove', e => {
      const r = hero.getBoundingClientRect(); mouse = [e.clientX - r.left, e.clientY - r.top];
      orbit.style.translate = `${((mouse[0] / W - 0.5) * -22).toFixed(1)}px ${((mouse[1] / H - 0.5) * -16).toFixed(1)}px`;
    });
    hero.addEventListener('pointerleave', () => { mouse = null; orbit.style.translate = ''; });
  }
})();
