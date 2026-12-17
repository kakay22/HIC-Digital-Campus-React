"""
Admissions business rules.

Views stay thin; every state change goes through the functions here so the
rules (allowed transitions, required fields, audit trail, enrollment) live
in exactly one place.
"""

import re

from django.conf import settings
from django.core import signing
from django.db import transaction
from django.utils import timezone

from evaluation.models import EducationLevel, Student

from . import constants as c
from . import notifications
from .emailing import render_html, send_email
from .models import (
    AdmissionRequirement,
    ApplicationRequirementCheck,
    Application,
    ApplicationStatusHistory,
    ExamSchedule,
)


class WorkflowError(Exception):
    """A business-rule violation. `detail` is a dict of field -> message."""

    def __init__(self, detail):
        if isinstance(detail, str):
            detail = {"detail": detail}
        self.detail = detail
        super().__init__(str(detail))


# ------------------------------------------------------------------ tokens

VERIFY_SALT = "admissions.verify-email"
RESET_SALT = "admissions.reset-password"


def make_verify_token(user):
    return signing.dumps({"uid": user.pk}, salt=VERIFY_SALT)


def read_verify_token(token, max_age=3 * 24 * 3600):
    token = "".join(str(token).split())   # a wrapped/pasted link may contain spaces
    data = signing.loads(token, salt=VERIFY_SALT, max_age=max_age)
    return data["uid"]


def make_reset_token(user):
    # Includes a slice of the password hash, so the link stops working as
    # soon as the password is changed (single use).
    return signing.dumps(
        {"uid": user.pk, "pw": user.password[-12:]}, salt=RESET_SALT,
    )


def read_reset_token(token, max_age=3600):
    token = "".join(str(token).split())
    return signing.loads(token, salt=RESET_SALT, max_age=max_age)


# ------------------------------------------------------------------ email

def send_verification_email(user):
    """Returns True if the message was handed to the mail server."""
    link = (
        f"{settings.FRONTEND_URL}/admission/verify-email"
        f"?token={make_verify_token(user)}"
    )
    name = user.first_name or "there"

    return send_email(
        user.email,
        "Confirm your email for Holy Infant College admission",
        f"Hello {name},\n\n"
        f"Please confirm your email address to activate your admission "
        f"account:\n\n{link}\n\nThis link is valid for 3 days.\n",
        render_html(
            "Confirm your email address",
            [
                f"Hello {name},",
                "Thanks for starting your application to Holy Infant College. "
                "Confirm your email address to activate your account.",
            ],
            "Confirm email address",
            link,
            note="This link is valid for 3 days.",
        ),
        dev_link=link,
    )


def send_reset_email(user):
    link = (
        f"{settings.FRONTEND_URL}/admission/reset-password"
        f"?token={make_reset_token(user)}"
    )
    name = user.first_name or "there"

    return send_email(
        user.email,
        "Reset your Holy Infant College admission password",
        f"Hello {name},\n\nUse this link to choose a new password:\n\n"
        f"{link}\n\nThe link is valid for 1 hour. If you did not ask for "
        f"this, you can ignore this message.\n",
        render_html(
            "Reset your password",
            [
                f"Hello {name},",
                "We received a request to reset your admission account "
                "password. Choose a new one with the button below.",
            ],
            "Choose a new password",
            link,
            note="This link is valid for 1 hour. If you did not ask for it, "
                 "you can safely ignore this email.",
        ),
        dev_link=link,
    )

