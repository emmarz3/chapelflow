from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("attendance", "0010_attendancesession_member_stats_exclusion"),
    ]

    operations = [
        migrations.AddField(
            model_name="attendancesession",
            name="attendance_requirement",
            field=models.CharField(
                choices=[("REQUIRED", "Compulsory"), ("OPTIONAL", "Voluntary")],
                db_index=True,
                default="REQUIRED",
                help_text="REQUIRED sessions affect official attendance; OPTIONAL sessions record participation only.",
                max_length=10,
            ),
        ),
    ]
