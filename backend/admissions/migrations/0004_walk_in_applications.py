from django.db import migrations, models
import django.db.models.deletion
from django.db.models import Q


class Migration(migrations.Migration):
    dependencies = [
        ("admissions", "0003_exam_scheduling_requirements"),
    ]

    operations = [
        migrations.RemoveConstraint(
            model_name="application",
            name="unique_active_application_per_period",
        ),
        migrations.AlterField(
            model_name="application",
            name="applicant",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name="applications",
                to="admissions.applicantprofile",
            ),
        ),
        migrations.AddField(
            model_name="application",
            name="source",
            field=models.CharField(
                choices=[("ONLINE", "Online"), ("WALK_IN", "Walk-in")],
                db_index=True,
                default="ONLINE",
                max_length=20,
            ),
        ),
        migrations.AddConstraint(
            model_name="application",
            constraint=models.UniqueConstraint(
                condition=Q(applicant__isnull=False) & ~Q(status="WITHDRAWN"),
                fields=("applicant", "period"),
                name="unique_active_application_per_period",
            ),
        ),
    ]
