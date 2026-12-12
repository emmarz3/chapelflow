from django.db import migrations, models


def move_unconfirmed_content_to_draft(apps, schema_editor):
    CarolProgrammeItem = apps.get_model("events", "CarolProgrammeItem")
    ChristmasResource = apps.get_model("events", "ChristmasResource")
    from django.db.models import Q

    CarolProgrammeItem.objects.filter(
        is_published=True,
        publication_rights_confirmed=False,
    ).filter(
        Q(lyrics__gt="") | Q(chorus__gt="") | Q(audio_url__gt=""),
    ).update(is_published=False)

    ChristmasResource.objects.filter(
        is_published=True,
        media_permission_confirmed=False,
        resource_type__in=["AUDIO", "WORSHIP", "VIDEO", "GALLERY"],
    ).filter(
        Q(upload__isnull=False) | ~Q(media_url=""),
    ).update(is_published=False)


def noop_reverse(apps, schema_editor):
    # Publication state is intentionally not restored without a fresh rights review.
    pass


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
        migrations.RunPython(move_unconfirmed_content_to_draft, noop_reverse),
    ]
