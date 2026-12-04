/* Landing interactions (no dependencies). The 3D ship lives in hero-ship.js and reads
   window.__heroP (0..1 progress through the hero) that this file keeps updated. */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = t => t * t * (3 - 2 * t);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const CSRF = $('meta[name="csrf"]')?.content || '';

  /* ---------- split text into chars (words stay unbroken) ---------- */
  function splitChars(el) {
    const walk = node => {
      [...node.childNodes].forEach(n => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(part => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.append(' '); return; }
            const w = document.createElement('span');
            w.style.whiteSpace = 'nowrap';
            [...part].forEach(c => { const s = document.createElement('span'); s.className = 'ch'; s.textContent = c; w.append(s); });
            frag.append(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && n.tagName !== 'BR') walk(n);
      });
    };
    el.setAttribute('aria-label', el.textContent.trim());
    walk(el);
    return $$('.ch', el);
  }
  function setChars(chars, t, tip = true) {
    const n = Math.round(clamp(t) * chars.length);
    if (chars._n === n) return;
    chars._n = n;
    chars.forEach((c, i) => { c.classList.toggle('on', i < n); c.classList.toggle('tip', tip && i === n - 1 && n < chars.length); });
  }

  /* ---------- header ---------- */
  const header = $('#siteHeader');
  const closeMenus = () => $$('.nav-item.open').forEach(o => { o.classList.remove('open'); $('button', o)?.setAttribute('aria-expanded', 'false'); });
  $$('.nav-item.has-menu').forEach(item => {
    const btn = $('button', item);
    const set = open => { item.classList.toggle('open', open); btn.setAttribute('aria-expanded', open); };
    item.addEventListener('mouseenter', () => set(true));
    item.addEventListener('mouseleave', () => set(false));
    btn.addEventListener('click', () => { const open = !item.classList.contains('open'); closeMenus(); set(open); });
    item.addEventListener('focusout', e => { if (!item.contains(e.relatedTarget)) set(false); });
  });
  const burger = $('.nav-burger');
  burger.addEventListener('click', () => { const open = header.classList.toggle('menu-open'); burger.setAttribute('aria-expanded', open); });
  $$('.mobile-menu a, .nav-menu a').forEach(a => a.addEventListener('click', () => { header.classList.remove('menu-open'); closeMenus(); }));

  /* ---------- hero: 2D sky (behind the ship) + 2D grid/particles (in front) ---------- */
  const hero = $('#hero');
  const sky = $('#heroSky'), skyCtx = sky.getContext('2d');
  const fx = $('#heroFx'), fxCtx = fx.getContext('2d');
  const lines = $$('.hero-line').map(el => ({ el, chars: splitChars(el) }));
  const windows = [[0.04, 0.27], [0.55, 0.76], [0.79, 1.01]];   // when each headline shows
  let W = 0, H = 0, heroP = 0, heroVisible = true;
  window.__heroP = 0;

  const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const dots = Array.from({ length: 170 }, () => ({ x: rnd(), y: rnd(), z: 0.3 + rnd() * 0.7, ph: rnd() * 6.28 }));
  const streaks = Array.from({ length: 9 }, () => ({ x: rnd(), y: rnd(), a: rnd() * 6.28, l: 0.05 + rnd() * 0.1, sp: 0.2 + rnd() * 0.5 }));

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = sky.clientWidth; H = sky.clientHeight;
    for (const [cv, ctx] of [[sky, skyCtx], [fx, fxCtx]]) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
  }
  // shared timeline with hero-ship.js
  const phase = p => ({ dusk: smooth(clamp((p - 0.24) / 0.22)), grid: smooth(clamp((p - 0.36) / 0.16)) });

  function drawHero(time) {
    const t = time / 1000, { dusk, grid } = phase(heroP);
    const mix = (a, b) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], dusk))).join(',')})`;
    const g = skyCtx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, mix([196, 196, 212], [0, 0, 0]));
    g.addColorStop(0.42, mix([228, 192, 166], [1, 3, 4]));
    g.addColorStop(0.62, mix([236, 168, 92], [3, 8, 10]));
    g.addColorStop(1, mix([40, 54, 66], [0, 0, 0]));
    skyCtx.fillStyle = g; skyCtx.fillRect(0, 0, W, H);
    if (dusk < 1) {
      const sx = W * 0.8, sy = H * 0.6, r = skyCtx.createRadialGradient(sx, sy, 0, sx, sy, H * 0.6);
      r.addColorStop(0, `rgba(255,214,140,${0.8 * (1 - dusk)})`); r.addColorStop(1, 'rgba(255,214,140,0)');
      skyCtx.fillStyle = r; skyCtx.fillRect(0, 0, W, H);
    }

    fxCtx.clearRect(0, 0, W, H);
    if (grid < 0.01) return;
    const cell = Math.max(64, Math.round(W / 16.4)), gap = 14, drift = (t * 6) % cell;
    fxCtx.strokeStyle = `rgba(255,255,255,${0.1 * grid})`; fxCtx.lineWidth = 1.5;
    fxCtx.beginPath();
    for (let x = -cell + (W / 2 % cell); x < W + cell; x += cell) {
      for (let y = -cell + drift; y < H + cell; y += cell) {
        fxCtx.moveTo(x + gap, y); fxCtx.lineTo(x + cell - gap, y);
        fxCtx.moveTo(x, y + gap); fxCtx.lineTo(x, y + cell - gap);
      }
    }
    fxCtx.stroke();
    streaks.forEach(s => {
      const cx = ((s.x + t * 0.012 * s.sp) % 1) * W, cy = s.y * H, dx = Math.cos(s.a) * s.l * W, dy = Math.sin(s.a) * s.l * W;
      const lg = fxCtx.createLinearGradient(cx, cy, cx + dx, cy + dy);
      lg.addColorStop(0, `rgba(255,255,255,${0.38 * grid})`); lg.addColorStop(1, 'rgba(255,255,255,0)');
      fxCtx.strokeStyle = lg; fxCtx.lineWidth = 2.5; fxCtx.beginPath(); fxCtx.moveTo(cx, cy); fxCtx.lineTo(cx + dx, cy + dy); fxCtx.stroke();
    });
    dots.forEach(d => {
      const x = ((d.x + t * 0.004 * d.z) % 1) * W, y = ((d.y - heroP * 0.6 * d.z + 2) % 1) * H;
      fxCtx.fillStyle = `rgba(255,255,255,${(0.25 + 0.55 * Math.abs(Math.sin(t * 0.9 + d.ph))) * grid * d.z})`;
      fxCtx.fillRect(x, y, 1.6 * d.z, 1.6 * d.z);
    });
    const v = fxCtx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.95);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(0,0,0,${0.7 * grid})`);
    fxCtx.fillStyle = v; fxCtx.fillRect(0, 0, W, H);
  }

  function updateHeroText() {
    lines.forEach((ln, i) => {
      const [a, b] = windows[i], last = i === lines.length - 1, u = (heroP - a) / (b - a);
      const fadeOut = last ? 0 : clamp((u - 0.86) / 0.14);
      ln.el.style.opacity = u <= 0 || u >= 1 ? 0 : 1 - fadeOut;
      ln.el.style.transform = `translateY(${(-fadeOut * 30).toFixed(1)}px)`;
      setChars(ln.chars, reduced ? (u > 0 ? 1 : 0) : clamp(u / 0.62));
    });
    $('.hero-scroll').style.opacity = heroP > 0.03 ? 0 : 1;
  }

  /* ---------- scrubbed step text + counter ---------- */
  const scrubs = $$('.scrub').map(el => ({ el, chars: splitChars(el) }));
  const steps = $$('.step'), reelB = $('#reelB');
  function updateSteps() {
    const vh = innerHeight;
    scrubs.forEach(s => { const r = s.el.getBoundingClientRect(); setChars(s.chars, reduced ? 1 : (vh * 0.78 - r.top) / (r.height + vh * 0.22), false); });
    let best = 0, bd = Infinity;
    steps.forEach((st, i) => { const r = st.getBoundingClientRect(), d = Math.abs(r.top + r.height * 0.4 - vh / 2); if (d < bd) { bd = d; best = i; } });
    if (reelB) reelB.style.transform = `translateY(${-best * (100 / steps.length)}%)`;
  }

  /* ---------- scroll loop ---------- */
  let ticking = false;
  function onScroll() {
    const r = hero.getBoundingClientRect();
    heroP = clamp(-r.top / (r.height - innerHeight));
    window.__heroP = heroP;
    heroVisible = r.bottom > 0;
    header.classList.toggle('on-dark', r.bottom > 80 && heroP > 0.3);
    updateHeroText(); updateSteps();
    ticking = false;
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  addEventListener('resize', () => { resize(); onScroll(); layoutTrack(); });
  function frame(t) { if (heroVisible) drawHero(reduced ? 0 : t); requestAnimationFrame(frame); }

  /* ---------- in-view reveals ---------- */
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });
  $$('.fade-up').forEach(el => io.observe(el));
  $$('.sweep').forEach(el => {
    const chars = splitChars(el);
    const o = new IntersectionObserver(es => {
      if (!es[0].isIntersecting) return;
      o.disconnect();
      if (reduced) return setChars(chars, 1);
      const t0 = performance.now();
      const run = now => { const k = clamp((now - t0) / 1500); setChars(chars, k); if (k < 1) requestAnimationFrame(run); };
      requestAnimationFrame(run);
    }, { threshold: 0.6 });
    o.observe(el);
  });

  /* ---------- calculator ---------- */
  const f = id => document.getElementById(id);
  const fmt = n => Math.round(n).toLocaleString('es-ES', { useGrouping: 'always' });
  const shown = {};
  function tween(id, to) {
    const el = f(id), from = shown[id] ?? 0; shown[id] = to;
    if (reduced) { el.textContent = fmt(to); return; }
    const t0 = performance.now();
    const run = now => { const k = clamp((now - t0) / 500), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(lerp(from, to, e)); if (k < 1 && shown[id] === to) requestAnimationFrame(run); };
    requestAnimationFrame(run);
  }
  // landed cost: customs value (CIF) -> duty -> import VAT on (CIF + duty) -> + clearance fees
  function calc() {
    if (!f('cValor')) return;
    const num = id => Math.max(0, parseFloat(f(id).value) || 0);
    const valor = num('cValor'), cif = valor + num('cFlete') + num('cSeguro');
    const arancel = cif * Math.min(100, num('cArancel')) / 100;
    const iva = (cif + arancel) * (+f('cIva').value) / 100;
    const gastos = num('cGastos');
    const total = cif + arancel + iva + gastos;
    tween('rCif', cif); tween('rArancel', arancel); tween('rIva', iva); tween('rGastos', gastos); tween('rTotal', total);
    tween('rPct', valor > 0 ? (total - valor) / valor * 100 : 0);
  }
  $('#calcForm')?.addEventListener('input', calc);
  $('#calcForm')?.addEventListener('change', calc);

  /* ---------- solutions carousel ---------- */
  const track = $('#platTrack'), slides = track ? $$('.slide', track) : [], tabs = $$('#platTabs .tab');
  const prev = $('#platPrev'), next = $('#platNext');
  let cur = 0;
  function layoutTrack() {
    if (!track) return;
    const wrap = track.parentElement, avail = wrap.clientWidth - parseFloat(getComputedStyle(wrap).paddingLeft) * 2;
    track.style.transform = `translateX(${-Math.min(slides[cur].offsetLeft, Math.max(0, track.scrollWidth - avail))}px)`;
  }
  function go(i) {
    if (!slides.length) return;
    cur = clamp(i, 0, slides.length - 1);
    slides.forEach((s, k) => s.classList.toggle('is-on', k === cur));
    tabs.forEach((t, k) => { t.classList.toggle('is-on', k === cur); t.setAttribute('aria-selected', k === cur); });
    prev.disabled = cur === 0; next.disabled = cur === slides.length - 1;
    layoutTrack();
  }
  if (track) {
    tabs.forEach((t, i) => t.addEventListener('click', () => go(i)));
    slides.forEach((s, i) => s.addEventListener('click', () => { if (i !== cur) go(i); }));
    prev.addEventListener('click', () => go(cur - 1));
    next.addEventListener('click', () => go(cur + 1));
    let sx = null;
    track.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
    $$('[data-slide]').forEach(a => a.addEventListener('click', () => go(+a.dataset.slide)));
    track.addEventListener('touchend', e => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 50) go(cur + (dx < 0 ? 1 : -1)); });
  }

  /* ---------- FAQ ---------- */
  const faqTabs = $$('#faqTabs .tab'), groups = $$('.faq-group');
  faqTabs.forEach(t => t.addEventListener('click', () => {
    faqTabs.forEach(o => o.classList.toggle('is-on', o === t));
    groups.forEach(g => g.classList.toggle('is-on', g.dataset.g === t.dataset.g));
  }));
  groups.forEach(g => $$('details', g).forEach(d => d.addEventListener('toggle', () => { if (d.open) $$('details', g).forEach(o => { if (o !== d) o.open = false; }); })));

  /* ---------- forms (contact, promotion, newsletter) -> api/registro.php ---------- */
  $$('.js-form').forEach(form => {
    const msg = $('.form-msg', form), btn = $('button[type=submit]', form);
    form.addEventListener('submit', async e => {
      e.preventDefault();
      msg.className = 'form-msg';
      $$('.invalid', form).forEach(el => el.classList.remove('invalid'));
      if (!form.checkValidity()) {
        $$(':invalid', form).forEach(el => el.closest('.field, .check')?.classList.add('invalid'));
        msg.classList.add('err'); msg.textContent = 'Revisa los campos marcados con *.';
        form.querySelector(':invalid')?.focus(); return;
      }
      const data = new FormData(form); data.append('csrf', CSRF);
      btn.disabled = true; msg.textContent = 'Enviando…';
      try {
        const res = await fetch('api/registro.php', { method: 'POST', body: data, headers: { Accept: 'application/json' }, credentials: 'same-origin' });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.ok) {
          (json.campos || []).forEach(n => form.elements[n]?.closest('.field, .check')?.classList.add('invalid'));
          throw new Error(json.error || 'No se pudo enviar.');
        }
        form.reset(); msg.textContent = json.mensaje || '¡Listo!';
        if (form.classList.contains('promo-form')) { form.classList.add('done'); try { localStorage.setItem('promoDone', '1'); } catch (_) {} }
      } catch (err) {
        msg.classList.add('err'); msg.textContent = err.message || 'No se pudo enviar. Inténtalo de nuevo en un momento.';
      } finally { btn.disabled = false; }
    });
  });

  /* ---------- promotion pop-up ---------- */
  const modal = $('#promoModal');
  if (modal) {
    const store = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v); } catch (_) { return null; } };
    let lastFocus = null;
    const open = () => {
      if (!modal.hidden) return;
      store('promoSeen', String(Date.now()));
      lastFocus = document.activeElement; modal.hidden = false;
      requestAnimationFrame(() => modal.classList.add('show'));
      document.documentElement.classList.add('modal-open');
      setTimeout(() => $('input:not([type=hidden]):not([tabindex="-1"])', modal)?.focus(), 250);
    };
    const close = () => {
      modal.classList.remove('show'); document.documentElement.classList.remove('modal-open');
      setTimeout(() => { modal.hidden = true; }, 300);
      store('promoSeen', String(Date.now())); lastFocus?.focus?.();
    };
    $$('[data-open-promo]').forEach(b => b.addEventListener('click', open));
    $$('[data-close-promo]').forEach(b => b.addEventListener('click', close));
    document.addEventListener('keydown', e => {
      if (modal.hidden) return;
      if (e.key === 'Escape') close();
      if (e.key === 'Tab') { // keep focus inside the dialog
        const els = $$('a[href], button:not([disabled]), input:not([type=hidden]):not([tabindex="-1"]), select', modal);
        const first = els[0], last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    // open by itself once per 3 days, unless the visitor already signed up
    const delay = parseInt(modal.dataset.delay, 10) || 0;
    const due = () => !store('promoDone') && Date.now() - (+store('promoSeen') || 0) > 3 * 864e5;
    // re-checked when the timer fires: the visitor may have opened, closed or signed up meanwhile
    if (delay > 0 && due()) setTimeout(() => { if (due()) open(); }, delay * 1000);
    if (location.hash === '#promocion') open();
  }

  document.addEventListener('keydown', e => { if (e.key === 'Escape') { header.classList.remove('menu-open'); closeMenus(); } });

  /* ---------- boot ---------- */
  resize(); onScroll(); calc(); go(0);
  requestAnimationFrame(frame);
})();
