from django.contrib import admin

from .models import (
    AdmissionPeriod,
    ApplicantProfile,
    Application,
    ApplicationDocument,
    ApplicationStatusHistory,
    Program,
    AdmissionRequirement,
    ExamSchedule,
)


@admin.register(AdmissionPeriod)
class AdmissionPeriodAdmin(admin.ModelAdmin):
    list_display = ("__str__", "start_date", "end_date", "is_open")
    list_filter = ("education_level", "is_open")


@admin.register(Program)
class ProgramAdmin(admin.ModelAdmin):
    list_display = ("name", "code", "education_level", "is_active")
    list_filter = ("education_level", "is_active")


@admin.register(ApplicantProfile)
class ApplicantProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "mobile", "email_verified", "created_at")


class DocumentInline(admin.TabularInline):
    model = ApplicationDocument
    extra = 0
    readonly_fields = ("file", "original_name", "content_type", "size")


@admin.register(Application)
class ApplicationAdmin(admin.ModelAdmin):
    list_display = ("reference_no", "full_name", "education_level", "status", "submitted_at")
    list_filter = ("education_level", "status", "period")
    search_fields = ("reference_no", "first_name", "last_name", "email")
    inlines = [DocumentInline]


admin.site.register(ApplicationStatusHistory)


@admin.register(AdmissionRequirement)
class AdmissionRequirementAdmin(admin.ModelAdmin):
    list_display = ("education_level", "applicant_type", "doc_type", "is_required", "is_active")
    list_filter = ("education_level", "applicant_type", "is_required", "is_active")


@admin.register(ExamSchedule)
class ExamScheduleAdmin(admin.ModelAdmin):
    list_display = ("title", "education_level", "exam_date", "start_time", "venue", "capacity", "is_active")
    list_filter = ("education_level", "exam_date", "is_active")
