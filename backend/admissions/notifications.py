"""
In-app notifications.

Who is told what:
  Applicant  - every status change made by staff, the confirmation of their own
               submission, and each document the office accepts or rejects.
  Staff      - a new application, a resubmission after "documents required",
               and an application withdrawn after it was submitted.

Creating a notification must never break the workflow that triggers it, so
failures are logged and swallowed.
"""

import logging

from django.contrib.auth import get_user_model
from django.db.models import Q

from . import constants as c
from .models import Notification

logger = logging.getLogger(__name__)
User = get_user_model()

NOTE_LIMIT = 300


def staff_users():
    return User.objects.filter(is_active=True).filter(
        Q(is_staff=True) | Q(is_superuser=True)
    )


def _short(text, limit=NOTE_LIMIT):
    text = (text or "").strip()
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def notify(user, kind, title, body="", link="", application=None):
    return Notification.objects.create(
        recipient=user,
        kind=kind,
        title=title[:150],
        body=_short(body, 500),
        link=link,
        application=application,
    )


def notify_staff(kind, title, body="", link="", application=None):
    Notification.objects.bulk_create([
        Notification(
            recipient=user,
            kind=kind,
            title=title[:150],
            body=_short(body, 500),
            link=link,
            application=application,
        )
        for user in staff_users()
    ])


# ----------------------------------------------------------------- applicant

APPLICANT_STATUS_TITLES = {
    c.SUBMITTED: "Application submitted",
    c.UNDER_REVIEW: "Your application is under review",
    c.DOCUMENTS_REQUIRED: "Action needed: documents",
    c.APPROVED: "Your application was approved",
    c.WAITLISTED: "You are on the waiting list",
    c.REJECTED: "Update on your application",
    c.ENROLLED: "You are enrolled",
}


def _applicant_link(application):
    return f"/admission/applications/{application.pk}"


def _admin_link(application):
    return f"/dashboard/admissions/{application.pk}"


def on_status_change(application, old_status, new_status, actor=None, note=""):
    """Called by services.change_status after a successful transition."""
    try:
        applicant_user = (
            application.applicant.user if application.applicant_id else None
        )
        by_applicant = (
            applicant_user is not None
            and actor is not None
            and actor.pk == applicant_user.pk
        )
        reference = application.reference_no or "your application"

        # Tell the applicant (they do not need a message about their own
        # withdrawal, but do get one confirming their submission).
        title = APPLICANT_STATUS_TITLES.get(new_status)
        if applicant_user and title and not (by_applicant and new_status != c.SUBMITTED):
            body = (
                f"Reference {reference}."
                if new_status == c.SUBMITTED and not note
                else note
            )
            notify(
                applicant_user, Notification.Kind.STATUS, title, body,
                _applicant_link(application), application,
            )

        # Tell the admissions staff.
        who = application.full_name or (
            applicant_user.get_username() if applicant_user else "Walk-in applicant"
        )
        detail = f"{who} · {application.get_education_level_display()}"

        if new_status == c.SUBMITTED:
            resubmitted = old_status == c.DOCUMENTS_REQUIRED
            notify_staff(
                Notification.Kind.RESUBMITTED if resubmitted
                else Notification.Kind.NEW_APPLICATION,
                "Application resubmitted" if resubmitted else "New application",
                f"{detail} · {reference}",
                _admin_link(application), application,
            )
        elif new_status == c.WITHDRAWN and old_status != c.DRAFT:
            notify_staff(
                Notification.Kind.WITHDRAWN,
                "Application withdrawn",
                f"{detail} · {reference}",
                _admin_link(application), application,
            )
    except Exception:  # never let a notification break a status change
        logger.exception("Could not create notifications for application %s", application.pk)


def on_document_reviewed(document):
    try:
        if document.status == "PENDING":
            return

        accepted = document.status == "ACCEPTED"
        label = document.get_doc_type_display()
        application = document.application

        # Walk-in applications have no applicant account. The staff workflow
        # still succeeds; there is simply no portal inbox to notify.
        if not application.applicant_id:
            return

        notify(
            application.applicant.user,
            Notification.Kind.DOCUMENT,
            f"{label} {'accepted' if accepted else 'rejected'}",
            "" if accepted else document.remarks,
            _applicant_link(application),
            application,
        )
    except Exception:
        logger.exception("Could not create a document notification for %s", document.pk)
