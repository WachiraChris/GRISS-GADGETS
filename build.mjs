// Static site generator for Griss Gadgets — zero dependencies.
// Usage: node build.mjs   (optionally SITE_URL=https://your.domain node build.mjs)
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const cfg = JSON.parse(readFileSync('site.config.json', 'utf8'));
const raw = JSON.parse(readFileSync('data/products.json', 'utf8'));
const SITE = (process.env.SITE_URL || cfg.siteUrl).replace(/\/$/, '');
const OUT = 'dist';

/* ---------- helpers ---------- */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slugify = (s) => s.toLowerCase().replace(/\+/g, ' plus').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const fmt = (n) => `${cfg.currency} ${n.toLocaleString('en-US')}`;
const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const wa = (text) => `https://wa.me/${cfg.whatsapp}?text=${encodeURIComponent(text)}`;
const tel = `tel:${cfg.phoneIntl}`;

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
  return { ...p, isApple, gen, variant, family, series, title, fullName, slug, style, hex, condition,
    brandLabel: isApple ? 'iPhone' : 'Samsung' };
});
products.sort((a, b) => b.gen - a.gen || b.price - a.price);
const bySlug = new Set();
for (const p of products) { if (bySlug.has(p.slug)) throw new Error(`Duplicate product: ${p.slug}`); bySlug.add(p.slug); }

