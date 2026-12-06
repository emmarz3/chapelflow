from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from common.utils.responses import success_response

from .models import OnboardingProgress, OnboardingStatus
from .permissions import IsActiveOnboardingUser
from .serializers import (
    OnboardingProgressSerializer,
    OnboardingProgressUpdateSerializer,
)
from .tours import accessible_step_ids, audience_for_user


class OnboardingProgressView(APIView):
    permission_classes = [IsActiveOnboardingUser]

    def get(self, request):
        progress = OnboardingProgress.objects.filter(user=request.user)
        data = OnboardingProgressSerializer(progress, many=True).data
        return success_response(data)

    @transaction.atomic
    def patch(self, request):
        serializer = OnboardingProgressUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        update = serializer.validated_data

        audience = audience_for_user(request.user)
        if audience is None or update["tour_key"] != audience:
            raise PermissionDenied("This tour is not available to your account.")

        if update["status"] == OnboardingStatus.IN_PROGRESS:
            allowed_steps = accessible_step_ids(request.user, audience)
            if update["current_step_id"] not in allowed_steps:
                from rest_framework import serializers

                raise serializers.ValidationError(
                    {"current_step_id": "This step is not available to your account."}
                )

        now = timezone.now()
        defaults = {
            "status": update["status"],
            "current_step_id": update["current_step_id"],
            "started_at": now if update["status"] == OnboardingStatus.IN_PROGRESS else None,
            "completed_at": now if update["status"] == OnboardingStatus.COMPLETED else None,
            "skipped_at": now if update["status"] == OnboardingStatus.SKIPPED else None,
        }
        progress, created = OnboardingProgress.objects.select_for_update().get_or_create(
            user=request.user,
            tour_key=update["tour_key"],
            tour_version=update["tour_version"],
            defaults=defaults,
        )
        if not created:
            same_status = progress.status == update["status"]
            progress.status = defaults["status"]
            progress.current_step_id = defaults["current_step_id"]
            if progress.started_at is None and defaults["started_at"] is not None:
                progress.started_at = defaults["started_at"]
            progress.completed_at = (
                progress.completed_at
                if same_status and update["status"] == OnboardingStatus.COMPLETED
                else defaults["completed_at"]
            )
            progress.skipped_at = (
                progress.skipped_at
                if same_status and update["status"] == OnboardingStatus.SKIPPED
                else defaults["skipped_at"]
            )
            progress.save(
                update_fields=[
                    "status",
                    "current_step_id",
                    "started_at",
                    "completed_at",
                    "skipped_at",
                    "updated_at",
                ]
            )
        return success_response(OnboardingProgressSerializer(progress).data)
