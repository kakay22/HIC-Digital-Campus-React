from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from evaluation.models import EducationLevel

from . import constants as c
from . import services
from .models import (
    AdmissionPeriod,
    Application,
    ApplicationDocument,
    ApplicationStatusHistory,
    ApplicantProfile,
    Notification,
    Program,
    AdmissionRequirement,
    ExamSchedule,
    ApplicationRequirementCheck,
)

User = get_user_model()


# ================================================================ accounts

class ApplicantRegisterSerializer(serializers.Serializer):
    email = serializers.EmailField()
    first_name = serializers.CharField(max_length=100)
    last_name = serializers.CharField(max_length=100)
    mobile = serializers.CharField(max_length=30)
    password = serializers.CharField(write_only=True)
    confirm_password = serializers.CharField(write_only=True)
    consent = serializers.BooleanField()

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(username__iexact=value).exists() or \
                User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError(
                "An account with this email already exists."
            )
        return value

    def validate_consent(self, value):
        if not value:
            raise serializers.ValidationError(
                "You must agree to the data privacy notice to continue."
            )
        return value

    def validate(self, attrs):
        if attrs["password"] != attrs["confirm_password"]:
            raise serializers.ValidationError(
                {"confirm_password": "The passwords do not match."}
            )
        try:
            validate_password(attrs["password"])
        except DjangoValidationError as exc:
            raise serializers.ValidationError(
                {"password": list(exc.messages)}
            )
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        user = User.objects.create_user(
            username=validated_data["email"],
            email=validated_data["email"],
            password=validated_data["password"],
            first_name=validated_data["first_name"].strip(),
            last_name=validated_data["last_name"].strip(),
            is_staff=False,
            is_superuser=False,
        )
        ApplicantProfile.objects.create(
            user=user,
            mobile=validated_data["mobile"].strip(),
            consent_accepted_at=timezone.now(),
        )
        return user


def applicant_payload(user):
    profile = user.applicant_profile
    return {
        "id": user.pk,
        "email": user.email,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "mobile": profile.mobile,
        "email_verified": profile.email_verified,
    }


class ApplicantTokenObtainPairSerializer(TokenObtainPairSerializer):
    """Sign-in for applicants only. Staff accounts are refused here."""

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["role"] = "applicant"
        return token

    def validate(self, attrs):
        attrs[self.username_field] = attrs[self.username_field].strip().lower()
        data = super().validate(attrs)

        user = self.user
        profile = getattr(user, "applicant_profile", None)

        if user.is_staff or user.is_superuser or profile is None:
            raise serializers.ValidationError(
                "No active applicant account was found with these credentials."
            )

        if not profile.email_verified:
            raise serializers.ValidationError(
                "Please verify your email address first. "
                "Check your inbox for the verification link."
            )

        data["user"] = applicant_payload(user)
        return data


class ResetPasswordSerializer(serializers.Serializer):
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True)
    confirm_password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        if attrs["new_password"] != attrs["confirm_password"]:
            raise serializers.ValidationError(
                {"confirm_password": "The passwords do not match."}
            )
        return attrs


# ================================================================ lookups

class ProgramSerializer(serializers.ModelSerializer):
    class Meta:
        model = Program
        fields = ["id", "education_level", "name", "code", "is_active"]


class AdmissionPeriodSerializer(serializers.ModelSerializer):
    is_accepting = serializers.BooleanField(read_only=True)
    label = serializers.CharField(source="__str__", read_only=True)

    class Meta:
        model = AdmissionPeriod
        fields = [
            "id", "education_level", "school_year", "intake",
            "start_date", "end_date", "is_open", "is_accepting", "label",
        ]
        read_only_fields = ["is_open"]

    def validate(self, attrs):
        start = attrs.get("start_date", getattr(self.instance, "start_date", None))
        end = attrs.get("end_date", getattr(self.instance, "end_date", None))
        if start and end and end < start:
            raise serializers.ValidationError(
                {"end_date": "End date cannot be before the start date."}
            )
        return attrs


# ============================================================== documents

