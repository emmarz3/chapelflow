import uuid

from django.conf import settings
from django.db import models


class OnboardingAudience(models.TextChoices):
    STUDENT_MEMBER = "student_member", "Student member"
    STAFF_MEMBER = "staff_member", "Staff member"
    GUEST_MEMBER = "guest_member", "Guest member"
    UNIT_LEADER = "unit_leader", "Unit Leader"
    FELLOWSHIP_LEADER = "fellowship_leader", "Fellowship Leader"
    CHAPLAIN = "chaplain", "Chaplain"
    STUDENT_CHAPLAIN = "student_chaplain", "Student Chaplain"


class OnboardingStatus(models.TextChoices):
    IN_PROGRESS = "in_progress", "In progress"
    SKIPPED = "skipped", "Skipped"
    COMPLETED = "completed", "Completed"


class OnboardingProgress(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="onboarding_progress",
    )
    tour_key = models.CharField(max_length=32, choices=OnboardingAudience.choices)
    tour_version = models.PositiveSmallIntegerField()
    status = models.CharField(
        max_length=16,
        choices=OnboardingStatus.choices,
        default=OnboardingStatus.IN_PROGRESS,
    )
    current_step_id = models.CharField(max_length=48, null=True, blank=True)
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    skipped_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "onboarding_progress"
        ordering = ["tour_key", "tour_version"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "tour_key", "tour_version"],
                name="onboard_user_tour_version_uniq",
            ),
        ]
        indexes = [models.Index(fields=["user", "status"])]

    def __str__(self):
        return f"{self.user_id}:{self.tour_key}:v{self.tour_version}:{self.status}"
