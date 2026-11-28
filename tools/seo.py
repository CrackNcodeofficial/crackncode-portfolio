import json, pathlib, re, datetime

root = pathlib.Path(__file__).resolve().parent.parent
dist = root / "dist"
site = "https://crackncode.com"
image = site + "/assets/og-card.jpg"

pages = {
    "/": ("CrackNCode — Business software you can try first",
          "Business software built in Bangladesh for shops, clinics, schools, restaurants and agencies. Open a live demo of any system before you talk to us."),
    "/software/": ("Software with live demos — CrackNCode",
                   "Every system we have built, with screenshots, demo logins and user manuals. Search by industry and try any of them in your browser."),
    "/portfolio/": ("Portfolio — People, products and progress | CrackNCode",
                    "Who we are, the systems we have shipped, what runs for real customers today, and what we are building next."),
    "/about/": ("About CrackNCode — The team behind the software",
                "A Bangladeshi software company building Bangla-first business systems with live demos, real support and clear pricing."),
    "/services/": ("Services — Custom software, apps and websites | CrackNCode",
                   "Custom business software, Android apps and websites, built by the team behind 40+ working systems. Tell us what you need."),
}

def tags(path, title, desc):
    url = site + path
    t = lambda s: s.replace("&", "&amp;").replace('"', "&quot;")
    out = [
        f'<meta name="description" content="{t(desc)}">',
        f'<link rel="canonical" href="{url}">',
        '<meta property="og:type" content="website">',
        '<meta property="og:site_name" content="CrackNCode">',
        f'<meta property="og:title" content="{t(title)}">',
        f'<meta property="og:description" content="{t(desc)}">',
        f'<meta property="og:url" content="{url}">',
        f'<meta property="og:image" content="{image}">',
        '<meta property="og:image:width" content="1200">',
        '<meta property="og:image:height" content="630">',
        '<meta name="twitter:card" content="summary_large_image">',
        f'<meta name="twitter:image" content="{image}">',
    ]
    if path == "/":
        seed = json.loads((root / "server" / "seed.json").read_text())
        c = seed.get("company", {})
        org = {"@context": "https://schema.org", "@type": "Organization", "name": "CrackNCode", "url": site,
               "logo": image, "email": c.get("email") or None,
               "contactPoint": {"@type": "ContactPoint", "telephone": "+" + c["whatsapp"], "contactType": "sales",
                                "areaServed": "BD", "availableLanguage": ["bn", "en"]} if c.get("whatsapp") else None}
        org = {k: v for k, v in org.items() if v}
        out.append('<script type="application/ld+json">' + json.dumps(org, ensure_ascii=False) + "</script>")
    return "".join(out)

strip = re.compile(r'<meta name="description"[^>]*>|<link rel="canonical"[^>]*>|<meta property="og:[^>]*>|<meta name="twitter:[^>]*>|<script type="application/ld\+json">.*?</script>', re.S)

for path, (title, desc) in pages.items():
    f = dist / path.strip("/") / "index.html" if path != "/" else dist / "index.html"
    html = strip.sub("", f.read_text())
    html = re.sub(r"<title>.*?</title>", lambda m: f"<title>{title}</title>" + tags(path, title, desc), html, count=1, flags=re.S)
    f.write_text(html)

today = datetime.date.today().isoformat()
urls = "".join(f"<url><loc>{site}{p}</loc><lastmod>{today}</lastmod></url>" for p in pages)
(dist / "sitemap.xml").write_text(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>\n')
(dist / "robots.txt").write_text(f"User-agent: *\nDisallow: /admin/\nDisallow: /api/\n\nSitemap: {site}/sitemap.xml\n")
print("ok", len(pages))
