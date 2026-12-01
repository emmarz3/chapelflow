from django.db import models


class AttendanceRequirement(models.TextChoices):
    """Whether a chapel attendance session is compulsory or voluntary."""

    REQUIRED = "REQUIRED", "Compulsory"
    OPTIONAL = "OPTIONAL", "Voluntary"
