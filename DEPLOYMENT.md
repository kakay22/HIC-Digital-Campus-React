# Deploying HIC Digital Campus

This guide puts the site on one Ubuntu server (a VPS from any provider) with a
real domain and HTTPS. Roughly 30 minutes the first time.

```
Browser ──HTTPS──> nginx ──┬─ serves the React site (frontend/dist)
                           ├─ /api/*  ──> Daphne (Django) on 127.0.0.1:8000
                           └─ /ws/*   ──> Daphne (live messaging)
```

Everything is on **one address**, so there is no CORS to configure.

## 0. Before you start

* A domain name pointing at the server (an `A` record), e.g. `admissions.holyinfant.edu.ph`.
* Ubuntu 22.04/24.04 with `sudo` access.
* **Rotate any secrets that were ever shared.** If the old `backend/.env`
  (email app password) was emailed or zipped, create a new Gmail app password and
  run `python manage.py setup_email` again on the server.

## 1. Install the tools

```bash
sudo apt update
sudo apt install -y python3-venv nginx certbot python3-certbot-nginx nodejs npm
sudo adduser --system --group --home /srv/hic hic
sudo mkdir -p /var/lib/hic/private_uploads && sudo chown -R hic:hic /var/lib/hic
```

(If the Ubuntu `nodejs` is older than 20, install Node 22 from nodesource.com.)

## 2. Put the code on the server

Copy this project to `/srv/hic` (so you have `/srv/hic/backend` and `/srv/hic/frontend`),
e.g. with `git` or `scp`. Then:

```bash
cd /srv/hic/backend
sudo -u hic python3 -m venv venv
sudo -u hic venv/bin/pip install -r requirements.txt
```

## 3. Configure the backend

```bash
sudo -u hic cp .env.example .env
sudo -u hic nano .env
```

Delete the `DJANGO_DEBUG=1` line and set, at minimum:

```ini
DJANGO_SECRET_KEY=<generate it: python3 -c "from django.core.management.utils import get_random_secret_key as g; print(g())">
DJANGO_ALLOWED_HOSTS=admissions.holyinfant.edu.ph
FRONTEND_URL=https://admissions.holyinfant.edu.ph
CSRF_TRUSTED_ORIGINS=https://admissions.holyinfant.edu.ph
DJANGO_BEHIND_PROXY=1
DJANGO_ADMIN_URL=staff-console-7f3k/        # pick your own random path
ADMISSIONS_PRIVATE_ROOT=/var/lib/hic/private_uploads
SQLITE_PATH=/var/lib/hic/db.sqlite3
```

The server **refuses to start** if the secret key, allowed hosts or site address
are missing. That is deliberate: it can never run "open" by accident.

Create the database, the first administrator, and collect static files:

```bash
sudo -u hic venv/bin/python manage.py migrate
sudo -u hic venv/bin/python manage.py createsuperuser
sudo -u hic venv/bin/python manage.py collectstatic --noinput
sudo -u hic venv/bin/python manage.py setup_email      # applicant emails
sudo -u hic venv/bin/python manage.py check --deploy
```

`check --deploy` should show only the two notes about HTTPS redirect and HSTS
preload; nginx handles the redirect.

## 4. Build the website

```bash
cd /srv/hic/frontend
npm ci
npm run build
sudo mkdir -p /var/www/hic && sudo rsync -a --delete dist/ /var/www/hic/
```

## 5. Start the backend service

```bash
sudo cp /srv/hic/deploy/hic.service /etc/systemd/system/hic.service
sudo systemctl daemon-reload
sudo systemctl enable --now hic
sudo systemctl status hic          # should say "active (running)"
curl http://127.0.0.1:8000/api/health/    # {"status": "ok"}
```

## 6. nginx and HTTPS

```bash
sudo cp /srv/hic/deploy/hic_proxy.conf     /etc/nginx/hic_proxy.conf
sudo cp /srv/hic/deploy/hic_security.conf  /etc/nginx/hic_security.conf
sudo cp /srv/hic/deploy/nginx.conf         /etc/nginx/sites-available/hic
sudo ln -s /etc/nginx/sites-available/hic /etc/nginx/sites-enabled/hic
sudo rm -f /etc/nginx/sites-enabled/default
```

Edit both `hic_security.conf` and `sites-available/hic`: replace
`admissions.example.edu.ph` with your domain, and make the
`/staff-console-7f3k/` location match your `DJANGO_ADMIN_URL`. Then:

```bash
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d admissions.holyinfant.edu.ph     # free HTTPS certificate
```

Finally uncomment the `Strict-Transport-Security` line in `hic_security.conf`
and reload nginx.

Open the site, sign in at `/login`, and check the dashboard's **System Status**
card: *Live messaging* should say **Connected**.

## 7. Back ups (important)

Two things hold all your data. Back up **both**, together, on a schedule:

* the database: `/var/lib/hic/db.sqlite3`
* applicant documents: `/var/lib/hic/private_uploads/`

For SQLite use a consistent copy, e.g. `sqlite3 /var/lib/hic/db.sqlite3 ".backup '/backups/hic-$(date +%F).sqlite3'"`
(install with `sudo apt install sqlite3`).

## Updating later

```bash
cd /srv/hic && git pull                      # or copy the new files
cd backend && sudo -u hic venv/bin/pip install -r requirements.txt
sudo -u hic venv/bin/python manage.py migrate
sudo -u hic venv/bin/python manage.py collectstatic --noinput
cd ../frontend && npm ci && npm run build && sudo rsync -a --delete dist/ /var/www/hic/
sudo systemctl restart hic
```

## Scaling up (optional)

* **More than one server process** (e.g. `daphne` workers): install `requirements-prod.txt`,
  run Redis, and set `REDIS_URL=redis://127.0.0.1:6379/0`. Without Redis the messenger only
  works within a single process, which is right for one `daphne`.
* **Postgres** instead of SQLite: set `DB_ENGINE=postgres` and the `DB_*` variables.

## Hosts that do not allow WebSockets

The messenger detects this and falls back to refreshing every few seconds, so it
still works, just not instantly. For true live chat use a VPS or a host that
supports WebSockets and long-running ASGI processes.

## Running locally (development)

```bash
# backend (one terminal)
cd backend
python -m venv venv && venv\Scripts\activate         # Windows; use `source venv/bin/activate` on Mac/Linux
pip install -r requirements.txt
copy .env.example .env                               # keeps DJANGO_DEBUG=1
python manage.py migrate
python manage.py runserver 0.0.0.0:8000

# frontend (another terminal)
cd frontend
npm install
npm run dev -- --host 0.0.0.0
```

Open http://localhost:5173. Vite forwards `/api` and `/ws` to Django, so nothing
else needs configuring. Run the tests with `set DJANGO_DEBUG=1` then
`python manage.py test` (PowerShell: `$env:DJANGO_DEBUG=1`).
