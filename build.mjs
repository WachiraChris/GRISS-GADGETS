// Static site generator for Griss Gadgets — zero dependencies.
// Usage: node build.mjs   (optionally SITE_URL=https://your.domain node build.mjs)
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const cfg = JSON.parse(readFileSync('site.config.json', 'utf8'));
const raw = JSON.parse(readFileSync('data/products.json', 'utf8'));
const SITE = (process.env.SITE_URL || cfg.siteUrl).replace(/\/$/, '');
const OUT = 'dist';
// Real photos per model (see README): { "<model-slug>": { file, w, h, credit, license, licenseUrl, source } }
const photos = existsSync('data/photos.json') ? JSON.parse(readFileSync('data/photos.json', 'utf8')) : {};
// The shop's own photos (made by tools/own_photos.py from photos/) replace the placeholders.
if (existsSync('data/own-photos.json')) Object.assign(photos, JSON.parse(readFileSync('data/own-photos.json', 'utf8')));

/* ---------- helpers ---------- */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slugify = (s) => s.toLowerCase().replace(/\+/g, ' plus').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const fmt = (n) => `${cfg.currency} ${n.toLocaleString('en-US')}`;
const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const wa = (text) => `https://wa.me/${cfg.whatsapp}?text=${encodeURIComponent(text)}`;
const tel = `tel:${cfg.phoneIntl}`;
const SOCIAL_ICONS = {
  instagram: ['Instagram', '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 2.2c3.2 0 3.6 0 4.8.1 1.2.1 1.8.2 2.2.4.6.2 1 .5 1.4.9.4.4.7.8.9 1.4.2.4.4 1.1.4 2.2.1 1.3.1 1.6.1 4.8s0 3.6-.1 4.8c-.1 1.2-.2 1.8-.4 2.2-.2.6-.5 1-.9 1.4-.4.4-.8.7-1.4.9-.4.2-1.1.4-2.2.4-1.3.1-1.6.1-4.8.1s-3.6 0-4.8-.1c-1.2-.1-1.8-.2-2.2-.4-.6-.2-1-.5-1.4-.9-.4-.4-.7-.8-.9-1.4-.2-.4-.4-1.1-.4-2.2C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.8c.1-1.2.2-1.8.4-2.2.2-.6.5-1 .9-1.4.4-.4.8-.7 1.4-.9.4-.2 1.1-.4 2.2-.4C8.4 2.2 8.8 2.2 12 2.2Zm0 2c-3.1 0-3.5 0-4.7.1-1.1.1-1.7.2-2 .4-.5.2-.9.4-1.3.8-.4.4-.6.8-.8 1.3-.2.4-.3.9-.4 2-.1 1.2-.1 1.6-.1 4.7s0 3.5.1 4.7c.1 1.1.2 1.7.4 2 .2.5.4.9.8 1.3.4.4.8.6 1.3.8.4.2.9.3 2 .4 1.2.1 1.6.1 4.7.1s3.5 0 4.7-.1c1.1-.1 1.7-.2 2-.4.5-.2.9-.4 1.3-.8.4-.4.6-.8.8-1.3.2-.4.3-.9.4-2 .1-1.2.1-1.6.1-4.7s0-3.5-.1-4.7c-.1-1.1-.2-1.7-.4-2-.2-.5-.4-.9-.8-1.3-.4-.4-.8-.6-1.3-.8-.4-.2-.9-.3-2-.4-1.2-.1-1.6-.1-4.7-.1Zm0 3.1a4.7 4.7 0 1 1 0 9.4 4.7 4.7 0 0 1 0-9.4Zm0 2a2.7 2.7 0 1 0 0 5.4 2.7 2.7 0 0 0 0-5.4Zm4.9-3.3a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2Z"/></svg>'],
  tiktok: ['TikTok', '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M16.6 2h-3.3v13.3a2.9 2.9 0 1 1-2.1-2.8V9.2a6.2 6.2 0 1 0 5.4 6.1V8.6a7.9 7.9 0 0 0 4.6 1.5V6.8a4.6 4.6 0 0 1-4.6-4.6Z"/></svg>'],
  facebook: ['Facebook', '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M13.5 22v-8.2h2.8l.4-3.2h-3.2V8.5c0-.9.3-1.6 1.6-1.6h1.7V4.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.3H7.3v3.2h2.8V22h3.4Z"/></svg>'],
};
const socials = Object.entries(cfg.social || {}).filter(([k, url]) => url && SOCIAL_ICONS[k]);
const socialLinks = (cls) => socials.length ? `<div class="${cls}">${socials.map(([k, url]) => `<a href="${esc(url)}" rel="noopener me" target="_blank" aria-label="${cfg.name} on ${SOCIAL_ICONS[k][0]}" title="${SOCIAL_ICONS[k][0]}">${SOCIAL_ICONS[k][1]}</a>`).join('')}</div>` : '';
const TRUCK = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M3 5h11v3h3.6L21 12.2V17h-2.1a2.5 2.5 0 0 1-4.8 0H9.9a2.5 2.5 0 0 1-4.8 0H3V5Zm2 2v8h.3a2.5 2.5 0 0 1 4.4 0H12V7H5Zm9 3v5h.3a2.5 2.5 0 0 1 4.4 0h.3v-2.1L16.6 10H14ZM7.5 16a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm9 0a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Z"/></svg>';

const COLORS = { burgundy: '#6b1f2e', black: '#1c1d20', blue: '#2d4a6b', silver: '#d9dbde' };
const PALETTE = {
  'ip-pro': ['#8f8a82', '#2f3033', '#dcd9d2', '#3d4b5c'],
  'ip-pro17': ['#c46a2b', '#2b3a55', '#d8d9db'],
  'ip-base': ['#f0d5da', '#2b2e33', '#cfe2da', '#ebe5cf', '#bccbe0'],
  'sg': ['#1d1f23', '#cdc6b8', '#5d6d80', '#8a789a', '#c6ced8'],
};

