# What changed in this update

## 1. Real-time messenger (applicant ↔ Admissions Office)

* One conversation per application, Messenger-style: bubbles, day dividers, typing
  indicator, **Sent / Seen** receipts, unread badges, "N new messages" pill, load
  earlier messages, draft kept per conversation, failed-send **Retry**.
* **Applicant:** Messages icon (with badge) in the portal and application pages, plus a
  "Message the Admissions Office" card. Route `/admission/messages/:id`.
* **Admin:** *Messages* in the sidebar and header (live badge), route
  `/dashboard/messages/:id`: search, All/Unread filter, quick-reply chips, and a
  **Message applicant** button on every application. Shared inbox: any staff can answer.
* Applicants only ever see "Admissions Office", never an individual staff name.
* Walk-in applications (no portal account) cannot be messaged; the UI explains why.
* If the applicant is away, the first unread office reply also emails them (one email
  until they read it, so no spam).
* **Reliability:** messages are saved through the normal API and *pushed* over a
  WebSocket. If the socket drops or is blocked, the app reconnects with back-off and
  polls meanwhile, then catches up on anything missed. Retries never duplicate a message.
* **Security:** the socket authenticates with the access token as its *first frame* (never
  in the URL), rejects unknown origins, closes unauthenticated sockets after 10 s, renews
  its token while open, and applicants can only reach their own thread. Sending is
  limited to 40/min per person. Message text is rendered as plain text (no HTML).

New backend files: `admissions/chat.py`, `chat_views.py`, `consumers.py`, `routing.py`,
`tests_chat.py`, migration `0007_chat_messages`. **Run `python manage.py migrate`.**

## 2. Dashboard
* New **Admissions** section: needs-review / total / approved / unread tiles, latest
  applications and latest conversations (updates live when a message arrives).
* **Quick Access** now includes Applications, Messages, *New walk-in application* and Exam
  Schedules, with live badges.
* **System Status** now shows real checks (API, live messaging, email, admissions open)
  instead of fixed "Connected" text.

## 3. Branding
* The admin sidebar shows the school logo (same one as the landing and portal pages)
  instead of the violet icon. The admin console now uses the same school green as the
  public pages instead of violet.

## 4. Guided tours that point
* Rewritten as a **spotlight tour**: the page dims, the real control is highlighted and a
  one-line callout points at it (sidebar items, search, messages, bell, replay button).
  The student evaluation guide points at the progress bar, the form and the Continue button.
  On phones the tour opens the menu drawer for you. Keyboard: ← → Esc. Replay button no
  longer reloads the page.

## 5. Hosting readiness
* **Secure by default:** the server refuses to start without `DJANGO_SECRET_KEY`,
  `DJANGO_ALLOWED_HOSTS` and `FRONTEND_URL` (set `DJANGO_DEBUG=1` in `.env` for local work).
* JSON-only API in production, HTTPS-only cookies, HSTS, nosniff, no framing, configurable
  and movable Django admin URL, `/api/health/`, logging to stdout, WhiteNoise static files,
  SQLite WAL mode, optional Postgres and Redis.
* Front end uses one address for everything (`/api`, `/ws`); dev proxy included.
* nginx config (security headers + CSP, login rate-limit, WebSocket, SPA fallback, caching)
  and a systemd unit in `deploy/`; step-by-step in `DEPLOYMENT.md`.
* Favicon/touch icons from the school logo, SEO/robots, a proper 404 page, vendor chunking.
* Renamed `Evaluationperiodspage .jsx` (space in filename) to `EvaluationPeriodsPage.jsx`.
* **Left out on purpose:** `venv/`, `db.sqlite3`, `private_uploads/` (real applicant
  documents) and `.env` (email password) are not in this package; do not ship them to a server.
