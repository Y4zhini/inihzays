/* Portfolio visit tracker: page views, time on page, scroll depth, sections reached, clicks.
   Sends anonymous events to your own Google Sheet. No names, no cookies, no third parties. */
(() => {
  const EP = 'https://script.google.com/macros/s/AKfycbzyr94dR87QqUbaFwvMvf9yQ7PWEqrKmiD2LqIw0BsOZu3sLQhJpfeRYy4oxfavMkCPXw/exec';
  if (!/^https:\/\//.test(EP)) return;
  try { if (localStorage.getItem('yzt-off') === '1') return; } catch (e) {}
  if (navigator.webdriver && !window.YZT_TEST) return;

  const uid = (k, store) => {
    try {
      let v = store.getItem(k);
      if (!v) { v = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); store.setItem(k, v); }
      return v;
    } catch (e) { return 'na'; }
  };
  const vid = uid('yzt-v', localStorage), sid = uid('yzt-s', sessionStorage);
  const parts = location.pathname.split('/').filter(Boolean);
  const known = ['origin', 'smytten', 'swaas', 'riot'];
  const page = parts.reverse().find((p) => known.includes(p)) || 'home';
  const coarse = matchMedia('(pointer: coarse)').matches;
  const device = coarse ? (Math.min(screen.width, screen.height) < 600 ? 'phone' : 'tablet') : 'desktop';
  let ref = '';
  try {
    const p = new URLSearchParams(location.search);
    ref = p.get('utm_source') || p.get('ref') || '';
    if (!ref && document.referrer) { const h = new URL(document.referrer).hostname; if (h !== location.hostname) ref = h; }
  } catch (e) {}
  let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}

  /* approximate city: asked once a day from GeoJS (free, no key); only city, region and
     country are kept, never the IP address. Sent in the tz column as "Zone | City, Region, CC". */
  let place = '';
  try { const g = JSON.parse(localStorage.getItem('yzt-g') || 'null'); if (g && Date.now() - g.t < 864e5) place = g.p; } catch (e) {}
  if (!place && window.fetch) {
    fetch('https://get.geojs.io/v1/ip/geo.json').then((r) => r.json()).then((g) => {
      place = [g.city, g.region, g.country_code].filter(Boolean).join(', ').slice(0, 80);
      try { localStorage.setItem('yzt-g', JSON.stringify({ p: place, t: Date.now() })); } catch (e) {}
    }).catch(() => {});
  }

  const q = [];
  const push = (type, label, value) => q.push({ vid, sid, page, type, label: label || '', value: value == null ? '' : value, ref, device, w: innerWidth, tz, lang: navigator.language || '' });
  const flush = () => {
    if (!q.length) return;
    const where = place ? tz + ' | ' + place : tz;
    const body = JSON.stringify(q.splice(0, q.length).map((e) => ({ ...e, tz: where })));
    let ok = false;
    try { ok = navigator.sendBeacon(EP, body); } catch (e) {}
    if (!ok) { try { fetch(EP, { method: 'POST', body, mode: 'no-cors', keepalive: true }); } catch (e) {} }
  };

  push('view', document.title, '');

  /* scroll depth */
  let maxPct = 0; const marks = [25, 50, 75, 100], hit = new Set();
  const onScroll = () => {
    const h = document.documentElement.scrollHeight;
    const pct = h <= innerHeight ? 100 : Math.min(100, Math.round((scrollY + innerHeight) / h * 100));
    if (pct > maxPct) maxPct = pct;
    marks.forEach((m) => { if (!hit.has(m) && maxPct >= (m === 100 ? 98 : m)) { hit.add(m); push('scroll', m + '%', m); } });
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  /* sections reached: a section counts once its top passes the middle of the screen
     (or it is on screen when the reader hits the bottom), so fast flicks and jump links still count */
  const seen = new Set();
  const secs = [...document.querySelectorAll('main section[id], body > section[id], header[id], footer[id]')];
  let sq = 0;
  const checkSecs = () => {
    sq = 0;
    const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 4;
    secs.forEach((el) => {
      if (seen.has(el.id) || !el.offsetHeight) return;
      const top = el.getBoundingClientRect().top;
      if (top < innerHeight * 0.55 || (atEnd && top < innerHeight)) { seen.add(el.id); push('section', el.id, ''); }
    });
  };
  addEventListener('scroll', () => { if (!sq) sq = requestAnimationFrame(checkSecs); }, { passive: true });
  addEventListener('load', checkSecs); checkSecs();

  /* clicks on links and buttons */
  document.addEventListener('click', (e) => {
    const el = e.target.closest && e.target.closest('a, button');
    if (!el) return;
    const cp = el.getAttribute('data-copy');
    const label = cp ? (cp.includes('@') ? 'Copied email' : 'Copied phone') : (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    let href = el.getAttribute('href') || '';
    if (href.startsWith('mailto:')) href = 'email'; else if (href.startsWith('tel:')) href = 'phone';
    push('click', label, href.slice(0, 200));
    if (el.target === '_blank' || /^https?:/.test(href)) flush();
  }, true);

  addEventListener('hashchange', () => push('nav', location.hash, ''));

  /* time actually spent looking at the page */
  let active = 0, since = document.visibilityState === 'visible' ? Date.now() : 0;
  const leave = () => {
    if (since) { active += Date.now() - since; since = 0; }
    push('leave', maxPct + '%', Math.round(active / 1000));
    flush();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') leave(); else since = Date.now();
  });
  addEventListener('pagehide', leave);
  setTimeout(flush, 1500);
  setInterval(flush, 5000);
})();
