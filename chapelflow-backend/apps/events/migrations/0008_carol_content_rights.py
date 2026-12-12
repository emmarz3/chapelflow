from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("events", "0007_live_reports_media"),
    ]

    operations = [
        migrations.AddField(
            model_name="carolprogrammeitem",
            name="publication_rights_confirmed",
            field=models.BooleanField(default=False, help_text="Confirms lyrics and audio are public-domain, original, or appropriately licensed for ChapelFlow publication."),
        ),
        migrations.AddField(
            model_name="christmasresource",
            name="media_permission_confirmed",
            field=models.BooleanField(default=False, help_text="Confirms media publication rights and required consent for identifiable people."),
        ),
    ]
