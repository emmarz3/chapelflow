from rest_framework import serializers

from common.serializers.validators import ScopedFKValidationMixin
from .models import Event, EventRegistration, EventSchedule, EventType, Location


class LocationSerializer(ScopedFKValidationMixin, serializers.ModelSerializer):
    class Meta:
        model = Location
        fields = ["id", "branch", "name", "address", "capacity"]
    
    def validate_branch(self, branch):
        """Phase 3: Validate user can access this branch."""
        return self.validate_branch_fk(branch)


class EventTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = EventType
        fields = ["id", "name", "description"]


class EventScheduleSerializer(serializers.ModelSerializer):
    attendance_requirement = serializers.SerializerMethodField()

    def get_attendance_requirement(self, schedule):
        # Once an attendance session exists, its saved classification is the
        # historical source of truth. Fall back to the event default only
        # before a session has been created for this occurrence.
        saved_requirement = schedule.attendance_sessions.order_by(
            "-opened_at",
        ).values_list("attendance_requirement", flat=True).first()
        return saved_requirement or schedule.event.attendance_requirement

    class Meta:
        model = EventSchedule
        fields = ["id", "event", "occurrence_start", "occurrence_end", "is_cancelled", "attendance_requirement"]
        read_only_fields = ["id", "attendance_requirement"]


class EventSerializer(ScopedFKValidationMixin, serializers.ModelSerializer):
    schedules = EventScheduleSerializer(many=True, read_only=True)
    location_name = serializers.CharField(source="location.name", read_only=True)
    venue_name = serializers.CharField(write_only=True, required=False, allow_blank=True, max_length=255)
    event_type_name = serializers.CharField(source="event_type.name", read_only=True)
    registration_count = serializers.SerializerMethodField()
    registration_open = serializers.SerializerMethodField()
    my_registration = serializers.SerializerMethodField()

    def get_registration_count(self, event):
        annotated_count = getattr(event, "registration_count", None)
        if annotated_count is not None:
            return annotated_count

        from .models import EventRegistration, EventRegistrationStatus
        from .services import registration_schedule_for_event

        schedule = registration_schedule_for_event(event)
        if schedule is None:
            return 0
        return EventRegistration.objects.filter(
            schedule=schedule, status=EventRegistrationStatus.CONFIRMED,
        ).count()

    def get_registration_open(self, event):
        from django.utils import timezone

        from .services import registration_schedule_for_event

        return bool(
            event.requires_registration
            and registration_schedule_for_event(event)
            and (
                event.registration_deadline is None
                or event.registration_deadline >= timezone.now()
            )
        )

    def get_my_registration(self, event):
        from .services import registration_schedule_for_event

        request = self.context.get("request")
        member = getattr(getattr(request, "user", None), "member_profile", None)
        if member is None:
            return None

        schedule = registration_schedule_for_event(event)
        if schedule is None:
            return None

        registrations = schedule.registrations.all()
        if "registrations" in getattr(schedule, "_prefetched_objects_cache", {}):
            registration = next(
                (item for item in registrations if item.member_id == member.id),
                None,
            )
        else:
            registration = registrations.filter(member=member).first()
        if registration is None:
            return None
        return {
            "id": str(registration.id),
            "status": registration.status,
            "registered_at": registration.registered_at,
        }

    class Meta:
        model = Event
        fields = [
            "id", "branch", "event_type", "event_type_name", "location", "location_name", "venue_name", "title", "description",
            "start_time", "end_time", "frequency", "recurrence_end_date",
            "attendance_requirement",
            "is_public", "requires_registration", "capacity", "registration_deadline",
            "schedules", "registration_count", "registration_open", "my_registration",
            "created_at", "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]
        extra_kwargs = {"branch": {"required": False}}
    
    def validate_branch(self, branch):
        """Phase 3: Validate user can access this branch."""
        return self.validate_branch_fk(branch)
    
    def validate_location(self, location):
        """Phase 3: Validate location belongs to accessible branch."""
        return self.validate_related_branch_fk(location, 'location')

    def validate(self, attrs):
        start = attrs.get("start_time", getattr(self.instance, "start_time", None))
        end = attrs.get("end_time", getattr(self.instance, "end_time", None))
        if start and end and end <= start:
            raise serializers.ValidationError({"end_time": "End time must be after start time."})
        frequency = attrs.get("frequency", getattr(self.instance, "frequency", "NONE"))
        recurrence_end = attrs.get("recurrence_end_date", getattr(self.instance, "recurrence_end_date", None))
        if frequency != "NONE" and not recurrence_end:
            raise serializers.ValidationError(
                {"recurrence_end_date": "Required when the event repeats."}
            )
        deadline = attrs.get("registration_deadline", getattr(self.instance, "registration_deadline", None))
        if deadline and start and deadline > start:
            raise serializers.ValidationError(
                {"registration_deadline": "Registration deadline must be before the event starts."}
            )
        return attrs


class EventRegistrationSerializer(ScopedFKValidationMixin, serializers.ModelSerializer):
    class Meta:
        model = EventRegistration
        fields = ["id", "schedule", "member", "status", "registered_at", "cancelled_at", "attended"]
        read_only_fields = ["id", "status", "registered_at", "cancelled_at"]
        # `status` is deliberately read-only here: it's computed by
        # services.register_for_event (capacity/waitlist) and
        # services.cancel_registration (cancel + waitlist promotion),
        # never set directly by a client -- see EventRegistrationViewSet.
    
    def validate_schedule(self, schedule):
        """Phase 3: Validate schedule belongs to accessible event."""
        return self.validate_related_branch_fk(schedule, 'schedule')
    
    def validate_member(self, member):
        """Phase 3: Validate member belongs to accessible branch."""
        return self.validate_member_fk(member)
