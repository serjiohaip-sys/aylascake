"""Собирает готовый сайт в папку docs/ для загрузки на хостинг.

Запуск из папки сайта:  python3 tools/build_site.py https://ваш-домен.kz
В docs/ попадает только то, что нужно посетителям: без исходных фото, скриптов и server/.
Нужен Pillow: pip install pillow
"""
import json
import re
import shutil
import sys
from html import escape
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "docs"
if len(sys.argv) != 2 or not re.fullmatch(r"https://[a-z0-9.-]+\.[a-z0-9-]{2,}(/[A-Za-z0-9._-]+)*/?", sys.argv[1]):
    sys.exit("Укажите адрес сайта: python3 tools/build_site.py https://ваш-домен.kz")
SITE = sys.argv[1].rstrip("/")
BASE = re.sub(r"^https://[^/]+", "", SITE) + "/"  # "/" или "/папка/"

data = json.loads((ROOT / "products.json").read_text("utf-8"))
contacts = data["contacts"]
ready = lambda v: bool(v) and not v.startswith("[")

if DIST.exists():
    shutil.rmtree(DIST)
DIST.mkdir()
for name in ("style.css", "app.js", "products.json", "logo.png"):
    shutil.copy(ROOT / name, DIST / name)
for name in ("fonts", "img"):
    shutil.copytree(ROOT / name, DIST / name, ignore=shutil.ignore_patterns(".gitkeep"))
if ready(contacts.get("pdf")) and "://" not in contacts["pdf"]:
    shutil.copy(ROOT / contacts["pdf"], DIST / contacts["pdf"])

# Иконка: месяц с капкейком из логотипа. Превью ссылки: фото с первого экрана и логотип.
logo = Image.open(ROOT / "logo.png").convert("RGBA")
w, h = logo.size
mark = logo.crop((int(w * .24), 0, int(w * .79), int(h * .475)))
mark = mark.crop(mark.getbbox())


