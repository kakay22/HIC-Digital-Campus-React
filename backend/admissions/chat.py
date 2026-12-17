"""
Messenger between an applicant and the admissions office.

One thread per application. The staff side is a shared inbox: any
administrator can answer. Messages are written through the REST API (so
validation, throttling and permissions live in one place) and then pushed
to everyone who should see them over WebSocket, so both screens update
instantly. If the WebSocket is unavailable the front end falls back to
polling the same REST endpoints, so nothing depends on it.

Privacy rule: applicants never see which staff member wrote a message,
only "Admissions Office".
"""

import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import IntegrityError, transaction
from django.db.models import Count, Max, Q
from django.utils import timezone

from .models import Application, Message

logger = logging.getLogger(__name__)

MAX_LENGTH = 2000
STAFF = Message.Role.STAFF
APPLICANT = Message.Role.APPLICANT

STAFF_GROUP = "chat_staff"
OFFICE_NAME = "Admissions Office"


def applicant_group(user_id):
    return f"chat_applicant_{user_id}"


class ChatError(Exception):
    """A message could not be sent. `.detail` is safe to show to the person."""

    def __init__(self, detail):
        super().__init__(detail)
        self.detail = detail


# --------------------------------------------------------------- naming

def staff_name(user):
    if user is None:
        return OFFICE_NAME
    return (
        user.get_full_name().strip()
        or user.get_username()
        or OFFICE_NAME
    )


def applicant_name(application):
    if application.full_name:
        return application.full_name
    if application.applicant_id:
        user = application.applicant.user
        return user.get_full_name().strip() or user.get_username()
    return "Walk-in applicant"


# --------------------------------------------------------- serializing

def serialize_message(message, application, viewer):
    """
    `viewer` is STAFF or APPLICANT. Staff-facing payloads include the
    sender's user id (so each browser can tell its own messages from a
    colleague's); applicant-facing payloads never do.
    """
    if message.sender_role == STAFF:
        name = staff_name(message.sender) if viewer == STAFF else OFFICE_NAME
    else:
        name = applicant_name(application)

    data = {
        "id": message.pk,
        "application_id": message.application_id,
        "sender_role": message.sender_role,
        "sender_name": name,
        "body": message.body,
        "client_id": message.client_id,
        "created_at": message.created_at.isoformat(),
        "read_at": message.read_at.isoformat() if message.read_at else None,
    }

    if viewer == STAFF:
        data["sender_id"] = message.sender_id

    return data


def _preview(message):
    if message is None:
        return None
    text = " ".join(message.body.split())
    return {
        "id": message.pk,
        "body": text if len(text) <= 120 else text[:119].rstrip() + "…",
        "sender_role": message.sender_role,
        "created_at": message.created_at.isoformat(),
    }


def unread_count(application, viewer):
    """Messages sent by the OTHER side that this side has not read yet."""
    other = APPLICANT if viewer == STAFF else STAFF
    return application.messages.filter(sender_role=other, read_at__isnull=True).count()


def summarize(application, viewer, last=None, unread=None):
    if last is None:
        last = application.messages.order_by("-id").first()
    if unread is None:
        unread = unread_count(application, viewer)

    summary = {
        "application_id": application.pk,
        "reference_no": application.reference_no,
        "status": application.status,
        "status_label": application.get_status_display(),
        "education_level_label": application.get_education_level_display(),
        "period_label": str(application.period),
        "can_message": bool(application.applicant_id),
        "last_message": _preview(last),
        "unread_count": unread,
    }

    if viewer == STAFF:
        summary["applicant_name"] = applicant_name(application)
        summary["source"] = application.source
    else:
        summary["applicant_name"] = OFFICE_NAME

    return summary


def conversations(queryset, viewer):
    """
    Annotate a queryset of applications with their chat state, newest
    activity first. Returns (annotated queryset, helper to attach previews).
    """
    other = APPLICANT if viewer == STAFF else STAFF
    return queryset.annotate(
        last_message_at=Max("messages__created_at"),
        unread=Count(
            "messages",
            filter=Q(messages__sender_role=other, messages__read_at__isnull=True),
        ),
    )


def summaries_for(applications, viewer):
    """Summaries for a list of annotated applications (see conversations())."""
    ids = [a.pk for a in applications]
    last_ids = (
        Message.objects.filter(application_id__in=ids)
        .values("application_id")
        .annotate(last_id=Max("id"))
        .values_list("last_id", flat=True)
    )
    last_by_app = {
        m.application_id: m
        for m in Message.objects.filter(pk__in=list(last_ids)).select_related("sender")
    }
    return [
        summarize(
            a, viewer,
            last=last_by_app.get(a.pk),
            unread=getattr(a, "unread", None),
        )
        for a in applications
    ]


def total_unread(viewer, applicant_profile=None):
    other = APPLICANT if viewer == STAFF else STAFF
    qs = Message.objects.filter(sender_role=other, read_at__isnull=True)
    if viewer == APPLICANT:
        qs = qs.filter(application__applicant=applicant_profile)
    return qs.count()


# ----------------------------------------------------------- broadcasts

def _push(group, event):
    layer = get_channel_layer()
    if layer is None:
        return
    try:
        async_to_sync(layer.group_send)(group, event)
    except Exception:  # realtime is best-effort; the REST write already worked
        logger.exception("Could not push chat event to %s", group)