class ApplicationDocumentSerializer(serializers.ModelSerializer):
    doc_type_label = serializers.CharField(
        source="get_doc_type_display", read_only=True,
    )

    class Meta:
        model = ApplicationDocument
        fields = [
            "id", "doc_type", "doc_type_label", "original_name",
            "content_type", "size", "status", "remarks", "uploaded_at",
        ]


class StatusHistorySerializer(serializers.ModelSerializer):
    changed_by_name = serializers.SerializerMethodField()

    class Meta:
        model = ApplicationStatusHistory
        fields = ["id", "from_status", "to_status", "note",
                  "changed_by_name", "created_at"]

    def get_changed_by_name(self, obj):
        user = obj.changed_by
        is_admin_view = bool(self.context.get("admin"))

        if user is None:
            return "System"

        # A change made by the applicant themselves.
        if not (user.is_staff or user.is_superuser):
            return "Applicant" if is_admin_view else "You"

        # A change made by staff. Applicants see the office, never an
        # individual staff account.
        if is_admin_view:
            return user.get_full_name() or user.get_username()
        return "Guidance office"


# ============================================================ applications

EDITABLE_FIELDS = [
    "first_name", "middle_name", "last_name", "suffix", "birth_date", "sex",
    "nationality", "address", "mobile", "email",
    "guardian_name", "guardian_relationship", "guardian_mobile",
    "previous_school", "previous_school_address", "last_level_completed",
    "lrn", "applicant_type", "year_level_applying",
    "first_choice", "second_choice",
]


class ApplicationWriteSerializer(serializers.ModelSerializer):
    """Applicant-editable fields. Status and decisions can never be set here."""

    period = serializers.PrimaryKeyRelatedField(
        queryset=AdmissionPeriod.objects.all(), required=False,
    )

    class Meta:
        model = Application
        fields = ["period"] + EDITABLE_FIELDS
        extra_kwargs = {f: {"required": False} for f in EDITABLE_FIELDS}

    def validate_lrn(self, value):
        value = value.strip()
        if value and not (value.isdigit() and len(value) == 12):
            raise serializers.ValidationError("LRN must be exactly 12 digits.")
        return value

    def validate_birth_date(self, value):
        if value and value >= timezone.localdate():
            raise serializers.ValidationError("Birth date must be in the past.")
        return value

    def _level(self):
        if self.instance is not None:
            return self.instance.education_level
        period = self.initial_data.get("period")
        obj = AdmissionPeriod.objects.filter(pk=period).first()
        return obj.education_level if obj else None

    def validate(self, attrs):
        level = self._level()

        for field in ("first_choice", "second_choice"):
            program = attrs.get(field)
            if program is None:
                continue
            if program.education_level != level or not program.is_active:
                raise serializers.ValidationError(
                    {field: "This program is not available."}
                )

        year = attrs.get("year_level_applying")
        if year and level and year not in c.year_levels(level):
            raise serializers.ValidationError(
                {"year_level_applying": "Choose a valid level."}
            )

        first = attrs.get("first_choice", getattr(self.instance, "first_choice", None))
        second = attrs.get("second_choice", getattr(self.instance, "second_choice", None))
        if first and second and first == second:
            raise serializers.ValidationError(
                {"second_choice": "Choose a different second program."}
            )

        return attrs