/* ---------- normalise products ---------- */
const products = raw.map((p) => {
  const isApple = p.brand === 'Apple';
  const gen = parseInt(p.model.replace(/\D+/g, ' ').trim(), 10);
  const variant = /ultra/i.test(p.model) ? 'Ultra' : /pro max/i.test(p.model) ? 'Pro Max' : /pro/i.test(p.model) ? 'Pro'
    : /plus/i.test(p.model) ? 'Plus' : /mini/i.test(p.model) ? 'Mini' : '';
  const family = isApple ? `iPhone ${p.model}` : `Galaxy ${p.model}`;
  const series = isApple ? `iPhone ${gen}` : `Galaxy S${gen}`;
  const parts = [family, p.storage ? `${p.storage}GB` : '', p.sim || '', p.color || ''].filter(Boolean);
  const title = parts.join(' ');
  const fullName = `${isApple ? 'Apple' : 'Samsung'} ${title}`;
  let style;
  if (isApple) style = gen >= 17 && variant.startsWith('Pro') ? 'ip-pro17' : variant.startsWith('Pro') ? 'ip-pro' : 'ip-base';
  else style = gen <= 21 ? 'sg-island' : variant === 'Ultra' ? 'sg-ultra' : 'sg-base';
  const palette = PALETTE[style.startsWith('sg') ? 'sg' : style];
  const slug = slugify(fullName);
  const hex = p.color ? COLORS[p.color.toLowerCase()] || '#777' : palette[hash(slug) % palette.length];
  const condition = p.condition || (isApple ? '' : 'Original Samsung Refurbished');
  const year = isApple ? 2008 + gen : 2000 + gen; // iPhone 11 = 2019, Galaxy S20 = 2020
  return { ...p, isApple, gen, year, variant, family, series, title, fullName, slug, style, hex, condition,
    brandLabel: isApple ? 'iPhone' : 'Samsung' };
});
products.sort((a, b) => b.gen - a.gen || b.price - a.price);
const bySlug = new Set();
for (const p of products) { if (bySlug.has(p.slug)) throw new Error(`Duplicate product: ${p.slug}`); bySlug.add(p.slug); }

/* ---------- group variants into models (one card / page per model) ---------- */
const models = [];
for (const p of products) {
  let m = models.find((x) => x.family === p.family);
  if (!m) {
    const slug = slugify(p.family);
    const palette = PALETTE[p.style.startsWith('sg') ? 'sg' : p.style];
    m = { family: p.family, slug, fullName: `${p.isApple ? 'Apple' : 'Samsung'} ${p.family}`, isApple: p.isApple, brandLabel: p.brandLabel,
      series: p.series, gen: p.gen, year: p.year, variant: p.variant, style: p.style, condition: p.condition, hex: palette[hash(slug) % palette.length], variants: [] };
    models.push(m);
  }
  p.model_ = m;
  m.variants.push(p);
}
for (const m of models) {
  for (const v of m.variants) if (!v.color) v.hex = m.hex;
  m.variants.sort((a, b) => a.price - b.price);
  m.min = m.variants[0].price;
  m.max = m.variants[m.variants.length - 1].price;
  m.storages = [...new Set(m.variants.map((v) => v.storage).filter(Boolean))].sort((a, b) => a - b);
  m.sims = [...new Set(m.variants.map((v) => v.sim).filter(Boolean))];
  m.colors = [...new Set(m.variants.map((v) => v.color).filter(Boolean))];
  m.photo = photos[m.slug];
  m.image = m.photo?.file || m.variants.find((v) => v.image)?.image;
  m.hex = m.variants[0].hex;
}
models.sort((a, b) => b.year - a.year || b.max - a.max);
const mIphones = models.filter((m) => m.isApple), mSamsungs = models.filter((m) => !m.isApple);
const optLabel = (v) => [v.storage ? `${v.storage}GB` : '', v.sim, v.color].filter(Boolean).join(' · ');
const pageUrl = (m, v) => `${SITE}/phones/${m.slug}/${v && m.variants.length > 1 ? `?v=${v.slug}` : ''}`;

const iphones = products.filter((p) => p.isApple);
const samsungs = products.filter((p) => !p.isApple);
const cheapest = (list) => list.reduce((a, b) => (b.price < a.price ? b : a));
const priciest = (list) => list.reduce((a, b) => (b.price > a.price ? b : a));
const minPrice = cheapest(products).price;
const maxPrice = priciest(products).price;
const storages = [...new Set(products.map((p) => p.storage).filter(Boolean))].sort((a, b) => a - b);
const seriesList = [...new Set(products.map((p) => p.series))];
const updated = new Date(cfg.pricesUpdated + 'T00:00:00Z').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/* ---------- SVG device illustrations (one sprite, reused via <use>) ---------- */
const lens = (x, y, r = 9) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#121316" stroke="#3a3d44" stroke-width="2.4"/><circle cx="${x}" cy="${y}" r="${r * 0.42}" fill="#26324d"/><circle cx="${x - r * 0.25}" cy="${y - r * 0.25}" r="${r * 0.14}" fill="#9fb3d9" opacity=".8"/>`;
const flash = (x, y, r = 3.2) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#f4eccb" stroke="#0003"/>`;
const body = (rx) => `<rect x="8" y="4" width="104" height="232" rx="${rx}" fill="var(--c)"/><rect x="8" y="4" width="104" height="232" rx="${rx}" fill="url(#gl)"/><rect x="8.75" y="4.75" width="102.5" height="230.5" rx="${rx}" fill="none" stroke="#0000002a" stroke-width="1.5"/>`;
const plate = (x, y, w, h, rx) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="#ffffff1f" stroke="#0000001f"/>`;
const SPRITE = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<linearGradient id="gl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient>
<symbol id="ip-base" viewBox="0 0 120 240">${body(18)}${plate(18, 14, 42, 42, 12)}${lens(30, 26)}${lens(48, 44)}${flash(49, 24)}</symbol>
<symbol id="ip-pro" viewBox="0 0 120 240">${body(18)}${plate(16, 12, 54, 54, 14)}${lens(31, 27, 10)}${lens(31, 51, 10)}${lens(54, 39, 10)}${flash(55, 20)}</symbol>
<symbol id="ip-pro17" viewBox="0 0 120 240">${body(18)}${plate(8, 8, 104, 62, 16)}${lens(27, 26, 10)}${lens(27, 52, 10)}${lens(50, 39, 10)}${flash(92, 30)}</symbol>
<symbol id="sg-ultra" viewBox="0 0 120 240">${body(9)}${lens(30, 24, 10)}${lens(30, 48, 10)}${lens(30, 72, 10)}${lens(52, 30, 6)}${flash(52, 47)}</symbol>
<symbol id="sg-base" viewBox="0 0 120 240">${body(15)}${lens(28, 24, 8.5)}${lens(28, 45, 8.5)}${lens(28, 66, 8.5)}${flash(46, 24)}</symbol>
<symbol id="sg-island" viewBox="0 0 120 240">${body(15)}${plate(15, 12, 40, 80, 12)}${lens(35, 29, 9)}${lens(35, 52, 9)}${lens(35, 75, 9)}${flash(50, 18, 2.6)}</symbol>
</defs></svg>`;

