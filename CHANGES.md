# Holy Infant College system: update notes

This is a patched copy of `TeacherEvaluationSystem2`. Your original upload was not modified.
`db.sqlite3` and `node_modules` are **not** included, so unzipping cannot overwrite your data.

## Update 3: Gmail setup wizard, notifications, landing-page visuals

### 1. Email goes to the applicant's real inbox (one-time setup)

Emails are delivered to **each applicant's own address** (their Gmail, Yahoo, school email, anything). They are *sent from* one account that belongs to the school, so that account has to be configured once on the server. I cannot do that part for you: it needs your Gmail address and an app password.

```bash
cd backend
python manage.py migrate            # adds the notifications table (migration 0002)
python manage.py setup_email        # guided: asks for the sender Gmail + app password
python manage.py runserver          # restart so it picks up the new settings
```

The wizard explains how to get a Gmail app password (turn on 2-Step Verification, then myaccount.google.com/apppasswords), **checks the login against Google before saving anything**, writes `backend/.env`, and sends a test email. If Google rejects the login it tells you why in plain language and saves nothing.

What changed so this can't be missed or faked:
- The terminal is **no longer the default**. Without setup, sending now fails loudly: the log says exactly how to fix it, registration tells the applicant "account created, email not sent" with a **Resend email** button, and Django prints a warning every time the server starts.
- The admin **Admissions** page shows a red banner ("Email is not set up...") until it works.
- A leftover example address (`youraccount@gmail.com`) in `.env` is flagged too.
- Want terminal-only output for a quick demo? Set `EMAIL_CONSOLE=1` in `backend/.env`.

Gmail allows roughly 500 emails a day from a normal account, which is plenty for a pilot. For a school domain with better deliverability, use Brevo/Resend/Mailgun (see `.env.example`).

### 2. Notifications for applicants and admins

A bell with an unread count in the applicant pages and in the admin header. Click a notification to open the related application; "Mark all as read" clears the count. New ones also pop up as a toast.

| Who | Is notified when |
|---|---|
| Applicant | They submit; staff move the application (under review, documents required, approved, waitlisted, not accepted, enrolled); a document is accepted or rejected (with the reason) |
| Admins (all active staff accounts) | A new application arrives; an applicant resubmits after "documents required"; an applicant withdraws after submitting |

Email and in-app notifications work side by side. A notification failure can never block a status change (it is logged and skipped).

Limits to know: new notifications arrive by **polling every 30 seconds** while the tab is open (and instantly when you return to the tab), not by push. Every staff account receives every admin notification, and there are no per-user notification settings yet.

### 3. Landing-page visuals

- The **real campus photo** already in your project (`public/hic_admin.jpg`, with the "I ♥ HIC" sign) is now used on the portal and at the end of the admission page, with a slow drift animation and a readable caption.
- The two portal cards now show **live-style mini screens**: a teacher-rating card and an application-progress timeline.
- Floating callouts beside the portal headline (large screens), and a "Stay informed" section on the admission page with a browser mock-up showing the progress timeline, bell and a sample notification.
- Mock-ups are built from the real components, so they stay sharp and match the product's colours. They are decorative and hidden from screen readers.

### Verification for this update

Rendered in headless Chromium at desktop and phone sizes (22 screens, no JavaScript errors) and reviewed; the real Tailwind compiler accepted the stylesheet; the `.env` writer was executed and round-tripped through the same loader `settings.py` uses. **Not run:** the Django tests (including the new notification and setup-wizard tests) and the migrations, because Django is not installed in my environment, and a real send through Gmail, which needs your credentials.

---

## Update 2: real email, a portal page, and a premium UI

### 1. Why the emailed link said "invalid", and how to send real email