def send_exam_schedule_email(application, schedule):
    """Email the applicant when an examination session is assigned."""

    recipient_email = application.email or (
        application.applicant.user.email
        if application.applicant_id else ""
    )

    if not recipient_email:
        return False

    name = application.first_name or "Applicant"
    exam_date = schedule.exam_date.strftime("%B %d, %Y")
    start_time = schedule.start_time.strftime("%I:%M %p")
    end_time = schedule.end_time.strftime("%I:%M %p")

    subject = (
        f"Entrance Examination Schedule - "
        f"{application.reference_no}"
    )

    paragraphs = [
        f"Hello {name},",
        "Your entrance examination has been scheduled. "
        "Please review your examination details below.",
        f"Examination: {schedule.title}",
        f"Date: {exam_date}",
        f"Time: {start_time} - {end_time}",
        f"Venue: {schedule.venue}",
        f"Application Reference: {application.reference_no}",
    ]

    if schedule.instructions:
        paragraphs.append(
            f"Instructions: {schedule.instructions}"
        )

    paragraphs.append(
        "Please arrive at the examination venue before your "
        "scheduled examination time."
    )

    text_body = "\n\n".join(paragraphs)

    return send_email(
        recipient_email,
        subject,
        text_body,
        render_html(
            "Your Entrance Examination Schedule",
            paragraphs,
            "View Admission Information",
            f"{settings.FRONTEND_URL}/admission",
        ),
    )


def send_exam_schedule_update_email(application, schedule):
    """Email an applicant when their booked examination date changes."""

    recipient_email = application.email or (
        application.applicant.user.email
        if application.applicant_id else ""
    )

    if not recipient_email:
        return False

    name = application.first_name or "Applicant"
    exam_date = schedule.exam_date.strftime("%B %d, %Y")
    start_time = schedule.start_time.strftime("%I:%M %p")
    end_time = schedule.end_time.strftime("%I:%M %p")

    subject = f"Updated Entrance Examination Schedule - {application.reference_no}"

    paragraphs = [
        f"Hello {name},",
        "Please be informed that your entrance examination schedule has been updated.",
        "Please review your updated examination details below.",
        f"Examination: {schedule.title}",
        f"New Date: {exam_date}",
        f"Time: {start_time} - {end_time}",
        f"Venue: {schedule.venue}",
        f"Application Reference: {application.reference_no}",
    ]

    if schedule.instructions:
        paragraphs.append(f"Instructions: {schedule.instructions}")

    paragraphs.append(
        "Please take note of the updated date and arrive at the examination "
        "venue before your scheduled examination time."
    )

    text_body = "\n\n".join(paragraphs)

    return send_email(
        recipient_email,
        subject,
        text_body,
        render_html(
            "Your Entrance Examination Schedule Has Been Updated",
            paragraphs,
            "View Your Application",
            f"{settings.FRONTEND_URL}/admission/applications/{application.pk}",
        ),
    )


STATUS_MESSAGES = {
    c.SUBMITTED: "We received your application.",
    c.UNDER_REVIEW: "Your application is now being reviewed.",
    c.DOCUMENTS_REQUIRED:
        "We need additional or corrected documents. Please sign in and "
        "check the notes on your application.",
    c.APPROVED: "Congratulations! Your application has been approved.",
    c.WAITLISTED: "Your application has been placed on the waiting list.",
    c.REJECTED: "We are unable to accept your application at this time.",
    c.ENROLLED: "Your enrollment is confirmed. Welcome to Holy Infant College!",
}


def notify_status(application, note=""):
    message = STATUS_MESSAGES.get(application.status)
    if not message:
        return
    text = (
        f"Application {application.reference_no}\n\n{message}\n"
        + (f"\nNote from the guidance office:\n{note}\n" if note else "")
    )
    link = (
        f"{settings.FRONTEND_URL}/admission/applications/{application.pk}"
        if application.applicant_id
        else f"{settings.FRONTEND_URL}/admission"
    )
    paragraphs = [message]
    if note:
        paragraphs.append(f"Note from the guidance office: {note}")

    recipient_email = application.email or (
        application.applicant.user.email if application.applicant_id else ""
    )
    if not recipient_email:
        return

    send_email(
        recipient_email,
        f"Application {application.reference_no}: "
        f"{application.get_status_display()}",
        text + f"\n{link}\n",
        render_html(
            f"Application {application.reference_no}",
            paragraphs,
            "View my application" if application.applicant_id else "Admission information",
            link,
        ),
    )


# ----------------------------------------------------------- status changes