const art = (p, root, cls = 'art', eager = false) => p.image
  ? `<img class="${cls} photo" src="${root}${esc(p.image)}" alt="${esc(p.fullName)}" width="${p.photo?.w || 240}" height="${p.photo?.h || 480}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`
  : `<svg class="${cls}" viewBox="0 0 120 240" role="img" aria-label="Illustration of ${esc(p.fullName)}" style="--c:${p.hex}"><use href="#${p.style}"/></svg>`;

const badges = (p) => [
  p.condition ? `<span class="badge b-ok">Refurbished</span>` : '',
  p.sim ? `<span class="badge">${esc(p.sim)}</span>` : '',
  p.color ? `<span class="badge"><i style="background:${p.hex}"></i>${esc(p.color)}</span>` : '',
].join('');

const enquiry = (p) => `Hi ${cfg.name}, is the ${p.fullName} (${fmt(p.price)}) available?`;

/* ---------- shared layout ---------- */
const head = ({ title, desc, path, root, ld = [], extra = '' }) => `<!doctype html>
<html lang="en-KE">
<head>
<meta charset="utf-8">
<script>document.documentElement.className+=" js"</script>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}${path}">
<meta name="theme-color" content="#0e0f12">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(cfg.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:locale" content="en_KE">
<meta name="twitter:card" content="summary">
<link rel="icon" href="${root}assets/icon.svg" type="image/svg+xml">
<link rel="manifest" href="${root}manifest.webmanifest">
<link rel="stylesheet" href="${root}assets/styles.css">
${ld.map((o) => `<script type="application/ld+json">${json(o)}</script>`).join('\n')}
${extra}
<script src="${root}assets/app.js" defer></script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
${SPRITE}
<header class="top">
  <div class="wrap top-in">
    <a class="logo" href="${root}" aria-label="${esc(cfg.name)} home"><span class="logo-mark" aria-hidden="true">G</span><span>Griss<b>Gadgets</b></span></a>
    <nav class="top-nav" aria-label="Main">
      <a href="${root}#phones">Phones</a><a href="${root}#faq">FAQ</a><a href="${root}#contact">Contact</a>
    </nav>
    <div class="top-act">
      <a class="btn ghost hide-sm" href="${tel}">☎ ${esc(cfg.phone)}</a>
      <button class="btn list-btn" type="button" data-open-list aria-label="Open my order list">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M7 4h10l1 3h3v2h-1.2l-1.6 10.4A2 2 0 0 1 16.2 21H7.8a2 2 0 0 1-2-1.6L4.2 9H3V7h3l1-3Zm.7 3h8.6l-.4-1H8.1l-.4 1ZM6.2 9l1.6 10h8.4l1.6-10H6.2Z"/></svg>
        <span class="hide-sm">My list</span><span class="count" data-count>0</span>
      </button>
    </div>
  </div>
</header>`;

const footer = (root) => `
<footer class="foot" id="contact">
  <div class="wrap foot-in">
    <div>
      <a class="logo" href="${root}"><span class="logo-mark" aria-hidden="true">G</span><span>Griss<b>Gadgets</b></span></a>
      <p>${esc(cfg.tagline)}.${cfg.address ? `<br><strong>Visit us:</strong> ${esc(cfg.address)}${cfg.city ? `, ${esc(cfg.city)}` : ''}` : ''}${cfg.openingHours ? `<br>Open: ${esc(cfg.openingHours)}` : ''}${cfg.delivery ? `<br><strong>Delivery:</strong> countrywide, at the client's cost` : ''}</p>
    </div>
    <div>
      <h2>Talk to us</h2>
      <p><a href="${tel}">Call ${esc(cfg.phone)}</a><br><a href="${wa(`Hi ${cfg.name}, I'd like to ask about a phone.`)}" rel="noopener">WhatsApp ${esc(cfg.phone)}</a></p>
      ${socials.length ? `<h2>Follow us</h2>${socialLinks('social')}` : ''}
    </div>
    <div>
      <h2>Prices</h2>
      <p>Prices in Kenya Shillings, last updated ${updated}. Stock moves fast — confirm availability on WhatsApp. ${Object.keys(photos).length ? `Photos show each model; colours vary.${Object.values(photos).some((p) => !p.own) ? ` <a href="${root}credits/">Photo credits</a>` : ''}` : 'Phone images are illustrations; colours vary.'}</p>
    </div>
  </div>
  <div class="wrap copy">© ${new Date(cfg.pricesUpdated).getFullYear()} ${esc(cfg.name)}. iPhone is a trademark of Apple Inc. Galaxy is a trademark of Samsung Electronics. ${esc(cfg.name)} is an independent reseller.</div>
