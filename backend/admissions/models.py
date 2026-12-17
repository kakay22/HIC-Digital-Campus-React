import os
import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone

from evaluation.models import EducationLevel, Student

from . import constants as c
from .storage import get_private_storage


class AdmissionPeriod(models.Model):
    """An intake window during which applications are accepted."""

    education_level = models.CharField(
        max_length=20,
        choices=EducationLevel.choices,
        default=EducationLevel.COLLEGE,
        db_index=True,
    )
    school_year = models.CharField(
        max_length=20,
        help_text="Example: 2027-2028",
    )
    intake = models.CharField(
        max_length=30,
        blank=True,
        help_text="Example: 1st Semester. Leave blank for Basic Education.",
    )
    start_date = models.DateField()
    end_date = models.DateField()
    is_open = models.BooleanField(
        default=False,
        help_text="Only one admission period can be open per division.",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-school_year", "education_level", "intake"]
        constraints = [
            models.UniqueConstraint(
                fields=["education_level", "school_year", "intake"],
                name="unique_admission_period",
            ),
            models.UniqueConstraint(
                fields=["education_level"],
                condition=Q(is_open=True),
                name="one_open_admission_period_per_division",
            ),
        ]

    @property
    def is_accepting(self):
        today = timezone.localdate()
        return self.is_open and self.start_date <= today <= self.end_date

    def __str__(self):
        label = f"{self.get_education_level_display()} {self.school_year}"
        return f"{label} {self.intake}".strip()


class Program(models.Model):
    """A college degree program (or a senior-high strand) applicants choose."""

    education_level = models.CharField(
        max_length=20,
        choices=EducationLevel.choices,
        default=EducationLevel.COLLEGE,
        db_index=True,
    )
    name = models.CharField(max_length=150)
    code = models.CharField(max_length=20, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["education_level", "name"]
        constraints = [
            models.UniqueConstraint(
                fields=["education_level", "name"],
                name="unique_program_name_per_division",
            ),
        ]

    def __str__(self):
        return f"{self.code} - {self.name}" if self.code else self.name


class ApplicantProfile(models.Model):
    """
    Marks a Django user as an admission applicant.

    Applicants are ordinary (non-staff) users, so they can never pass the
    administrator permission checks used elsewhere in the project.
    """

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="applicant_profile",
    )
    mobile = models.CharField(max_length=30, blank=True)
    email_verified = models.BooleanField(default=False)
    consent_accepted_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.user.get_username()


class Application(models.Model):
    class Source(models.TextChoices):
        ONLINE = "ONLINE", "Online"
        WALK_IN = "WALK_IN", "Walk-in"

    class Status(models.TextChoices):
        DRAFT = c.DRAFT, "Draft"
        SUBMITTED = c.SUBMITTED, "Submitted"
        UNDER_REVIEW = c.UNDER_REVIEW, "Under review"
        DOCUMENTS_REQUIRED = c.DOCUMENTS_REQUIRED, "Documents required"
        APPROVED = c.APPROVED, "Approved"
        WAITLISTED = c.WAITLISTED, "Waitlisted"
        REJECTED = c.REJECTED, "Not accepted"
        ENROLLED = c.ENROLLED, "Enrolled"
        WITHDRAWN = c.WITHDRAWN, "Withdrawn"

    class Sex(models.TextChoices):
        MALE = "MALE", "Male"
        FEMALE = "FEMALE", "Female"

    reference_no = models.CharField(
        max_length=20, unique=True, null=True, blank=True, editable=False,
    )
    source = models.CharField(
        max_length=20,
        choices=Source.choices,
        default=Source.ONLINE,
        db_index=True,
    )
    applicant = models.ForeignKey(
        ApplicantProfile,
        on_delete=models.PROTECT,
        related_name="applications",
        null=True,
        blank=True,
    )
    period = models.ForeignKey(
        AdmissionPeriod,
        on_delete=models.PROTECT,
        related_name="applications",
    )
    education_level = models.CharField(
        max_length=20,
        choices=EducationLevel.choices,
        db_index=True,
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.DRAFT,
        db_index=True,
    )

    # Personal information
    first_name = models.CharField(max_length=100, blank=True)
    middle_name = models.CharField(max_length=100, blank=True)
    last_name = models.CharField(max_length=100, blank=True)
    suffix = models.CharField(max_length=10, blank=True)
    birth_date = models.DateField(null=True, blank=True)
    sex = models.CharField(max_length=10, choices=Sex.choices, blank=True)
    nationality = models.CharField(max_length=50, default="Filipino", blank=True)
    address = models.TextField(blank=True)
    mobile = models.CharField(max_length=30, blank=True)
    email = models.EmailField(blank=True)

    # Parent / guardian
    guardian_name = models.CharField(max_length=150, blank=True)
    guardian_relationship = models.CharField(max_length=50, blank=True)
    guardian_mobile = models.CharField(max_length=30, blank=True)

    # Previous school
    previous_school = models.CharField(max_length=150, blank=True)
    previous_school_address = models.CharField(max_length=255, blank=True)
    last_level_completed = models.CharField(max_length=50, blank=True)
    lrn = models.CharField(
        "Learner Reference Number", max_length=12, blank=True,
    )

    # What they are applying for
    applicant_type = models.CharField(
        max_length=20, choices=c.APPLICANT_TYPES, default=c.NEW,
    )
    year_level_applying = models.CharField(
        max_length=20, blank=True,
        help_text="Year level (College) or grade level (Basic Education).",
    )
    first_choice = models.ForeignKey(
        Program, null=True, blank=True,
        on_delete=models.PROTECT, related_name="+",
    )
    second_choice = models.ForeignKey(
        Program, null=True, blank=True,
        on_delete=models.PROTECT, related_name="+",
    )

    # Entrance examination booking (separate from enrollment).
    exam_schedule = models.ForeignKey(
        "ExamSchedule", null=True, blank=True, on_delete=models.SET_NULL,
        related_name="applications",
    )

    # Decision and enrollment
    decision_reason = models.TextField(blank=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True,
        on_delete=models.SET_NULL, related_name="+",
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    submitted_at = models.DateTimeField(null=True, blank=True)
    enrolled_at = models.DateTimeField(null=True, blank=True)

    # Set only when enrollment is confirmed. Kept on THIS side so the
    # existing Student table does not change.
    student = models.OneToOneField(
        Student, null=True, blank=True,
        on_delete=models.PROTECT, related_name="admission_application",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            # One live application per applicant per period. A withdrawn
            # application does not block applying again.
            models.UniqueConstraint(
                fields=["applicant", "period"],
                condition=Q(applicant__isnull=False) & ~Q(status=c.WITHDRAWN),
                name="unique_active_application_per_period",
            ),
        ]
        indexes = [
            models.Index(
                fields=["education_level", "status"],
                name="app_level_status_idx",
            ),
        ]

    @property
    def full_name(self):
        parts = [self.first_name, self.middle_name, self.last_name, self.suffix]
        return " ".join(part for part in parts if part).strip()

    @property
    def is_applicant_editable(self):
        return self.status in c.APPLICANT_EDITABLE

    def __str__(self):
        return f"{self.reference_no or 'DRAFT'} - {self.full_name}"


def document_upload_path(instance, filename):
    extension = os.path.splitext(filename)[1].lower()
    return f"applications/{instance.application_id}/{uuid.uuid4().hex}{extension}"


class ApplicationDocument(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending review"
        ACCEPTED = "ACCEPTED", "Accepted"
        REJECTED = "REJECTED", "Rejected"

    application = models.ForeignKey(
        Application, on_delete=models.CASCADE, related_name="documents",
    )
    doc_type = models.CharField(max_length=30, choices=c.DOCUMENT_TYPES)
    file = models.FileField(
        upload_to=document_upload_path,
        storage=get_private_storage,
        max_length=255,
    )
    original_name = models.CharField(max_length=255)
    content_type = models.CharField(max_length=100)
    size = models.PositiveIntegerField()
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.PENDING,
    )
    remarks = models.TextField(blank=True)
    uploaded_at = models.DateTimeField(auto_now_add=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["doc_type", "uploaded_at"]

    def __str__(self):
        return f"{self.application_id} - {self.get_doc_type_display()}"


class ApplicationStatusHistory(models.Model):
    """Append-only audit trail of every status change."""

    application = models.ForeignKey(
        Application, on_delete=models.CASCADE, related_name="history",
    )
    from_status = models.CharField(max_length=20, blank=True)
    to_status = models.CharField(max_length=20)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True,
        on_delete=models.SET_NULL, related_name="+",
    )
    note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]

    def __str__(self):
        return f"{self.application_id}: {self.from_status} -> {self.to_status}"


class Notification(models.Model):
    """
    An in-app notification for one person (an applicant or a staff member).

    Email is sent separately; this is what the bell in the app shows. `link`
    is a front-end path (for example /admission/applications/5).
    """

    class Kind(models.TextChoices):
        STATUS = "STATUS", "Application status"
        DOCUMENT = "DOCUMENT", "Document review"
        NEW_APPLICATION = "NEW_APPLICATION", "New application"
        RESUBMITTED = "RESUBMITTED", "Application resubmitted"
        WITHDRAWN = "WITHDRAWN", "Application withdrawn"
        EXAM_SCHEDULE = "EXAM_SCHEDULE", "Examination schedule updated"

    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="admission_notifications",
    )
    kind = models.CharField(max_length=30, choices=Kind.choices)
    title = models.CharField(max_length=150)
    body = models.CharField(max_length=500, blank=True)
    link = models.CharField(max_length=200, blank=True)
    application = models.ForeignKey(
        Application,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="notifications",
    )
    is_read = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(
                fields=["recipient", "is_read"],
                name="notif_recipient_read_idx",
            ),
        ]

    def __str__(self):
        return f"{self.recipient_id}: {self.title}"