def assign_reference(application):
    if not application.reference_no:
        year = timezone.localdate().year
        application.reference_no = f"HIC-{year}-{application.pk:06d}"
        application.save(update_fields=["reference_no"])


_assign_reference = assign_reference


@transaction.atomic
def change_status(application, new_status, user=None, note=""):
    """Move an application to `new_status`, enforcing the transition table."""
    old_status = application.status
    note = (note or "").strip()

    if new_status not in c.TRANSITIONS.get(old_status, set()):
        raise WorkflowError(
            f"An application that is '{old_status}' cannot be changed "
            f"to '{new_status}'."
        )

    if new_status in c.NOTE_REQUIRED and not note:
        raise WorkflowError({"note": "A note is required for this decision."})

    application.status = new_status

    if new_status in c.ADMIN_SETTABLE | {c.ENROLLED}:
        application.reviewed_by = user
        application.reviewed_at = timezone.now()

    if new_status in {c.REJECTED, c.WAITLISTED, c.DOCUMENTS_REQUIRED}:
        application.decision_reason = note
    elif new_status in {c.APPROVED, c.UNDER_REVIEW}:
        application.decision_reason = ""

    application.save()

    ApplicationStatusHistory.objects.create(
        application=application,
        from_status=old_status,
        to_status=new_status,
        changed_by=user,
        note=note,
    )

    notify_status(application, note)
    notifications.on_status_change(
        application, old_status, new_status, actor=user, note=note,
    )
    return application


# ------------------------------------------------------------------ submit

REQUIRED_PERSONAL = {
    "first_name": "First name",
    "last_name": "Last name",
    "birth_date": "Birth date",
    "sex": "Sex",
    "address": "Home address",
    "mobile": "Mobile number",
    "email": "Email address",
    "previous_school": "Previous school",
    "last_level_completed": "Last level completed",
    "year_level_applying": "Year or grade level applying for",
}




def missing_documents(application):
    configured = list(
        AdmissionRequirement.objects.filter(
            education_level=application.education_level,
            applicant_type=application.applicant_type,
            is_active=True,
            is_required=True,
        ).values_list("doc_type", flat=True)
    )

    if application.source == Application.Source.WALK_IN:
        received = set(
            application.requirement_checks.filter(
                doc_type__in=configured,
                status=ApplicationRequirementCheck.Status.RECEIVED,
            ).values_list("doc_type", flat=True)
        )
    else:
        # Applicants can submit once required files are uploaded.
        # Staff can review and accept/reject them after submission.
        received = set(
            application.documents.filter(
                status__in=["PENDING", "ACCEPTED"],
                doc_type__in=configured,
            ).values_list("doc_type", flat=True)
        )

    return [
        doc_type
        for doc_type in configured
        if doc_type not in received
    ]




def readiness_errors(application):
    """Everything still blocking submission, as {field: message}."""
    errors = {}

    required_personal = dict(REQUIRED_PERSONAL)
    # A walk-in applicant may not have an email address or portal account.
    if application.source == Application.Source.WALK_IN:
        required_personal.pop("email", None)

    for field, label in required_personal.items():
        if not getattr(application, field):
            errors[field] = f"{label} is required."

    if application.education_level == EducationLevel.BASIC:
        if not application.guardian_name:
            errors["guardian_name"] = "Parent or guardian name is required."
        if not application.guardian_mobile:
            errors["guardian_mobile"] = "Parent or guardian mobile is required."

    if application.education_level == EducationLevel.COLLEGE:
        if not application.first_choice_id:
            errors["first_choice"] = "Choose your first-choice program."

    if (
        application.year_level_applying
        and application.year_level_applying
        not in c.year_levels(application.education_level)
    ):
        errors["year_level_applying"] = "Choose a valid level."

    missing = missing_documents(application)
    if missing:
        labels = dict(c.DOCUMENT_TYPES)
        errors["documents"] = (
            "Missing or needs replacement: " + ", ".join(labels[m] for m in missing) + "."
        )


    return errors


