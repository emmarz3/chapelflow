import uuid

from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ("events", "0006_christmas_community"),
        ("uploads", "0003_uploadcategory_social_post"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AddField(
            model_name="carolprogramme",
            name="is_approved",
            field=models.BooleanField(db_index=True, default=False),
        ),
        migrations.AddField(
            model_name="carolprogramme",
            name="approved_by",
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="approved_carol_programmes", to=settings.AUTH_USER_MODEL),
        ),
        migrations.AddField(
            model_name="carolprogramme",
            name="approved_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="carollivestate",
            name="is_paused",
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name="christmasmodesettings",
            name="countdown_enabled",
            field=models.BooleanField(default=True),
        ),
        migrations.AddField(
            model_name="christmasmodesettings",
            name="event_visibility_enabled",
            field=models.BooleanField(default=True),
        ),
        migrations.AddField(
            model_name="christmasresource",
            name="upload",
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="christmas_resources", to="uploads.upload"),
        ),
        migrations.CreateModel(
            name="ChristmasPrayerReport",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("reason", models.CharField(max_length=80)),
                ("details", models.CharField(blank=True, max_length=500)),
                ("status", models.CharField(choices=[("OPEN", "Open"), ("REVIEWED", "Reviewed"), ("DISMISSED", "Dismissed")], db_index=True, default="OPEN", max_length=10)),
                ("reviewed_at", models.DateTimeField(blank=True, null=True)),
                ("review_note", models.CharField(blank=True, max_length=500)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("prayer", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="reports", to="events.christmasprayersubmission")),
                ("reporter", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="christmas_prayer_reports", to=settings.AUTH_USER_MODEL)),
                ("reviewed_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="reviewed_christmas_prayer_reports", to=settings.AUTH_USER_MODEL)),
            ],
            options={"db_table": "events_christmas_prayer_report", "ordering": ["-created_at"]},
        ),
        migrations.AddConstraint(
            model_name="christmasprayerreport",
            constraint=models.UniqueConstraint(fields=("prayer", "reporter"), name="unique_christmas_prayer_reporter"),
        ),
    ]
