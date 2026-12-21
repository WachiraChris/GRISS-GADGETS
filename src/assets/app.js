/* Griss Gadgets — filtering, sorting and the WhatsApp enquiry list. No dependencies. */
(() => {
  'use strict';
  const G = window.GG || {};
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const money = (n) => `${G.cur || 'KES'} ${Number(n).toLocaleString('en-US')}`;

  /* ---------- enquiry list (persists in localStorage) ---------- */
  const KEY = 'gg-list-v1';
  let list = [];
  try { list = JSON.parse(localStorage.getItem(KEY)) || []; } catch { list = []; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch {} };

  // Product info comes from whichever element on the page describes it.
  const info = (id) => {
    const el = $(`.card[data-id="${CSS.escape(id)}"]`) || $(`[data-add="${CSS.escape(id)}"][data-name]`);
    return el ? { id, name: el.dataset.name, price: +el.dataset.price } : null;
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
      const art = $(`.card[data-id="${CSS.escape(item.id)}"] .art`) || $('.pdp-art .art');
      if (art && $(`.card[data-id="${CSS.escape(item.id)}"]`)) li.append(art.cloneNode(true));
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
        const ok = (!brand || d.brand === brand) &&
          (!f.series.value || d.series === f.series.value) &&
          (!f.storage.value || d.storage === f.storage.value) &&
          +d.price <= max &&
          terms.every((t) => d.search.includes(t));
        c.hidden = !ok;
        if (ok) shown++;
      }
      const s = f.sort.value;
      const sorted = [...cards].sort((a, b) =>
        s === 'low' ? a.dataset.price - b.dataset.price :
        s === 'high' ? b.dataset.price - a.dataset.price :
        b.dataset.gen - a.dataset.gen || b.dataset.price - a.dataset.price);
      grid.append(...sorted);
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
})();