@transaction.atomic
def assign_exam_schedule(application, schedule_id):
    """Reserve an examination seat for an application from the staff desk."""
    application = Application.objects.select_for_update().select_related(
        "period"
    ).get(pk=application.pk)

    if application.status in {c.DRAFT, c.REJECTED, c.WITHDRAWN, c.ENROLLED}:
        raise WorkflowError("This application is not eligible for examination scheduling.")

    if application.source == Application.Source.WALK_IN:
        if application.status not in {c.SUBMITTED, c.UNDER_REVIEW, c.APPROVED}:
            raise WorkflowError("Submit the walk-in application before scheduling its examination.")
        errors = readiness_errors(application)
        if errors:
            raise WorkflowError(errors)
    elif application.status != c.APPROVED:
        raise WorkflowError("Online applicants can be scheduled after approval.")

    try:
        schedule = ExamSchedule.objects.select_for_update().get(
            pk=schedule_id,
            education_level=application.education_level,
            period=application.period,
            is_active=True,
        )
    except ExamSchedule.DoesNotExist:
        raise WorkflowError({"schedule_id": "Choose an active examination session for this admission period."})

    if schedule.exam_date < timezone.localdate():
        raise WorkflowError({"schedule_id": "This examination date has passed."})

    booked = Application.objects.filter(
        exam_schedule=schedule,
    ).exclude(status=c.WITHDRAWN).exclude(pk=application.pk).count()
    if booked >= schedule.capacity:
        raise WorkflowError({"schedule_id": "This examination session is full. Choose another session."})

    previous_schedule_id = application.exam_schedule_id

    application.exam_schedule = schedule
    application.save(update_fields=["exam_schedule", "updated_at"])

    # Send an email only when a new schedule is assigned
    # or the existing schedule is changed.
    if previous_schedule_id != schedule.id:
        send_exam_schedule_email(application, schedule)

    return application



@transaction.atomic
def submit_application(application, user=None):
    first_submission = application.status == c.DRAFT

    if first_submission and not application.period.is_accepting:
        raise WorkflowError(
            "This admission period is not accepting applications."
        )

    errors = readiness_errors(application)
    if errors:
        raise WorkflowError(errors)

    if first_submission:
        application.submitted_at = timezone.now()
        application.save(update_fields=["submitted_at"])
        assign_reference(application)

    # A re-submission after DOCUMENTS_REQUIRED: documents the office
    # rejected go back to pending so they are reviewed again.
    application.documents.filter(status="REJECTED").update(status="PENDING")

    return change_status(application, c.SUBMITTED, user=user)


# -------------------------------------------------------------- enrollment

STUDENT_ID_PATTERN = re.compile(r"^[A-Za-z0-9\-]{1,10}$")


@transaction.atomic
def confirm_enrollment(application, student_id, user=None):
    """
    Turn an APPROVED application into an official Student record.

    This is the only place an applicant becomes a Student. The registrar
    chooses the student ID; it must be unique ignoring case, because the
    evaluation module matches IDs case-insensitively.
    """
    application = Application.objects.select_for_update().get(
        pk=application.pk
    )

    if application.status != c.APPROVED:
        raise WorkflowError(
            "Only an approved application can be enrolled."
        )

    if application.student_id:
        raise WorkflowError("This application is already linked to a student.")

    student_id = (student_id or "").strip()

    if not STUDENT_ID_PATTERN.match(student_id):
        raise WorkflowError({
            "student_id": (
                "Student ID must be 1 to 10 letters, numbers or hyphens."
            )
        })

    if Student.objects.filter(student_id__iexact=student_id).exists():
        raise WorkflowError({
            "student_id": "This Student ID already exists."
        })

    student = Student.objects.create(
        student_id=student_id,
        education_level=application.education_level,
    )

    application.student = student
    application.enrolled_at = timezone.now()
    application.save(update_fields=["student", "enrolled_at"])

    change_status(
        application, c.ENROLLED, user=user,
        note=f"Enrolled with Student ID {student.student_id}.",
    )

    return application
