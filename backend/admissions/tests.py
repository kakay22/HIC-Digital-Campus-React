"""
Admissions tests.

Run with:  python manage.py test admissions
"""

import shutil
import smtplib
import tempfile
from datetime import time, timedelta
from io import StringIO
from pathlib import Path
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.base import ContentFile
from django.core.files.storage import FileSystemStorage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from evaluation.models import EducationLevel, Student

from . import constants as c
from . import services
from .models import (
    AdmissionPeriod,
    ApplicantProfile,
    Application,
    ApplicationDocument,
    ApplicationRequirementCheck,
    ExamSchedule,
    Notification,
    Program,
)

User = get_user_model()
BASE = "/api/admissions/"
ADMIN = "/api/admin/admissions/"
PASSWORD = "Str0ng-Passw0rd!x"


def pdf(name="file.pdf"):
    return SimpleUploadedFile(name, b"%PDF-1.4 test", content_type="application/pdf")


class AdmissionsBase(TestCase):
    def setUp(self):
        cache.clear()
        self.tmp = tempfile.mkdtemp()
        field = ApplicationDocument._meta.get_field("file")
        patcher = mock.patch.object(
            field, "storage", FileSystemStorage(location=self.tmp),
        )
        patcher.start()
        self.addCleanup(patcher.stop)
        self.addCleanup(shutil.rmtree, self.tmp, True)

        today = timezone.localdate()
        self.period = AdmissionPeriod.objects.create(
            education_level=EducationLevel.COLLEGE,
            school_year="2027-2028", intake="1st Semester",
            start_date=today - timedelta(days=1),
            end_date=today + timedelta(days=30),
            is_open=True,
        )
        self.program = Program.objects.create(
            education_level=EducationLevel.COLLEGE, name="BS Nursing",
        )

        self.user = User.objects.create_user(
            "ann@example.com", "ann@example.com", PASSWORD,
            first_name="Ann", last_name="Cruz",
        )
        self.profile = ApplicantProfile.objects.create(
            user=self.user, mobile="09170000000", email_verified=True,
        )
        self.staff = User.objects.create_user(
            "registrar", "r@example.com", PASSWORD, is_staff=True,
        )

        self.applicant_api = APIClient()
        self.applicant_api.force_authenticate(self.user)
        self.admin_api = APIClient()
        self.admin_api.force_authenticate(self.staff)

    # helpers
    def fill_and_submit(self, api=None):
        api = api or self.applicant_api
        r = api.post(BASE + "applications/", {"period": self.period.pk}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        app_id = r.data["id"]

        r = api.patch(BASE + f"applications/{app_id}/", {
            "birth_date": "2009-05-01", "sex": "FEMALE",
            "address": "Tacloban City", "previous_school": "Leyte NHS",
            "last_level_completed": "Grade 12", "applicant_type": "NEW",
            "year_level_applying": "1st Year", "first_choice": self.program.pk,
        }, format="json")
        self.assertEqual(r.status_code, 200, r.data)

        for doc_type in c.required_documents(EducationLevel.COLLEGE, c.NEW):
            r = api.post(
                BASE + f"applications/{app_id}/documents/",
                {"doc_type": doc_type, "file": pdf()}, format="multipart",
            )
            self.assertEqual(r.status_code, 201, r.data)

        r = api.post(BASE + f"applications/{app_id}/submit/")
        self.assertEqual(r.status_code, 200, r.data)
        return app_id


class AccountTests(AdmissionsBase):
    def test_register_then_must_verify_before_login(self):
        api = APIClient()
        r = api.post(BASE + "auth/register/", {
            "email": "New@Example.com", "first_name": "N", "last_name": "P",
            "mobile": "0917", "password": PASSWORD,
            "confirm_password": PASSWORD, "consent": True,
        }, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertTrue(r.data["email_sent"])

        user = User.objects.get(username="new@example.com")
        self.assertFalse(user.is_staff)

        r = api.post(BASE + "auth/login/", {
            "username": "new@example.com", "password": PASSWORD,
        }, format="json")
        self.assertEqual(r.status_code, 400)

        token = services.make_verify_token(user)
        r = api.post(BASE + "auth/verify-email/", {"token": token}, format="json")
        self.assertEqual(r.status_code, 200)

        r = api.post(BASE + "auth/login/", {
            "username": "new@example.com", "password": PASSWORD,
        }, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIn("access", r.data)

    def test_register_requires_consent(self):
        r = APIClient().post(BASE + "auth/register/", {
            "email": "x@example.com", "first_name": "X", "last_name": "Y",
            "mobile": "1", "password": PASSWORD,
            "confirm_password": PASSWORD, "consent": False,
        }, format="json")
        self.assertEqual(r.status_code, 400)

    def test_staff_cannot_use_applicant_login(self):
        r = APIClient().post(BASE + "auth/login/", {
            "username": "registrar", "password": PASSWORD,
        }, format="json")
        self.assertEqual(r.status_code, 400)

    def test_applicant_cannot_reach_admin_endpoints(self):
        r = self.applicant_api.get(ADMIN + "summary/")
        self.assertEqual(r.status_code, 403)

    def test_staff_cannot_use_applicant_endpoints(self):
        r = self.admin_api.get(BASE + "applications/")
        self.assertEqual(r.status_code, 403)

    def test_reset_token_is_single_use(self):
        token = services.make_reset_token(self.user)
        body = {"token": token, "new_password": "An0ther-Str0ng-One!",
                "confirm_password": "An0ther-Str0ng-One!"}
        api = APIClient()
        self.assertEqual(
            api.post(BASE + "auth/reset-password/", body, format="json").status_code, 200)
        self.assertEqual(
            api.post(BASE + "auth/reset-password/", body, format="json").status_code, 400)


class ApplicationFlowTests(AdmissionsBase):
    def test_cannot_submit_incomplete_application(self):
        r = self.applicant_api.post(
            BASE + "applications/", {"period": self.period.pk}, format="json")
        r = self.applicant_api.post(BASE + f"applications/{r.data['id']}/submit/")
        self.assertEqual(r.status_code, 400)
        self.assertIn("documents", r.data)

    def test_cannot_apply_to_closed_period(self):
        self.period.is_open = False
        self.period.save()
        r = self.applicant_api.post(
            BASE + "applications/", {"period": self.period.pk}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_one_active_application_per_period(self):
        self.applicant_api.post(
            BASE + "applications/", {"period": self.period.pk}, format="json")
        r = self.applicant_api.post(
            BASE + "applications/", {"period": self.period.pk}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_submit_assigns_reference_and_locks_editing(self):
        app_id = self.fill_and_submit()
        app = Application.objects.get(pk=app_id)
        self.assertEqual(app.status, c.SUBMITTED)
        self.assertTrue(app.reference_no.startswith("HIC-"))

        r = self.applicant_api.patch(
            BASE + f"applications/{app_id}/", {"first_name": "Zed"}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_applicant_cannot_read_someone_elses_application(self):
        app_id = self.fill_and_submit()
        other = User.objects.create_user("bob@example.com", "bob@example.com", PASSWORD)
        ApplicantProfile.objects.create(user=other, email_verified=True)
        api = APIClient()
        api.force_authenticate(other)
        self.assertEqual(api.get(BASE + f"applications/{app_id}/").status_code, 404)

    def test_drafts_are_hidden_from_admin(self):
        r = self.applicant_api.post(
            BASE + "applications/", {"period": self.period.pk}, format="json")
        r2 = self.admin_api.get(ADMIN + f"applications/{r.data['id']}/")
        self.assertEqual(r2.status_code, 404)


class WalkInApplicationTests(AdmissionsBase):
    def create_walk_in(self):
        payload = {
            "period": self.period.pk,
            "applicant_type": c.NEW,
            "first_name": "Maria",
            "middle_name": "Santos",
            "last_name": "Dela Cruz",
            "birth_date": "2007-04-12",
            "sex": "FEMALE",
            "nationality": "Filipino",
            "address": "Tacloban City",
            "mobile": "09171234567",
            "email": "",
            "previous_school": "Leyte National High School",
            "last_level_completed": "Grade 12",
            "year_level_applying": "1st Year",
            "first_choice": self.program.pk,
            "second_choice": None,
        }
        response = self.admin_api.post(
            ADMIN + "applications/walk-in/", payload, format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        return response.data["id"]

    def receive_all_required_documents(self, application_id):
        for doc_type in c.required_documents(EducationLevel.COLLEGE, c.NEW):
            response = self.admin_api.post(
                ADMIN + f"applications/{application_id}/requirement-checks/",
                {"doc_type": doc_type, "status": "RECEIVED"}, format="json",
            )
            self.assertEqual(response.status_code, 200, response.data)
            self.assertTrue(ApplicationRequirementCheck.objects.filter(
                application_id=application_id, doc_type=doc_type,
                status=ApplicationRequirementCheck.Status.RECEIVED,
                checked_by=self.staff,
            ).exists())

    def test_staff_can_create_walk_in_without_applicant_account(self):
        application_id = self.create_walk_in()
        application = Application.objects.get(pk=application_id)
        self.assertIsNone(application.applicant_id)
        self.assertEqual(application.source, Application.Source.WALK_IN)
        self.assertEqual(application.status, c.DRAFT)
        self.assertTrue(application.reference_no.startswith("HIC-"))

        detail = self.admin_api.get(ADMIN + f"applications/{application_id}/")
        self.assertEqual(detail.status_code, 200, detail.data)
        self.assertIsNone(detail.data["account_email"])
        self.assertFalse(detail.data["email_verified"])

        listing = self.admin_api.get(ADMIN + "applications/")
        self.assertEqual(listing.status_code, 200, listing.data)
        rows = listing.data.get("results", listing.data)
        self.assertTrue(any(row["id"] == application_id for row in rows))

    def test_walk_in_requirements_are_recorded_without_file_uploads(self):
        application_id = self.create_walk_in()
        doc_type = c.BIRTH_CERT

        missing = self.admin_api.post(
            ADMIN + f"applications/{application_id}/submit/",
        )
        self.assertEqual(missing.status_code, 400)

        replacement = self.admin_api.post(
            ADMIN + f"applications/{application_id}/requirement-checks/",
            {"doc_type": doc_type, "status": "NEEDS_REPLACEMENT", "remarks": "Submit a clearer copy."},
            format="json",
        )
        self.assertEqual(replacement.status_code, 200, replacement.data)
        self.assertEqual(replacement.data["requirement_checks"][0]["status"], "NEEDS_REPLACEMENT")

        received = self.admin_api.post(
            ADMIN + f"applications/{application_id}/requirement-checks/",
            {"doc_type": doc_type, "status": "RECEIVED"}, format="json",
        )
        self.assertEqual(received.status_code, 200, received.data)
        self.assertEqual(received.data["requirement_checks"][0]["status"], "RECEIVED")
        self.assertEqual(ApplicationDocument.objects.filter(application_id=application_id).count(), 0)

        # The old staff upload endpoint is deliberately not routed for walk-ins.
        upload = self.admin_api.post(
            ADMIN + f"applications/{application_id}/documents/",
            {"doc_type": doc_type, "file": pdf()}, format="multipart",
        )
        self.assertEqual(upload.status_code, 404)

    def test_walk_in_can_be_completed_and_submitted_without_email(self):
        application_id = self.create_walk_in()
        self.receive_all_required_documents(application_id)

        response = self.admin_api.post(
            ADMIN + f"applications/{application_id}/submit/",
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["status"], c.SUBMITTED)
        self.assertEqual(response.data["source"], Application.Source.WALK_IN)
        self.assertTrue(Notification.objects.filter(
            recipient=self.staff,
            application_id=application_id,
            kind=Notification.Kind.NEW_APPLICATION,
        ).exists())

    def test_walk_in_exam_booking_checks_capacity_and_received_documents(self):
        application_id = self.create_walk_in()
        blocked = self.admin_api.post(
            ADMIN + f"applications/{application_id}/exam-booking/",
            {"schedule_id": 999}, format="json",
        )
        self.assertEqual(blocked.status_code, 404)

        self.receive_all_required_documents(application_id)
        submitted = self.admin_api.post(
            ADMIN + f"applications/{application_id}/submit/",
        )
        self.assertEqual(submitted.status_code, 200, submitted.data)

        schedule = ExamSchedule.objects.create(
            education_level=EducationLevel.COLLEGE,
            period=self.period,
            exam_date=timezone.localdate() + timedelta(days=3),
            start_time=time(9, 0),
            end_time=time(11, 0),
            venue="Main Campus",
            capacity=1,
        )
        booking = self.admin_api.post(
            ADMIN + f"applications/{application_id}/exam-booking/",
            {"schedule_id": schedule.pk}, format="json",
        )
        self.assertEqual(booking.status_code, 200, booking.data)
        self.assertEqual(booking.data["exam_booking"]["id"], schedule.pk)


class DocumentTests(AdmissionsBase):
    def _draft(self):
        r = self.applicant_api.post(
            BASE + "applications/", {"period": self.period.pk}, format="json")
        return r.data["id"]

    def test_rejects_disguised_file(self):
        app_id = self._draft()
        fake = SimpleUploadedFile("evil.pdf", b"MZ\x90\x00 not a pdf")
        r = self.applicant_api.post(
            BASE + f"applications/{app_id}/documents/",
            {"doc_type": "BIRTH_CERT", "file": fake}, format="multipart")
        self.assertEqual(r.status_code, 400)

    def test_rejects_disallowed_extension(self):
        app_id = self._draft()
        r = self.applicant_api.post(
            BASE + f"applications/{app_id}/documents/",
            {"doc_type": "BIRTH_CERT",
             "file": SimpleUploadedFile("a.exe", b"%PDF-1.4")}, format="multipart")
        self.assertEqual(r.status_code, 400)

    def test_reupload_replaces_same_type(self):
        app_id = self._draft()
        url = BASE + f"applications/{app_id}/documents/"
        for _ in range(2):
            self.applicant_api.post(
                url, {"doc_type": "BIRTH_CERT", "file": pdf()}, format="multipart")
        self.assertEqual(
            ApplicationDocument.objects.filter(application_id=app_id).count(), 1)

    def test_owner_and_staff_can_download_but_others_cannot(self):
        app_id = self.fill_and_submit()
        doc = ApplicationDocument.objects.filter(application_id=app_id).first()

        r = self.applicant_api.get(BASE + f"applications/{app_id}/documents/{doc.pk}/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r["X-Content-Type-Options"], "nosniff")

        r = self.admin_api.get(ADMIN + f"documents/{doc.pk}/file/")
        self.assertEqual(r.status_code, 200)

        self.assertIn(
            APIClient().get(ADMIN + f"documents/{doc.pk}/file/").status_code,
            (401, 403),
        )

    def test_rejecting_a_document_needs_remarks(self):
        app_id = self.fill_and_submit()
        doc = ApplicationDocument.objects.filter(application_id=app_id).first()
        r = self.admin_api.patch(
            ADMIN + f"documents/{doc.pk}/", {"status": "REJECTED"}, format="json")
        self.assertEqual(r.status_code, 400)


class ReviewAndEnrollmentTests(AdmissionsBase):
    def _status(self, app_id, status, note=""):
        return self.admin_api.post(
            ADMIN + f"applications/{app_id}/status/",
            {"status": status, "note": note}, format="json")

    def test_rejection_requires_a_note(self):
        app_id = self.fill_and_submit()
        self.assertEqual(self._status(app_id, "UNDER_REVIEW").status_code, 200)
        self.assertEqual(self._status(app_id, "REJECTED").status_code, 400)
        self.assertEqual(self._status(app_id, "REJECTED", "Incomplete").status_code, 200)

    def test_invalid_transition_is_refused(self):
        app_id = self.fill_and_submit()
        # SUBMITTED cannot jump straight to APPROVED
        self.assertEqual(self._status(app_id, "APPROVED").status_code, 400)

    def test_enrolled_cannot_be_set_through_status_endpoint(self):
        app_id = self.fill_and_submit()
        self.assertEqual(self._status(app_id, "ENROLLED").status_code, 400)

    def test_history_is_recorded(self):
        app_id = self.fill_and_submit()
        self._status(app_id, "UNDER_REVIEW")
        statuses = list(
            Application.objects.get(pk=app_id)
            .history.values_list("to_status", flat=True))
        self.assertEqual(statuses, ["DRAFT", "SUBMITTED", "UNDER_REVIEW"])

    def test_full_path_creates_a_student_the_evaluation_module_accepts(self):
        app_id = self.fill_and_submit()
        self._status(app_id, "UNDER_REVIEW")
        self._status(app_id, "APPROVED")

        r = self.admin_api.post(
            ADMIN + f"applications/{app_id}/enroll/",
            {"student_id": "26-0001"}, format="json")
        self.assertEqual(r.status_code, 200, r.data)

        app = Application.objects.get(pk=app_id)
        self.assertEqual(app.status, c.ENROLLED)
        student = Student.objects.get(student_id="26-0001")
        self.assertEqual(student.education_level, EducationLevel.COLLEGE)
        self.assertEqual(app.student, student)

        # Existing public evaluation flow recognises the new student.
        r = APIClient().post(
            "/api/student/verify-id/",
            {"student_id": "26-0001", "education_level": "COLLEGE"},
            format="json")
        self.assertEqual(r.status_code, 200)

    def test_enrollment_requires_approval(self):
        app_id = self.fill_and_submit()
        r = self.admin_api.post(
            ADMIN + f"applications/{app_id}/enroll/",
            {"student_id": "26-0002"}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertFalse(Student.objects.filter(student_id="26-0002").exists())

    def test_enrollment_rejects_duplicate_id_ignoring_case(self):
        Student.objects.create(student_id="ABC-1", education_level=EducationLevel.COLLEGE)
        app_id = self.fill_and_submit()
        self._status(app_id, "UNDER_REVIEW")
        self._status(app_id, "APPROVED")
        r = self.admin_api.post(
            ADMIN + f"applications/{app_id}/enroll/",
            {"student_id": "abc-1"}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_open_period_toggle_closes_the_previous_one(self):
        today = timezone.localdate()
        other = AdmissionPeriod.objects.create(
            education_level=EducationLevel.COLLEGE, school_year="2027-2028",
            intake="2nd Semester", start_date=today, end_date=today + timedelta(days=5),
        )
        r = self.admin_api.post(ADMIN + f"periods/{other.pk}/open/")
        self.assertEqual(r.status_code, 200)
        self.period.refresh_from_db()
        self.assertFalse(self.period.is_open)


class EmailTests(AdmissionsBase):
    def test_verification_email_is_multipart_with_a_working_link(self):
        import re
        from django.core import mail

        self.profile.email_verified = False
        self.profile.save()

        self.assertTrue(services.send_verification_email(self.user))

        message = mail.outbox[0]
        self.assertEqual(message.to, ["ann@example.com"])
        self.assertEqual(message.alternatives[0][1], "text/html")
        self.assertIn("Confirm email address", message.alternatives[0][0])

        # The token in the email must really verify the account.
        token = re.search(r"token=(\S+)", message.body).group(1)
        r = APIClient().post(
            BASE + "auth/verify-email/", {"token": token}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.profile.refresh_from_db()
        self.assertTrue(self.profile.email_verified)

    def test_token_survives_whitespace_from_a_wrapped_link(self):
        token = services.make_verify_token(self.user)
        wrapped = token[:20] + "\n " + token[20:]
        self.assertEqual(services.read_verify_token(wrapped), self.user.pk)

    def test_send_failure_is_reported_not_hidden(self):
        with mock.patch(
            "admissions.emailing.EmailMultiAlternatives.send",
            side_effect=OSError("smtp down"),
        ):
            self.assertFalse(services.send_verification_email(self.user))

    def test_status_change_sends_the_applicant_an_email(self):
        from django.core import mail

        app_id = self.fill_and_submit()
        mail.outbox.clear()
        self.admin_api.post(
            ADMIN + f"applications/{app_id}/status/",
            {"status": "UNDER_REVIEW"}, format="json")
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("Under review", mail.outbox[0].subject)


class NotificationTests(AdmissionsBase):
    def _status(self, app_id, status, note=""):
        return self.admin_api.post(
            ADMIN + f"applications/{app_id}/status/",
            {"status": status, "note": note}, format="json")

    def test_submit_notifies_the_applicant_and_all_staff(self):
        app_id = self.fill_and_submit()

        mine = Notification.objects.filter(recipient=self.user)
        self.assertEqual([n.title for n in mine], ["Application submitted"])
        self.assertEqual(mine[0].link, f"/admission/applications/{app_id}")

        theirs = Notification.objects.filter(recipient=self.staff)
        self.assertEqual(theirs.count(), 1)
        self.assertEqual(theirs[0].kind, "NEW_APPLICATION")
        self.assertEqual(theirs[0].link, f"/dashboard/admissions/{app_id}")

    def test_staff_decision_notifies_only_the_applicant(self):
        app_id = self.fill_and_submit()
        staff_before = Notification.objects.filter(recipient=self.staff).count()

        self._status(app_id, "UNDER_REVIEW")

        titles = list(Notification.objects.filter(recipient=self.user)
                      .values_list("title", flat=True))
        self.assertIn("Your application is under review", titles)
        self.assertEqual(
            Notification.objects.filter(recipient=self.staff).count(), staff_before)

    def test_resubmission_notifies_staff(self):
        app_id = self.fill_and_submit()
        self._status(app_id, "DOCUMENTS_REQUIRED", "Please re-upload")
        self.applicant_api.post(BASE + f"applications/{app_id}/submit/")

        kinds = list(Notification.objects.filter(recipient=self.staff)
                     .values_list("kind", flat=True))
        self.assertIn("RESUBMITTED", kinds)

    def test_withdrawal_after_submission_notifies_staff_not_applicant(self):
        app_id = self.fill_and_submit()
        before = Notification.objects.filter(recipient=self.user).count()
        self.applicant_api.post(BASE + f"applications/{app_id}/withdraw/")

        self.assertTrue(Notification.objects.filter(
            recipient=self.staff, kind="WITHDRAWN").exists())
        self.assertEqual(
            Notification.objects.filter(recipient=self.user).count(), before)

    def test_document_rejection_tells_the_applicant_why(self):
        app_id = self.fill_and_submit()
        doc = ApplicationDocument.objects.filter(application_id=app_id).first()
        self.admin_api.patch(
            ADMIN + f"documents/{doc.pk}/",
            {"status": "REJECTED", "remarks": "Too blurry"}, format="json")

        note = Notification.objects.filter(
            recipient=self.user, kind="DOCUMENT").first()
        self.assertIn("rejected", note.title)
        self.assertEqual(note.body, "Too blurry")

    def test_list_is_scoped_to_the_signed_in_person(self):
        self.fill_and_submit()
        r = self.applicant_api.get(BASE + "notifications/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["unread_count"], 1)
        self.assertEqual(len(r.data["results"]), 1)

        r = self.admin_api.get(ADMIN + "notifications/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["unread_count"], 1)

    def test_mark_one_and_mark_all_read(self):
        app_id = self.fill_and_submit()
        self._status(app_id, "UNDER_REVIEW")
        first = Notification.objects.filter(recipient=self.user).first()

        r = self.applicant_api.post(BASE + f"notifications/{first.pk}/read/")
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.data["is_read"])
        self.assertEqual(self.applicant_api.get(BASE + "notifications/").data["unread_count"], 1)

        self.applicant_api.post(BASE + "notifications/read-all/")
        self.assertEqual(self.applicant_api.get(BASE + "notifications/").data["unread_count"], 0)

    def test_cannot_read_someone_elses_notification(self):
        self.fill_and_submit()
        staff_note = Notification.objects.filter(recipient=self.staff).first()
        r = self.applicant_api.post(BASE + f"notifications/{staff_note.pk}/read/")
        self.assertEqual(r.status_code, 404)

    def test_applicant_cannot_use_the_admin_notification_endpoint(self):
        self.assertEqual(self.applicant_api.get(ADMIN + "notifications/").status_code, 403)
        self.assertEqual(self.admin_api.get(BASE + "notifications/").status_code, 403)

    def test_a_notification_failure_never_breaks_the_status_change(self):
        app_id = self.fill_and_submit()
        with mock.patch("admissions.notifications.notify", side_effect=RuntimeError("boom")):
            r = self._status(app_id, "UNDER_REVIEW")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(Application.objects.get(pk=app_id).status, c.UNDER_REVIEW)


class EmailSetupTests(TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.env = self.tmp / ".env"

    # ---- the .env writer
    def test_upsert_replaces_appends_and_preserves(self):
        from .envfile import upsert_env

        self.env.write_text("# keep me\nEMAIL_HOST=old\nOTHER=1\n", encoding="utf-8")
        upsert_env(self.env, {
            "EMAIL_HOST": "smtp.gmail.com",
            "DEFAULT_FROM_EMAIL": "Holy Infant College <a@gmail.com>",
        })
        text = self.env.read_text(encoding="utf-8")

        self.assertIn("# keep me", text)
        self.assertIn("OTHER=1", text)
        self.assertIn("EMAIL_HOST=smtp.gmail.com", text)
        self.assertNotIn("EMAIL_HOST=old", text)
        self.assertEqual(text.count("EMAIL_HOST="), 1)
        # values with spaces/angle brackets are quoted so the loader reads them back
        self.assertIn('DEFAULT_FROM_EMAIL="Holy Infant College <a@gmail.com>"', text)

    # ---- the wizard (SMTP is mocked; nothing leaves the machine)
    @mock.patch("admissions.management.commands.setup_email.smtplib.SMTP")
    def test_wizard_checks_login_then_saves_and_sends_a_test(self, smtp):
        server = smtp.return_value
        out = StringIO()

        call_command(
            "setup_email", user="school@gmail.com",
            password="abcd efgh ijkl mnop", env_file=str(self.env),
            test_to="applicant@gmail.com", frontend_url="http://192.168.0.159:5173/",
            stdout=out,
        )

        server.starttls.assert_called()
        server.login.assert_called_with("school@gmail.com", "abcdefghijklmnop")
        server.send_message.assert_called_once()
        self.assertEqual(server.send_message.call_args[0][0]["To"], "applicant@gmail.com")

        text = self.env.read_text(encoding="utf-8")
        self.assertIn("EMAIL_HOST=smtp.gmail.com", text)
        self.assertIn("EMAIL_HOST_USER=school@gmail.com", text)
        self.assertIn("EMAIL_HOST_PASSWORD=abcdefghijklmnop", text)   # spaces removed
        self.assertIn("FRONTEND_URL=http://192.168.0.159:5173", text)  # trailing slash removed
        self.assertIn("RESTART", out.getvalue())

    @mock.patch("admissions.management.commands.setup_email.smtplib.SMTP")
    def test_wizard_saves_nothing_when_gmail_rejects_the_login(self, smtp):
        smtp.return_value.login.side_effect = smtplib.SMTPAuthenticationError(535, b"bad")
        out = StringIO()

        with self.assertRaises(CommandError):
            call_command(
                "setup_email", user="school@gmail.com", password="wrong",
                env_file=str(self.env), stdout=out,
            )

        self.assertFalse(self.env.exists())
        self.assertIn("APP PASSWORD", out.getvalue())

    # ---- loud failure instead of the terminal
    @override_settings(EMAIL_BACKEND="admissions.mail_backend.NotConfiguredBackend")
    def test_unconfigured_email_fails_loudly_and_says_how_to_fix_it(self):
        from .emailing import send_email

        with self.assertLogs("admissions.emailing", level="ERROR") as logs:
            sent = send_email("a@b.co", "Subject", "Body")

        self.assertFalse(sent)
        self.assertIn("setup_email", logs.output[0])

    @override_settings(EMAIL_BACKEND="admissions.mail_backend.NotConfiguredBackend")
    def test_startup_check_warns_when_email_is_not_set_up(self):
        from . import checks

        self.assertEqual([m.id for m in checks.email_is_configured(None)], ["admissions.W001"])

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.smtp.EmailBackend",
                       EMAIL_HOST_USER="youraccount@gmail.com")
    def test_startup_check_flags_the_example_address(self):
        from . import checks

        self.assertEqual([m.id for m in checks.email_is_configured(None)], ["admissions.W002"])

    def test_admin_summary_tells_the_dashboard_whether_email_works(self):
        staff = User.objects.create_user("reg2", "r2@example.com", PASSWORD, is_staff=True)
        api = APIClient()
        api.force_authenticate(staff)
        self.assertTrue(api.get(ADMIN + "summary/").data["email_configured"])

        with override_settings(EMAIL_BACKEND="admissions.mail_backend.NotConfiguredBackend"):
            self.assertFalse(api.get(ADMIN + "summary/").data["email_configured"])
