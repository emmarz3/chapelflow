from rest_framework import serializers

from .models import (
    CarolAnnouncement, CarolLiveState, CarolProgramme, CarolProgrammeItem,
    CarolSection, ChristmasModeSettings, Event,
)


class CarolProgrammeItemSerializer(serializers.ModelSerializer):
    def validate_section(self, section):
        from common.permissions.scoping import user_can_access_branch
        request = self.context.get("request")
        if request and request.user.is_authenticated and not user_can_access_branch(request.user, section.programme.event.branch_id):
            raise serializers.ValidationError("You cannot select a programme section from another chapel branch.")
        if self.instance and self.instance.section_id != section.id:
            raise serializers.ValidationError("A programme item cannot be moved to another section after creation.")
        return section

    class Meta:
        model = CarolProgrammeItem
        fields = [
            "id", "section", "item_type", "title", "item_number", "performer",
            "scripture_reference", "lyrics", "chorus", "content", "audio_url",
            "duration_seconds", "sort_order", "is_published",
        ]
        read_only_fields = ["id"]


class CarolSectionSerializer(serializers.ModelSerializer):
    items = serializers.SerializerMethodField()

    def validate_programme(self, programme):
        from common.permissions.scoping import user_can_access_branch
        request = self.context.get("request")
        if request and request.user.is_authenticated and not user_can_access_branch(request.user, programme.event.branch_id):
            raise serializers.ValidationError("You cannot select a programme from another chapel branch.")
        if self.instance and self.instance.programme_id != programme.id:
            raise serializers.ValidationError("A programme section cannot be moved to another event after creation.")
        return programme

    class Meta:
        model = CarolSection
        fields = ["id", "programme", "title", "description", "sort_order", "is_published", "items"]
        read_only_fields = ["id", "items"]

    def get_items(self, section):
        queryset = section.items.all()
        if not self.context.get("include_unpublished", False):
            queryset = queryset.filter(is_published=True)
        return CarolProgrammeItemSerializer(queryset, many=True, context=self.context).data


class CarolAnnouncementSerializer(serializers.ModelSerializer):
    def validate_programme(self, programme):
        from common.permissions.scoping import user_can_access_branch
        request = self.context.get("request")
        if request and request.user.is_authenticated and not user_can_access_branch(request.user, programme.event.branch_id):
            raise serializers.ValidationError("You cannot select a programme from another chapel branch.")
        if self.instance and self.instance.programme_id != programme.id:
            raise serializers.ValidationError("An event announcement cannot be moved to another programme after creation.")
        return programme

    class Meta:
        model = CarolAnnouncement
        fields = ["id", "programme", "title", "body", "priority", "is_published", "published_at", "created_at"]
        read_only_fields = ["id", "created_at", "published_at"]


class CarolProgrammePublicSerializer(serializers.ModelSerializer):
    event_title = serializers.CharField(source="event.title", read_only=True)
    event_branch_id = serializers.CharField(source="event.branch_id", read_only=True)
    event_schedules = serializers.SerializerMethodField()
    event_start_time = serializers.DateTimeField(source="event.start_time", read_only=True)
    event_end_time = serializers.DateTimeField(source="event.end_time", read_only=True)
    venue = serializers.SerializerMethodField()
    sections = serializers.SerializerMethodField()
    announcements = serializers.SerializerMethodField()
    live_state = serializers.SerializerMethodField()

    class Meta:
        model = CarolProgramme
        fields = [
            "id", "slug", "title", "subtitle", "introduction", "theme",
            "livestream_url", "is_published", "event_title", "event_start_time",
            "event_end_time", "event_branch_id", "event_schedules", "venue", "sections", "announcements", "live_state",
        ]

    def get_event_schedules(self, programme):
        return [
            {
                "id": str(schedule.id),
                "occurrence_start": schedule.occurrence_start,
                "occurrence_end": schedule.occurrence_end,
                "is_cancelled": schedule.is_cancelled,
            }
            for schedule in programme.event.schedules.order_by("occurrence_start")
        ]

    def get_venue(self, programme):
        location = programme.event.location
        return location.name if location else "Venue to be announced"

    def get_sections(self, programme):
        sections = programme.sections.filter(is_published=True).prefetch_related("items")
        return CarolSectionSerializer(sections, many=True, context=self.context).data

    def get_announcements(self, programme):
        announcements = programme.announcements.filter(is_published=True)
        return CarolAnnouncementSerializer(announcements, many=True, context=self.context).data

    def get_live_state(self, programme):
        state = getattr(programme, "live_state", None)
        if state is None:
            return {
                "is_live": False, "current_item": None, "organiser_message": "",
                "started_at": None, "ended_at": None,
            }
        return {
            "is_live": state.is_live,
            "current_item": str(state.current_item_id) if state.current_item_id else None,
            "organiser_message": state.organiser_message,
            "started_at": state.started_at,
            "ended_at": state.ended_at,
        }


