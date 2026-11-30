from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("events", "0003_event_registration_deadline_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="event",
            name="attendance_requirement",
            field=models.CharField(
                choices=[("REQUIRED", "Compulsory"), ("OPTIONAL", "Voluntary")],
                db_index=True,
                default="REQUIRED",
                help_text="Default expectation copied into newly created attendance sessions. Existing sessions keep their saved value.",
                max_length=10,
            ),
        ),
    ]
