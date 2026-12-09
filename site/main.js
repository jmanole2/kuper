/* Landing interactions (no dependencies). */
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

  /* ---------- hero: video slowly zooms in and darkens while the headlines play ---------- */
  const hero = $('#hero'), heroMedia = $('.hero-media'), video = $('#heroVideo');
  const lines = $$('.hero-line').map(el => ({ el, chars: splitChars(el) }));
  const windows = [[0.02, 0.36], [0.36, 0.7], [0.7, 1.01]];   // when each headline shows
  let heroP = 0;
  const heroWire = video && $('#heroGl') && window.TradiusWire ? window.TradiusWire($('#heroGl'), video) : null;
  function drawHero() {
    hero.style.setProperty('--hp', heroP.toFixed(4));
    const zoom = reduced ? 1.04 : 1.04 + heroP * 0.12;
    if (heroWire) heroWire.set(smooth(clamp((heroP - 0.3) / 0.45)), zoom);   // real ship -> wireframe while the 2nd headline plays
    else if (heroMedia) heroMedia.style.transform = `scale(${zoom.toFixed(4)})`;
  }
  // don't spend battery playing a video nobody sees
  if (video) {
    if (reduced) video.removeAttribute('autoplay');
    new IntersectionObserver(es => { if (reduced) return; es[0].isIntersecting ? video.play().catch(() => {}) : video.pause(); }).observe(hero);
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

  /* ---------- "cómo trabajamos": sticky video that turns into a wireframe as the steps scroll by ---------- */
  const scrubs = $$('.scrub').map(el => ({ el, chars: splitChars(el) }));
  const ops = $('#porque'), opsSteps = $$('.ops-step'), opsTag = $('#opsTag'), opsVids = $$('.ops-video[data-step]');
  const opsWire = opsVids.length && $('#opsGl') && window.TradiusWire ? window.TradiusWire($('#opsGl'), opsVids[0]) : null;
  let opsOn = 0, opsInView = false;
  // one clip per step; only the clip of the active step plays
  const playOps = () => opsVids.forEach((v, i) => { if (i === opsOn && opsInView && !reduced) v.play().catch(() => {}); else v.pause(); });
  if (ops && opsVids.length) new IntersectionObserver(es => { opsInView = es[0].isIntersecting; playOps(); }, { rootMargin: '200px' }).observe(ops);
  function setOpsClip(i) {
    if (i === opsOn || !opsVids[i]) return;
    opsOn = i;
    opsVids.forEach((v, k) => v.classList.toggle('is-on', k === i));
    if (opsVids[i].preload !== 'auto') { opsVids[i].preload = 'auto'; opsVids[i].load(); }
    if (opsVids[i + 1] && opsVids[i + 1].preload !== 'auto') { opsVids[i + 1].preload = 'auto'; opsVids[i + 1].load(); }
    opsWire?.video(opsVids[i]);
    const fr = $('.ops-frame'); fr.classList.remove('swap'); void fr.offsetWidth; fr.classList.add('swap');
    playOps();
  }
  function updateSteps() {
    const vh = innerHeight;
    scrubs.forEach(s => { const r = s.el.getBoundingClientRect(); setChars(s.chars, reduced ? 1 : (vh * 0.8 - r.top) / (r.height + vh * 0.2), false); });
    let best = 0, bd = Infinity;
    opsSteps.forEach((st, i) => { const r = st.getBoundingClientRect(), d = Math.abs(r.top + r.height * 0.35 - vh / 2); if (d < bd) { bd = d; best = i; } });
    opsSteps.forEach((st, i) => st.classList.toggle('is-on', i === best));
    if (ops && opsSteps.length) {
      setOpsClip(best);
      // inside each step: real footage first, then it is wiped into the wireframe
      const r = opsSteps[best].getBoundingClientRect();
      const p = clamp((vh * 0.62 - r.top) / r.height);
      const w = smooth(clamp((p - 0.25) / 0.45));
      if (opsWire) opsWire.set(w, 1.02 + p * 0.05);
      if (opsTag) opsTag.textContent = w > 0.5 ? 'Gemelo digital' : 'Operación real';
    }
  }

  /* ---------- scroll loop ---------- */
  let ticking = false;
  function onScroll() {
    const r = hero.getBoundingClientRect();
    heroP = clamp(-r.top / (r.height - innerHeight));
    header.classList.toggle('on-dark', r.bottom > 80);
    drawHero(); updateHeroText(); updateSteps();
    ticking = false;
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  addEventListener('resize', () => { onScroll(); layoutTrack(); });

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
      store('promoSeen', String(Date.now())); try { sessionStorage.setItem('promoVisit', '1'); } catch (_) {}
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
    // opens by itself shortly after arriving, once per visit, unless the visitor already signed up
    const delay = parseInt(modal.dataset.delay, 10) || 0;
    const seenThisVisit = () => { try { return sessionStorage.getItem('promoVisit') === '1'; } catch (_) { return false; } };
    const due = () => !store('promoDone') && !seenThisVisit();
    // re-checked when the timer fires: the visitor may have opened, closed or signed up meanwhile
    if (delay > 0 && due()) setTimeout(() => { if (due()) open(); }, delay * 1000);
    if (location.hash === '#promocion') open();
  }

  document.addEventListener('keydown', e => { if (e.key === 'Escape') { header.classList.remove('menu-open'); closeMenus(); } });

  /* ---------- boot ---------- */
  onScroll(); calc(); go(0);
})();