class CarolProgrammeWriteSerializer(serializers.ModelSerializer):
    event = serializers.PrimaryKeyRelatedField(queryset=Event.objects.all())
    event_branch_id = serializers.CharField(source="event.branch_id", read_only=True)
    event_schedules = serializers.SerializerMethodField()

    class Meta:
        model = CarolProgramme
        fields = [
            "id", "event", "slug", "title", "subtitle", "introduction",
            "theme", "livestream_url", "is_published", "event_branch_id", "event_schedules",
        ]
        read_only_fields = ["id", "event_branch_id", "event_schedules"]

    def get_event_schedules(self, programme):
        return [
            {
                "id": str(schedule.id),
                "occurrence_start": schedule.occurrence_start,
                "occurrence_end": schedule.occurrence_end,
                "is_cancelled": schedule.is_cancelled,
            }
            for schedule in programme.event.schedules.order_by("occurrence_start")
        ]

    def validate_event(self, event):
        from common.permissions.scoping import user_can_access_branch
        request = self.context.get("request")
        if request and request.user.is_authenticated and not user_can_access_branch(request.user, event.branch_id):
            raise serializers.ValidationError("You cannot select an event from another chapel branch.")
        if self.instance and self.instance.event_id != event.id:
            raise serializers.ValidationError("The event linked to a Carol programme cannot be changed after creation.")
        return event


class CarolLiveStateSerializer(serializers.ModelSerializer):
    class Meta:
        model = CarolLiveState
        fields = ["is_live", "current_item", "organiser_message", "started_at", "ended_at", "updated_at"]
        read_only_fields = ["started_at", "ended_at", "updated_at"]


class ChristmasModeSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChristmasModeSettings
        fields = [
            "enabled", "snow_enabled", "decorations_enabled",
            "homepage_banner_enabled", "carol_hub_enabled", "start_date", "end_date",
        ]


from .models import ChristmasOutreachInitiative, ChristmasPrayerSubmission, ChristmasResource


class ChristmasResourceSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChristmasResource
        fields = [
            "id", "programme", "resource_type", "title", "summary", "body",
            "scripture_reference", "media_url", "published_on", "sort_order",
            "is_published", "created_at", "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_programme(self, programme):
        from common.permissions.scoping import user_can_access_branch
        request = self.context.get("request")
        if request and request.user.is_authenticated and not user_can_access_branch(request.user, programme.event.branch_id):
            raise serializers.ValidationError("You cannot manage resources for this chapel branch.")
        return programme


class ChristmasOutreachSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChristmasOutreachInitiative
        fields = [
            "id", "branch", "title", "summary", "details", "location",
            "start_date", "end_date", "contact_name", "contact_email",
            "contact_phone", "participation_url", "sort_order",
            "is_published", "created_at", "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate(self, attrs):
        start = attrs.get("start_date", getattr(self.instance, "start_date", None))
        end = attrs.get("end_date", getattr(self.instance, "end_date", None))
        if start and end and end < start:
            raise serializers.ValidationError({"end_date": "End date must not be before start date."})
        return attrs

    def validate_branch(self, branch):
        from common.permissions.scoping import user_can_access_branch
        request = self.context.get("request")
        if request and request.user.is_authenticated and not user_can_access_branch(request.user, branch.id):
            raise serializers.ValidationError("You cannot manage outreach for this chapel branch.")
        return branch


class ChristmasPrayerPublicSerializer(serializers.ModelSerializer):
    display_label = serializers.SerializerMethodField()

    class Meta:
        model = ChristmasPrayerSubmission
        fields = ["id", "body", "display_label", "created_at"]

    def get_display_label(self, prayer):
        if prayer.is_anonymous or not prayer.display_name:
            return "Chapel community member"
        return prayer.display_name


class ChristmasPrayerSubmissionSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChristmasPrayerSubmission
        fields = [
            "id", "display_name", "body", "is_anonymous", "allow_public",
            "status", "moderation_note", "created_at", "reviewed_at",
        ]
        read_only_fields = ["id", "status", "moderation_note", "created_at", "reviewed_at"]


class ChristmasPrayerCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChristmasPrayerSubmission
        fields = ["display_name", "body", "is_anonymous", "allow_public"]

    def validate_body(self, body):
        body = body.strip()
        if len(body) < 8:
            raise serializers.ValidationError("Please enter a little more detail before submitting your prayer.")
        if len(body) > 2000:
            raise serializers.ValidationError("Prayer submissions must not exceed 2,000 characters.")
        return body

    def validate_display_name(self, value):
        return value.strip()[:100]


class ChristmasPrayerModerationSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChristmasPrayerSubmission
        fields = ["status", "moderation_note"]

    def validate_status(self, value):
        if value not in [ChristmasPrayerSubmission.Status.APPROVED, ChristmasPrayerSubmission.Status.REJECTED]:
            raise serializers.ValidationError("Choose Approved or Rejected.")
        return value