</footer>
<a class="fab" href="${wa(`Hi ${cfg.name}, I'd like to ask about a phone.`)}" rel="noopener" aria-label="Chat on WhatsApp">
  <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true"><path fill="currentColor" d="M16 3a13 13 0 0 0-11.2 19.6L3 29l6.6-1.7A13 13 0 1 0 16 3Zm0 23.6c-2 0-3.9-.5-5.6-1.5l-.4-.2-3.9 1 1-3.8-.3-.4A10.6 10.6 0 1 1 16 26.6Zm5.8-7.9c-.3-.2-1.9-.9-2.2-1s-.5-.2-.7.2-.8 1-1 1.2-.4.2-.7 0a8.7 8.7 0 0 1-4.3-3.8c-.3-.6.3-.5.9-1.6.1-.2 0-.4 0-.5l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6a1.2 1.2 0 0 0-.9.4 3.6 3.6 0 0 0-1.1 2.7 6.4 6.4 0 0 0 1.3 3.3 14.4 14.4 0 0 0 5.6 4.9c2 .9 2.9 1 3.9.8a3.3 3.3 0 0 0 2.2-1.5 2.7 2.7 0 0 0 .2-1.5c-.1-.1-.3-.2-.6-.4Z"/></svg>
</a>
<dialog class="drawer" id="list" aria-labelledby="list-title">
  <form method="dialog" class="drawer-in">
    <div class="drawer-head"><h2 id="list-title">My order list</h2><button class="x" value="close" aria-label="Close">✕</button></div>
    <p class="muted small">Add phones, set how many of each you want, then send the whole order to us on WhatsApp in one message.</p>
    <ul class="list-items" data-items></ul>
    <div class="drawer-foot">
      <div class="total"><span>Total · <span data-totalqty>0 phones</span></span><strong data-total>${cfg.currency} 0</strong></div>
      <a class="btn wa block" data-send href="#" rel="noopener">Send list on WhatsApp</a>
      <button class="btn ghost block" type="button" data-clear>Clear list</button>
    </div>
  </form>
</dialog>
<script>window.GG=${json({ name: cfg.name, wa: cfg.whatsapp, cur: cfg.currency, root })}</script>
</body></html>`;

/* ---------- model card ---------- */
const waIcon = `<svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M16 3a13 13 0 0 0-11.2 19.6L3 29l6.6-1.7A13 13 0 1 0 16 3Zm0 23.6c-2 0-3.9-.5-5.6-1.5l-.4-.2-3.9 1 1-3.8-.3-.4A10.6 10.6 0 1 1 16 26.6Zm5.8-7.9c-.3-.2-1.9-.9-2.2-1s-.5-.2-.7.2-.8 1-1 1.2-.4.2-.7 0a8.7 8.7 0 0 1-4.3-3.8c-.3-.6.3-.5.9-1.6.1-.2 0-.4 0-.5l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6a1.2 1.2 0 0 0-.9.4 3.6 3.6 0 0 0-1.1 2.7 6.4 6.4 0 0 0 1.3 3.3 14.4 14.4 0 0 0 5.6 4.9c2 .9 2.9 1 3.9.8a3.3 3.3 0 0 0 2.2-1.5 2.7 2.7 0 0 0 .2-1.5c-.1-.1-.3-.2-.6-.4Z"/></svg>`;
const card = (m, root) => `<article class="card" data-id="${m.slug}" data-brand="${m.brandLabel}" data-series="${esc(m.series)}" data-gen="${m.year}" data-price="${m.min}" data-vars="${esc(JSON.stringify(m.variants.map((v) => [v.storage || 0, v.price])))}" data-search="${esc([m.fullName, m.series, m.variant, ...m.variants.map(optLabel)].join(' ').toLowerCase())}">
  <a class="card-art" href="${root}phones/${m.slug}/" tabindex="-1" aria-hidden="true">${art(m, root)}</a>
  <div class="card-body">
    <div class="badges">${m.condition ? '<span class="badge b-ok">Refurbished</span>' : ''}${m.variants.length > 1 ? `<span class="badge">${m.variants.length} options</span>` : ''}</div>
    <h3><a href="${root}phones/${m.slug}/">${esc(m.family)}</a></h3>
    <p class="spec">${m.storages.length ? m.storages.map((x) => `${x}GB`).join(' · ') : 'Storage: ask'}${m.colors.length ? `<span class="dots">${m.variants.filter((v, i, a) => v.color && a.findIndex((w) => w.color === v.color) === i).map((v) => `<button type="button" class="dot" style="background:${v.hex}" data-hex="${v.hex}" data-v="${v.slug}" title="${esc(v.color)}" aria-label="Show ${esc(v.color)}"></button>`).join('')}</span>` : ''}</p>
    <p class="price"><small data-from${m.variants.length > 1 ? '' : ' hidden'}>From</small> <span data-p>${fmt(m.min)}</span></p>
    <div class="card-act">
      <a class="btn sm" href="${root}phones/${m.slug}/">${m.variants.length > 1 ? 'Choose options' : 'View phone'}</a>
      <a class="btn wa sm icon" href="${wa(`Hi ${cfg.name}, I'm interested in the ${m.fullName}. Which options do you have?`)}" rel="noopener" aria-label="Ask about the ${esc(m.fullName)} on WhatsApp">${waIcon}</a>
    </div>
  </div>
