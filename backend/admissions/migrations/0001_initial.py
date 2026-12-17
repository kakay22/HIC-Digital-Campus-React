# Written by hand (not generated, not yet applied).
# After applying, run `python manage.py makemigrations --check` - it should
# report "No changes detected". If it reports differences, they are
# cosmetic; generate a follow-up migration with `makemigrations admissions`.

import admissions.models
import admissions.storage
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models

LEVELS = [("COLLEGE", "College"), ("BASIC", "Basic Education")]


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        ("evaluation", "0005_alter_question_options_alter_section_options_and_more"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="AdmissionPeriod",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("education_level", models.CharField(choices=LEVELS, db_index=True, default="COLLEGE", max_length=20)),
                ("school_year", models.CharField(help_text="Example: 2027-2028", max_length=20)),
                ("intake", models.CharField(blank=True, help_text="Example: 1st Semester. Leave blank for Basic Education.", max_length=30)),
                ("start_date", models.DateField()),
                ("end_date", models.DateField()),
                ("is_open", models.BooleanField(default=False, help_text="Only one admission period can be open per division.")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
            ],
            options={
                "ordering": ["-school_year", "education_level", "intake"],
            },
        ),
        migrations.CreateModel(
            name="Program",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("education_level", models.CharField(choices=LEVELS, db_index=True, default="COLLEGE", max_length=20)),
                ("name", models.CharField(max_length=150)),
                ("code", models.CharField(blank=True, max_length=20)),
                ("is_active", models.BooleanField(default=True)),
            ],
            options={
                "ordering": ["education_level", "name"],
            },
        ),
        migrations.CreateModel(
            name="ApplicantProfile",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("mobile", models.CharField(blank=True, max_length=30)),
                ("email_verified", models.BooleanField(default=False)),
                ("consent_accepted_at", models.DateTimeField(blank=True, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("user", models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name="applicant_profile", to=settings.AUTH_USER_MODEL)),
            ],
        ),
        migrations.CreateModel(
            name="Application",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("reference_no", models.CharField(blank=True, editable=False, max_length=20, null=True, unique=True)),
                ("education_level", models.CharField(choices=LEVELS, db_index=True, max_length=20)),
                ("status", models.CharField(choices=[("DRAFT", "Draft"), ("SUBMITTED", "Submitted"), ("UNDER_REVIEW", "Under review"), ("DOCUMENTS_REQUIRED", "Documents required"), ("APPROVED", "Approved"), ("WAITLISTED", "Waitlisted"), ("REJECTED", "Not accepted"), ("ENROLLED", "Enrolled"), ("WITHDRAWN", "Withdrawn")], db_index=True, default="DRAFT", max_length=20)),
                ("first_name", models.CharField(blank=True, max_length=100)),
                ("middle_name", models.CharField(blank=True, max_length=100)),
                ("last_name", models.CharField(blank=True, max_length=100)),
                ("suffix", models.CharField(blank=True, max_length=10)),
                ("birth_date", models.DateField(blank=True, null=True)),
                ("sex", models.CharField(blank=True, choices=[("MALE", "Male"), ("FEMALE", "Female")], max_length=10)),
                ("nationality", models.CharField(blank=True, default="Filipino", max_length=50)),
                ("address", models.TextField(blank=True)),
                ("mobile", models.CharField(blank=True, max_length=30)),
                ("email", models.EmailField(blank=True, max_length=254)),
                ("guardian_name", models.CharField(blank=True, max_length=150)),
                ("guardian_relationship", models.CharField(blank=True, max_length=50)),
                ("guardian_mobile", models.CharField(blank=True, max_length=30)),
                ("previous_school", models.CharField(blank=True, max_length=150)),
                ("previous_school_address", models.CharField(blank=True, max_length=255)),
                ("last_level_completed", models.CharField(blank=True, max_length=50)),
                ("lrn", models.CharField(blank=True, max_length=12, verbose_name="Learner Reference Number")),
                ("applicant_type", models.CharField(choices=[("NEW", "New student"), ("TRANSFEREE", "Transferee"), ("RETURNEE", "Returning student")], default="NEW", max_length=20)),
                ("year_level_applying", models.CharField(blank=True, help_text="Year level (College) or grade level (Basic Education).", max_length=20)),
                ("decision_reason", models.TextField(blank=True)),
                ("reviewed_at", models.DateTimeField(blank=True, null=True)),
                ("submitted_at", models.DateTimeField(blank=True, null=True)),
                ("enrolled_at", models.DateTimeField(blank=True, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("applicant", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="applications", to="admissions.applicantprofile")),
                ("period", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="applications", to="admissions.admissionperiod")),
                ("first_choice", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="admissions.program")),
                ("second_choice", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="admissions.program")),
                ("reviewed_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to=settings.AUTH_USER_MODEL)),
                ("student", models.OneToOneField(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="admission_application", to="evaluation.student")),
            ],
            options={
                "ordering": ["-created_at"],
            },
        ),
        migrations.CreateModel(
            name="ApplicationDocument",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("doc_type", models.CharField(choices=[("BIRTH_CERT", "PSA birth certificate"), ("REPORT_CARD", "Report card (Form 138)"), ("FORM_137", "Permanent record (Form 137)"), ("TOR", "Transcript of records"), ("HONORABLE_DISMISSAL", "Honorable dismissal / transfer credential"), ("GOOD_MORAL", "Certificate of good moral character"), ("ID_PHOTO", "2x2 ID photo"), ("OTHER", "Other supporting document")], max_length=30)),
                ("file", models.FileField(max_length=255, storage=admissions.storage.get_private_storage, upload_to=admissions.models.document_upload_path)),
                ("original_name", models.CharField(max_length=255)),
                ("content_type", models.CharField(max_length=100)),
                ("size", models.PositiveIntegerField()),
                ("status", models.CharField(choices=[("PENDING", "Pending review"), ("ACCEPTED", "Accepted"), ("REJECTED", "Rejected")], default="PENDING", max_length=20)),
                ("remarks", models.TextField(blank=True)),
                ("uploaded_at", models.DateTimeField(auto_now_add=True)),
                ("reviewed_at", models.DateTimeField(blank=True, null=True)),
                ("application", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="documents", to="admissions.application")),
            ],
            options={
                "ordering": ["doc_type", "uploaded_at"],
            },
        ),
        migrations.CreateModel(
            name="ApplicationStatusHistory",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("from_status", models.CharField(blank=True, max_length=20)),
                ("to_status", models.CharField(max_length=20)),
                ("note", models.TextField(blank=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("application", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="history", to="admissions.application")),
                ("changed_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to=settings.AUTH_USER_MODEL)),
            ],
            options={
                "ordering": ["created_at", "id"],
            },
        ),
        migrations.AddConstraint(
            model_name="admissionperiod",
            constraint=models.UniqueConstraint(fields=("education_level", "school_year", "intake"), name="unique_admission_period"),
        ),
        migrations.AddConstraint(
            model_name="admissionperiod",
            constraint=models.UniqueConstraint(condition=models.Q(("is_open", True)), fields=("education_level",), name="one_open_admission_period_per_division"),
        ),
        migrations.AddConstraint(
            model_name="program",
            constraint=models.UniqueConstraint(fields=("education_level", "name"), name="unique_program_name_per_division"),
        ),
        migrations.AddConstraint(
            model_name="application",
            constraint=models.UniqueConstraint(condition=models.Q(("status", "WITHDRAWN"), _negated=True), fields=("applicant", "period"), name="unique_active_application_per_period"),
        ),
        migrations.AddIndex(
            model_name="application",
            index=models.Index(fields=["education_level", "status"], name="app_level_status_idx"),
        ),
    ]