def _broadcast(application, build):
    """
    `build(viewer)` returns the event body for one audience. Sent only once
    the database transaction has committed, so a client that reacts to the
    push and re-fetches never misses the row.
    """
    def send():
        _push(STAFF_GROUP, {"type": "chat.event", "payload": build(STAFF)})
        if application.applicant_id:
            _push(
                applicant_group(application.applicant.user_id),
                {"type": "chat.event", "payload": build(APPLICANT)},
            )

    transaction.on_commit(send)


# ------------------------------------------------------------- actions

def clean_body(raw):
    body = (raw or "").replace("\r\n", "\n").strip()
    # Collapse runs of blank lines so a message cannot be padded with them.
    while "\n\n\n" in body:
        body = body.replace("\n\n\n", "\n\n")
    if not body:
        raise ChatError("Write a message first.")
    if len(body) > MAX_LENGTH:
        raise ChatError(f"Messages can be up to {MAX_LENGTH} characters.")
    return body


def send_message(application, user, role, body, client_id=""):
    if not application.applicant_id:
        raise ChatError(
            "This is a walk-in application with no portal account, "
            "so it cannot receive messages. Contact the applicant directly."
        )

    body = clean_body(body)
    client_id = (client_id or "")[:40]

    try:
        with transaction.atomic():
            message = Message.objects.create(
                application=application,
                sender=user,
                sender_role=role,
                body=body,
                client_id=client_id,
            )
    except IntegrityError:
        # The same client_id was already stored: the browser retried a
        # request that had in fact succeeded. Return the original.
        existing = Message.objects.filter(
            application=application, client_id=client_id,
        ).first()
        if existing is None:
            raise
        return existing, False

    message.application = application

    def build(viewer):
        return {
            "type": "message",
            "message": serialize_message(message, application, viewer),
            "conversation": summarize(application, viewer, last=message),
        }

    _broadcast(application, build)
    _notify_by_email(application, message)
    return message, True


def mark_read(application, viewer):
    """Mark everything the other side sent as read. Returns how many."""
    other = APPLICANT if viewer == STAFF else STAFF
    now = timezone.now()

    ids = list(
        application.messages
        .filter(sender_role=other, read_at__isnull=True)
        .values_list("pk", flat=True)
    )
    if not ids:
        return 0

    Message.objects.filter(pk__in=ids).update(read_at=now)

    def build(_audience):
        return {
            "type": "read",
            "application_id": application.pk,
            # The reader's role: "STAFF" means the office has read the
            # applicant's messages, so the applicant sees "Seen".
            "reader": viewer,
            "message_ids": ids,
            "read_at": now.isoformat(),
            "conversation_unread": {
                "staff": unread_count(application, STAFF),
                "applicant": unread_count(application, APPLICANT),
            },
        }

    _broadcast(application, build)
    return len(ids)


def relay_typing(application_id, sender_role, is_typing, user):
    """Tell the other side someone is typing. Nothing is stored."""
    application = (
        Application.objects.select_related("applicant__user")
        .filter(pk=application_id)
        .first()
    )
    if application is None or not application.applicant_id:
        return

    event = {
        "type": "chat.event",
        "payload": {
            "type": "typing",
            "application_id": application.pk,
            "role": sender_role,
            # Applicants only ever see "Admissions Office", never a person.
            "name": OFFICE_NAME if sender_role == STAFF else applicant_name(application),
            "is_typing": bool(is_typing),
        },
    }

    if sender_role == APPLICANT:
        _push(STAFF_GROUP, event)
    else:
        _push(applicant_group(application.applicant.user_id), event)


# ---------------------------------------------------------------- email

EMAIL_COOLDOWN_NOTE = (
    "You will not get another email until you read this message."
)


def _notify_by_email(application, message):
    """
    Email the applicant when the office writes, but only when their last
    message from the office is still unread. That keeps a busy conversation
    from filling their inbox.
    """
    if message.sender_role != STAFF or not application.applicant_id:
        return

    from django.conf import settings

    from . import emailing

    try:
        earlier_unread = (
            application.messages
            .filter(sender_role=STAFF, read_at__isnull=True)
            .exclude(pk=message.pk)
            .exists()
        )
        if earlier_unread:
            return

        user = application.applicant.user
        to = user.email or application.email
        if not to or not emailing.is_configured():
            return

        link = f"{settings.FRONTEND_URL}/admission/messages/{application.pk}"
        reference = application.reference_no or "your application"
        name = user.first_name or "there"

        preview = " ".join(message.body.split())
        if len(preview) > 160:
            preview = preview[:159].rstrip() + "…"

        subject = "New message from the Holy Infant College Admissions Office"
        text = (
            f"Hello {name},\n\n"
            f"The Admissions Office sent you a message about {reference}:\n\n"
            f"\"{preview}\"\n\n"
            f"Read and reply here: {link}\n\n{EMAIL_COOLDOWN_NOTE}\n"
        )
        html = emailing.render_html(
            "You have a new message",
            [
                f"Hello {name},",
                f"The Admissions Office sent you a message about {reference}.",
                f"\u201c{preview}\u201d",
            ],
            "Open messages",
            link,
            EMAIL_COOLDOWN_NOTE,
        )

        # Run after the commit so a slow mail server never holds a database
        # transaction open.
        transaction.on_commit(
            lambda: emailing.send_email(to, subject, text, html, dev_link=link)
        )
    except Exception:
        logger.exception("Could not queue message email for application %s", application.pk)