</article>`;

/* ---------- structured data ---------- */
const orgId = `${SITE}/#store`;
const store = {
  '@context': 'https://schema.org', '@type': 'MobilePhoneStore', '@id': orgId, name: cfg.name, url: `${SITE}/`,
  description: cfg.description, telephone: cfg.phoneIntl, priceRange: `${fmt(minPrice)} – ${fmt(maxPrice)}`,
  currenciesAccepted: cfg.currency, areaServed: { '@type': 'Country', name: cfg.countryName },
  address: { '@type': 'PostalAddress', ...(cfg.address ? { streetAddress: cfg.address } : {}), ...(cfg.city ? { addressLocality: cfg.city } : {}), addressCountry: cfg.country },
  ...(cfg.openingHours ? { openingHours: cfg.openingHours } : {}),
  ...(cfg.delivery ? { slogan: cfg.tagline, knowsAbout: ['Countrywide phone delivery in ' + cfg.countryName] } : {}),
  ...(socials.length ? { sameAs: socials.map(([, url]) => url) } : {}),
  contactPoint: { '@type': 'ContactPoint', telephone: cfg.phoneIntl, contactType: 'sales', availableLanguage: ['English', 'Swahili'] },
};
const productLd = (p, withContext = true) => ({
  ...(withContext ? { '@context': 'https://schema.org' } : {}),
  '@type': 'Product', name: p.fullName, sku: p.slug, url: `${SITE}/phones/${p.slug}/`,
  brand: { '@type': 'Brand', name: p.isApple ? 'Apple' : 'Samsung' },
  ...(p.image ? { image: `${SITE}/${p.image}` } : {}),
  description: `${p.fullName}${p.condition ? ` — ${p.condition}` : ''}. ${fmt(p.price)} at ${cfg.name}, ${cfg.countryName}.`,
  ...(p.color ? { color: p.color } : {}),
  additionalProperty: [
    p.storage && { '@type': 'PropertyValue', name: 'Storage', value: `${p.storage}GB` },
    p.sim && { '@type': 'PropertyValue', name: 'SIM', value: p.sim },
  ].filter(Boolean),
  offers: {
    '@type': 'Offer', price: p.price, priceCurrency: cfg.currency, availability: 'https://schema.org/InStock',
    ...(p.condition ? { itemCondition: 'https://schema.org/RefurbishedCondition' } : {}),
    url: `${SITE}/phones/${p.slug}/`, seller: { '@id': orgId },
  },
});

const variantLd = (m, v) => ({ ...productLd(v, false), url: pageUrl(m, v) });
const groupLd = (m) => ({
  '@context': 'https://schema.org', '@type': 'ProductGroup', name: m.fullName, productGroupID: m.slug, url: pageUrl(m),
  brand: { '@type': 'Brand', name: m.isApple ? 'Apple' : 'Samsung' },
  description: `${m.fullName}${m.condition ? ` (${m.condition.toLowerCase()})` : ''} at ${cfg.name}, ${cfg.countryName}: ${m.variants.map((v) => `${optLabel(v) || 'standard'} ${fmt(v.price)}`).join('; ')}.`,
  variesBy: [m.storages.length > 1 && 'https://schema.org/size', m.colors.length > 1 && 'https://schema.org/color', m.sims.length > 1 && 'SIM'].filter(Boolean),
  hasVariant: m.variants.map((v) => variantLd(m, v)),
});
const modelSummaryLd = (m) => ({
  '@type': 'Product', name: m.fullName, url: pageUrl(m), brand: { '@type': 'Brand', name: m.isApple ? 'Apple' : 'Samsung' },
  offers: { '@type': 'AggregateOffer', lowPrice: m.min, highPrice: m.max, offerCount: m.variants.length, priceCurrency: cfg.currency, availability: 'https://schema.org/InStock' },
});

/* ---------- FAQ (answers generated from the live data) ---------- */
const cI = cheapest(iphones), cS = cheapest(samsungs), newestI = iphones.filter((p) => p.gen === iphones[0].gen), newestS = samsungs[0];
const faqs = [
  ['What is the cheapest iPhone at Griss Gadgets?', `The ${cI.family} ${cI.storage}GB at ${fmt(cI.price)}. iPhones start from ${fmt(cI.price)} and go up to ${fmt(priciest(iphones).price)} for the ${priciest(iphones).title}.`],
  ['What is the cheapest Samsung Galaxy phone at Griss Gadgets?', `The ${cS.title} at ${fmt(cS.price)}. Samsung Galaxy S-series phones start from ${fmt(cS.price)}; the newest, the ${newestS.family}, is ${fmt(newestS.price)}.`],
  [`How much is the iPhone ${iphones[0].gen} Pro Max in ${cfg.countryName}?`, `At ${cfg.name} the iPhone ${iphones[0].gen} Pro Max costs from ${fmt(cheapest(newestI.filter((p) => p.variant === 'Pro Max')).price)} (256GB eSIM) up to ${fmt(priciest(newestI).price)} for 512GB. The iPhone ${iphones[0].gen} Pro 256GB is ${fmt(cheapest(newestI.filter((p) => p.variant === 'Pro')).price)}.`],
  ['Are the Samsung phones original?', `Yes. ${cfg.name} sells original Samsung refurbished phones — genuine Samsung Galaxy devices, not copies.`],
  ['How do I order a phone from Griss Gadgets?', `Open any phone, choose the storage, SIM and colour you want, then tap "Order on WhatsApp" to message ${cfg.phone}, or call ${cfg.phone}. You can also add several phones to "My list" and send the whole list in one WhatsApp message.`],
  ['What is the difference between eSIM and physical SIM iPhones?', 'An eSIM iPhone has no SIM tray — your line is activated digitally (Safaricom, Airtel and Telkom Kenya support eSIM). A physical-SIM model has a tray for a normal SIM card. This is why the same iPhone 17 Pro Max can have two different prices.'],
  ['What does Dual SIM mean on a Samsung Galaxy?', 'Dual SIM phones take two SIM cards (for example Safaricom and Airtel) at the same time. Single SIM models take one.'],
  ...(cfg.delivery ? [[`Does ${cfg.name} deliver?`, `Yes. ${cfg.name} delivers phones countrywide across ${cfg.countryName}. The delivery cost is paid by the client. Tell us your location on WhatsApp (${cfg.phone}) and we'll arrange it.`]] : []),
  ...(cfg.address ? [[`Where is ${cfg.name} located?`, `${cfg.name} is at ${cfg.address}, ${cfg.city || cfg.countryName}. Call or WhatsApp ${cfg.phone} before you come to confirm the phone you want is in stock.`]] : []),
];
const faqLd = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) };