class WalkInApplicationCreateSerializer(ApplicationWriteSerializer):
    """Staff-created application for a visitor who may not have an account."""

    period = serializers.PrimaryKeyRelatedField(
        queryset=AdmissionPeriod.objects.all(), required=True,
    )

    class Meta(ApplicationWriteSerializer.Meta):
        fields = ["period"] + EDITABLE_FIELDS

    def validate(self, attrs):
        attrs = super().validate(attrs)
        period = attrs.get("period")
        if period is None:
            raise serializers.ValidationError({"period": "Choose an admission period."})
        if not period.is_accepting:
            raise serializers.ValidationError({"period": "This admission period is not accepting applications."})

        required = {
            "first_name": "First name",
            "last_name": "Last name",
            "birth_date": "Birth date",
            "sex": "Sex",
            "address": "Home address",
            "mobile": "Mobile number",
            "previous_school": "Previous school",
            "last_level_completed": "Last level completed",
            "year_level_applying": "Year or grade level applying for",
        }
        errors = {
            field: f"{label} is required."
            for field, label in required.items()
            if not attrs.get(field)
        }
        if period.education_level == EducationLevel.BASIC:
            for field, label in {
                "guardian_name": "Parent or guardian name",
                "guardian_mobile": "Parent or guardian mobile",
            }.items():
                if not attrs.get(field):
                    errors[field] = f"{label} is required."
        if period.education_level == EducationLevel.COLLEGE and not attrs.get("first_choice"):
            errors["first_choice"] = "Choose the applicant's first-choice program."
        if errors:
            raise serializers.ValidationError(errors)
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        period = validated_data.pop("period")
        request = self.context.get("request")
        application = Application.objects.create(
            applicant=None,
            period=period,
            education_level=period.education_level,
            source=Application.Source.WALK_IN,
            status=c.DRAFT,
            **validated_data,
        )
        services.assign_reference(application)
        ApplicationStatusHistory.objects.create(
            application=application,
            from_status="",
            to_status=c.DRAFT,
            changed_by=request.user if request else None,
            note="Walk-in application created at the Guidance office.",
        )
        return application


class WalkInApplicationUpdateSerializer(ApplicationWriteSerializer):
    """Staff edits an existing walk-in application without creating an account."""

    # Staff may edit applicant information, but cannot change the admission
    # period through this endpoint.
    period = serializers.PrimaryKeyRelatedField(read_only=True)

    class Meta(ApplicationWriteSerializer.Meta):
        fields = ["period"] + EDITABLE_FIELDS
        extra_kwargs = {
            field: {"required": False}
            for field in EDITABLE_FIELDS
        }


class ApplicationSerializer(serializers.ModelSerializer):
    """Full read view used by the applicant who owns the application."""

    status_label = serializers.CharField(source="get_status_display", read_only=True)
    source_label = serializers.CharField(source="get_source_display", read_only=True)
    education_level_label = serializers.CharField(
        source="get_education_level_display", read_only=True,
    )
    period_label = serializers.CharField(source="period.__str__", read_only=True)
    full_name = serializers.CharField(read_only=True)
    first_choice_name = serializers.CharField(
        source="first_choice.name", read_only=True, default=None,
    )
    second_choice_name = serializers.CharField(
        source="second_choice.name", read_only=True, default=None,
    )
    can_edit = serializers.BooleanField(source="is_applicant_editable", read_only=True)
    documents = ApplicationDocumentSerializer(many=True, read_only=True)
    history = serializers.SerializerMethodField()
    required_documents = serializers.SerializerMethodField()
    missing_documents = serializers.SerializerMethodField()
    submit_errors = serializers.SerializerMethodField()
    exam_booking = serializers.SerializerMethodField()

    class Meta:
        model = Application
        fields = [
            "id", "reference_no", "source", "source_label", "full_name", "period", "period_label",
            "education_level", "education_level_label",
            "status", "status_label", "can_edit",
            *EDITABLE_FIELDS,
            "first_choice_name", "second_choice_name",
            "decision_reason", "submitted_at", "reviewed_at", "enrolled_at",
            "created_at", "updated_at",
            "documents", "history", "required_documents",
            "missing_documents", "submit_errors", "exam_booking",
        ]
        read_only_fields = fields

    def get_history(self, obj):
        return StatusHistorySerializer(obj.history.all(), many=True).data

    def get_required_documents(self, obj):
        labels = dict(c.DOCUMENT_TYPES)
        configured = AdmissionRequirement.objects.filter(
            education_level=obj.education_level, applicant_type=obj.applicant_type,
            is_active=True,
        )
        return [{"doc_type": r.doc_type, "label": r.label or labels[r.doc_type],
                 "description": r.description, "required": r.is_required,
                 "allow_multiple": r.allow_multiple} for r in configured]

    def get_missing_documents(self, obj):
        return services.missing_documents(obj)

    def get_submit_errors(self, obj):
        if not obj.is_applicant_editable:
            return {}
        return services.readiness_errors(obj)

    def get_exam_booking(self, obj):
        if not obj.exam_schedule_id:
            return None
        schedule = obj.exam_schedule
        return {"id": schedule.id, "title": schedule.title, "exam_date": schedule.exam_date,
                "start_time": schedule.start_time, "end_time": schedule.end_time,
                "venue": schedule.venue, "status": "BOOKED"}


class ApplicationListSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    source_label = serializers.CharField(source="get_source_display", read_only=True)
    period_label = serializers.CharField(source="period.__str__", read_only=True)
    education_level_label = serializers.CharField(
        source="get_education_level_display", read_only=True,
    )
    full_name = serializers.CharField(read_only=True)

    class Meta:
        model = Application
        fields = [
            "id", "reference_no", "source", "source_label", "full_name", "education_level",
            "education_level_label", "period_label", "status",
            "status_label", "submitted_at", "updated_at",
        ]


# ================================================================== admin

class ApplicationRequirementCheckSerializer(serializers.ModelSerializer):
    doc_type_label = serializers.CharField(
        source="get_doc_type_display",
        read_only=True,
    )
    checked_by_name = serializers.SerializerMethodField()

    class Meta:
        model = ApplicationRequirementCheck
        fields = [
            "id",
            "doc_type",
            "doc_type_label",
            "status",
            "remarks",
            "checked_at",
            "checked_by_name",
        ]
        read_only_fields = fields

    def get_checked_by_name(self, obj):
        if not obj.checked_by_id:
            return None
        return (
            obj.checked_by.get_full_name()
            or obj.checked_by.get_username()
        )

class AdminApplicationListSerializer(ApplicationListSerializer):
    first_choice_name = serializers.CharField(
        source="first_choice.name", read_only=True, default=None,
    )
    year_level_applying = serializers.CharField(read_only=True)
    documents_pending = serializers.SerializerMethodField()
    documents_total = serializers.SerializerMethodField()

    class Meta(ApplicationListSerializer.Meta):
        fields = ApplicationListSerializer.Meta.fields + [
            "applicant_type", "year_level_applying", "first_choice_name",
            "email", "mobile", "documents_pending", "documents_total",
        ]

    def get_documents_total(self, obj):
        return len(obj.documents.all())

    def get_documents_pending(self, obj):
        return sum(1 for d in obj.documents.all() if d.status == "PENDING")


class AdminApplicationDetailSerializer(ApplicationSerializer):
    student_id = serializers.CharField(
        source="student.student_id",
        read_only=True,
        default=None,
    )
    reviewed_by_name = serializers.SerializerMethodField()
    account_email = serializers.SerializerMethodField()
    email_verified = serializers.SerializerMethodField()
    allowed_next = serializers.SerializerMethodField()
    requirement_checks = ApplicationRequirementCheckSerializer(
        many=True,
        read_only=True,
    )

    class Meta(ApplicationSerializer.Meta):
        fields = ApplicationSerializer.Meta.fields + [
            "student_id",
            "reviewed_by_name",
            "account_email",
            "email_verified",
            "allowed_next",
            "requirement_checks",
        ]
        read_only_fields = fields

    def get_history(self, obj):
        return StatusHistorySerializer(
            obj.history.select_related("changed_by"),
            many=True,
            context={"admin": True},
        ).data

    def get_reviewed_by_name(self, obj):
        if not obj.reviewed_by_id:
            return None
        return (
            obj.reviewed_by.get_full_name()
            or obj.reviewed_by.get_username()
        )

    def get_account_email(self, obj):
        return obj.applicant.user.email if obj.applicant_id else None

    def get_email_verified(self, obj):
        return bool(obj.applicant_id and obj.applicant.email_verified)

    def get_allowed_next(self, obj):
        return sorted(
            c.TRANSITIONS.get(obj.status, set()) & c.ADMIN_SETTABLE
        )

    def get_submit_errors(self, obj):
        if (
            obj.source == Application.Source.WALK_IN
            and obj.status in {c.DRAFT, c.DOCUMENTS_REQUIRED}
        ):
            return services.readiness_errors(obj)
        return {}


class StatusChangeSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=sorted(c.ADMIN_SETTABLE))
    note = serializers.CharField(required=False, allow_blank=True, max_length=2000)


class EnrollSerializer(serializers.Serializer):
    student_id = serializers.CharField(max_length=10)

class RequirementCheckUpdateSerializer(serializers.Serializer):
    """
    Staff verification of a physical hard-copy requirement.
    No uploaded file is required for this checklist.
    """

    doc_type = serializers.ChoiceField(
        choices=[value for value, _label in c.DOCUMENT_TYPES]
    )

    status = serializers.ChoiceField(
        choices=ApplicationRequirementCheck.Status.choices
    )

    remarks = serializers.CharField(
        required=False,
        allow_blank=True,
        max_length=1000,
    )

    def validate(self, attrs):
        if (
            attrs["status"] in {"MISSING", "NEEDS_REPLACEMENT"}
            and not attrs.get("remarks", "").strip()
        ):
            raise serializers.ValidationError({
                "remarks": "Please provide a reason or explanation."
            })

        return attrs

class DocumentReviewSerializer(serializers.Serializer):
    status = serializers.ChoiceField(
        choices=["PENDING", "ACCEPTED", "REJECTED"],
    )
    remarks = serializers.CharField(required=False, allow_blank=True, max_length=1000)

    def validate(self, attrs):
        if attrs["status"] == "REJECTED" and not attrs.get("remarks", "").strip():
            raise serializers.ValidationError(
                {"remarks": "Tell the applicant why the document was rejected."}
            )
        return attrs


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ["id", "kind", "title", "body", "link", "is_read", "created_at"]
        read_only_fields = fields


class AdmissionRequirementSerializer(serializers.ModelSerializer):
    doc_type_label = serializers.CharField(source="get_doc_type_display", read_only=True)
    class Meta:
        model = AdmissionRequirement
        fields = ["id", "education_level", "applicant_type", "doc_type", "doc_type_label",
                  "label", "description", "is_required", "is_active", "allow_multiple", "sort_order"]


class ExamScheduleSerializer(serializers.ModelSerializer):
    booked_count = serializers.IntegerField(read_only=True)
    seats_remaining = serializers.IntegerField(read_only=True)
    is_full = serializers.BooleanField(read_only=True)
    period_label = serializers.CharField(source="period.__str__", read_only=True)
    examinees = serializers.SerializerMethodField()
    class Meta:
        model = ExamSchedule
        fields = ["id", "education_level", "period", "period_label", "title", "exam_date",
                  "start_time", "end_time", "venue", "capacity", "booked_count",
                  "seats_remaining", "is_full", "is_active", "instructions", "examinees"]

    def get_examinees(self, obj):
        request = self.context.get("request")
        if not request or not (request.user.is_staff or request.user.is_superuser):
            return []
        rows = obj.applications.exclude(status=c.WITHDRAWN).select_related("applicant__user").order_by("last_name", "first_name")
        return [{"application_id": a.id, "reference_no": a.reference_no,
                 "full_name": a.full_name, "email": a.email,
                 "mobile": a.mobile} for a in rows]

    def validate(self, attrs):
        period = attrs.get("period", getattr(self.instance, "period", None))
        level = attrs.get("education_level", getattr(self.instance, "education_level", None))
        if period and level and period.education_level != level:
            raise serializers.ValidationError({"period": "The admission period must match the division."})
        start = attrs.get("start_time", getattr(self.instance, "start_time", None))
        end = attrs.get("end_time", getattr(self.instance, "end_time", None))
        if start and end and end <= start:
            raise serializers.ValidationError({"end_time": "End time must be after the start time."})
        capacity = attrs.get("capacity", getattr(self.instance, "capacity", 0))
        if self.instance and capacity < self.instance.booked_count:
            raise serializers.ValidationError({"capacity": "Capacity cannot be lower than existing bookings."})
        return attrs