class AdmissionRequirement(models.Model):
    education_level = models.CharField(max_length=20, choices=EducationLevel.choices, db_index=True)
    applicant_type = models.CharField(max_length=20, choices=c.APPLICANT_TYPES, db_index=True)
    doc_type = models.CharField(max_length=30, choices=c.DOCUMENT_TYPES)
    label = models.CharField(max_length=150, blank=True)
    description = models.CharField(max_length=300, blank=True)
    is_required = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)
    allow_multiple = models.BooleanField(default=False)
    sort_order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["education_level", "applicant_type", "sort_order", "id"]
        constraints = [models.UniqueConstraint(fields=["education_level", "applicant_type", "doc_type"], name="unique_admission_requirement")]

    def __str__(self):
        return self.label or dict(c.DOCUMENT_TYPES).get(self.doc_type, self.doc_type)


class ApplicationRequirementCheck(models.Model):
    """Staff verification of a physical hard-copy requirement for walk-ins."""

    class Status(models.TextChoices):
        RECEIVED = "RECEIVED", "Received"
        MISSING = "MISSING", "Missing"
        NEEDS_REPLACEMENT = "NEEDS_REPLACEMENT", "Needs replacement"

    application = models.ForeignKey(
        Application, on_delete=models.CASCADE, related_name="requirement_checks",
    )
    doc_type = models.CharField(max_length=30, choices=c.DOCUMENT_TYPES)
    status = models.CharField(max_length=24, choices=Status.choices)
    remarks = models.TextField(blank=True)
    checked_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True,
        on_delete=models.SET_NULL, related_name="admission_requirement_checks",
    )
    checked_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["doc_type"]
        constraints = [models.UniqueConstraint(
            fields=["application", "doc_type"], name="unique_application_requirement_check",
        )]

    def __str__(self):
        return f"{self.application_id} - {self.doc_type}: {self.status}"