/* ---------- pages ---------- */
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
cpSync('src/assets', join(OUT, 'assets'), { recursive: true });
if (existsSync('images')) cpSync('images', join(OUT, 'images'), { recursive: true });

const heroPhotos = ['iphone-18-pro-max', 'galaxy-s26-ultra', 'iphone-17-pro-max', 'galaxy-s25-ultra', 'iphone-16-pro-max', 'galaxy-s24-ultra', 'iphone-16-pro']
  .map((k) => models.find((m) => m.slug === k && m.image)).filter(Boolean);
const hero = heroPhotos.length >= 3 ? [heroPhotos[0], heroPhotos[1], heroPhotos[2]]
  : [products.find((p) => p.style === 'ip-pro17' && p.hex === COLORS.burgundy), products.find((p) => p.style === 'sg-ultra'), products.find((p) => p.style === 'ip-pro')].filter(Boolean);

const index = head({
  title: `${cfg.name} — iPhone & Samsung Galaxy prices in ${cfg.countryName} (${new Date(cfg.pricesUpdated).getFullYear()})`,
  desc: cfg.description, path: '/', root: '',
  ld: [store,
    { '@context': 'https://schema.org', '@type': 'WebSite', name: cfg.name, url: `${SITE}/`, potentialAction: { '@type': 'SearchAction', target: `${SITE}/?q={search_term_string}`, 'query-input': 'required name=search_term_string' } },
    { '@context': 'https://schema.org', '@type': 'ItemList', name: `${cfg.name} phone price list`, numberOfItems: models.length, itemListElement: models.map((m, i) => ({ '@type': 'ListItem', position: i + 1, item: modelSummaryLd(m) })) },
    faqLd],
}) + `
<main id="main">
<section class="hero"><div class="blob b1" aria-hidden="true"></div><div class="blob b2" aria-hidden="true"></div><div class="grain" aria-hidden="true"></div>
  <div class="wrap hero-in">
    <div class="hero-copy">
      <p class="eyebrow up" style="--d:0"><span class="dot" aria-hidden="true"></span>${cfg.address ? `${esc(cfg.address)}, ${esc(cfg.city || '')} · ` : ''}Prices updated ${updated}</p>
      <h1 class="up" style="--d:1">Original iPhones &amp; Samsung Galaxy phones, <span>at affordable prices.</span></h1>
      <p class="lead up" style="--d:2">${models.length} models to choose from — from the iPhone 11 to the brand-new iPhone ${iphones[0].gen} Pro Max, and Galaxy S20 to S${newestS.gen} Ultra. Pick a model, choose your storage and colour, and we'll sort you out on WhatsApp.</p>
      <div class="hero-cta up" style="--d:3">
        <a class="btn primary lg" href="#phones">Browse phones</a>
        <a class="btn wa lg" href="${wa(`Hi ${cfg.name}, I'd like to ask about a phone.`)}" rel="noopener">WhatsApp us</a>
      </div>
      ${cfg.delivery ? `<p class="deliver up" style="--d:4">${TRUCK}<span><b>Countrywide delivery</b> · delivery cost paid by the client</span></p>` : ''}
      <ul class="stats up" style="--d:5" aria-label="Quick facts">
        <li><strong data-countup="${mIphones.length}">${mIphones.length}</strong><span>iPhone models</span></li>
        <li><strong data-countup="${mSamsungs.length}">${mSamsungs.length}</strong><span>Galaxy models</span></li>
        <li><strong data-countup="${minPrice}">${fmt(minPrice).replace(cfg.currency + ' ', '')}</strong><span>${cfg.currency} starting price</span></li>
      </ul>
    </div>
    <div class="hero-art" aria-hidden="true" data-parallax>${hero.map((p, i) => `<div class="float f${i}${p.image ? ' has-photo' : ''}">${art(p, '', 'art', i === 0)}</div>`).join('')}</div>
  </div>
</section>

<section class="shop wrap" id="phones" aria-labelledby="phones-h">
  <div class="shop-head">
    <h2 id="phones-h">All phones</h2>
    <p class="muted" aria-live="polite"><span data-result>${models.length}</span> models</p>
  </div>
  <form class="filters" role="search" onsubmit="return false">
    <label class="search"><span class="sr">Search phones</span>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M10 4a6 6 0 1 0 3.7 10.7l4.8 4.8 1.4-1.4-4.8-4.8A6 6 0 0 0 10 4Zm0 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z"/></svg>
      <input type="search" name="q" placeholder="Search e.g. “S23 Ultra”, “15 Pro Max”, “512”" autocomplete="off" data-f="q"><kbd class="hide-sm">/</kbd>
    </label>
    <div class="seg" role="group" aria-label="Brand">
      <button type="button" class="on" data-brand="">All</button><button type="button" data-brand="iPhone">iPhone</button><button type="button" data-brand="Samsung">Samsung</button>
    </div>
    <label class="sel"><span class="sr">Series</span><select data-f="series"><option value="">All series</option>${seriesList.map((s) => `<option>${esc(s)}</option>`).join('')}</select></label>
    <label class="sel"><span class="sr">Storage</span><select data-f="storage"><option value="">Any storage</option>${storages.map((s) => `<option value="${s}">${s}GB</option>`).join('')}</select></label>
    <label class="range"><span>Max <output data-maxout>${fmt(maxPrice)}</output></span><input type="range" min="${Math.floor(minPrice / 5000) * 5000}" max="${Math.ceil(maxPrice / 5000) * 5000}" step="5000" value="${Math.ceil(maxPrice / 5000) * 5000}" data-f="max" aria-label="Maximum price"></label>
    <label class="sel"><span class="sr">Sort</span><select data-f="sort"><option value="new">Newest first</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></select></label>
  </form>
  <div class="grid" data-grid>
