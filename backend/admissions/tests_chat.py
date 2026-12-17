"""
Messenger tests.

Run with:  DJANGO_DEBUG=1 python manage.py test admissions.tests_chat
"""

from unittest import mock

from asgiref.sync import sync_to_async
from channels.db import database_sync_to_async
from channels.routing import URLRouter
from channels.testing import WebsocketCommunicator
from django.contrib.auth import get_user_model
from django.core import mail
from django.test import TransactionTestCase, override_settings
from rest_framework.test import APIClient
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.tokens import AccessToken

from . import chat
from . import constants as c
from .consumers import ChatConsumer
from .models import Application, Message
from .routing import websocket_urlpatterns
from .tests import ADMIN, BASE, AdmissionsBase, PASSWORD

User = get_user_model()

CHAT = BASE + "chat/"
ACHAT = ADMIN + "chat/"


class ChatBase(AdmissionsBase):
    def setUp(self):
        super().setUp()
        self.app_id = self.fill_and_submit()
        self.application = Application.objects.get(pk=self.app_id)

    def send(self, api, prefix, body="Hello", **extra):
        with self.captureOnCommitCallbacks(execute=True):
            return api.post(
                f"{prefix}applications/{self.app_id}/messages/",
                {"body": body, **extra}, format="json",
            )


