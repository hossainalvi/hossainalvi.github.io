/* Shared script for every case-study page: screenshot viewer, method steps,
   top bar title and the fade-in on scroll. Nothing here is project-specific. */
{
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const year = document.getElementById('year');
  if (year) year.textContent = Math.max(2027, new Date().getFullYear());   /* shows 2027 now, then follows the calendar */

  /* Top bar: hairline once scrolled, title once the hero is out of view */
  const bar = document.getElementById('bar');
  const hero = document.querySelector('.cs-hero h1');
  if (bar) {
    const onScroll = () => bar.classList.toggle('is-scrolled', scrollY > 8);
    addEventListener('scroll', onScroll, { passive: true }); onScroll();
    if (hero) new IntersectionObserver(([e]) => bar.classList.toggle('show-title', !e.isIntersecting && e.boundingClientRect.top < 0)).observe(hero);
  }

  /* Sections fade in once */
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));

  /* Method steps: tabs with arrow-key support */
  document.querySelectorAll('[role="tablist"]').forEach(list => {
    const tabs = [...list.querySelectorAll('[role="tab"]')];
    const select = (tab, focus) => {
      tabs.forEach(t => {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
      });
      if (focus) tab.focus();
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(t));
      t.addEventListener('keydown', e => {
        const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (d) { e.preventDefault(); select(tabs[(i + d + tabs.length) % tabs.length], true); }
      });
    });
  });

  /* Screenshot viewer: every button with data-lb joins one gallery, in page order */
  const lb = document.getElementById('lb');
  const shots = [...document.querySelectorAll('[data-lb]')];
  if (lb && shots.length && lb.showModal) {
    const img = document.getElementById('lb-img');
    const title = document.getElementById('lb-title');
    const count = document.getElementById('lb-count');
    let at = 0, opener = null;
    const show = i => {
      at = (i + shots.length) % shots.length;
      const s = shots[at], src = s.querySelector('img');
      img.src = src.currentSrc || src.src;
      img.alt = src.alt;
      title.textContent = s.dataset.title || '';
      count.textContent = (s.dataset.cap ? s.dataset.cap + '  ·  ' : '') + (at + 1) + ' / ' + shots.length;
    };
    shots.forEach((s, i) => s.addEventListener('click', () => { opener = s; show(i); lb.showModal(); }));
    lb.querySelector('.lb-close').addEventListener('click', () => lb.close());
    lb.querySelector('.lb-prev').addEventListener('click', () => show(at - 1));
    lb.querySelector('.lb-next').addEventListener('click', () => show(at + 1));
    lb.addEventListener('click', e => { if (e.target === lb || e.target.classList.contains('lb-stage')) lb.close(); });
    lb.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') show(at + 1);
      if (e.key === 'ArrowLeft') show(at - 1);
    });
    lb.addEventListener('close', () => { if (opener) opener.focus(); });
  }
}
