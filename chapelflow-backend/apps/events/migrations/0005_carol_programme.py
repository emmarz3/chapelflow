import uuid

from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ("events", "0004_event_attendance_requirement"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="CarolProgramme",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("slug", models.SlugField(max_length=120, unique=True)),
                ("title", models.CharField(max_length=255)),
                ("subtitle", models.CharField(blank=True, max_length=255)),
                ("introduction", models.TextField(blank=True)),
                ("theme", models.CharField(blank=True, max_length=160)),
                ("livestream_url", models.URLField(blank=True, max_length=1000)),
                ("is_published", models.BooleanField(db_index=True, default=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("created_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="created_carol_programmes", to=settings.AUTH_USER_MODEL)),
                ("event", models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name="carol_programme", to="events.event")),
            ],
            options={"db_table": "events_carol_programme", "ordering": ["event__start_time"]},
        ),
        migrations.CreateModel(
            name="CarolSection",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("title", models.CharField(max_length=180)),
                ("description", models.TextField(blank=True)),
                ("sort_order", models.PositiveIntegerField(default=0)),
                ("is_published", models.BooleanField(default=True)),
                ("programme", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="sections", to="events.carolprogramme")),
            ],
            options={"db_table": "events_carol_section", "ordering": ["sort_order", "id"]},
        ),
        migrations.CreateModel(
            name="CarolProgrammeItem",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("item_type", models.CharField(choices=[("HYMN", "Hymn or carol"), ("SCRIPTURE", "Scripture reading"), ("PRAYER", "Prayer"), ("ADDRESS", "Address"), ("PERFORMANCE", "Musical performance"), ("PRESENTATION", "Presentation"), ("ANNOUNCEMENT", "Announcement"), ("OTHER", "Other")], default="HYMN", max_length=16)),
                ("title", models.CharField(max_length=255)),
                ("item_number", models.CharField(blank=True, max_length=30)),
                ("performer", models.CharField(blank=True, max_length=180)),
                ("scripture_reference", models.CharField(blank=True, max_length=180)),
                ("lyrics", models.TextField(blank=True)),
                ("chorus", models.TextField(blank=True)),
                ("content", models.TextField(blank=True)),
                ("audio_url", models.URLField(blank=True, max_length=1000)),
                ("duration_seconds", models.PositiveIntegerField(blank=True, null=True)),
                ("sort_order", models.PositiveIntegerField(default=0)),
                ("is_published", models.BooleanField(default=True)),
                ("section", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="items", to="events.carolsection")),
            ],
            options={"db_table": "events_carol_item", "ordering": ["sort_order", "id"]},
        ),
        migrations.CreateModel(
            name="CarolAnnouncement",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("title", models.CharField(max_length=180)),
                ("body", models.TextField()),
                ("priority", models.CharField(choices=[("NORMAL", "Normal"), ("IMPORTANT", "Important")], default="NORMAL", max_length=10)),
                ("is_published", models.BooleanField(db_index=True, default=False)),
                ("published_at", models.DateTimeField(blank=True, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("created_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="created_carol_announcements", to=settings.AUTH_USER_MODEL)),
                ("programme", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="announcements", to="events.carolprogramme")),
            ],
            options={"db_table": "events_carol_announcement", "ordering": ["-published_at", "-created_at"]},
        ),
        migrations.CreateModel(
            name="CarolLiveState",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("is_live", models.BooleanField(db_index=True, default=False)),
                ("organiser_message", models.CharField(blank=True, max_length=500)),
                ("started_at", models.DateTimeField(blank=True, null=True)),
                ("ended_at", models.DateTimeField(blank=True, null=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("current_item", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="live_for_programmes", to="events.carolprogrammeitem")),
                ("programme", models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name="live_state", to="events.carolprogramme")),
                ("updated_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="updated_carol_live_states", to=settings.AUTH_USER_MODEL)),
            ],
            options={"db_table": "events_carol_live_state"},
        ),
        migrations.CreateModel(
            name="ChristmasModeSettings",
            fields=[
                ("id", models.PositiveSmallIntegerField(default=1, editable=False, primary_key=True, serialize=False)),
                ("enabled", models.BooleanField(default=True)),
                ("snow_enabled", models.BooleanField(default=True)),
                ("decorations_enabled", models.BooleanField(default=True)),
                ("homepage_banner_enabled", models.BooleanField(default=True)),
                ("carol_hub_enabled", models.BooleanField(default=True)),
                ("start_date", models.DateField(blank=True, null=True)),
                ("end_date", models.DateField(blank=True, null=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("updated_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="updated_christmas_settings", to=settings.AUTH_USER_MODEL)),
            ],
            options={"db_table": "events_christmas_mode_settings"},
        ),
    ]
