import uuid

from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ("events", "0005_carol_programme"),
        ("organizations", "0001_initial"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="ChristmasResource",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("resource_type", models.CharField(choices=[("DEVOTIONAL", "Daily devotional"), ("SERMON", "Sermon or message"), ("SCRIPTURE", "Bible reading"), ("WORSHIP", "Worship recording"), ("AUDIO", "Audio resource"), ("VIDEO", "Video resource"), ("GALLERY", "Photo or event archive"), ("OTHER", "Other")], default="DEVOTIONAL", max_length=12)),
                ("title", models.CharField(max_length=220)),
                ("summary", models.CharField(blank=True, max_length=500)),
                ("body", models.TextField(blank=True)),
                ("scripture_reference", models.CharField(blank=True, max_length=180)),
                ("media_url", models.URLField(blank=True, max_length=1000)),
                ("published_on", models.DateField(blank=True, null=True)),
                ("sort_order", models.PositiveIntegerField(default=0)),
                ("is_published", models.BooleanField(db_index=True, default=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("created_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="created_christmas_resources", to=settings.AUTH_USER_MODEL)),
                ("programme", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="christmas_resources", to="events.carolprogramme")),
            ],
            options={"db_table": "events_christmas_resource", "ordering": ["sort_order", "-published_on", "created_at"]},
        ),
        migrations.CreateModel(
            name="ChristmasPrayerSubmission",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("display_name", models.CharField(blank=True, max_length=100)),
                ("body", models.TextField(max_length=2000)),
                ("is_anonymous", models.BooleanField(default=True)),
                ("allow_public", models.BooleanField(default=False)),
                ("status", models.CharField(choices=[("PENDING", "Pending moderation"), ("APPROVED", "Approved"), ("REJECTED", "Rejected")], db_index=True, default="PENDING", max_length=10)),
                ("moderation_note", models.CharField(blank=True, max_length=500)),
                ("reviewed_at", models.DateTimeField(blank=True, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("branch", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="christmas_prayer_submissions", to="organizations.branch")),
                ("created_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="christmas_prayer_submissions", to=settings.AUTH_USER_MODEL)),
                ("reviewed_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="reviewed_christmas_prayers", to=settings.AUTH_USER_MODEL)),
            ],
            options={"db_table": "events_christmas_prayer", "ordering": ["-created_at"]},
        ),
        migrations.CreateModel(
            name="ChristmasOutreachInitiative",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("title", models.CharField(max_length=220)),
                ("summary", models.CharField(blank=True, max_length=500)),
                ("details", models.TextField(blank=True)),
                ("location", models.CharField(blank=True, max_length=220)),
                ("start_date", models.DateField(blank=True, null=True)),
                ("end_date", models.DateField(blank=True, null=True)),
                ("contact_name", models.CharField(blank=True, max_length=120)),
                ("contact_email", models.EmailField(blank=True, max_length=254)),
                ("contact_phone", models.CharField(blank=True, max_length=40)),
                ("participation_url", models.URLField(blank=True, max_length=1000)),
                ("sort_order", models.PositiveIntegerField(default=0)),
                ("is_published", models.BooleanField(db_index=True, default=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("branch", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="christmas_outreach_initiatives", to="organizations.branch")),
                ("created_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="created_christmas_outreach", to=settings.AUTH_USER_MODEL)),
            ],
            options={"db_table": "events_christmas_outreach", "ordering": ["sort_order", "start_date", "created_at"]},
        ),
    ]
