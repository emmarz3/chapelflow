from rest_framework import serializers

from apps.uploads.models import Upload, UploadCategory
from apps.uploads.serializers import UploadSerializer
from common.permissions.media import user_has_media_management_access

from .models import (
    CarolAnnouncement, CarolLiveState, CarolProgramme, CarolProgrammeItem,
    CarolSection, ChristmasModeSettings, Event, ChristmasPrayerReport,
)


class CarolProgrammeItemSerializer(serializers.ModelSerializer):
    def validate(self, attrs):
        current = self.instance
        lyrics = attrs.get("lyrics", getattr(current, "lyrics", "")) or ""
        chorus = attrs.get("chorus", getattr(current, "chorus", "")) or ""
        audio_url = attrs.get("audio_url", getattr(current, "audio_url", "")) or ""
        is_published = attrs.get(
            "is_published",
            current.is_published if current is not None
            else CarolProgrammeItem._meta.get_field("is_published").get_default(),
        )
        rights_confirmed = attrs.get(
            "publication_rights_confirmed",
            getattr(current, "publication_rights_confirmed", False),
        )
        if is_published and (lyrics.strip() or chorus.strip() or audio_url.strip()) and not rights_confirmed:
            raise serializers.ValidationError({
                "publication_rights_confirmed": (
                    "Confirm that lyrics and audio are original, public-domain, or appropriately licensed before publishing."
                )
            })
        return attrs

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
            "publication_rights_confirmed", "duration_seconds", "sort_order", "is_published",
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
    event_id = serializers.CharField(source="event.id", read_only=True)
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
            "livestream_url", "is_published", "event_title", "event_id", "event_start_time",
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
                "is_live": False, "is_paused": False, "current_item": None, "organiser_message": "",
                "started_at": None, "ended_at": None,
            }
        return {
            "is_live": state.is_live,
            "is_paused": state.is_paused,
            "current_item": str(state.current_item_id) if state.current_item_id else None,
            "organiser_message": state.organiser_message,
            "started_at": state.started_at,
            "ended_at": state.ended_at,
        }


