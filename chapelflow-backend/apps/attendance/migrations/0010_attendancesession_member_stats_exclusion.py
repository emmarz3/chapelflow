from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ("attendance", "0009_attendancesession_venue"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AddField(
            model_name="attendancesession",
            name="exclude_from_member_stats",
            field=models.BooleanField(db_index=True, default=False),
        ),
        migrations.AddField(
            model_name="attendancesession",
            name="member_stats_excluded_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="attendancesession",
            name="member_stats_excluded_by",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="attendance_session_stats_exclusions",
                to=settings.AUTH_USER_MODEL,
            ),
        ),
        migrations.AddField(
            model_name="attendancesession",
            name="member_stats_exclusion_reason",
            field=models.CharField(blank=True, max_length=500),
        ),
    ]