class ExamSchedule(models.Model):
    education_level = models.CharField(max_length=20, choices=EducationLevel.choices, db_index=True)
    period = models.ForeignKey(AdmissionPeriod, on_delete=models.CASCADE, related_name="exam_schedules")
    title = models.CharField(max_length=120, default="Entrance Examination")
    exam_date = models.DateField(db_index=True)
    start_time = models.TimeField()
    end_time = models.TimeField()
    venue = models.CharField(max_length=180)
    capacity = models.PositiveIntegerField()
    is_active = models.BooleanField(default=True)
    instructions = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["exam_date", "start_time"]
        constraints = [models.CheckConstraint(condition=models.Q(end_time__gt=models.F("start_time")), name="exam_end_after_start")]

    @property
    def booked_count(self):
        return self.applications.exclude(status=c.WITHDRAWN).count()

    @property
    def seats_remaining(self):
        return max(0, self.capacity - self.booked_count)

    @property
    def is_full(self):
        return self.seats_remaining <= 0

    def __str__(self):
        return f"{self.title} - {self.exam_date} {self.start_time}"


class Message(models.Model):
    """
    One chat message in the thread attached to an application.

    The thread is a shared inbox on the staff side: any administrator can
    answer, and one administrator reading a message marks it read for all.
    `read_at` therefore means "the other side has seen it":
      - sender_role APPLICANT: read_at is set when staff open the thread.
      - sender_role STAFF:     read_at is set when the applicant opens it.
    """

    class Role(models.TextChoices):
        APPLICANT = "APPLICANT", "Applicant"
        STAFF = "STAFF", "Admissions office"

    application = models.ForeignKey(
        Application, on_delete=models.CASCADE, related_name="messages",
    )
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True,
        on_delete=models.SET_NULL, related_name="+",
    )
    sender_role = models.CharField(max_length=10, choices=Role.choices)
    body = models.TextField(max_length=2000)
    # Generated by the sender's browser so a retried request can never
    # create the same message twice.
    client_id = models.CharField(max_length=40, blank=True)
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["id"]
        indexes = [
            models.Index(
                fields=["application", "sender_role", "read_at"],
                name="msg_app_role_read_idx",
            ),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["application", "client_id"],
                condition=~Q(client_id=""),
                name="unique_message_client_id_per_application",
            ),
        ]

    def __str__(self):
        return f"{self.application_id} {self.sender_role}: {self.body[:40]}"