def on_cream(size, art, scale, at=None):
    page = Image.new("RGB", size, "#F6EFE5")
    art = art.copy()
    art.thumbnail((int(size[0] * scale), int(size[1] * scale)), Image.Resampling.LANCZOS)
    page.paste(art, at or ((size[0] - art.width) // 2, (size[1] - art.height) // 2), art)
    return page


for size, name in ((48, "favicon.png"), (180, "apple-touch-icon.png"), (512, "icon-512.png")):
    on_cream((size, size), mark, .92 if size < 100 else .74).save(DIST / name, optimize=True)
share = Image.new("RGB", (1200, 630), "#F6EFE5")
photo = Image.open(ROOT / "img" / f"{data['hero']:02d}-1200.webp").convert("RGB").resize((630, 630), Image.Resampling.LANCZOS)
share.paste(photo, (570, 0))
small = logo.copy()
small.thumbnail((400, 470), Image.Resampling.LANCZOS)
share.paste(small, ((570 - small.width) // 2, (630 - small.height) // 2), small)
share.save(DIST / "share.jpg", quality=88)

# Текст каталога прямо в HTML: виден поисковикам и до загрузки скрипта.
size_text = lambda s: f"{s['weight']} г · " + (f"{s['portions']} × {s['portionWeight']} г" if s["portionWeight"] else str(s["portions"])) + f" порц. уп. {s['pack']} шт"
parts = []
for sec in data["sections"]:
    parts.append(f"<section class=\"row plain-list\"><h2>{escape(sec['name'])}</h2>")
    for p in (p for p in data["products"] if p["section"] == sec["id"]):
        parts.append(f"<article><h3>{escape(p['name'])}</h3><p>{escape(p['description'])}</p><p>{escape('; '.join(map(size_text, p['sizes'])))}</p></article>")
    parts.append("</section>")

org = {"@context": "https://schema.org", "@type": "Bakery", "name": "Ayla's Cake", "url": f"{SITE}/", "logo": f"{SITE}/logo.png",
       "image": f"{SITE}/share.jpg", "address": {"@type": "PostalAddress", "addressCountry": "KZ"}}
if ready(contacts.get("phone")):
    org["telephone"] = contacts["phone"]
if ready(contacts.get("instagram")):
    org["sameAs"] = [f"https://www.instagram.com/{contacts['instagram'].lstrip('@')}/"]
if ready(contacts.get("address")):
    org["address"]["streetAddress"] = contacts["address"]

html = (ROOT / "index.html").read_text("utf-8")
title = re.search(r"<title>(.*?)</title>", html).group(1)
desc = re.search(r'<meta name="description" content="(.*?)">', html).group(1)
html = re.sub(r'<meta name="claude:search".*?>\n', "", html)
head = f"""<link rel="canonical" href="{SITE}/">
<link rel="icon" href="favicon.png" type="image/png">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<meta property="og:type" content="website">
<meta property="og:locale" content="ru_RU">
<meta property="og:site_name" content="Ayla's Cake">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="{SITE}/">
<meta property="og:image" content="{SITE}/share.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">{json.dumps(org, ensure_ascii=False).replace("<", chr(92) + "u003c")}</script>
</head>"""
html = html.replace("</head>", head, 1)
loading = '<p class="loading">Загружаем каталог…</p>'
assert loading in html
html = html.replace(loading, "".join(parts), 1)
(DIST / "index.html").write_text(html, "utf-8")
(DIST / "404.html").write_text(f"""<!DOCTYPE html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Страница не найдена — Ayla's Cake</title><link rel="icon" href="{BASE}favicon.png"><link rel="stylesheet" href="{BASE}style.css"></head>
<body><main class="lost"><img src="{BASE}logo.png" alt="Ayla’s Cake" width="200"><h1>Такой страницы нет</h1><p>Возможно, ссылка устарела. Все десерты есть в каталоге.</p><a class="btn gold" href="{BASE}">Открыть каталог</a></main></body></html>
""", "utf-8")
(DIST / "robots.txt").write_text(f"User-agent: *\nAllow: /\n\nSitemap: {SITE}/sitemap.xml\n", "utf-8")
(DIST / "sitemap.xml").write_text(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>{SITE}/</loc></url></urlset>\n', "utf-8")

(DIST / ".htaccess").write_text("""ErrorDocument 404 /404.html
Options -Indexes
AddDefaultCharset UTF-8
<IfModule mod_mime.c>
  AddType image/webp .webp
  AddType font/woff2 .woff2
</IfModule>
<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteCond %{HTTP_HOST} ^www\\.(.+)$ [NC]
  RewriteRule ^ https://%1%{REQUEST_URI} [L,R=301]
  RewriteCond %{HTTPS} !=on
  RewriteCond %{HTTP:X-Forwarded-Proto} !=https
  RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]
</IfModule>
<IfModule mod_headers.c>
  Header set X-Content-Type-Options "nosniff"
  Header set Referrer-Policy "strict-origin-when-cross-origin"
  <FilesMatch "\\.(webp|woff2|png|jpg)$">
    Header set Cache-Control "public, max-age=2592000"
  </FilesMatch>
  <FilesMatch "\\.(html|css|js|json)$">
    Header set Cache-Control "no-cache"
  </FilesMatch>
</IfModule>
""", "utf-8")

# Cloudflare Pages не читает .htaccess: https и страница 404 там работают сами, кэш задаёт _headers.
if SITE.endswith(".pages.dev"):
    (DIST / ".htaccess").unlink()
    (DIST / "_headers").write_text("""/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
/img/*
  Cache-Control: public, max-age=2592000
/fonts/*
  Cache-Control: public, max-age=2592000
""", "utf-8")

if ".github.io" in SITE:
    (DIST / ".htaccess").unlink()
    (DIST / ".nojekyll").touch()

files = [f for f in DIST.rglob("*") if f.is_file()]
print(f"Готово: docs/, файлов {len(files)}, {sum(f.stat().st_size for f in files) / 1e6:.1f} МБ, адрес {SITE}")
print("Заявки:", "автоматически" if contacts.get("endpoint") else "через чат WhatsApp (endpoint пустой)")