class ChatRestTests(ChatBase):
    def test_round_trip_and_unread_counts(self):
        r = self.send(self.applicant_api, CHAT, "Is my form complete?")
        self.assertEqual(r.status_code, 201, r.data)

        # Staff inbox shows the conversation with one unread message.
        r = self.admin_api.get(ACHAT + "conversations/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.data["results"]), 1)
        row = r.data["results"][0]
        self.assertEqual(row["unread_count"], 1)
        self.assertEqual(row["last_message"]["body"], "Is my form complete?")
        self.assertEqual(r.data["unread_total"], 1)

        # Opening and reading it clears the count for staff...
        r = self.admin_api.post(ACHAT + f"applications/{self.app_id}/read/")
        self.assertEqual(r.data["marked"], 1)
        self.assertEqual(
            self.admin_api.get(ACHAT + "unread/").data["unread_count"], 0)

        # ...and the applicant's message now has a read receipt.
        r = self.applicant_api.get(CHAT + f"applications/{self.app_id}/messages/")
        self.assertIsNotNone(r.data["messages"][0]["read_at"])

        # Staff reply shows as unread to the applicant.
        self.send(self.admin_api, ACHAT, "Yes, we received everything.")
        self.assertEqual(
            self.applicant_api.get(CHAT + "unread/").data["unread_count"], 1)
        self.applicant_api.post(CHAT + f"applications/{self.app_id}/read/")
        self.assertEqual(
            self.applicant_api.get(CHAT + "unread/").data["unread_count"], 0)

    def test_applicant_never_sees_which_staff_member_replied(self):
        self.staff.first_name, self.staff.last_name = "Maria", "Santos"
        self.staff.save()
        self.send(self.admin_api, ACHAT, "Hi")

        as_applicant = self.applicant_api.get(
            CHAT + f"applications/{self.app_id}/messages/").data["messages"][0]
        self.assertEqual(as_applicant["sender_name"], "Admissions Office")
        self.assertNotIn("sender_id", as_applicant)

        as_staff = self.admin_api.get(
            ACHAT + f"applications/{self.app_id}/messages/").data["messages"][0]
        self.assertEqual(as_staff["sender_name"], "Maria Santos")
        self.assertEqual(as_staff["sender_id"], self.staff.pk)

    def test_cannot_read_or_write_another_applicants_thread(self):
        other = User.objects.create_user("bob@example.com", "bob@example.com", PASSWORD)
        from .models import ApplicantProfile
        ApplicantProfile.objects.create(user=other, email_verified=True)
        api = APIClient()
        api.force_authenticate(other)

        self.assertEqual(
            api.get(CHAT + f"applications/{self.app_id}/messages/").status_code, 404)
        self.assertEqual(self.send(api, CHAT, "hi").status_code, 404)
        self.assertEqual(
            api.post(CHAT + f"applications/{self.app_id}/read/").status_code, 404)
        self.assertEqual(api.get(CHAT + "conversations/").data["results"], [])

    def test_roles_cannot_cross(self):
        self.assertEqual(self.applicant_api.get(ACHAT + "conversations/").status_code, 403)
        self.assertEqual(self.admin_api.get(CHAT + "conversations/").status_code, 403)
        self.assertEqual(APIClient().get(CHAT + "conversations/").status_code, 401)
        self.assertEqual(APIClient().get(ACHAT + "unread/").status_code, 401)

    def test_validation(self):
        self.assertEqual(self.send(self.applicant_api, CHAT, "   ").status_code, 400)
        self.assertEqual(
            self.send(self.applicant_api, CHAT, "x" * (chat.MAX_LENGTH + 1)).status_code, 400)
        self.assertEqual(self.send(self.applicant_api, CHAT, "x" * chat.MAX_LENGTH).status_code, 201)

    def test_retry_with_same_client_id_does_not_duplicate(self):
        first = self.send(self.applicant_api, CHAT, "once", client_id="abc-123")
        again = self.send(self.applicant_api, CHAT, "once", client_id="abc-123")
        self.assertEqual(first.status_code, 201)
        self.assertEqual(again.status_code, 200)
        self.assertEqual(first.data["message"]["id"], again.data["message"]["id"])
        self.assertEqual(Message.objects.count(), 1)

    def test_walk_in_cannot_be_messaged(self):
        self.application.applicant = None
        self.application.source = Application.Source.WALK_IN
        self.application.save()
        r = self.send(self.admin_api, ACHAT, "hello?")
        self.assertEqual(r.status_code, 400)
        self.assertIn("walk-in", r.data["detail"].lower())

    def test_paging_and_catch_up(self):
        for i in range(5):
            self.send(self.applicant_api, CHAT, f"m{i}")

        r = self.applicant_api.get(CHAT + f"applications/{self.app_id}/messages/?limit=2")
        self.assertEqual([m["body"] for m in r.data["messages"]], ["m3", "m4"])
        self.assertTrue(r.data["has_more"])

        oldest_shown = r.data["messages"][0]["id"]
        r = self.applicant_api.get(
            CHAT + f"applications/{self.app_id}/messages/?limit=10&before={oldest_shown}")
        self.assertEqual([m["body"] for m in r.data["messages"]], ["m0", "m1", "m2"])
        self.assertFalse(r.data["has_more"])

        newest = Message.objects.order_by("-id").first().pk
        self.send(self.admin_api, ACHAT, "new")
        r = self.applicant_api.get(
            CHAT + f"applications/{self.app_id}/messages/?after={newest}")
        self.assertEqual([m["body"] for m in r.data["messages"]], ["new"])

    def test_staff_search_can_start_a_new_conversation(self):
        # No messages yet: not in the default inbox, but findable by search.
        self.assertEqual(self.admin_api.get(ACHAT + "conversations/").data["results"], [])
        r = self.admin_api.get(ACHAT + "conversations/?search=Cruz")
        self.assertEqual(len(r.data["results"]), 1)
        self.assertIsNone(r.data["results"][0]["last_message"])

    def test_unread_filter(self):
        self.send(self.applicant_api, CHAT, "question")
        self.assertEqual(
            len(self.admin_api.get(ACHAT + "conversations/?unread=1").data["results"]), 1)
        self.admin_api.post(ACHAT + f"applications/{self.app_id}/read/")
        self.assertEqual(
            len(self.admin_api.get(ACHAT + "conversations/?unread=1").data["results"]), 0)

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_office_reply_emails_applicant_once_until_read(self):
        mail.outbox.clear()  # setUp's submission already sent its own email
        self.send(self.admin_api, ACHAT, "First")
        self.send(self.admin_api, ACHAT, "Second")
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("First", mail.outbox[0].body)
        self.assertIn(f"/admission/messages/{self.app_id}", mail.outbox[0].body)

        # After the applicant reads, the next reply emails again.
        self.applicant_api.post(CHAT + f"applications/{self.app_id}/read/")
        self.send(self.admin_api, ACHAT, "Third")
        self.assertEqual(len(mail.outbox), 2)

        # Applicant messages never email the applicant.
        self.send(self.applicant_api, CHAT, "thanks")
        self.assertEqual(len(mail.outbox), 2)

    @mock.patch.dict(ScopedRateThrottle.THROTTLE_RATES, {"chat_send": "3/min"})
    def test_sending_is_rate_limited_but_reading_is_not(self):
        from django.core.cache import cache
        cache.clear()
        codes = [self.send(self.applicant_api, CHAT, f"m{i}").status_code for i in range(5)]
        self.assertEqual(codes[:3], [201, 201, 201])
        self.assertEqual(codes[3:], [429, 429])
        for _ in range(10):
            self.assertEqual(
                self.applicant_api.get(CHAT + f"applications/{self.app_id}/messages/").status_code,
                200,
            )


# ---------------------------------------------------------------- WebSocket

def socket():
    return WebsocketCommunicator(
        URLRouter(websocket_urlpatterns), "/ws/chat/",
        headers=[(b"origin", b"http://localhost")],
    )


class ChatSocketTests(TransactionTestCase):
    """Uses real commits, because pushes happen after the transaction."""

    @database_sync_to_async
    def _setup(self):
        from datetime import timedelta
        from django.utils import timezone
        from evaluation.models import EducationLevel
        from .models import AdmissionPeriod, ApplicantProfile

        today = timezone.localdate()
        period = AdmissionPeriod.objects.create(
            education_level=EducationLevel.COLLEGE, school_year="2027-2028",
            intake="1st Semester", start_date=today, end_date=today + timedelta(days=9),
            is_open=True,
        )

        def applicant(email):
            user = User.objects.create_user(email, email, PASSWORD, first_name="A")
            profile = ApplicantProfile.objects.create(user=user, email_verified=True)
            return user, profile

        self.user, profile = applicant("ann@example.com")
        self.other, other_profile = applicant("bob@example.com")
        self.staff = User.objects.create_user("reg", "r@example.com", PASSWORD, is_staff=True)

        def application(profile):
            return Application.objects.create(
                applicant=profile, period=period,
                education_level=EducationLevel.COLLEGE, status=c.SUBMITTED,
                first_name="Ann", last_name="Cruz",
            )

        self.app = application(profile)
        self.other_app = application(other_profile)

    @staticmethod
    def token(user):
        return str(AccessToken.for_user(user))

    async def connect(self, user):
        comm = socket()
        connected, _ = await comm.connect()
        self.assertTrue(connected)
        await comm.send_json_to({"type": "auth", "token": await sync_to_async(self.token)(user)})
        ready = await comm.receive_json_from()
        self.assertEqual(ready["type"], "ready")
        return comm, ready

    @staticmethod
    def post(user, url, body):
        api = APIClient()
        api.force_authenticate(user)
        return api.post(url, body, format="json")

    async def test_message_is_pushed_to_both_sides_but_not_to_strangers(self):
        await self._setup()

        applicant, ready = await self.connect(self.user)
        self.assertEqual(ready["role"], "APPLICANT")
        staff, ready = await self.connect(self.staff)
        self.assertEqual(ready["role"], "STAFF")
        stranger, _ = await self.connect(self.other)

        r = await sync_to_async(self.post)(
            self.staff, ACHAT + f"applications/{self.app.pk}/messages/", {"body": "Hello Ann"})
        self.assertEqual(r.status_code, 201)

        to_applicant = await applicant.receive_json_from()
        self.assertEqual(to_applicant["type"], "message")
        self.assertEqual(to_applicant["message"]["body"], "Hello Ann")
        self.assertEqual(to_applicant["message"]["sender_name"], "Admissions Office")
        self.assertNotIn("sender_id", to_applicant["message"])
        self.assertEqual(to_applicant["conversation"]["unread_count"], 1)

        to_staff = await staff.receive_json_from()
        self.assertEqual(to_staff["message"]["sender_id"], self.staff.pk)

        # Another applicant gets nothing about Ann's thread.
        self.assertTrue(await stranger.receive_nothing(timeout=0.3))

        for comm in (applicant, staff, stranger):
            await comm.disconnect()

    async def test_read_receipt_and_typing(self):
        await self._setup()
        applicant, _ = await self.connect(self.user)
        staff, _ = await self.connect(self.staff)

        await sync_to_async(self.post)(
            self.user, CHAT + f"applications/{self.app.pk}/messages/", {"body": "question"})
        await applicant.receive_json_from()
        await staff.receive_json_from()

        await sync_to_async(self.post)(
            self.staff, ACHAT + f"applications/{self.app.pk}/read/", {})
        receipt = await applicant.receive_json_from()
        self.assertEqual(receipt["type"], "read")
        self.assertEqual(receipt["reader"], "STAFF")

        await staff.send_json_to(
            {"type": "typing", "application_id": self.app.pk, "is_typing": True})
        typing = await applicant.receive_json_from()
        self.assertEqual(typing["type"], "typing")
        self.assertEqual(typing["role"], "STAFF")
        self.assertEqual(typing["name"], "Admissions Office")

        for comm in (applicant, staff):
            await comm.disconnect()

    async def test_applicant_cannot_signal_typing_on_someone_elses_application(self):
        await self._setup()
        staff, _ = await self.connect(self.staff)
        mallory, _ = await self.connect(self.user)

        await mallory.send_json_to(
            {"type": "typing", "application_id": self.other_app.pk, "is_typing": True})
        self.assertTrue(await staff.receive_nothing(timeout=0.3))

        await staff.disconnect()
        await mallory.disconnect()

    async def test_rejects_bad_token_and_unauthenticated_frames(self):
        await self._setup()

        comm = socket()
        await comm.connect()
        await comm.send_json_to({"type": "auth", "token": "not-a-token"})
        out = await comm.receive_output(timeout=1)
        self.assertEqual(out["type"], "websocket.close")
        self.assertEqual(out["code"], 4401)

        # Talking before authenticating closes the socket too.
        comm = socket()
        await comm.connect()
        await comm.send_json_to({"type": "ping"})
        out = await comm.receive_output(timeout=1)
        self.assertEqual(out["type"], "websocket.close")

    async def test_non_applicant_non_staff_account_is_refused(self):
        await self._setup()
        nobody = await database_sync_to_async(User.objects.create_user)(
            "nobody", "n@example.com", PASSWORD)

        comm = socket()
        await comm.connect()
        await comm.send_json_to({"type": "auth", "token": await sync_to_async(self.token)(nobody)})
        out = await comm.receive_output(timeout=1)
        self.assertEqual(out["type"], "websocket.close")

    async def test_ping_and_token_refresh_on_open_socket(self):
        await self._setup()
        comm, _ = await self.connect(self.user)

        await comm.send_json_to({"type": "ping"})
        self.assertEqual((await comm.receive_json_from())["type"], "pong")

        # A fresh token for the same user is accepted without a new "ready".
        await comm.send_json_to(
            {"type": "auth", "token": await sync_to_async(self.token)(self.user)})
        await comm.send_json_to({"type": "ping"})
        self.assertEqual((await comm.receive_json_from())["type"], "pong")

        # A token for a different user is not.
        await comm.send_json_to(
            {"type": "auth", "token": await sync_to_async(self.token)(self.other)})
        out = await comm.receive_output(timeout=1)
        self.assertEqual(out["type"], "websocket.close")


class BulkExamDateTests(AdmissionsBase):
    def payload(self, dates, **extra):
        return {
            "education_level": "COLLEGE", "period": self.period.pk,
            "title": "Entrance Examination", "start_time": "08:00", "end_time": "10:00",
            "venue": "Room 101", "capacity": 30, "exam_dates": dates, **extra,
        }

    def days(self, *offsets):
        from datetime import timedelta
        from django.utils import timezone
        return [(timezone.localdate() + timedelta(days=n)).isoformat() for n in offsets]

    def test_one_request_creates_an_exam_per_date(self):
        dates = self.days(3, 5, 5, 10)  # a repeated date is ignored
        r = self.admin_api.post(ADMIN + "exam-schedules/", self.payload(dates), format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(len(r.data["created"]), 3)
        self.assertEqual(r.data["skipped"], [])
        from .models import ExamSchedule
        self.assertEqual(
            sorted(ExamSchedule.objects.values_list("exam_date", flat=True)),
            sorted({__import__("datetime").date.fromisoformat(d) for d in dates}),
        )

    def test_identical_existing_exam_is_skipped_not_duplicated(self):
        dates = self.days(4, 6)
        self.admin_api.post(ADMIN + "exam-schedules/", self.payload(dates[:1]), format="json")
        r = self.admin_api.post(ADMIN + "exam-schedules/", self.payload(dates), format="json")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data["skipped"], dates[:1])
        self.assertEqual(len(r.data["created"]), 1)

    def test_all_or_nothing_when_any_input_is_invalid(self):
        from .models import ExamSchedule
        for bad in (
            self.payload(self.days(-1, 3)),                  # a past date
            self.payload(self.days(3) + ["not-a-date"]),     # garbage
            self.payload([]),                                # nothing chosen
            self.payload(self.days(3), end_time="07:00"),    # end before start
        ):
            r = self.admin_api.post(ADMIN + "exam-schedules/", bad, format="json")
            self.assertEqual(r.status_code, 400, bad)
        self.assertEqual(ExamSchedule.objects.count(), 0)

    def test_limit_and_permissions(self):
        many = [(__import__("datetime").date.today() + __import__("datetime").timedelta(days=n)).isoformat()
                for n in range(1, 70)]
        self.assertEqual(
            self.admin_api.post(ADMIN + "exam-schedules/", self.payload(many), format="json").status_code, 400)
        self.assertEqual(
            self.applicant_api.post(ADMIN + "exam-schedules/", self.payload(self.days(3)), format="json").status_code, 403)

    def test_single_date_creation_still_works(self):
        body = self.payload(self.days(3))
        body.pop("exam_dates")
        body["exam_date"] = self.days(3)[0]
        r = self.admin_api.post(ADMIN + "exam-schedules/", body, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["exam_date"], body["exam_date"])
