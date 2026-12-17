from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core import signing
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from django.db.models import Count, Prefetch, Q
from django.http import FileResponse, Http404
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, permissions, serializers, status
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from evaluation.models import EducationLevel

from . import constants as c
from . import emailing, notifications, services
from .models import (
    AdmissionPeriod,
    Application,
    ApplicationDocument,
    ApplicationRequirementCheck,
    ApplicationStatusHistory,
    ApplicantProfile,
    Notification,
    Program,
    AdmissionRequirement,
    ExamSchedule,
)
from .permissions import IsApplicant, IsStaffAccount
from .serializers import (
    AdminApplicationDetailSerializer,
    AdminApplicationListSerializer,
    AdmissionPeriodSerializer,
    ApplicantRegisterSerializer,
    ApplicantTokenObtainPairSerializer,
    ApplicationDocumentSerializer,
    ApplicationListSerializer,
    ApplicationSerializer,
    ApplicationWriteSerializer,
    DocumentReviewSerializer,
    EnrollSerializer,
    NotificationSerializer,
    ProgramSerializer,
    AdmissionRequirementSerializer,
    ExamScheduleSerializer,
    ResetPasswordSerializer,
    StatusChangeSerializer,
    WalkInApplicationCreateSerializer,
    RequirementCheckUpdateSerializer,
    WalkInApplicationUpdateSerializer,
    applicant_payload,
)
from .validators import ALLOWED_UPLOADS, validate_upload

User = get_user_model()

GENERIC_SENT = {
    "detail": "If an account exists for that email, a message has been sent."
}


def workflow_error_response(exc):
    return Response(exc.detail, status=status.HTTP_400_BAD_REQUEST)


# =================================================================
# PUBLIC
# =================================================================

class AdmissionSetupView(APIView):
    """Open admission periods, programs and document rules for the form."""

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        level = request.query_params.get("division", "").upper()
        periods = AdmissionPeriod.objects.filter(is_open=True)
        programs = Program.objects.filter(is_active=True)

        if level in (EducationLevel.COLLEGE, EducationLevel.BASIC):
            periods = periods.filter(education_level=level)
            programs = programs.filter(education_level=level)

        periods = [p for p in periods if p.is_accepting]

        return Response({
            "periods": AdmissionPeriodSerializer(periods, many=True).data,
            "programs": ProgramSerializer(programs, many=True).data,
            "year_levels": {
                EducationLevel.COLLEGE: c.COLLEGE_YEAR_LEVELS,
                EducationLevel.BASIC: c.BASIC_YEAR_LEVELS,
            },
            "applicant_types": [
                {"value": v, "label": l} for v, l in c.APPLICANT_TYPES
            ],
            "document_types": [
                {"value": v, "label": l} for v, l in c.DOCUMENT_TYPES
            ],
            "upload": {
                "max_mb": settings.ADMISSIONS_MAX_UPLOAD_MB,
                "extensions": sorted(ALLOWED_UPLOADS),
            },
        })


class AvailableExamSchedulesView(APIView):
    permission_classes = [IsApplicant]

    def get(self, request, pk):
        application = get_object_or_404(own_applications(request), pk=pk)
        if application.status != c.APPROVED:
            return Response({"detail": "Exam schedules are available after your application is approved."}, status=400)
        qs = ExamSchedule.objects.filter(
            education_level=application.education_level,
            period=application.period, is_active=True, exam_date__gte=timezone.localdate(),
        ).select_related("period")
        return Response(ExamScheduleSerializer(qs, many=True).data)