const iphones = products.filter((p) => p.isApple);
const samsungs = products.filter((p) => !p.isApple);
const cheapest = (list) => list.reduce((a, b) => (b.price < a.price ? b : a));
const priciest = (list) => list.reduce((a, b) => (b.price > a.price ? b : a));
const minPrice = cheapest(products).price;
const maxPrice = priciest(products).price;
const storages = [...new Set(products.map((p) => p.storage).filter(Boolean))].sort((a, b) => a - b);
const seriesList = [...new Set(products.map((p) => p.series))];
const updated = new Date(cfg.pricesUpdated + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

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

const art = (p, root, cls = 'art') => p.image
  ? `<img class="${cls}" src="${root}${esc(p.image)}" alt="${esc(p.fullName)}" width="240" height="480" loading="lazy" decoding="async">`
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
      <a href="${root}#phones">Phones</a><a href="${root}#price-list">Price list</a><a href="${root}#faq">FAQ</a><a href="${root}#contact">Contact</a>
    </nav>
    <div class="top-act">
      <a class="btn ghost hide-sm" href="${tel}">☎ ${esc(cfg.phone)}</a>
      <button class="btn list-btn" type="button" data-open-list aria-label="Open my enquiry list">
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
      <p>${esc(cfg.tagline)}.${cfg.address ? `<br><strong>Visit us:</strong> ${esc(cfg.address)}${cfg.city ? `, ${esc(cfg.city)}` : ''}` : ''}${cfg.openingHours ? `<br>Open: ${esc(cfg.openingHours)}` : ''}</p>
    </div>
    <div>
      <h2>Talk to us</h2>
      <p><a href="${tel}">Call ${esc(cfg.phone)}</a><br><a href="${wa(`Hi ${cfg.name}, I'd like to ask about a phone.`)}" rel="noopener">WhatsApp ${esc(cfg.phone)}</a></p>
    </div>
    <div>
      <h2>Prices</h2>
      <p>Prices in Kenya Shillings, last updated ${updated}. Stock moves fast — confirm availability on WhatsApp. Phone images are illustrations; colours vary.</p>
    </div>
  </div>
  <div class="wrap copy">© ${new Date(cfg.pricesUpdated).getFullYear()} ${esc(cfg.name)}. iPhone is a trademark of Apple Inc. Galaxy is a trademark of Samsung Electronics. ${esc(cfg.name)} is an independent reseller.</div>
</footer>
<a class="fab" href="${wa(`Hi ${cfg.name}, I'd like to ask about a phone.`)}" rel="noopener" aria-label="Chat on WhatsApp">
  <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true"><path fill="currentColor" d="M16 3a13 13 0 0 0-11.2 19.6L3 29l6.6-1.7A13 13 0 1 0 16 3Zm0 23.6c-2 0-3.9-.5-5.6-1.5l-.4-.2-3.9 1 1-3.8-.3-.4A10.6 10.6 0 1 1 16 26.6Zm5.8-7.9c-.3-.2-1.9-.9-2.2-1s-.5-.2-.7.2-.8 1-1 1.2-.4.2-.7 0a8.7 8.7 0 0 1-4.3-3.8c-.3-.6.3-.5.9-1.6.1-.2 0-.4 0-.5l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6a1.2 1.2 0 0 0-.9.4 3.6 3.6 0 0 0-1.1 2.7 6.4 6.4 0 0 0 1.3 3.3 14.4 14.4 0 0 0 5.6 4.9c2 .9 2.9 1 3.9.8a3.3 3.3 0 0 0 2.2-1.5 2.7 2.7 0 0 0 .2-1.5c-.1-.1-.3-.2-.6-.4Z"/></svg>
</a>
<dialog class="drawer" id="list" aria-labelledby="list-title">
  <form method="dialog" class="drawer-in">
    <div class="drawer-head"><h2 id="list-title">My enquiry list</h2><button class="x" value="close" aria-label="Close">✕</button></div>
    <p class="muted small">Pick the phones you're interested in, then send the whole list to us on WhatsApp in one message.</p>
    <ul class="list-items" data-items></ul>
    <div class="drawer-foot">
      <div class="total"><span>Total</span><strong data-total>${cfg.currency} 0</strong></div>
      <a class="btn wa block" data-send href="#" rel="noopener">Send list on WhatsApp</a>
      <button class="btn ghost block" type="button" data-clear>Clear list</button>
    </div>
  </form>
</dialog>
<script>window.GG=${json({ name: cfg.name, wa: cfg.whatsapp, cur: cfg.currency, root })}</script>
</body></html>`;

/* ---------- product card ---------- */
const card = (p, root) => `<article class="card" data-id="${p.slug}" data-brand="${p.brandLabel}" data-series="${esc(p.series)}" data-storage="${p.storage || ''}" data-price="${p.price}" data-gen="${p.gen}" data-name="${esc(p.fullName)}" data-search="${esc((p.fullName + ' ' + p.series + ' ' + p.variant).toLowerCase())}">
  <a class="card-art" href="${root}phones/${p.slug}/" tabindex="-1" aria-hidden="true">${art(p, root)}</a>
  <div class="card-body">
    <div class="badges">${badges(p)}</div>
    <h3><a href="${root}phones/${p.slug}/">${esc(p.family)}</a></h3>
    <p class="spec">${p.storage ? `${p.storage}GB` : 'Storage: ask'}${p.sim ? ` · ${esc(p.sim)}` : ''}</p>
    <p class="price">${fmt(p.price)}</p>
    <div class="card-act">
      <a class="btn wa sm" href="${wa(enquiry(p))}" rel="noopener" aria-label="Order ${esc(p.fullName)} on WhatsApp">Order</a>
      <button class="btn ghost sm" type="button" data-add="${p.slug}" aria-pressed="false" aria-label="Add ${esc(p.fullName)} to my list"><span>+ List</span></button>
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

/* ---------- FAQ (answers generated from the live data) ---------- */
const cI = cheapest(iphones), cS = cheapest(samsungs), newestI = iphones.filter((p) => p.gen === iphones[0].gen), newestS = samsungs[0];
const faqs = [
  ['What is the cheapest iPhone at Griss Gadgets?', `The ${cI.family} ${cI.storage}GB at ${fmt(cI.price)}. iPhones start from ${fmt(cI.price)} and go up to ${fmt(priciest(iphones).price)} for the ${priciest(iphones).title}.`],
  ['What is the cheapest Samsung Galaxy phone at Griss Gadgets?', `The ${cS.title} at ${fmt(cS.price)}. Samsung Galaxy S-series phones start from ${fmt(cS.price)}; the newest, the ${newestS.family}, is ${fmt(newestS.price)}.`],
  [`How much is the iPhone ${iphones[0].gen} Pro Max in ${cfg.countryName}?`, `At ${cfg.name} the iPhone ${iphones[0].gen} Pro Max costs from ${fmt(cheapest(newestI.filter((p) => p.variant === 'Pro Max')).price)} (256GB eSIM) up to ${fmt(priciest(newestI).price)} for 512GB. The iPhone ${iphones[0].gen} Pro 256GB is ${fmt(cheapest(newestI.filter((p) => p.variant === 'Pro')).price)}.`],
  ['Are the Samsung phones original?', `Yes. ${cfg.name} sells original Samsung refurbished phones — genuine Samsung Galaxy devices, not copies.`],
  ['How do I order a phone from Griss Gadgets?', `Tap "Order" on any phone to send a WhatsApp message to ${cfg.phone}, or call ${cfg.phone}. You can also add several phones to "My list" and send the whole list in one WhatsApp message.`],
  ['What is the difference between eSIM and physical SIM iPhones?', 'An eSIM iPhone has no SIM tray — your line is activated digitally (Safaricom, Airtel and Telkom Kenya support eSIM). A physical-SIM model has a tray for a normal SIM card. This is why the same iPhone 17 Pro Max can have two different prices.'],
  ['What does Dual SIM mean on a Samsung Galaxy?', 'Dual SIM phones take two SIM cards (for example Safaricom and Airtel) at the same time. Single SIM models take one.'],
  ...(cfg.address ? [[`Where is ${cfg.name} located?`, `${cfg.name} is at ${cfg.address}, ${cfg.city || cfg.countryName}. Call or WhatsApp ${cfg.phone} before you come to confirm the phone you want is in stock.`]] : []),
  ['Are these prices current?', `Prices were last updated on ${updated}. Phone prices and stock change often, so confirm the price and availability on WhatsApp before you pay.`],
];
const faqLd = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) };

