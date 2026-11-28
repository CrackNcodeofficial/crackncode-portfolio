# CrackNCode

Company website with a content backend and admin panel.

- `dist/` is the website. Pages read their software catalogue, team, roadmap and company numbers from `/content.js`.
- `server/` is a Go server (SQLite) that serves `dist/`, generates `/content.js` from the database, stores project inquiries and runs the admin panel at `/admin/`.
- `dist/content.js` is a static copy of the seed content so the site still works on static hosting (Vercel). Rebuild it with `python3 tools/build-content.py`.

## Admin

Open `/admin/` and sign in. Everything shown on the Software and Portfolio pages can be changed there: company copy, counters (including revenue), software entries with demo links and logins, screenshots, team, roadmap, industries and testimonials. Every save is recorded in Change history and can be restored. Settings has password change and full JSON backup and restore.

## Run locally

```
cd server
ADMIN_PASSWORD='choose-a-long-password' go run .
```

The site is then on http://127.0.0.1:8781. On first start the database is seeded from `server/seed.json` and the first admin is created from `ADMIN_USER` (default `admin`) and `ADMIN_PASSWORD`.

Environment: `ADDR` (default `127.0.0.1:8781`), `DATA_DIR` (default `data`), `SITE_DIR` (default `../dist`).

SMS alert for each new contact-form message (BulkSMSBD-style gateway, at most 20 a day): `SMS_URL`, `SMS_API_KEY`, `SMS_SENDER_ID`, and `ALERT_PHONES` (comma-separated BD numbers). Leave them unset to turn alerts off.

## Deploy (VPS)

```
cd server && CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o crackncode .
rsync -az --delete ../dist/ admin@SERVER:/opt/crackncode/site/
scp crackncode admin@SERVER:/opt/crackncode/crackncode.new
ssh admin@SERVER 'cd /opt/crackncode && mv crackncode.new crackncode && sudo systemctl restart crackncode'
```

The service is the systemd unit `crackncode`, behind Caddy. Content lives in `/opt/crackncode/data/site.db`; deploying site files never touches it.

Backups: `/etc/cron.d/crackncode-backup` runs `/opt/crackncode/backup.py` at 21:15 UTC and keeps the last 14 archives (database + uploads) in `/opt/crackncode/backups`. The admin's Settings page also exports everything as JSON.

Domain: Caddy serves `crackncode.com` and redirects `www`. DNS needs `A @ 147.93.168.43` and `A www 147.93.168.43`.

Search and share tags: after changing page titles or descriptions, edit `tools/seo.py` and run `python3 tools/seo.py`. It rewrites the meta tags, `sitemap.xml` and `robots.txt`.

## Vercel

Framework preset "Other", no build command, output directory `dist`. On Vercel the content comes from the static `dist/content.js` and the contact forms fall back to WhatsApp.
