import django.db.models.deletion
from django.db import migrations, models


def seed_requirements(apps, schema_editor):
    Requirement = apps.get_model("admissions", "AdmissionRequirement")
    defaults = {
        ("COLLEGE", "NEW"): ["BIRTH_CERT", "ID_PHOTO", "REPORT_CARD", "GOOD_MORAL"],
        ("COLLEGE", "TRANSFEREE"): ["BIRTH_CERT", "ID_PHOTO", "TOR", "HONORABLE_DISMISSAL", "GOOD_MORAL"],
        ("BASIC", "NEW"): ["BIRTH_CERT", "ID_PHOTO", "REPORT_CARD"],
        ("BASIC", "TRANSFEREE"): ["BIRTH_CERT", "ID_PHOTO", "REPORT_CARD", "FORM_137"],
        ("COLLEGE", "RETURNEE"): ["BIRTH_CERT", "ID_PHOTO", "REPORT_CARD", "GOOD_MORAL"],
        ("BASIC", "RETURNEE"): ["BIRTH_CERT", "ID_PHOTO", "REPORT_CARD"],
    }
    labels = dict([
        ("BIRTH_CERT", "PSA birth certificate"), ("REPORT_CARD", "Report card (Form 138)"),
        ("FORM_137", "Permanent record (Form 137)"), ("TOR", "Transcript of records"),
        ("HONORABLE_DISMISSAL", "Honorable dismissal / transfer credential"),
        ("GOOD_MORAL", "Certificate of good moral character"), ("ID_PHOTO", "2x2 ID photo"),
    ])
    for (level, applicant_type), docs in defaults.items():
        for order, doc in enumerate(docs):
            Requirement.objects.get_or_create(
                education_level=level, applicant_type=applicant_type, doc_type=doc,
                defaults={"label": labels[doc], "is_required": True, "is_active": True, "sort_order": order},
            )


class Migration(migrations.Migration):
    dependencies = [("admissions", "0002_notification")]
    operations = [
        migrations.CreateModel(
            name="AdmissionRequirement",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("education_level", models.CharField(choices=[("COLLEGE", "College"), ("BASIC", "Basic Education")], db_index=True, max_length=20)),
                ("applicant_type", models.CharField(choices=[("NEW", "New student"), ("TRANSFEREE", "Transferee"), ("RETURNEE", "Returning student")], db_index=True, max_length=20)),
                ("doc_type", models.CharField(choices=[("BIRTH_CERT", "PSA birth certificate"), ("REPORT_CARD", "Report card (Form 138)"), ("FORM_137", "Permanent record (Form 137)"), ("TOR", "Transcript of records"), ("HONORABLE_DISMISSAL", "Honorable dismissal / transfer credential"), ("GOOD_MORAL", "Certificate of good moral character"), ("ID_PHOTO", "2x2 ID photo"), ("OTHER", "Other supporting document")], max_length=30)),
                ("label", models.CharField(blank=True, max_length=150)), ("description", models.CharField(blank=True, max_length=300)),
                ("is_required", models.BooleanField(default=True)), ("is_active", models.BooleanField(default=True)),
                ("allow_multiple", models.BooleanField(default=False)), ("sort_order", models.PositiveSmallIntegerField(default=0)),
            ], options={"ordering": ["education_level", "applicant_type", "sort_order", "id"]},
        ),
        migrations.AddConstraint(model_name="admissionrequirement", constraint=models.UniqueConstraint(fields=("education_level", "applicant_type", "doc_type"), name="unique_admission_requirement")),
        migrations.CreateModel(
            name="ExamSchedule",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("education_level", models.CharField(choices=[("COLLEGE", "College"), ("BASIC", "Basic Education")], db_index=True, max_length=20)),
                ("title", models.CharField(default="Entrance Examination", max_length=120)),
                ("exam_date", models.DateField(db_index=True)), ("start_time", models.TimeField()), ("end_time", models.TimeField()),
                ("venue", models.CharField(max_length=180)), ("capacity", models.PositiveIntegerField()),
                ("is_active", models.BooleanField(default=True)), ("instructions", models.TextField(blank=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("period", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="exam_schedules", to="admissions.admissionperiod")),
            ], options={"ordering": ["exam_date", "start_time"]},
        ),
        migrations.AddConstraint(model_name="examschedule", constraint=models.CheckConstraint(condition=models.Q(end_time__gt=models.F("start_time")), name="exam_end_after_start")),
        migrations.AddField(model_name="application", name="exam_schedule", field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="applications", to="admissions.examschedule")),
        migrations.RunPython(seed_requirements, migrations.RunPython.noop),
    ]
