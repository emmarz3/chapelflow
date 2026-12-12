from rest_framework import serializers

from .models import (
    CarolAnnouncement, CarolLiveState, CarolProgramme, CarolProgrammeItem,
    CarolSection, ChristmasModeSettings, Event,
)


class CarolProgrammeItemSerializer(serializers.ModelSerializer):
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
    class Meta:
        model = CarolAnnouncement
        fields = ["id", "programme", "title", "body", "priority", "is_published", "published_at", "created_at"]
        read_only_fields = ["id", "created_at", "published_at"]


class CarolProgrammePublicSerializer(serializers.ModelSerializer):
    event_title = serializers.CharField(source="event.title", read_only=True)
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
            "event_end_time", "venue", "sections", "announcements", "live_state",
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

    class Meta:
        model = CarolProgramme
        fields = [
            "id", "event", "slug", "title", "subtitle", "introduction",
            "theme", "livestream_url", "is_published",
        ]
        read_only_fields = ["id"]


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