/* ---------- pages ---------- */
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
cpSync('src/assets', join(OUT, 'assets'), { recursive: true });
if (existsSync('images')) cpSync('images', join(OUT, 'images'), { recursive: true });

const hero = [products.find((p) => p.style === 'ip-pro17' && p.hex === COLORS.burgundy), products.find((p) => p.style === 'sg-ultra'), products.find((p) => p.style === 'ip-pro')].filter(Boolean);

const index = head({
  title: `${cfg.name} — iPhone & Samsung Galaxy prices in ${cfg.countryName} (${new Date(cfg.pricesUpdated).getFullYear()})`,
  desc: cfg.description, path: '/', root: '',
  ld: [store,
    { '@context': 'https://schema.org', '@type': 'WebSite', name: cfg.name, url: `${SITE}/`, potentialAction: { '@type': 'SearchAction', target: `${SITE}/?q={search_term_string}`, 'query-input': 'required name=search_term_string' } },
    { '@context': 'https://schema.org', '@type': 'ItemList', name: `${cfg.name} phone price list`, numberOfItems: products.length, itemListElement: products.map((p, i) => ({ '@type': 'ListItem', position: i + 1, item: productLd(p, false) })) },
    faqLd],
}) + `
<main id="main">
<section class="hero">
  <div class="wrap hero-in">
    <div class="hero-copy">
      <p class="eyebrow">${cfg.address ? `${esc(cfg.address)}, ${esc(cfg.city || '')} · ` : ''}Prices updated ${updated}</p>
      <h1>Original iPhones &amp; Samsung Galaxy phones, <span>priced honestly.</span></h1>
      <p class="lead">${products.length} phones to choose from — from the iPhone 11 to the brand-new iPhone ${iphones[0].gen} Pro Max, and Galaxy S20 to S${newestS.gen} Ultra. Pick one, tap order, and we'll sort you out on WhatsApp.</p>
      <div class="hero-cta">
        <a class="btn primary lg" href="#phones">Browse phones</a>
        <a class="btn wa lg" href="${wa(`Hi ${cfg.name}, I'd like to ask about a phone.`)}" rel="noopener">WhatsApp us</a>
      </div>
      <ul class="stats" aria-label="Quick facts">
        <li><strong>${iphones.length}</strong><span>iPhone deals</span></li>
        <li><strong>${samsungs.length}</strong><span>Galaxy deals</span></li>
        <li><strong>${fmt(minPrice).replace(cfg.currency + ' ', '')}</strong><span>${cfg.currency} starting price</span></li>
      </ul>
    </div>
    <div class="hero-art" aria-hidden="true">${hero.map((p, i) => `<div class="float f${i}">${art(p, '', 'art')}</div>`).join('')}</div>
  </div>
</section>

<section class="shop wrap" id="phones" aria-labelledby="phones-h">
  <div class="shop-head">
    <h2 id="phones-h">All phones</h2>
    <p class="muted" aria-live="polite"><span data-result>${products.length}</span> phones</p>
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
${products.map((p) => card(p, '')).join('\n')}
  </div>
  <div class="empty" data-empty hidden>
    <p><strong>No phones match that.</strong> Try another search, or ask us — we may be able to source it.</p>
    <button class="btn ghost" type="button" data-reset>Reset filters</button>
  </div>
