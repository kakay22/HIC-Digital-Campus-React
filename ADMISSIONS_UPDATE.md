# HIC Digital Campus – Walk-in Admissions Workflow Update

## What changed

- Added a **Walk-in application** action inside the existing Admin Dashboard → Admissions page.
- Staff can create a walk-in application without creating an applicant portal account or requiring an email address.
- Every walk-in record receives an `HIC-YYYY-######` reference number immediately and is marked as **Walk-in**.
- The staff member can print an acknowledgment receipt with the applicant's reference number and application details.
- Staff can upload scanned PDF/JPG/PNG copies of physical requirements directly from the application review page.
- The requirement checklist displays **Missing**, **Received · pending verification**, **Received**, or **Needs replacement**. Staff marks a document as Received only after checking the original paper document.
- A walk-in application can be submitted to the admissions register after required personal details are complete and all required documents are marked Received.
- Staff can assign an available entrance examination session to a complete walk-in application. The existing exam schedule capacity check is used.
- Existing online applications, applicant accounts, email verification, password reset, status email notifications, examination booking, and enrollment behavior remain in place.
- Walk-in status updates and document review do not require an applicant account. Email notifications are sent only when an email address was supplied.

## Existing routes and setup preserved

- No existing React route was renamed or removed. The walk-in form is a modal inside the existing Admissions page.
- The existing Axios API base URL, admin authentication, token refresh, and frontend API configuration are unchanged.
- The existing Django `FRONTEND_URL`, email backend, Gmail configuration, and email setup command are unchanged. **Do not run `setup_email` again** if email is already configured.
- New endpoints are added only under the existing `/api/admin/admissions/` prefix.

## Database update

A new migration, `admissions.0004_walk_in_applications`, adds the application source and allows walk-in records without an applicant profile. Existing applications default to `ONLINE`; existing applicant records are preserved.

From the existing backend folder, run:

```powershell
python manage.py migrate
python manage.py check
```

Then restart the existing Django server. No new frontend route or email configuration is required.

## Frontend

The existing frontend dependencies and routes are used. Restart the Vite development server after replacing the updated source files:

```powershell
npm run dev -- --host 0.0.0.0
```

## Walk-in desk process

1. Open **Admin Dashboard → Admissions → Walk-in application**.
2. Select the division and an admission period that is currently accepting applications.
3. Encode the applicant's information. Email is optional; the applicant does not need a portal account.
4. Create the record and print the acknowledgment with its reference number.
5. Open the application, scan/upload each required document, compare it with the original, then mark it **Received** or **Needs replacement**. A requirement without an upload is shown as **Missing**.
6. Submit the walk-in application after the required details and documents are complete.
7. Move the application into review and assign an available entrance examination session. The server checks that the session matches the division and admission period and has a remaining seat.
8. Record the admission decision using the existing decision actions. If no email was provided, staff must contact the applicant directly.
9. Enrollment remains a separate registrar action; creating a walk-in application does not create a Student record.

## Preserve local data and secrets

When copying these source updates into an existing installation, keep the existing files below:

- `backend/.env`
- `backend/db.sqlite3` (or the configured database)
- `backend/private_uploads/`

The update archive intentionally excludes local secrets, database files, private uploads, virtual environments, and `node_modules`.