${models.map((m) => card(m, '')).join('\n')}
  </div>
  <div class="empty" data-empty hidden>
    <p><strong>No phones match that.</strong> Try another search, or ask us — we may be able to source it.</p>
    <button class="btn ghost" type="button" data-reset>Reset filters</button>
  </div>
</section>

<section class="wrap section reveal" id="faq" aria-labelledby="faq-h">
  <h2 id="faq-h">Questions people ask</h2>
  <div class="faq">${faqs.map(([q, a], i) => `<details${i === 0 ? ' open' : ''}><summary><h3>${esc(q)}</h3></summary><p>${esc(a)}</p></details>`).join('')}</div>
</section>

<section class="wrap cta-band reveal">
  <div><h2>Can't find the phone you want?</h2><p>Tell us the model, storage and budget — we'll check what we can get.</p></div>
  <div class="cta-act"><a class="btn wa lg" href="${wa(`Hi ${cfg.name}, I'm looking for a phone: `)}" rel="noopener">Ask on WhatsApp</a>${socialLinks('social dark')}</div>
</section>
</main>` + footer('');
writeFileSync(join(OUT, 'index.html'), index);

const optGroup = (m, key, label, fmtv) => {
  const vals = [...new Set(m.variants.map((v) => v[key]).filter(Boolean))];
  if (key === 'storage') vals.sort((a, b) => a - b);
  if (vals.length < 2) return '';
  return `<fieldset class="opts"><legend>${label}: <b data-sel="${key}"></b></legend><div>${vals.map((val) => {
    const v = m.variants.find((x) => x[key] === val);
    return `<button type="button" class="opt" data-opt="${key}" data-val="${esc(val)}" aria-pressed="false">${key === 'color' ? `<i style="background:${v.hex}"></i>` : ''}${esc(fmtv(val))}</button>`;
  }).join('')}</div></fieldset>`;
};

for (const m of models) {
  const root = '../../';
  const near = models.filter((q) => q !== m && q.isApple === m.isApple).sort((a, b) => Math.abs(a.min - m.min) - Math.abs(b.min - m.min)).slice(0, 4);
  const v0 = m.variants[0];
  const range = m.min === m.max ? fmt(m.min) : `${fmt(m.min)} – ${fmt(m.max)}`;
  const desc = `${m.fullName}${m.condition ? ` (${m.condition.toLowerCase()})` : ''} price in ${cfg.countryName}: ${range} at ${cfg.name}, ${cfg.city || cfg.countryName}. ${m.variants.length > 1 ? `${m.variants.length} options. ` : ''}Order on WhatsApp ${cfg.phone}.`;
  const data = m.variants.map((v) => ({ id: v.slug, name: v.fullName, price: v.price, storage: v.storage ? String(v.storage) : '', sim: v.sim || '', color: v.color || '', hex: v.hex, style: v.style }));
  const fixed = [m.storages.length === 1 && ['Storage', `${m.storages[0]}GB`], m.sims.length === 1 && ['SIM', m.sims[0]], m.colors.length === 1 && ['Colour', m.colors[0]]].filter(Boolean);
  const html = head({
    title: `${m.fullName} price in ${cfg.countryName} — ${m.variants.length > 1 ? 'from ' : ''}${fmt(m.min)} | ${cfg.name}`,
    desc, path: `/phones/${m.slug}/`, root,
    ld: [groupLd(m), { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: cfg.name, item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: m.family, item: pageUrl(m) }] }],
  }) + `