</section>

<section class="wrap section" id="price-list" aria-labelledby="pl-h">
  <h2 id="pl-h">Full price list</h2>
  <p class="muted">Every phone and price on one page, as of ${updated}. Prices in ${cfg.currency}.</p>
  <div class="tables">
  ${[['iPhone prices', iphones], ['Samsung Galaxy prices (original refurbished)', samsungs]].map(([cap, list]) => `
  <div class="table-wrap"><table>
    <caption>${cap}</caption>
    <thead><tr><th scope="col">Phone</th><th scope="col">Storage</th><th scope="col">SIM / colour</th><th scope="col" class="num">Price</th></tr></thead>
    <tbody>${list.map((p) => `<tr><th scope="row"><a href="phones/${p.slug}/">${esc(p.family)}</a></th><td>${p.storage ? p.storage + 'GB' : '—'}</td><td>${esc([p.sim, p.color].filter(Boolean).join(', ') || '—')}</td><td class="num">${fmt(p.price)}</td></tr>`).join('')}</tbody>
  </table></div>`).join('')}
  </div>
</section>

<section class="wrap section" id="faq" aria-labelledby="faq-h">
  <h2 id="faq-h">Questions people ask</h2>
  <div class="faq">${faqs.map(([q, a], i) => `<details${i === 0 ? ' open' : ''}><summary><h3>${esc(q)}</h3></summary><p>${esc(a)}</p></details>`).join('')}</div>
</section>

<section class="wrap cta-band">
  <div><h2>Can't find the phone you want?</h2><p>Tell us the model, storage and budget — we'll check what we can get.</p></div>
  <a class="btn wa lg" href="${wa(`Hi ${cfg.name}, I'm looking for a phone: `)}" rel="noopener">Ask on WhatsApp</a>
</section>
</main>` + footer('');
writeFileSync(join(OUT, 'index.html'), index);

for (const p of products) {
  const root = '../../';
  const related = products.filter((q) => q !== p && (q.series === p.series || q.family === p.family)).slice(0, 4);
  const also = related.length ? related : products.filter((q) => q !== p && q.brand === p.brand && Math.abs(q.price - p.price) < 20000).slice(0, 4);
  const variants = products.filter((q) => q.family === p.family);
  const desc = `${p.fullName}${p.condition ? ` (${p.condition.toLowerCase()})` : ''} for ${fmt(p.price)} at ${cfg.name}, ${cfg.countryName}. Order on WhatsApp ${cfg.phone}.`;
  const html = head({
    title: `${p.fullName} price in ${cfg.countryName} — ${fmt(p.price)} | ${cfg.name}`,
    desc, path: `/phones/${p.slug}/`, root,
    ld: [productLd(p), { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: cfg.name, item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: p.series, item: `${SITE}/?series=${encodeURIComponent(p.series)}` },
      { '@type': 'ListItem', position: 3, name: p.title, item: `${SITE}/phones/${p.slug}/` }] }],
  }) + `
