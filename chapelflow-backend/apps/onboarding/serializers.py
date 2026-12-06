from rest_framework import serializers

from .models import OnboardingAudience, OnboardingProgress, OnboardingStatus
from .tours import TOUR_VERSIONS


class OnboardingProgressSerializer(serializers.ModelSerializer):
    class Meta:
        model = OnboardingProgress
        fields = [
            "id",
            "tour_key",
            "tour_version",
            "status",
            "current_step_id",
            "started_at",
            "completed_at",
            "skipped_at",
            "updated_at",
        ]
        read_only_fields = fields


class OnboardingProgressUpdateSerializer(serializers.Serializer):
    tour_key = serializers.ChoiceField(choices=OnboardingAudience.choices)
    tour_version = serializers.IntegerField(min_value=1, max_value=100)
    status = serializers.ChoiceField(choices=OnboardingStatus.choices)
    current_step_id = serializers.CharField(
        max_length=48, allow_null=True, allow_blank=False
    )

    def validate(self, attrs):
        expected_version = TOUR_VERSIONS.get(attrs["tour_key"])
        if attrs["tour_version"] != expected_version:
            raise serializers.ValidationError(
                {"tour_version": "This tour version is not available."}
            )
        in_progress = attrs["status"] == OnboardingStatus.IN_PROGRESS
        if in_progress and attrs["current_step_id"] is None:
            raise serializers.ValidationError(
                {"current_step_id": "An active tour step is required."}
            )
        if not in_progress and attrs["current_step_id"] is not None:
            raise serializers.ValidationError(
                {"current_step_id": "Completed and skipped tours have no active step."}
            )
        return attrs