class CarolProgrammeWriteSerializer(serializers.ModelSerializer):
    event = serializers.PrimaryKeyRelatedField(queryset=Event.objects.all())
    event_id = serializers.CharField(source="event.id", read_only=True)
    event_title = serializers.CharField(source="event.title", read_only=True)
    event_start_time = serializers.DateTimeField(source="event.start_time", read_only=True)
    event_end_time = serializers.DateTimeField(source="event.end_time", read_only=True)
    event_branch_id = serializers.CharField(source="event.branch_id", read_only=True)
    event_schedules = serializers.SerializerMethodField()
    venue = serializers.SerializerMethodField()
    live_state = serializers.SerializerMethodField()

    class Meta:
        model = CarolProgramme
        fields = [
            "id", "event", "slug", "title", "subtitle", "introduction",
            "theme", "livestream_url", "is_published", "is_approved", "approved_at",
            "event_id", "event_title", "event_start_time", "event_end_time",
            "event_branch_id", "event_schedules", "venue", "live_state",
        ]
        read_only_fields = [
            "id", "is_approved", "approved_at", "event_id", "event_title",
            "event_start_time", "event_end_time", "event_branch_id",
            "event_schedules", "venue", "live_state",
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

    def get_live_state(self, programme):
        state = getattr(programme, "live_state", None)
        if state is None:
            return {
                "is_live": False,
                "is_paused": False,
                "current_item": None,
                "organiser_message": "",
                "started_at": None,
                "ended_at": None,
            }
        return {
            "is_live": state.is_live,
            "is_paused": state.is_paused,
            "current_item": str(state.current_item_id) if state.current_item_id else None,
            "organiser_message": state.organiser_message,
            "started_at": state.started_at,
            "ended_at": state.ended_at,
        }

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
        fields = ["is_live", "is_paused", "current_item", "organiser_message", "started_at", "ended_at", "updated_at"]
        read_only_fields = ["started_at", "ended_at", "updated_at"]


class ChristmasModeSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChristmasModeSettings
        fields = [
            "enabled", "snow_enabled", "decorations_enabled",
            "homepage_banner_enabled", "carol_hub_enabled", "countdown_enabled",
            "event_visibility_enabled", "start_date", "end_date",
        ]


from .models import ChristmasOutreachInitiative, ChristmasPrayerSubmission, ChristmasResource


class ChristmasResourceSerializer(serializers.ModelSerializer):
    upload = serializers.PrimaryKeyRelatedField(
        queryset=Upload.objects.filter(category=UploadCategory.MEDIA_CONTENT),
        required=False,
        allow_null=True,
    )
    media_url = serializers.SerializerMethodField()
    external_url = serializers.URLField(source="media_url", required=False, allow_blank=True, write_only=True)

    class Meta:
        model = ChristmasResource
        fields = [
            "id", "programme", "resource_type", "title", "summary", "body",
            "scripture_reference", "media_url", "external_url", "upload",
            "media_permission_confirmed", "published_on", "sort_order", "is_published",
            "created_at", "updated_at",
        ]
        read_only_fields = ["id", "media_url", "created_at", "updated_at"]

    def get_media_url(self, resource):
        if resource.upload_id:
            return UploadSerializer(resource.upload, context=self.context).data["file_url"]
        return resource.media_url

    def validate_programme(self, programme):
        from common.permissions.scoping import user_can_access_branch
        request = self.context.get("request")
        if request and request.user.is_authenticated and not user_can_access_branch(request.user, programme.event.branch_id):
            raise serializers.ValidationError("You cannot manage resources for this chapel branch.")
        return programme

    def validate(self, attrs):
        current = self.instance
        resource_type = attrs.get("resource_type", getattr(current, "resource_type", ""))
        upload = attrs.get("upload", getattr(current, "upload", None))
        media_url = attrs.get("media_url", getattr(current, "media_url", "")) or ""
        is_published = attrs.get("is_published", getattr(current, "is_published", False))
        permission_confirmed = attrs.get(
            "media_permission_confirmed",
            getattr(current, "media_permission_confirmed", False),
        )
        has_media = bool(upload or media_url.strip())
        if is_published and has_media and resource_type in {"AUDIO", "WORSHIP", "VIDEO", "GALLERY"} and not permission_confirmed:
            raise serializers.ValidationError({
                "media_permission_confirmed": (
                    "Confirm publication rights and any required consent for identifiable people before publishing this media."
                )
            })
        return attrs

    def validate_upload(self, upload):
        if upload is None:
            return upload
        request = self.context.get("request")
        if not request or not user_has_media_management_access(request.user):
            raise serializers.ValidationError("Only the authorised Media Unit or Chapel media managers can attach published media.")
        programme = self.initial_data.get("programme")
        if programme:
            from .models import CarolProgramme
            linked = CarolProgramme.objects.filter(pk=programme).select_related("event").first()
            if linked and upload.branch_id and upload.branch_id != linked.event.branch_id:
                raise serializers.ValidationError("The selected media belongs to a different chapel branch.")
        return upload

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
    report_count = serializers.IntegerField(source="reports.count", read_only=True)

    class Meta:
        model = ChristmasPrayerSubmission
        fields = [
            "id", "display_name", "body", "is_anonymous", "allow_public",
            "status", "moderation_note", "created_at", "reviewed_at", "report_count",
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


class ChristmasPrayerReportSerializer(serializers.ModelSerializer):
    prayer_id = serializers.CharField(read_only=True)
    prayer_body = serializers.CharField(source="prayer.body", read_only=True)
    reporter_name = serializers.CharField(source="reporter.full_name", read_only=True)

    class Meta:
        model = ChristmasPrayerReport
        fields = [
            "id", "prayer_id", "prayer_body", "reporter_name",
            "reason", "details", "status", "review_note",
            "created_at", "reviewed_at",
        ]
        read_only_fields = fields


class ChristmasPrayerReportCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChristmasPrayerReport
        fields = ["reason", "details"]

    def validate_reason(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Choose a reason for reporting this prayer.")
        return value[:80]

    def validate_details(self, value):
        return value.strip()[:500]


class ChristmasPrayerReportModerationSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChristmasPrayerReport
        fields = ["status", "review_note"]

    def validate_status(self, value):
        if value not in [ChristmasPrayerReport.Status.REVIEWED, ChristmasPrayerReport.Status.DISMISSED]:
            raise serializers.ValidationError("Choose Reviewed or Dismissed.")
        return value