<main id="main" class="wrap pdp">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="${root}">Home</a> / <a href="${root}?series=${encodeURIComponent(p.series)}#phones">${esc(p.series)}</a> / <span aria-current="page">${esc(p.title)}</span></nav>
  <div class="pdp-in">
    <div class="pdp-art">${art(p, root, 'art big')}</div>
    <div class="pdp-info">
      <div class="badges">${badges(p)}</div>
      <h1>${esc(p.fullName)}</h1>
      <p class="pdp-price">${fmt(p.price)}</p>
      <p class="lead">The ${esc(p.fullName)} costs <strong>${fmt(p.price)}</strong> at ${esc(cfg.name)}${p.condition ? `. It is an ${esc(p.condition.toLowerCase())} phone` : ''}. Price as of ${updated}.</p>
      ${variants.length > 1 ? `<div class="variants" role="group" aria-label="Other options"><p class="small muted">Other options for ${esc(p.family)}</p>${variants.map((v) => `<a class="chip${v === p ? ' on' : ''}" href="${root}phones/${v.slug}/"${v === p ? ' aria-current="page"' : ''}>${[v.storage ? v.storage + 'GB' : '', v.sim, v.color].filter(Boolean).join(' · ')} <b>${fmt(v.price)}</b></a>`).join('')}</div>` : ''}
      <div class="pdp-act">
        <a class="btn wa lg" href="${wa(enquiry(p))}" rel="noopener">Order on WhatsApp</a>
        <a class="btn ghost lg" href="${tel}">Call ${esc(cfg.phone)}</a>
        <button class="btn ghost lg" type="button" data-add="${p.slug}" data-name="${esc(p.fullName)}" data-price="${p.price}" aria-pressed="false"><span>+ Add to list</span></button>
      </div>
      <table class="specs"><caption class="sr">Specifications</caption><tbody>
        <tr><th scope="row">Brand</th><td>${p.isApple ? 'Apple' : 'Samsung'}</td></tr>
        <tr><th scope="row">Model</th><td>${esc(p.family)}</td></tr>
        <tr><th scope="row">Storage</th><td>${p.storage ? p.storage + 'GB' : 'Ask us'}</td></tr>
        ${p.sim ? `<tr><th scope="row">SIM</th><td>${esc(p.sim)}</td></tr>` : ''}
        ${p.color ? `<tr><th scope="row">Colour</th><td>${esc(p.color)}</td></tr>` : ''}
        ${p.condition ? `<tr><th scope="row">Condition</th><td>${esc(p.condition)}</td></tr>` : ''}
        <tr><th scope="row">Price</th><td>${fmt(p.price)}</td></tr>
      </tbody></table>
      <p class="small muted">Image is an illustration; actual colour may vary. Confirm availability on WhatsApp before paying.</p>
    </div>
  </div>
  ${also.length ? `<section class="section" aria-labelledby="rel-h"><h2 id="rel-h">You might also like</h2><div class="grid">${also.map((q) => card(q, root)).join('')}</div></section>` : ''}
</main>` + footer(root);
  mkdirSync(join(OUT, 'phones', p.slug), { recursive: true });
  writeFileSync(join(OUT, 'phones', p.slug, 'index.html'), html);
}

/* ---------- 404, sitemap, robots, llms.txt, manifest ---------- */
writeFileSync(join(OUT, '404.html'), head({ title: `Page not found | ${cfg.name}`, desc: cfg.description, path: '/404.html', root: `${SITE}/` })
  .replace('<link rel="canonical"', '<meta name="robots" content="noindex"><link rel="canonical"') +
  `<main id="main" class="wrap section"><h1>That page isn't here</h1><p>The phone may have sold out. <a href="${SITE}/">See all phones</a>.</p></main>` + footer(`${SITE}/`));

const urls = ['/', ...products.map((p) => `/phones/${p.slug}/`)];
writeFileSync(join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${SITE}${u}</loc><lastmod>${cfg.pricesUpdated}</lastmod></url>`).join('\n')}\n</urlset>\n`);
writeFileSync(join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);

const md = (list) => list.map((p) => `- [${p.title}](${SITE}/phones/${p.slug}/): ${fmt(p.price)}${p.condition ? ` (${p.condition})` : ''}`).join('\n');
writeFileSync(join(OUT, 'llms.txt'), `# ${cfg.name}

> ${cfg.description}

- Phone / WhatsApp: ${cfg.phone} (${cfg.phoneIntl})
- Location: ${[cfg.address, cfg.city, cfg.countryName].filter(Boolean).join(', ')}
- Currency: ${cfg.currency}
- Prices last updated: ${cfg.pricesUpdated}
- How to order: message ${cfg.phone} on WhatsApp (https://wa.me/${cfg.whatsapp}) or call.

## iPhone prices

${md(iphones)}

## Samsung Galaxy prices (original Samsung refurbished)

${md(samsungs)}

## FAQ

${faqs.map(([q, a]) => `### ${q}\n${a}`).join('\n\n')}
`);

writeFileSync(join(OUT, 'manifest.webmanifest'), JSON.stringify({ name: cfg.name, short_name: 'Griss', start_url: './', display: 'standalone', background_color: '#f6f5f2', theme_color: '#0e0f12', icons: [{ src: 'assets/icon.svg', sizes: 'any', type: 'image/svg+xml' }] }, null, 2));
writeFileSync(join(OUT, '.nojekyll'), '');

console.log(`Built ${products.length} products → ${OUT}/ (site: ${SITE})`);
