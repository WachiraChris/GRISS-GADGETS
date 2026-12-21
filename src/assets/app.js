/* Griss Gadgets — filtering, sorting and the WhatsApp enquiry list. No dependencies. */
(() => {
  'use strict';
  const G = window.GG || {};
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const money = (n) => `${G.cur || 'KES'} ${Number(n).toLocaleString('en-US')}`;

  /* ---------- enquiry list (persists in localStorage) ---------- */
  const KEY = 'gg-list-v1';
  let list = [];
  try { list = JSON.parse(localStorage.getItem(KEY)) || []; } catch { list = []; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch {} };

  // Product info comes from whichever element on the page describes it.
  const info = (id) => {
    const el = $(`[data-add="${CSS.escape(id)}"][data-name]`);
    return el ? { id, name: el.dataset.name, price: +el.dataset.price, hex: el.dataset.hex, style: el.dataset.style } : null;
  };
  const mini = (item) => {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 120 240'); svg.setAttribute('class', 'art'); svg.setAttribute('aria-hidden', 'true');
    svg.style.setProperty('--c', item.hex || '#444');
    const use = document.createElementNS(NS, 'use'); use.setAttribute('href', `#${item.style || 'ip-base'}`);
    svg.append(use); return svg;
  };

  const syncButtons = () => {
    $$('[data-add]').forEach((b) => {
      const on = list.some((i) => i.id === b.dataset.add);
      b.setAttribute('aria-pressed', on);
      const label = b.closest('.pdp-act') ? (on ? '✓ In your list' : '+ Add to list') : (on ? '✓ Listed' : '+ List');
      b.firstElementChild.textContent = label;
    });
    $$('[data-count]').forEach((c) => (c.textContent = list.length));
  };

  const renderList = () => {
    const ul = $('[data-items]');
    if (!ul) return;
    ul.replaceChildren();
    if (!list.length) {
      const li = document.createElement('li');
      li.className = 'none';
      li.textContent = 'Your list is empty. Tap “+ List” on any phone.';
      ul.append(li);
    }
    for (const item of list) {
      const li = document.createElement('li');
      li.append(mini(item));
      const d = document.createElement('div');
      const s = document.createElement('strong'); s.textContent = item.name;
      const p = document.createElement('span'); p.textContent = money(item.price);
      d.append(s, p);
      const rm = document.createElement('button');
      rm.type = 'button'; rm.textContent = 'Remove'; rm.dataset.remove = item.id;
      li.append(d, rm);
      ul.append(li);
    }
    const total = list.reduce((t, i) => t + i.price, 0);
    $('[data-total]').textContent = money(total);
    const send = $('[data-send]');
    const msg = `Hi ${G.name}, I'm interested in these phones:\n` +
      list.map((i, n) => `${n + 1}. ${i.name} — ${money(i.price)}`).join('\n') +
      `\n\nAre they available?`;
    send.href = `https://wa.me/${G.wa}?text=${encodeURIComponent(msg)}`;
    send.setAttribute('aria-disabled', list.length ? 'false' : 'true');
  };

  const toggle = (id) => {
    const i = list.findIndex((x) => x.id === id);
    if (i > -1) list.splice(i, 1);
    else { const p = info(id); if (p) list.push(p); }
    save(); syncButtons(); renderList();
    const btn = $('.list-btn');
    if (btn) { btn.classList.remove('bump'); void btn.offsetWidth; btn.classList.add('bump'); }
  };

  document.addEventListener('click', (e) => {
    const add = e.target.closest('[data-add]');
    if (add) return toggle(add.dataset.add);
    const rm = e.target.closest('[data-remove]');
    if (rm) { list = list.filter((x) => x.id !== rm.dataset.remove); save(); syncButtons(); renderList(); return; }
    if (e.target.closest('[data-open-list]')) { renderList(); $('#list')?.showModal(); return; }
    if (e.target.closest('[data-clear]')) { list = []; save(); syncButtons(); renderList(); return; }
    const dlg = $('#list');
    if (dlg?.open && e.target === dlg) dlg.close(); // click on backdrop
  });

  /* ---------- filters (home page only) ---------- */
  const grid = $('[data-grid]');
  if (grid) {
    const cards = $$('.card', grid);
    const f = Object.fromEntries($$('[data-f]').map((el) => [el.dataset.f, el]));
    const brandBtns = $$('.seg [data-brand]');
    const maxDefault = f.max.max;
    let brand = '';

    const readURL = () => {
      const u = new URLSearchParams(location.search);
      f.q.value = u.get('q') || '';
      f.series.value = u.get('series') || '';
      f.storage.value = u.get('storage') || '';
      f.max.value = u.get('max') || maxDefault;
      f.sort.value = u.get('sort') || 'new';
      brand = u.get('brand') || '';
    };
    const writeURL = () => {
      const u = new URLSearchParams();
      if (f.q.value.trim()) u.set('q', f.q.value.trim());
      if (brand) u.set('brand', brand);
      if (f.series.value) u.set('series', f.series.value);
      if (f.storage.value) u.set('storage', f.storage.value);
      if (f.max.value !== maxDefault) u.set('max', f.max.value);
      if (f.sort.value !== 'new') u.set('sort', f.sort.value);
      const qs = u.toString();
      history.replaceState(null, '', (qs ? `?${qs}` : location.pathname) + location.hash);
    };

    const apply = () => {
      const terms = f.q.value.toLowerCase().replace(/\+/g, ' plus').split(/\s+/).filter(Boolean);
      const max = +f.max.value;
      let shown = 0;
      for (const c of cards) {
        const d = c.dataset;
        const vars = c._v || (c._v = JSON.parse(d.vars));
        const fit = vars.filter(([st, pr]) => (!f.storage.value || String(st) === f.storage.value) && pr <= max);
        const ok = fit.length > 0 && (!brand || d.brand === brand) &&
          (!f.series.value || d.series === f.series.value) &&
          terms.every((t) => d.search.includes(t));
        c.hidden = !ok;
        if (ok) {
          shown++;
          const lo = Math.min(...fit.map((x) => x[1]));
          d.price = lo;
          $('[data-p]', c).textContent = money(lo);
          $('[data-from]', c).hidden = new Set(fit.map((x) => x[1])).size < 2 && fit.length < 2;
        }
      }
      const s = f.sort.value;
      const sorted = [...cards].sort((a, b) =>
        s === 'low' ? a.dataset.price - b.dataset.price :
        s === 'high' ? b.dataset.price - a.dataset.price :
        b.dataset.gen - a.dataset.gen || b.dataset.price - a.dataset.price);
      grid.append(...sorted);
      if (!reduce) {
        let i = 0;
        for (const c of sorted) {
          if (c.hidden) continue;
          c.classList.remove('enter'); void c.offsetWidth;
          c.style.setProperty('--i', Math.min(i++, 12));
          c.classList.add('enter');
        }
      }
      $('[data-result]').textContent = shown;
      $('[data-empty]').hidden = shown > 0;
      $('[data-maxout]').textContent = money(max);
      brandBtns.forEach((b) => b.classList.toggle('on', b.dataset.brand === brand));
      // Narrow the series list to the chosen brand
      $$('option', f.series).forEach((o) => { o.hidden = !!(o.value && brand && !o.value.startsWith(brand === 'iPhone' ? 'iPhone' : 'Galaxy')); });
      writeURL();
    };

    let t;
    f.q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(apply, 90); });
    ['series', 'storage', 'sort'].forEach((k) => f[k].addEventListener('change', apply));
    f.max.addEventListener('input', apply);
    brandBtns.forEach((b) => b.addEventListener('click', () => {
      brand = b.dataset.brand;
      if (f.series.value && brand && !f.series.value.startsWith(brand === 'iPhone' ? 'iPhone' : 'Galaxy')) f.series.value = '';
      apply();
    }));
    $('[data-reset]').addEventListener('click', () => { history.replaceState(null, '', location.pathname); readURL(); apply(); });

    document.addEventListener('keydown', (e) => {
      if (e.key === '/' && !/input|select|textarea/i.test(document.activeElement.tagName)) { e.preventDefault(); f.q.focus(); }
    });

    readURL();
    if (location.search) apply();
  }

  syncButtons();

  /* ---------- product page: option picker ---------- */
  const vdata = $('#variants');
  if (vdata) {
    const vs = JSON.parse(vdata.textContent);
    const keys = ['storage', 'sim', 'color'];
    let cur = vs.find((v) => v.id === new URLSearchParams(location.search).get('v')) || vs[0];
    const addBtn = $('.pdp-act [data-add]'), waBtn = $('[data-vwa]'), priceEl = $('[data-vprice]'), artEl = $('.pdp-art .art');
    const render = (initial) => {
      priceEl.textContent = money(cur.price);
      if (!initial && !reduce) { priceEl.classList.remove('flash'); void priceEl.offsetWidth; priceEl.classList.add('flash'); }
      waBtn.href = `https://wa.me/${G.wa}?text=${encodeURIComponent(`Hi ${G.name}, is the ${cur.name} (${money(cur.price)}) available?`)}`;
      Object.assign(addBtn.dataset, { add: cur.id, name: cur.name, price: cur.price, hex: cur.hex, style: cur.style });
      if (artEl && artEl.tagName.toLowerCase() === 'svg') artEl.style.setProperty('--c', cur.hex);
      $$('.opt').forEach((b) => {
        const k = b.dataset.opt, val = b.dataset.val;
        b.setAttribute('aria-pressed', cur[k] === val);
        const exists = vs.some((v) => v[k] === val && keys.every((o) => o === k || !cur[o] || v[o] === cur[o]));
        b.classList.toggle('alt', !exists);
      });
      $$('[data-sel]').forEach((el) => { const k = el.dataset.sel; el.textContent = k === 'storage' ? `${cur[k]}GB` : cur[k]; });
      if (!initial) history.replaceState(null, '', `?v=${cur.id}`);
      syncButtons();
    };
    document.addEventListener('click', (e) => {
      const b = e.target.closest('.opt');
      if (!b) return;
      const k = b.dataset.opt, val = b.dataset.val;
      const cands = vs.filter((v) => v[k] === val);
      const score = (v) => keys.reduce((n, o) => n + (o !== k && v[o] === cur[o] ? 1 : 0), 0);
      cur = cands.sort((a, b2) => score(b2) - score(a) || a.price - b2.price)[0];
      render();
    });
    render(true);
  }

  /* ---------- motion ---------- */
  const top = $('.top');
  const onScroll = () => top && top.classList.toggle('scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // Scroll reveal
  const rev = $$('.reveal');
  if ('IntersectionObserver' in window && !reduce) {
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { rootMargin: '0px 0px -8% 0px' });
    rev.forEach((el) => io.observe(el));
  } else rev.forEach((el) => el.classList.add('in'));

  if (reduce) return;

  // Count-up hero stats
  $$('[data-countup]').forEach((el) => {
    const end = +el.dataset.countup, t0 = performance.now(), dur = 1400;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / dur), v = Math.round(end * (1 - Math.pow(1 - k, 3)));
      el.textContent = v.toLocaleString('en-US');
      if (k < 1) requestAnimationFrame(step);
    };
    el.textContent = '0'; setTimeout(() => requestAnimationFrame((t) => { step(t); }), 500);
  });

  if (!fine) return;

  // Hero parallax
  const par = $('[data-parallax]'), hero = $('.hero');
  if (par && hero) {
    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      par.style.setProperty('--ry', `${x * 14}deg`); par.style.setProperty('--rx', `${-y * 10}deg`);
    });
    hero.addEventListener('pointerleave', () => { par.style.setProperty('--ry', '0deg'); par.style.setProperty('--rx', '0deg'); });
  }

  // Card tilt + spotlight
  let raf;
  document.addEventListener('pointermove', (e) => {
    const c = e.target.closest && e.target.closest('.card');
    if (!c) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const r = c.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      c.style.setProperty('--mx', `${x * 100}%`); c.style.setProperty('--my', `${y * 100}%`);
      c.style.setProperty('--ty', `${(x - 0.5) * 8}deg`); c.style.setProperty('--tx', `${(0.5 - y) * 8}deg`);
    });
  });

  // Product page: phone follows the pointer a little
  const big = $('.pdp-art .big'), box = $('.pdp-art');
  if (big && box) {
    box.addEventListener('pointermove', (e) => {
      const r = box.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      big.style.transform = `perspective(700px) rotateY(${x * 18}deg) rotateX(${-y * 12}deg) scale(1.03)`;
    });
    box.addEventListener('pointerleave', () => { big.style.transform = ''; });
  }
})();