class BookExamScheduleView(APIView):
    permission_classes = [IsApplicant]

    def post(self, request, pk):
        application = get_object_or_404(own_applications(request), pk=pk)
        if application.status != c.APPROVED:
            return Response({"detail": "Only approved applicants can book an examination."}, status=400)
        schedule_id = request.data.get("schedule_id")
        with transaction.atomic():
            schedule = get_object_or_404(ExamSchedule.objects.select_for_update(), pk=schedule_id,
                education_level=application.education_level, period=application.period, is_active=True)
            if schedule.exam_date < timezone.localdate():
                return Response({"detail": "This examination date has passed."}, status=400)
            # Each application has one exam_schedule FK, so confirming a
            # different session replaces the previous booking instead of
            # creating a second reservation. Count seats while the selected
            # schedule row is locked to prevent overbooking on databases that
            # support SELECT FOR UPDATE.
            booked = Application.objects.filter(
                exam_schedule=schedule
            ).exclude(status=c.WITHDRAWN).exclude(pk=application.pk).count()
            if booked >= schedule.capacity:
                return Response(
                    {"detail": "This examination schedule is already full. Please choose another."},
                    status=409,
                )
            application.exam_schedule = schedule
            application.save(update_fields=["exam_schedule", "updated_at"])
        application.refresh_from_db()
        return Response(ApplicationSerializer(application).data)


# =================================================================
# APPLICANT ACCOUNTS
# =================================================================

class ApplicantRegisterView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "applicant_register"

    def post(self, request):
        serializer = ApplicantRegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        sent = services.send_verification_email(user)

        return Response(
            {
                "email_sent": sent,
                "detail": (
                    "Account created. We sent a verification link to "
                    "your email address."
                    if sent
                    else "Account created, but the verification email could "
                         "not be sent. Use \"Resend email\" to try again."
                ),
            },
            status=status.HTTP_201_CREATED,
        )


