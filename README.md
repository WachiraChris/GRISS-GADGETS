# Griss Gadgets

The website for **Griss Gadgets** (Imenti House, Shop 21B, Nairobi · 0710 230 787). It sells original refurbished Samsung Galaxy phones and iPhones.

It's a fast static site with no frameworks and no dependencies. Customers can browse, search, filter and sort phones, then order on WhatsApp. They can order one phone, or add several to **My list** and send them all in one message.

## Updating prices (the only file you normally touch)

Edit **`data/products.json`**. Each phone is one line:

```json
{"brand":"Samsung","model":"S24 Ultra","storage":256,"sim":"Dual SIM","price":98000}
{"brand":"Apple","model":"18 Pro Max","storage":512,"sim":"eSIM","color":"Burgundy","price":305000}
```

- `brand`: `"Samsung"` or `"Apple"`
- `model`: e.g. `"S23 Ultra"`, `"15 Pro Max"`, `"13 Mini"`
- `storage` (GB), `sim`, `color`: optional
- `price`: KES, numbers only
- `image`: optional, e.g. `"images/s24-ultra.webp"` (see below)

Lines with the same `brand` + `model` are grouped automatically into **one card and one page** (e.g. `/phones/iphone-14/`). On that page the buyer picks the storage, SIM and colour, and the price updates. To add a new colour or storage for a model, just add another line with the same model name. To remove a sold-out option, delete its line. To change when the prices were updated, edit `pricesUpdated` in **`site.config.json`**. That file also holds the shop name, phone, WhatsApp number, address and opening hours.

Commit the change on GitHub (you can edit the file right in the browser). The site rebuilds and goes live within about a minute.

## Phone pictures and colours

Each phone is shown as a drawing in its own colour. When a model comes in several
colours (add `"color":"Blue"` etc. to its rows in `products.json`), choosing a colour
on the phone page, or tapping a colour dot on its card, repaints the phone in that colour.
Colour shades live in `COLORS` at the top of `build.mjs`.

To use real photos of your own stock instead, upload them to the `photos/` folder,
named after the phone (see `photos/README.md`). They are resized automatically and
replace the drawing for that model.

## Built for search and AI answer engines

- Every model has its own page (`/phones/<model>/`) with a clear title, price range and description. Each option is listed in the structured data (`ProductGroup` with variants).
- Schema.org structured data: `MobilePhoneStore` (address and phone), `Product` + `Offer` (KES price, refurbished condition), `ItemList`, `FAQPage`, `BreadcrumbList`, `WebSite` search.
- An FAQ that answers itself from the data ("cheapest iPhone", "iPhone 18 Pro Max price", "where are you located"…).
- `sitemap.xml`, `robots.txt`, and `llms.txt`: a markdown summary with the full price list for ChatGPT, Perplexity, Gemini and others.
- About 14 KB gzipped for the home page, with no web fonts, no image downloads and no JS frameworks.

## Run locally

```bash
node build.mjs && npx serve dist
```

## Going live (one-time)

GitHub repo → **Settings → Pages → Build and deployment → Source: GitHub Actions**. Every push to `main` then deploys to <https://wachirachris.github.io/GRISS-GADGETS/>. To use your own domain (e.g. `grissgadgets.co.ke`), add it under Settings → Pages. Also set `siteUrl` in `site.config.json`.