<main id="main" class="wrap pdp" data-model="${m.slug}">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="${root}">Home</a> / <a href="${root}?series=${encodeURIComponent(m.series)}#phones">${esc(m.series)}</a> / <span aria-current="page">${esc(m.family)}</span></nav>
  <div class="pdp-in">
    <figure class="pdp-art">${art(m.image ? m : v0.image ? v0 : { ...m, hex: v0.hex }, root, 'art big', true)}${m.photo && !m.photo.own ? `<figcaption class="credit">Photo: ${esc(m.photo.credit)} · <a href="${esc(m.photo.licenseUrl || m.photo.source)}" rel="noopener">${esc(m.photo.license)}</a> · <a href="${esc(m.photo.source)}" rel="noopener">Wikimedia Commons</a></figcaption>` : ''}</figure>
    <div class="pdp-info">
      ${m.condition ? '<div class="badges"><span class="badge b-ok">Original Samsung Refurbished</span></div>' : ''}
      <h1>${esc(m.fullName)}</h1>
      <p class="pdp-price" data-vprice aria-live="polite">${fmt(v0.price)}</p>
      <p class="qtotal" data-qtotal hidden></p>
      <p class="lead">${m.variants.length > 1 ? `The ${esc(m.fullName)} costs ${range} at ${esc(cfg.name)}, depending on the option you choose.` : `The ${esc(m.fullName)} costs ${fmt(m.min)} at ${esc(cfg.name)}.`}</p>
      <form class="picker" onsubmit="return false">
        ${optGroup(m, 'storage', 'Storage', (x) => `${x}GB`)}
        ${optGroup(m, 'sim', 'SIM', (x) => x)}
        ${optGroup(m, 'color', 'Colour', (x) => x)}
      </form>
      <div class="pdp-act">
        <div class="qty" role="group" aria-label="Quantity"><button type="button" data-q="-1" aria-label="Fewer">−</button><output data-qv aria-live="polite">1</output><button type="button" data-q="1" aria-label="More">+</button></div>
        <a class="btn wa lg" data-vwa href="${wa(enquiry(v0))}" rel="noopener">Order on WhatsApp</a>
        <button class="btn ghost lg" type="button" data-add="${v0.slug}" data-name="${esc(v0.fullName)}" data-price="${v0.price}" data-hex="${v0.hex}" data-style="${v0.style}" data-img="${esc(m.image || '')}" aria-pressed="false"><span>+ Add to list</span></button>
        <a class="btn ghost lg" href="${tel}">Call ${esc(cfg.phone)}</a>
      </div>
      ${cfg.delivery ? `<p class="deliver-note">${TRUCK}<span>${esc(cfg.delivery)}</span></p>` : ''}
      <table class="specs"><caption class="sr">Specifications</caption><tbody>
        <tr><th scope="row">Model</th><td>${esc(m.fullName)}</td></tr>
        ${fixed.map(([k, val]) => `<tr><th scope="row">${k}</th><td>${esc(val)}</td></tr>`).join('')}
        ${m.condition ? `<tr><th scope="row">Condition</th><td>${esc(m.condition)}</td></tr>` : ''}
        ${cfg.delivery ? `<tr><th scope="row">Delivery</th><td>Countrywide, at the client's cost</td></tr>` : ''}
        <tr><th scope="row">Location</th><td>${esc([cfg.address, cfg.city].filter(Boolean).join(', ') || cfg.countryName)}</td></tr>
      </tbody></table>
      <p class="small muted">${m.photo ? 'Photo shows the model; the colour you choose may differ.' : 'Image is an illustration; actual colour may vary.'}</p>
    </div>
  </div>
  <script type="application/json" id="variants">${json(data)}</script>
  ${near.length ? `<section class="section" aria-labelledby="rel-h"><h2 id="rel-h">You might also like</h2><div class="grid">${near.map((q) => card(q, root)).join('')}</div></section>` : ''}
</main>` + footer(root);
  mkdirSync(join(OUT, 'phones', m.slug), { recursive: true });
  writeFileSync(join(OUT, 'phones', m.slug, 'index.html'), html);
}

/* ---------- 404, sitemap, robots, llms.txt, manifest ---------- */
writeFileSync(join(OUT, '404.html'), head({ title: `Page not found | ${cfg.name}`, desc: cfg.description, path: '/404.html', root: `${SITE}/` })
  .replace('<link rel="canonical"', '<meta name="robots" content="noindex"><link rel="canonical"') +
  `<main id="main" class="wrap section"><h1>That page isn't here</h1><p>The phone may have sold out. <a href="${SITE}/">See all phones</a>.</p></main>` + footer(`${SITE}/`));

const credited = models.filter((m) => m.photo && !m.photo.own);
if (credited.length) {
  mkdirSync(join(OUT, 'credits'), { recursive: true });
  writeFileSync(join(OUT, 'credits', 'index.html'), head({ title: `Photo credits | ${cfg.name}`, desc: `Credits for the phone photos used on the ${cfg.name} website.`, path: '/credits/', root: '../' }) +
    `<main id="main" class="wrap section"><h1>Photo credits</h1><p class="muted">Phone photos come from Wikimedia Commons and are used under the licences below. Thank you to the photographers.</p>
    <ul class="credits">${credited.map((m) => `<li><a href="../phones/${m.slug}/">${esc(m.family)}</a> — photo by ${esc(m.photo.credit)}, <a href="${esc(m.photo.licenseUrl || m.photo.source)}" rel="noopener">${esc(m.photo.license)}</a>, <a href="${esc(m.photo.source)}" rel="noopener">source</a>${m.photo.modified ? ' (cropped and resized)' : ''}</li>`).join('')}</ul></main>` + footer('../'));
}

const urls = ['/', ...models.map((m) => `/phones/${m.slug}/`)];
writeFileSync(join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${SITE}${u}</loc><lastmod>${cfg.pricesUpdated}</lastmod></url>`).join('\n')}\n</urlset>\n`);
writeFileSync(join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);

const md = (list) => list.map((m) => `- [${m.family}](${pageUrl(m)}): ${m.variants.map((v) => `${optLabel(v) || 'standard'} ${fmt(v.price)}`).join('; ')}`).join('\n');
writeFileSync(join(OUT, 'llms.txt'), `# ${cfg.name}

> ${cfg.description}

- Phone / WhatsApp: ${cfg.phone} (${cfg.phoneIntl})
- Location: ${[cfg.address, cfg.city, cfg.countryName].filter(Boolean).join(', ')}
- Currency: ${cfg.currency}
- Prices last updated: ${cfg.pricesUpdated}
${cfg.delivery ? `- Delivery: countrywide across ${cfg.countryName}; delivery cost is paid by the client.\n` : ''}${socials.map(([k, url]) => `- ${SOCIAL_ICONS[k][0]}: ${url}\n`).join('')}- How to order: message ${cfg.phone} on WhatsApp (https://wa.me/${cfg.whatsapp}) or call.

## iPhone prices

${md(mIphones)}

## Samsung Galaxy prices (original Samsung refurbished)

${md(mSamsungs)}

## FAQ

${faqs.map(([q, a]) => `### ${q}\n${a}`).join('\n\n')}
`);

writeFileSync(join(OUT, 'manifest.webmanifest'), JSON.stringify({ name: cfg.name, short_name: 'Griss', start_url: './', display: 'standalone', background_color: '#f6f5f2', theme_color: '#0e0f12', icons: [{ src: 'assets/icon.svg', sizes: 'any', type: 'image/svg+xml' }] }, null, 2));
writeFileSync(join(OUT, '.nojekyll'), '');

console.log(`Built ${models.length} models / ${products.length} options → ${OUT}/ (site: ${SITE})`);