class ApplicantVerifyEmailView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "applicant_auth"

    def post(self, request):
        token = str(request.data.get("token", ""))

        try:
            uid = services.read_verify_token(token)
        except signing.SignatureExpired:
            return Response(
                {"detail": "This link has expired. Request a new one."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except signing.BadSignature:
            return Response(
                {"detail": "This verification link is not valid."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        profile = get_object_or_404(ApplicantProfile, user_id=uid)
        profile.email_verified = True
        profile.save(update_fields=["email_verified"])

        return Response({"detail": "Email verified. You can now sign in."})


class ApplicantResendVerificationView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "applicant_register"

    def post(self, request):
        email = str(request.data.get("email", "")).strip().lower()
        user = User.objects.filter(
            username__iexact=email,
            is_staff=False,
            applicant_profile__email_verified=False,
        ).first()

        if user:
            services.send_verification_email(user)

        return Response(GENERIC_SENT)


class ApplicantLoginView(TokenObtainPairView):
    serializer_class = ApplicantTokenObtainPairSerializer
    permission_classes = [permissions.AllowAny]
    throttle_scope = "applicant_auth"


class ApplicantTokenRefreshView(TokenRefreshView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "token_refresh"


class ApplicantLogoutView(APIView):
    permission_classes = [IsApplicant]

    def post(self, request):
        try:
            token = RefreshToken(str(request.data.get("refresh", "")))
            if token.payload.get("user_id") == request.user.pk:
                token.blacklist()
        except TokenError:
            pass
        return Response({"detail": "Signed out."})


class ApplicantMeView(APIView):
    permission_classes = [IsApplicant]

    def get(self, request):
        return Response(applicant_payload(request.user))

    def patch(self, request):
        user = request.user
        profile = user.applicant_profile

        for field in ("first_name", "last_name"):
            if field in request.data:
                value = str(request.data[field]).strip()[:100]
                if not value:
                    return Response(
                        {field: "This field cannot be blank."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                setattr(user, field, value)

        if "mobile" in request.data:
            profile.mobile = str(request.data["mobile"]).strip()[:30]

        user.save(update_fields=["first_name", "last_name"])
        profile.save(update_fields=["mobile"])
        return Response(applicant_payload(user))


class ApplicantForgotPasswordView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "applicant_register"

    def post(self, request):
        email = str(request.data.get("email", "")).strip().lower()
        user = User.objects.filter(
            username__iexact=email,
            is_active=True,
            is_staff=False,
            applicant_profile__isnull=False,
        ).first()

        if user:
            services.send_reset_email(user)

        return Response(GENERIC_SENT)


class ApplicantResetPasswordView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "applicant_auth"

    def post(self, request):
        serializer = ResetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        invalid = Response(
            {"detail": "This reset link is invalid or has expired."},
            status=status.HTTP_400_BAD_REQUEST,
        )

        try:
            data = services.read_reset_token(serializer.validated_data["token"])
        except signing.BadSignature:
            return invalid

        user = User.objects.filter(
            pk=data["uid"], is_staff=False, applicant_profile__isnull=False,
        ).first()

        if user is None or user.password[-12:] != data["pw"]:
            return invalid

        new_password = serializer.validated_data["new_password"]

        try:
            validate_password(new_password, user=user)
        except DjangoValidationError as exc:
            return Response(
                {"new_password": list(exc.messages)},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user.set_password(new_password)
        user.save(update_fields=["password"])

        # A completed reset also proves the person owns the mailbox.
        user.applicant_profile.email_verified = True
        user.applicant_profile.save(update_fields=["email_verified"])

        return Response({"detail": "Password updated. You can now sign in."})


# =================================================================
# APPLICANT: APPLICATIONS
# =================================================================

def own_applications(request):
    return (
        Application.objects
        .filter(applicant=request.user.applicant_profile)
        .select_related("period", "first_choice", "second_choice")
        .prefetch_related(
            "documents",
            Prefetch(
                "history",
                queryset=ApplicationStatusHistory.objects.select_related(
                    "changed_by"
                ),
            ),
        )
    )


class ApplicationListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsApplicant]

    def get_queryset(self):
        return own_applications(self.request)

    def get_serializer_class(self):
        if self.request.method == "POST":
            return ApplicationWriteSerializer
        return ApplicationListSerializer

    def create(self, request, *args, **kwargs):
        serializer = ApplicationWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        period = serializer.validated_data.get("period")

        if period is None:
            return Response(
                {"period": "Choose an admission period."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not period.is_accepting:
            return Response(
                {"period": "This admission period is not accepting applications."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        profile = request.user.applicant_profile
        user = request.user

        try:
            with transaction.atomic():
                application = serializer.save(
                    applicant=profile,
                    period=period,
                    education_level=period.education_level,
                    # Pre-fill from the account; the applicant can edit.
                    **{
                        k: v for k, v in {
                            "first_name": user.first_name,
                            "last_name": user.last_name,
                            "email": user.email,
                            "mobile": profile.mobile,
                        }.items()
                        if k not in serializer.validated_data
                    },
                )
                ApplicationStatusHistory.objects.create(
                    application=application,
                    from_status="",
                    to_status=c.DRAFT,
                    changed_by=user,
                    note="Application started.",
                )
        except IntegrityError:
            return Response(
                {"detail": "You already have an application for this period."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response(
            ApplicationSerializer(application).data,
            status=status.HTTP_201_CREATED,
        )


class ApplicationDetailView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsApplicant]
    http_method_names = ["get", "patch", "head", "options"]

    def get_queryset(self):
        return own_applications(self.request)

    def get_serializer_class(self):
        if self.request.method == "PATCH":
            return ApplicationWriteSerializer
        return ApplicationSerializer

    def update(self, request, *args, **kwargs):
        application = self.get_object()

        if not application.is_applicant_editable:
            return Response(
                {"detail": "This application can no longer be edited."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        data = request.data.copy() if hasattr(request.data, "copy") else dict(request.data)
        data.pop("period", None)  # the period cannot be changed

        serializer = ApplicationWriteSerializer(
            application, data=data, partial=True,
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()

        application.refresh_from_db()
        return Response(ApplicationSerializer(application).data)


class ApplicationSubmitView(APIView):
    permission_classes = [IsApplicant]

    def post(self, request, pk):
        application = get_object_or_404(own_applications(request), pk=pk)

        try:
            services.submit_application(application, user=request.user)
        except services.WorkflowError as exc:
            return workflow_error_response(exc)

        application.refresh_from_db()
        return Response(ApplicationSerializer(application).data)


class ApplicationWithdrawView(APIView):
    permission_classes = [IsApplicant]

    def post(self, request, pk):
        application = get_object_or_404(own_applications(request), pk=pk)

        try:
            services.change_status(
                application, c.WITHDRAWN, user=request.user,
                note=str(request.data.get("note", ""))[:500],
            )
        except services.WorkflowError as exc:
            return workflow_error_response(exc)

        application.refresh_from_db()
        return Response(ApplicationSerializer(application).data)


# =================================================================
# DOCUMENTS (applicant)
# =================================================================

class ApplicationDocumentCreateView(APIView):
    permission_classes = [IsApplicant]
    parser_classes = [MultiPartParser, FormParser]
    throttle_scope = "applicant_uploads"

    def post(self, request, pk):
        application = get_object_or_404(own_applications(request), pk=pk)

        if not application.is_applicant_editable:
            return Response(
                {"detail": "Documents can no longer be changed."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        doc_type = request.data.get("doc_type", "")
        uploaded = request.FILES.get("file")

        if doc_type not in dict(c.DOCUMENT_TYPES):
            return Response(
                {"doc_type": "Choose a valid document type."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if uploaded is None:
            return Response(
                {"file": "Choose a file to upload."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        extension, content_type = validate_upload(uploaded)

        existing = application.documents.all()

        if existing.count() >= settings.ADMISSIONS_MAX_DOCUMENTS:
            return Response(
                {"detail": "You have reached the maximum number of documents."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            # One file per required type: uploading again replaces it,
            # unless the office already accepted the earlier one.
            requirement = AdmissionRequirement.objects.filter(
                education_level=application.education_level,
                applicant_type=application.applicant_type,
                doc_type=doc_type, is_active=True,
            ).first()
            allow_multiple = bool(requirement and requirement.allow_multiple)
            if doc_type != c.OTHER and not allow_multiple:
                previous = existing.filter(doc_type=doc_type)

                if previous.filter(status="ACCEPTED").exists():
                    return Response(
                        {"detail": "This document was already accepted."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                for old in previous:
                    old.file.delete(save=False)
                    old.delete()

            document = ApplicationDocument(
                application=application,
                doc_type=doc_type,
                original_name=(uploaded.name or "document")[:255],
                content_type=content_type,
                size=uploaded.size,
            )
            document.file.save(uploaded.name, uploaded, save=False)
            document.save()

        return Response(
            ApplicationDocumentSerializer(document).data,
            status=status.HTTP_201_CREATED,
        )


def serve_document(document):
    try:
        handle = document.file.open("rb")
    except (FileNotFoundError, ValueError):
        raise Http404("File not found.")

    response = FileResponse(
        handle,
        content_type=document.content_type,
        as_attachment=True,
        filename=document.original_name,
    )
    response["X-Content-Type-Options"] = "nosniff"
    response["Cache-Control"] = "private, no-store"
    return response


class ApplicationDocumentDetailView(APIView):
    permission_classes = [IsApplicant]

    def _get(self, request, pk, doc_id):
        application = get_object_or_404(own_applications(request), pk=pk)
        return application, get_object_or_404(
            application.documents, pk=doc_id,
        )

    def get(self, request, pk, doc_id):
        _, document = self._get(request, pk, doc_id)
        return serve_document(document)

    def delete(self, request, pk, doc_id):
        application, document = self._get(request, pk, doc_id)

        if not application.is_applicant_editable or document.status == "ACCEPTED":
            return Response(
                {"detail": "This document can no longer be removed."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        document.file.delete(save=False)
        document.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


# =================================================================
# ADMIN
# =================================================================

class AdminPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100


class AdminWalkInApplicationCreateView(APIView):
    """Create a draft walk-in record without requiring an applicant account."""

    permission_classes = [IsStaffAccount]

    def post(self, request):
        serializer = WalkInApplicationCreateSerializer(
            data=request.data,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        application = serializer.save()
        return Response(
            AdminApplicationDetailSerializer(application).data,
            status=status.HTTP_201_CREATED,
        )


class AdminWalkInApplicationSubmitView(APIView):
    """Finalize a walk-in intake after all required documents are received."""

    permission_classes = [IsStaffAccount]

    def post(self, request, pk):
        application = get_object_or_404(
            Application.objects.filter(source=Application.Source.WALK_IN),
            pk=pk,
        )
        if application.status not in {c.DRAFT, c.DOCUMENTS_REQUIRED}:
            return Response(
                {"detail": "Only a draft or documents-required walk-in application can be submitted."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            services.submit_application(application, user=request.user)
        except services.WorkflowError as exc:
            return workflow_error_response(exc)
        application.refresh_from_db()
        return Response(AdminApplicationDetailSerializer(application).data)


class AdminWalkInRequirementCheckView(APIView):
    """Record staff verification of a physical hard-copy requirement."""

    permission_classes = [IsStaffAccount]

    def post(self, request, pk):
        application = get_object_or_404(
            Application.objects.filter(source=Application.Source.WALK_IN), pk=pk,
        )
        if application.status not in {c.DRAFT, c.SUBMITTED, c.UNDER_REVIEW, c.DOCUMENTS_REQUIRED}:
            return Response({"detail": "Requirements can no longer be changed for this application."}, status=400)

        serializer = RequirementCheckUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        configured = AdmissionRequirement.objects.filter(
            education_level=application.education_level,
            applicant_type=application.applicant_type,
            doc_type=data["doc_type"], is_active=True,
        ).exists()
        if not configured:
            return Response({"doc_type": "This requirement is not configured for the applicant type."}, status=400)

        check, _created = ApplicationRequirementCheck.objects.update_or_create(
            application=application,
            doc_type=data["doc_type"],
            defaults={
                "status": data["status"],
                "remarks": data.get("remarks", "").strip(),
                "checked_by": request.user,
            },
        )
        application.refresh_from_db()
        return Response(AdminApplicationDetailSerializer(application).data)


class AdminApplicationDocumentCreateView(APIView):
    """Upload scanned physical requirements from the admissions desk."""

    permission_classes = [IsStaffAccount]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, pk):
        application = get_object_or_404(
            Application.objects.filter(source=Application.Source.WALK_IN),
            pk=pk,
        )
        if application.status not in {
            c.DRAFT, c.SUBMITTED, c.UNDER_REVIEW, c.DOCUMENTS_REQUIRED,
        }:
            return Response(
                {"detail": "Documents can no longer be changed for this application."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        doc_type = request.data.get("doc_type", "")
        uploaded = request.FILES.get("file")
        if doc_type not in dict(c.DOCUMENT_TYPES):
            return Response({"doc_type": "Choose a valid document type."}, status=400)
        if uploaded is None:
            return Response({"file": "Choose a file to upload."}, status=400)

        extension, content_type = validate_upload(uploaded)
        existing = application.documents.all()
        requirement = AdmissionRequirement.objects.filter(
            education_level=application.education_level,
            applicant_type=application.applicant_type,
            doc_type=doc_type,
            is_active=True,
        ).first()
        allow_multiple = bool(requirement and requirement.allow_multiple)
        if existing.count() >= settings.ADMISSIONS_MAX_DOCUMENTS:
            # A replacement does not increase the number of stored documents.
            replaceable = (
                not allow_multiple
                and doc_type != c.OTHER
                and existing.filter(doc_type=doc_type).exclude(status="ACCEPTED").exists()
            )
            if not replaceable:
                return Response({"detail": "This application has reached the maximum number of documents."}, status=400)

        with transaction.atomic():
            if doc_type != c.OTHER and not allow_multiple:
                previous = existing.filter(doc_type=doc_type)
                if previous.filter(status="ACCEPTED").exists():
                    return Response({"detail": "This requirement is already marked as received."}, status=400)
                for old in previous:
                    old.file.delete(save=False)
                    old.delete()

            document = ApplicationDocument(
                application=application,
                doc_type=doc_type,
                original_name=(uploaded.name or "document")[:255],
                content_type=content_type,
                size=uploaded.size,
            )
            document.file.save(uploaded.name, uploaded, save=False)
            document.save()

        return Response(
            ApplicationDocumentSerializer(document).data,
            status=status.HTTP_201_CREATED,
        )


class AdminApplicationExamBookingView(APIView):
    """Assign an examination session from the ."""

    permission_classes = [IsStaffAccount]

    def post(self, request, pk):
        application = get_object_or_404(
            Application.objects.exclude(status=c.DRAFT), pk=pk,
        )
        schedule_id = request.data.get("schedule_id")
        if not schedule_id:
            return Response({"schedule_id": "Choose an examination session."}, status=400)
        try:
            services.assign_exam_schedule(application, schedule_id)
        except services.WorkflowError as exc:
            return workflow_error_response(exc)
        application.refresh_from_db()
        return Response(AdminApplicationDetailSerializer(application).data)


class AdminApplicationListView(generics.ListAPIView):
    permission_classes = [IsStaffAccount]
    serializer_class = AdminApplicationListSerializer
    pagination_class = AdminPagination

    def get_queryset(self):
        qs = (
            Application.objects
            .exclude(status=c.DRAFT, source=Application.Source.ONLINE)
            .select_related("period", "first_choice")
            .prefetch_related("documents")
        )
        p = self.request.query_params

        level = p.get("division", "").upper()
        if level in (EducationLevel.COLLEGE, EducationLevel.BASIC):
            qs = qs.filter(education_level=level)

        if p.get("status"):
            qs = qs.filter(status=p["status"].upper())

        if p.get("period"):
            qs = qs.filter(period_id=p["period"])

        search = p.get("search", "").strip()
        if search:
            qs = qs.filter(
                Q(first_name__icontains=search)
                | Q(middle_name__icontains=search)
                | Q(last_name__icontains=search)
                | Q(reference_no__icontains=search)
                | Q(email__icontains=search)
                | Q(mobile__icontains=search)
            )

        return qs.order_by("-submitted_at", "-id")


class AdminApplicationDetailView(generics.RetrieveAPIView):
    permission_classes = [IsStaffAccount]
    serializer_class = AdminApplicationDetailSerializer

    def get_queryset(self):
        return (
            Application.objects
            .exclude(status=c.DRAFT, source=Application.Source.ONLINE)
            .select_related(
                "period", "first_choice", "second_choice",
                "student", "reviewed_by", "applicant__user",
            )
            .prefetch_related("documents", "history")
        )


class AdminWalkInApplicationUpdateView(APIView):
    """Update applicant information on an existing walk-in application."""

    permission_classes = [IsStaffAccount]

    def patch(self, request, pk):
        application = get_object_or_404(
            Application.objects.filter(
                source=Application.Source.WALK_IN
            ),
            pk=pk,
        )

        if application.status in {c.ENROLLED, c.WITHDRAWN}:
            return Response(
                {
                    "detail": (
                        "Applicant information cannot be edited "
                        "after enrollment or withdrawal."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = WalkInApplicationUpdateSerializer(
            application,
            data=request.data,
            partial=True,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()

        application.refresh_from_db()

        return Response(
            AdminApplicationDetailSerializer(application).data,
            status=status.HTTP_200_OK,
        )


class AdminApplicationStatusView(APIView):
    permission_classes = [IsStaffAccount]

    def post(self, request, pk):
        application = get_object_or_404(
            Application.objects.exclude(status=c.DRAFT), pk=pk,
        )
        serializer = StatusChangeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            services.change_status(
                application,
                serializer.validated_data["status"],
                user=request.user,
                note=serializer.validated_data.get("note", ""),
            )
        except services.WorkflowError as exc:
            return workflow_error_response(exc)

        application.refresh_from_db()
        return Response(AdminApplicationDetailSerializer(application).data)


class AdminApplicationEnrollView(APIView):
    permission_classes = [IsStaffAccount]

    def post(self, request, pk):
        application = get_object_or_404(Application, pk=pk)
        serializer = EnrollSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            services.confirm_enrollment(
                application,
                serializer.validated_data["student_id"],
                user=request.user,
            )
        except services.WorkflowError as exc:
            return workflow_error_response(exc)

        application.refresh_from_db()
        return Response(AdminApplicationDetailSerializer(application).data)


class AdminDocumentReviewView(APIView):
    permission_classes = [IsStaffAccount]

    def patch(self, request, pk):
        document = get_object_or_404(
            ApplicationDocument.objects.exclude(
                application__status=c.DRAFT,
                application__source=Application.Source.ONLINE,
            ),
            pk=pk,
        )
        serializer = DocumentReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        document.status = serializer.validated_data["status"]
        document.remarks = serializer.validated_data.get("remarks", "").strip()
        document.reviewed_at = timezone.now()
        document.save(update_fields=["status", "remarks", "reviewed_at"])
        notifications.on_document_reviewed(document)

        return Response(ApplicationDocumentSerializer(document).data)


class AdminDocumentDownloadView(APIView):
    permission_classes = [IsStaffAccount]

    def get(self, request, pk):
        document = get_object_or_404(
            ApplicationDocument.objects.exclude(
                application__status=c.DRAFT,
                application__source=Application.Source.ONLINE,
            ),
            pk=pk,
        )
        return serve_document(document)


class AdminRequirementListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsStaffAccount]
    serializer_class = AdmissionRequirementSerializer
    queryset = AdmissionRequirement.objects.all()


class AdminRequirementDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsStaffAccount]
    serializer_class = AdmissionRequirementSerializer
    queryset = AdmissionRequirement.objects.all()


class AdminExamScheduleListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsStaffAccount]
    serializer_class = ExamScheduleSerializer
    MAX_BULK_DATES = 62

    def get_queryset(self):
        return ExamSchedule.objects.select_related("period").all()

    def create(self, request, *args, **kwargs):
        # One date: the original behaviour. A list in `exam_dates`: create the
        # same exam on every date in one request (all or nothing).
        if "exam_dates" not in request.data:
            return super().create(request, *args, **kwargs)

        raw = request.data.get("exam_dates")
        if not isinstance(raw, list) or not raw:
            raise ValidationError({"exam_dates": "Choose at least one date."})
        if len(raw) > self.MAX_BULK_DATES:
            raise ValidationError({"exam_dates": f"Choose up to {self.MAX_BULK_DATES} dates at a time."})

        date_field = serializers.DateField()
        dates = set()
        for value in raw:
            try:
                dates.add(date_field.run_validation(value))
            except serializers.ValidationError:
                raise ValidationError({"exam_dates": f"'{value}' is not a valid date."})

        today = timezone.localdate()
        past = sorted(d for d in dates if d < today)
        if past:
            raise ValidationError({"exam_dates": f"{past[0].isoformat()} is in the past."})

        base = {k: v for k, v in request.data.items() if k not in ("exam_dates", "exam_date")}

        validated = []
        for day in sorted(dates):
            serializer = self.get_serializer(data={**base, "exam_date": day.isoformat()})
            if not serializer.is_valid():
                raise ValidationError({"exam_dates": f"{day.isoformat()}: {serializer.errors}"})
            validated.append((day, serializer))

        created, skipped = [], []

        with transaction.atomic():
            for day, serializer in zip(sorted(dates), validated):
                data = serializer.validated_data

                # Do not create another active examination on the same date.
                exists = ExamSchedule.objects.filter(
                    exam_date=day,
                    is_active=True,
                ).exists()

                if exists:
                    skipped.append(day.isoformat())
                    continue

                created.append(serializer.save())

        return Response(
            {
                "created": ExamScheduleSerializer(created, many=True, context=self.get_serializer_context()).data,
                "skipped": skipped,
            },
            status=status.HTTP_201_CREATED,
        )



class AdminExamScheduleDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsStaffAccount]
    serializer_class = ExamScheduleSerializer
    queryset = ExamSchedule.objects.select_related("period").all()

    def perform_update(self, serializer):
        instance = serializer.instance
        previous_exam_date = instance.exam_date

        schedule = serializer.save()

        # Only notify applicants when the examination date actually changes.
        if schedule.exam_date == previous_exam_date:
            return

        booked_applications = (
            Application.objects
            .filter(exam_schedule=schedule)
            .exclude(status=c.WITHDRAWN)
            .select_related("applicant__user")
        )

        for application in booked_applications:

            # Create an in-app notification for applicants with an account.
            if application.applicant_id:
                Notification.objects.create(
                    recipient=application.applicant.user,
                    kind=Notification.Kind.EXAM_SCHEDULE,
                    title="Examination schedule updated",
                    body=(
                        f"Your examination date has been changed to "
                        f"{schedule.exam_date.strftime('%B %d, %Y')}. "
                        f"Time: {schedule.start_time.strftime('%I:%M %p')} - "
                        f"{schedule.end_time.strftime('%I:%M %p')}. "
                        f"Venue: {schedule.venue}."
                    ),
                    link=f"/admission/applications/{application.pk}",
                    application=application,
                )

            # Send email only after the database transaction commits.
            transaction.on_commit(
                lambda app=application, updated_schedule=schedule:
                    services.send_exam_schedule_update_email(
                        app,
                        updated_schedule,
                    )
            )

    def perform_destroy(self, instance):
        if instance.applications.exclude(status=c.WITHDRAWN).exists():
            raise ValidationError({
                "detail": "This schedule has bookings. Deactivate it instead."
            })

        instance.delete()



class AdminAdmissionSummaryView(APIView):
    permission_classes = [IsStaffAccount]

    def get(self, request):
        submitted = Application.objects.exclude(status=c.DRAFT)

        by_status = {s: 0 for s, _ in Application.Status.choices if s != c.DRAFT}
        for row in submitted.values("status").annotate(n=Count("id")):
            by_status[row["status"]] = row["n"]

        by_level = {
            row["education_level"]: row["n"]
            for row in submitted.values("education_level").annotate(n=Count("id"))
        }

        open_periods = [
            p for p in AdmissionPeriod.objects.filter(is_open=True)
        ]

        return Response({
            "email_configured": emailing.is_configured(),
            "total": submitted.count(),
            "by_status": by_status,
            "by_division": by_level,
            "needs_attention": (
                by_status.get(c.SUBMITTED, 0)
                + by_status.get(c.UNDER_REVIEW, 0)
            ),
            "open_periods": AdmissionPeriodSerializer(
                open_periods, many=True
            ).data,
        })


class AdminAdmissionPeriodListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsStaffAccount]
    serializer_class = AdmissionPeriodSerializer
    queryset = AdmissionPeriod.objects.all()


class AdminAdmissionPeriodDetailView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsStaffAccount]
    serializer_class = AdmissionPeriodSerializer
    queryset = AdmissionPeriod.objects.all()


class AdminAdmissionPeriodToggleView(APIView):
    """POST .../periods/<pk>/open/ or .../close/"""

    permission_classes = [IsStaffAccount]
    open_it = True

    @transaction.atomic
    def post(self, request, pk):
        period = get_object_or_404(AdmissionPeriod, pk=pk)

        if self.open_it:
            # Close any other open period of the same division first.
            AdmissionPeriod.objects.filter(
                education_level=period.education_level, is_open=True,
            ).exclude(pk=period.pk).update(is_open=False)

        period.is_open = self.open_it
        period.save(update_fields=["is_open", "updated_at"])
        return Response(AdmissionPeriodSerializer(period).data)


class AdminProgramListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsStaffAccount]
    serializer_class = ProgramSerializer
    queryset = Program.objects.all()


class AdminProgramDetailView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsStaffAccount]
    serializer_class = ProgramSerializer
    queryset = Program.objects.all()


# =================================================================
# NOTIFICATIONS (same logic for applicants and staff; each person only
# ever sees their own, because every query is filtered by request.user)
# =================================================================

class NotificationListView(APIView):
    permission_classes = [IsApplicant]

    def get(self, request):
        mine = Notification.objects.filter(recipient=request.user)

        return Response({
            "unread_count": mine.filter(is_read=False).count(),
            "results": NotificationSerializer(mine[:30], many=True).data,
        })


class NotificationReadView(APIView):
    permission_classes = [IsApplicant]

    def post(self, request, pk):
        notification = get_object_or_404(
            Notification, pk=pk, recipient=request.user,
        )

        if not notification.is_read:
            notification.is_read = True
            notification.save(update_fields=["is_read"])

        return Response(NotificationSerializer(notification).data)


class NotificationReadAllView(APIView):
    permission_classes = [IsApplicant]

    def post(self, request):
        Notification.objects.filter(
            recipient=request.user, is_read=False,
        ).update(is_read=True)

        return Response({"unread_count": 0})


class AdminNotificationListView(NotificationListView):
    permission_classes = [IsStaffAccount]


class AdminNotificationReadView(NotificationReadView):
    permission_classes = [IsStaffAccount]


class AdminNotificationReadAllView(NotificationReadAllView):
    permission_classes = [IsStaffAccount]