**Cause.** Nothing was ever sent: with no mail server configured, Django only *prints* emails in the terminal. The printed body is transport-encoded: because the link line is longer than 78 characters, every `=` becomes `=3D` and the line is wrapped with a trailing `=`. A copied link therefore looks like `...?token=3Dey...=` and fails. (I reproduced this with Python's mail library.) A real mail client decodes this correctly, so real emails do not have the problem.

**(Superseded by Update 3 above, which replaces the manual steps below with `python manage.py setup_email`.)**

**To send real email (about 5 minutes with Gmail):**

1. Google Account > Security: turn on **2-Step Verification**, then create an **App password** (your normal password will not work).
2. In `backend/`, copy `.env.example` to `.env` (Windows: `copy .env.example .env`) and fill in `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD` (the 16 characters) and `DEFAULT_FROM_EMAIL`. The server now reads `backend/.env` by itself; no exports needed.
3. Set `FRONTEND_URL` to the address applicants open (default `http://192.168.0.159:5173`). It must be reachable from their device: `localhost` only works on the server.
4. Restart Django, then test: `python manage.py send_test_email you@example.com`.

Other providers (Brevo, Resend, Mailgun) are listed in `.env.example`. For a school domain, set up SPF/DKIM with the provider so mail avoids spam folders. Gmail's daily limit (~500) is fine for a pilot.

What changed in code: HTML + plain-text emails with a button and a copy-paste fallback link; send failures are **logged with the real reason** and reported to the applicant ("Account created, email not sent" with a **Resend email** button) instead of being silently dropped; in console mode the server prints a clean, copyable link block; pasted links tolerate stray whitespace. Status-change emails now also use the HTML template.

Not tested against a real SMTP server (needs your credentials). The email logic has unit tests, not yet run.

### 2. New portal page

`/` is now a portal where visitors choose **Evaluate a teacher** (goes to `/evaluate`, the College / Basic Education picker) or **Apply for admission** (goes to `/admission`, with a live "Applications open" badge). All existing student routes (`/college`, `/basic-ed`) and the admin routes are unchanged. "Back to Home" links in the evaluation flow now return to the portal.

### 3. Premium UI

A small design system (`src/index.css` + `src/components/ui`): neutral zinc surfaces with a single deep-emerald accent taken from the school seal, Geist typography (loaded from Google Fonts, with system-font fallback), layered soft shadows, one easing curve, entrance and hover motion, visible focus rings, and `prefers-reduced-motion` support. Glass blur is used only on floating chrome (navigation and the sticky action bar), never on content.

Redesigned: portal, `/evaluate`, admission landing, all applicant pages (register, sign in, verify, reset, portal, application form), staff sign-in, and the admin admissions pages (kept violet to match the existing admin shell).

**Not redesigned (deliberately, to protect working logic):** the student evaluation flow itself (`DivisionPage`, `StudentDetailsForm`, `SwipeEvaluation`, `SuggestionForm`) and the other existing admin pages. They inherit the new font, focus rings and scrollbars, but not the new layout. They are the natural next step.

**Verified:** the real compiled Tailwind stylesheet accepted every token; the full app renders in headless Chromium at desktop and phone sizes with no JavaScript errors across 18 screens (using mocked API data); I reviewed the screenshots and fixed what I found (misleading "done" icon on a rejected document, a duplicated label, headline line breaks, background banding). Screenshots in `previews/` used Inter as a stand-in because Geist loads from Google Fonts on the user's device, so your phones and PCs need internet access for Geist; otherwise they fall back to the system font.

## Read this first: what has and has not been verified

| Check | Result |
|---|---|
| All Python files compile | Passed |
| Every Python import and every URL-to-view reference resolves | Passed (static check) |
| New UI rendered in headless Chromium (18 screens, desktop + phone) | Passed, no JS errors |
| Whole frontend bundles with esbuild (all JSX parses, all imports resolve) | Passed |
| Every lucide icon and npm package used exists in your installed `node_modules` | Passed |
| The 39 existing API routes are identical to the original | Passed |
| Admissions migration field names match the models | Passed (static check) |
| **Django tests, migrations, and the running app** | **NOT RUN.** Django is not installed in the build environment and packages could not be installed. |

So the code is unexecuted. Expect to fix small things on first run. Do the steps below on a **copy** of your database.
The College evaluation period ends **2026-11-30**; avoid deploying before then without testing first.

## Apply and test

```bash
# 1. Back up, then work on a copy of the database
cp backend/db.sqlite3 backend/db.backup.sqlite3

# 2. Backend
cd backend
pip install -r requirements.txt            # versions are lower bounds; pin after a good run
python manage.py makemigrations --check    # expect: No changes detected (the admissions migration was hand-written)
python manage.py migrate                   # creates the admissions tables only; evaluation tables are untouched
python manage.py setup_email               # one-time: lets the system send real email (see Update 3)
python manage.py test evaluation admissions
python manage.py runserver

# 3. Frontend
cd ../frontend
npm install
npm run dev
```

If `makemigrations --check` reports differences, they are cosmetic: run `python manage.py makemigrations admissions` to generate a follow-up.

**Then, in the admin dashboard:** go to *Admissions > Periods & programs*, add your College programs, create an admission period with dates, and click **Open**. Applicants cannot apply until a period is open.

Local email goes to the Django console. Applicant verification and password-reset links appear there until you configure SMTP (see `backend/.env.example`).

## Fixes to the existing app

| Area | Change |
|---|---|
| Password change | Now verifies the current password (it never did). Weak passwords return a normal 400 instead of a 500. Changing it revokes existing refresh tokens. |
| Token refresh | Frontend silently refreshes the 30-minute access token and retries, instead of failing mid-session. |
| Rate limiting | Login, token refresh, student ID check, duplicate check, and evaluation/suggestion submit are throttled (429). Limits are generous for shared school IPs; edit `DEFAULT_THROTTLE_RATES` in settings. |
| Student ID | Verify and submit both match case-insensitively; the canonical ID is stored. |
| Student rules | Submit and verify reject archived students and students from the other division. The form now sends its division. |
| Teachers | Archived teachers are no longer offered or accepted for evaluation. |
| Duplicates | Repeated spaces in the subject are collapsed, so "Math  101" and "Math 101" no longer bypass the duplicate check. |
| Code | Removed duplicate view classes (4) and serializer classes (2) and a duplicate import. The surviving versions are the ones that were already active. `TeacherProfileSerializer` still inherits the same field set it always did. |
| Performance | Teacher list looked up the open period ~4 times per teacher; now once per request. |
| Settings | Reads `DJANGO_DEBUG`, `DJANGO_SECRET_KEY`, hosts, CORS/CSRF from environment. **Development behaves as before with no variables set.** With `DJANGO_DEBUG=0` and no secret key, the server refuses to start. HTTPS/HSTS/secure-cookie settings apply only when debug is off. Refresh tokens are now blacklisted on rotation. |
| Frontend | One shared API client (was two with different fallback URLs); admin token is no longer sent to public pages; `ProtectedRoute` checks staff status; route-level lazy loading and an error boundary. |
| Linux bug | `EvaluationReportPage` imported `./Evaluationreportstyles` but the file is `EvaluationReportStyles.js`. Fine on Windows/macOS, a build failure on Linux. Import corrected. |
| Project hygiene | Added `requirements.txt`, backend `.gitignore`, `.env.example` files; `.env` is now git-ignored in the frontend. |

## Behaviour changes that could surprise someone

- A Basic Education student ID typed into the College form (or the reverse) is now refused. Before, it was accepted.
- Students whose ID is archived can no longer evaluate.
- Heavy automated use of the public endpoints from one IP can now get HTTP 429.
- After an administrator changes their password they are signed out within 30 minutes.
- `frontend/src/services/api.js` is now a one-line re-export of `api/axios.js`; existing imports keep working.

## New: admission and enrollment module

Separate Django app `backend/admissions/`, separate React pages. **No existing table, model, or endpoint was changed.**
Applicants live in their own tables and become a `Student` only when enrollment is confirmed.

- **Applicant side** (`/api/admissions/...`, pages under `/admission`): register with consent, email verification, sign in, password reset, one application per period, College or Basic Education forms, document upload, submit, withdraw, status timeline.
- **Staff side** (`/api/admin/admissions/...`, pages under *Dashboard > Admissions*): filterable list, review page, accept or reject each document with a reason, move the application through the workflow, manage periods and programs.
- **Workflow:** `DRAFT > SUBMITTED > UNDER_REVIEW > DOCUMENTS_REQUIRED / APPROVED / WAITLISTED / REJECTED > ENROLLED`, plus `WITHDRAWN`. Allowed transitions are one table in `admissions/constants.py`. Rejection, waitlisting, and document requests require a note. Every change is stored in an append-only history.
- **Enrollment:** *Enroll student* on an approved application creates the `Student` (ID chosen by the registrar, unique ignoring case, correct division) in one transaction and links it. The existing evaluation flow accepts that student immediately.
- **Separate login:** applicants use their own endpoints, token keys, and context. Staff accounts are refused at applicant login, and applicant tokens get 403 on every admin endpoint.
- **Documents:** PDF/JPG/PNG only, 5 MB limit, content checked against the extension, stored in `backend/private_uploads/` (never a public URL), downloaded only through authenticated endpoints by the owner or staff.

Design deviation from the audit proposal: College and Basic Education share **one** `Application` table with level-specific fields validated at submit time, instead of separate detail tables. It is simpler and migrates easily; split it later if the forms diverge.

## Not done (needs a decision, or a riskier migration)

1. **Evaluation anonymity.** Evaluations store the student ID and name, and admins can see them, yet the Students page tells admins evaluations are anonymous. Decide which is true, then change the UI text or the data.
2. **Database-level duplicate protection for Basic Education.** `course` is NULL there, so the unique constraint does nothing; only application code prevents duplicates (and a race is possible). Needs a partial unique index migration.
3. **Subjects are free text** created from public input. Needs a managed list.
4. **`TeacherEvaluation.student_id` is a string, not a foreign key** to `Student`. Needs a backfilled migration.
5. **Three definitions of "average rating"** (Results page vs Teachers list and Reports). Pick the official one before unifying, since reported numbers will change.
6. **No teacher restore endpoint** (students have one).
7. **Unused npm packages** `xlsx` (abandoned, known advisories) and `recharts`. Not removed, to keep `package-lock.json` consistent: run `npm uninstall xlsx recharts`.
8. **SQLite** is fine for development; move to PostgreSQL before real admissions traffic and document uploads.
9. **Draft evaluations are lost on refresh**, and the swipe component has no keyboard controls.
10. **Pre-existing leftovers** (unused `App.css`, `AdminPlaceholderPage`, a filename containing a space) were left alone: you asked that nothing be removed or renamed.
11. **Privacy:** the consent text assumes the Philippine Data Privacy Act of 2012 applies. Have the school's data protection officer review the wording and the retention policy for applicant documents.

## Rollback

Everything new is additive. To remove admissions entirely: delete `backend/admissions/`, remove the `"admissions"` entry from `INSTALLED_APPS` and the two `admissions` URL lines in `config/urls.py`, and (if migrated) restore your database backup.

## Online admission and entrance examination capacity update

- Kept the applicant-facing online application submission and document-review workflow as the main admission process.
- Added configurable admission requirements per division and applicant type, including required/optional state and multiple-file support.
- Seeded the existing College and Basic Education requirement sets for new, transferee, and returning applicants.
- Added entrance examination schedules linked to an admission period, with division, date, time, venue, instructions, and capacity.
- Added applicant self-booking after application approval, with transactional capacity validation and remaining-seat information.
- Added admin schedule management, activation/deactivation, capacity counts, and examinee roster display.
- Removed the enrollment conversion action from the admission review screen; registrar enrollment remains separate.
