"""Turn the shop's own phone photos in photos/ into web-ready images.

Drop a photo in photos/ named after the phone, e.g. "iPhone 14 Pro Max.jpg",
"galaxy-s23-ultra.png" or "S24 Ultra.jpeg". This script matches it to a model,
fixes rotation, crops it to the site's 4:5 frame, resizes it and saves a WebP
to images/phones/own/. It also writes data/own-photos.json for build.mjs.
Own photos replace the Wikimedia placeholders and need no credit.

Run: python3 tools/own_photos.py   (needs Pillow: pip install pillow)
"""
import json, os, re, sys
from PIL import Image, ImageOps
try:  # iPhone .heic photos
    from pillow_heif import register_heif_opener; register_heif_opener()
except ImportError:
    pass

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, OUT = os.path.join(ROOT, 'photos'), os.path.join(ROOT, 'images', 'phones', 'own')
EXTS = ('.jpg', '.jpeg', '.png', '.webp', '.heic')
W, H = 800, 1000

def slugs():
    products = json.load(open(os.path.join(ROOT, 'data', 'products.json')))
    out = set()
    for p in products:
        fam = ('iphone ' if p['brand'].lower() == 'apple' else 'galaxy ') + p['model'].lower().replace('+', ' plus')
        out.add(re.sub(r'[^a-z0-9]+', '-', fam).strip('-'))
    return out

def match(name, known):
    s = os.path.splitext(name)[0].lower().replace('+', ' plus ')
    s = re.sub(r'\(\d+\)|copy', ' ', s)
    s = re.sub(r'\b(apple|samsung|refurbished|original)\b', ' ', s)
    s = re.sub(r'[^a-z0-9]+', '-', s).strip('-')
    s = re.sub(r'-\d{1,2}$', '', s) if s not in known else s  # "iphone-14-2" -> "iphone-14"
    if re.match(r's\d{2}', s): s = 'galaxy-' + s
    s = re.sub(r'^galaxy-s(\d{2})(?=-|$)', r'galaxy-s\1', s)
    s = re.sub(r'^iphone(\d)', r'iphone-\1', s)
    return s if s in known else None

def main():
    known = slugs()
    os.makedirs(OUT, exist_ok=True)
    files = sorted(f for f in os.listdir(SRC) if f.lower().endswith(EXTS)) if os.path.isdir(SRC) else []
    done, skipped = {}, []
    for f in files:
        slug = match(f, known)
        if not slug: skipped.append(f); continue
        if slug in done: continue  # first photo per model wins
        try:
            im = ImageOps.exif_transpose(Image.open(os.path.join(SRC, f))).convert('RGB')
        except Exception as e:
            print(f'  could not open {f}: {e}'); continue
        im = ImageOps.fit(im, (W, H), Image.LANCZOS, centering=(0.5, 0.5))
        im.save(os.path.join(OUT, slug + '.webp'), 'WEBP', quality=82, method=6)
        done[slug] = {'file': f'images/phones/own/{slug}.webp', 'w': W, 'h': H, 'own': True}
        print(f'  {f} -> {slug}')
    json.dump(done, open(os.path.join(ROOT, 'data', 'own-photos.json'), 'w'), indent=1)
    print(f'{len(done)} own photo(s) ready.')
    for f in skipped:
        print(f'  ! "{f}" does not match a phone name — rename it (see photos/README.md)')

if __name__ == '__main__':
    main()
