from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


def migrate_accepted_walkin_documents(apps, schema_editor):
    Application = apps.get_model("admissions", "Application")
    ApplicationDocument = apps.get_model("admissions", "ApplicationDocument")
    RequirementCheck = apps.get_model("admissions", "ApplicationRequirementCheck")

    walkin_ids = Application.objects.filter(source="WALK_IN").values_list("id", flat=True)
    for document in ApplicationDocument.objects.filter(application_id__in=walkin_ids).iterator():
        status = {
            "ACCEPTED": "RECEIVED",
            "REJECTED": "NEEDS_REPLACEMENT",
        }.get(document.status)
        if status:
            RequirementCheck.objects.update_or_create(
                application_id=document.application_id,
                doc_type=document.doc_type,
                defaults={"status": status, "remarks": document.remarks},
            )


class Migration(migrations.Migration):
    dependencies = [
        ("admissions", "0004_walk_in_applications"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="ApplicationRequirementCheck",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("doc_type", models.CharField(choices=[("BIRTH_CERT", "PSA birth certificate"), ("REPORT_CARD", "Report card (Form 138)"), ("FORM_137", "Permanent record (Form 137)"), ("TOR", "Transcript of records"), ("HONORABLE_DISMISSAL", "Honorable dismissal / transfer credential"), ("GOOD_MORAL", "Certificate of good moral character"), ("ID_PHOTO", "2x2 ID photo"), ("OTHER", "Other supporting document")], max_length=30)),
                ("status", models.CharField(choices=[("RECEIVED", "Received"), ("NEEDS_REPLACEMENT", "Needs replacement")], max_length=24)),
                ("remarks", models.TextField(blank=True)),
                ("checked_at", models.DateTimeField(auto_now=True)),
                ("application", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="requirement_checks", to="admissions.application")),
                ("checked_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="admission_requirement_checks", to=settings.AUTH_USER_MODEL)),
            ],
            options={"ordering": ["doc_type"]},
        ),
        migrations.AddConstraint(
            model_name="applicationrequirementcheck",
            constraint=models.UniqueConstraint(fields=("application", "doc_type"), name="unique_application_requirement_check"),
        ),
        migrations.RunPython(migrate_accepted_walkin_documents, migrations.RunPython.noop),
    ]
