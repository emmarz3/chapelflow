from datetime import timedelta

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from apps.attendance.models import AttendanceRecord, AttendanceSession
from common.constants.attendance import AttendanceRequirement
from common.constants.roles import PermissionCodes, Roles
from common.permissions.rbac import HasRolePermission, user_has_completed_required_mfa
from common.permissions.scoping import BranchScopedQuerysetMixin, user_can_access_branch
from common.utils.responses import error_response, success_response
from common.viewsets import StandardModelViewSet

from .models import (
    CarolAnnouncement, CarolLiveState, CarolProgramme, CarolProgrammeItem,
    CarolSection, ChristmasModeSettings, ChristmasOutreachInitiative,
    ChristmasPrayerSubmission, ChristmasPrayerReport, ChristmasResource,
)
from .carol_serializers import (
    CarolAnnouncementSerializer, CarolLiveStateSerializer,
    CarolProgrammePublicSerializer, CarolProgrammeWriteSerializer,
    CarolProgrammeItemSerializer, CarolSectionSerializer,
    ChristmasModeSettingsSerializer, ChristmasOutreachSerializer,
    ChristmasPrayerCreateSerializer, ChristmasPrayerModerationSerializer,
    ChristmasPrayerPublicSerializer, ChristmasPrayerSubmissionSerializer,
    ChristmasPrayerReportSerializer, ChristmasPrayerReportCreateSerializer,
    ChristmasPrayerReportModerationSerializer,
    ChristmasResourceSerializer,
)


def _can_manage_programme(user, programme, permission=PermissionCodes.EVENTS_UPDATE):
    if not user or not user.is_authenticated or not user.is_active:
        return False
    if not user_has_completed_required_mfa(user):
        return False
    if user.get_role_code() != Roles.SUPER_ADMIN and not user.has_perm_code(permission):
        return False
    return user_can_access_branch(user, programme.event.branch_id)



def _notify_carol_announcement(announcement):
    """Queue the branch-scoped notification fan-out after the publish transaction commits."""
    from .tasks import notify_carol_announcement

    transaction.on_commit(
        lambda announcement_id=str(announcement.id): notify_carol_announcement.delay(announcement_id)
    )

def _end_live_carol(programme):
    state = getattr(programme, "live_state", None)
    if state and (state.is_live or state.is_paused):
        state.is_live = False
        state.is_paused = False
        state.ended_at = timezone.now()
        state.save(update_fields=["is_live", "is_paused", "ended_at", "updated_at"])


def _invalidate_programme_approval(programme):
    """Any post-approval programme edit returns the full public booklet to draft."""
    if not (programme.is_approved or programme.is_published):
        return
    programme.is_approved = False
    programme.approved_by = None
    programme.approved_at = None
    programme.is_published = False
    programme.save(update_fields=[
        "is_approved", "approved_by", "approved_at", "is_published", "updated_at",
    ])
    _end_live_carol(programme)


def _set_event_optional(event):
    """Set future Carol sessions to OPTIONAL without rewriting attendance history."""
    sessions = AttendanceSession.objects.filter(
        event_schedule__event=event,
        event_schedule__occurrence_start__gte=timezone.now(),
    )
    unsafe = sessions.filter(attendance_requirement=AttendanceRequirement.REQUIRED).filter(
        Q(records__isnull=False) | Q(is_open=False) | ~Q(state="OPEN")
    ).distinct()
    if unsafe.exists():
        raise ValueError(
            "This event already has a closed or attended REQUIRED session. "
            "Create a fresh event occurrence or resolve the existing session through Chapel attendance administration."
        )
    with transaction.atomic():
        event.attendance_requirement = AttendanceRequirement.OPTIONAL
        event.save(update_fields=["attendance_requirement", "updated_at"])
        sessions.filter(
            attendance_requirement=AttendanceRequirement.REQUIRED,
            is_open=True,
            state="OPEN",
        ).update(attendance_requirement=AttendanceRequirement.OPTIONAL)


class CarolProgrammeViewSet(BranchScopedQuerysetMixin, StandardModelViewSet):
    serializer_class = CarolProgrammeWriteSerializer
    permission_classes = [HasRolePermission]
    branch_field_lookup = "event__branch"
    filterset_fields = ["event", "is_published"]

    permission_action_map = {
        "list": PermissionCodes.EVENTS_VIEW,
        "retrieve": PermissionCodes.EVENTS_VIEW,
        "create": PermissionCodes.EVENTS_CREATE,
        "update": PermissionCodes.EVENTS_UPDATE,
        "partial_update": PermissionCodes.EVENTS_UPDATE,
        "destroy": PermissionCodes.EVENTS_DELETE,
        "public": None,
        "approve": PermissionCodes.EVENTS_UPDATE,
        "live": PermissionCodes.EVENTS_UPDATE,
        "attendance_session": PermissionCodes.ATTENDANCE_CREATE,
        "attendance_report": PermissionCodes.ATTENDANCE_VIEW,
    }

    def get_permissions(self):
        if self.action == "public":
            return [AllowAny()]
        return super().get_permissions()

    def get_base_queryset(self):
        return CarolProgramme.objects.select_related(
            "event", "event__branch", "event__location",
        ).prefetch_related("sections", "announcements").select_related("live_state")

    def get_serializer_class(self):
        if self.action == "public":
            return CarolProgrammePublicSerializer
        return CarolProgrammeWriteSerializer

    def perform_create(self, serializer):
        event = serializer.validated_data["event"]
        if not user_can_access_branch(self.request.user, event.branch_id):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("You cannot manage events in this chapel branch.")
        if not event.is_public:
            from rest_framework.exceptions import ValidationError
            raise ValidationError({"event": "The linked event must be public for the public Carol programme."})
        if serializer.validated_data.get("is_published"):
            from rest_framework.exceptions import ValidationError
            raise ValidationError({"is_published": "Create the programme as a draft, preview it and approve it before publishing."})
        try:
            _set_event_optional(event)
        except ValueError as exc:
            from rest_framework.exceptions import ValidationError
            raise ValidationError({"event": str(exc)}) from exc
        serializer.save(created_by=self.request.user)

    def perform_update(self, serializer):
        programme = self.get_object()
        if not _can_manage_programme(self.request.user, programme):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("You cannot manage this Carol programme.")
        updates = serializer.validated_data
        if updates.get("is_published") is True and not programme.is_approved:
            from rest_framework.exceptions import ValidationError
            raise ValidationError({"is_published": "Approve the programme before publishing it."})
        content_fields = {"event", "slug", "title", "subtitle", "introduction", "theme"}
        if any(field in updates for field in content_fields):
            saved = serializer.save(
                is_approved=False, approved_by=None, approved_at=None, is_published=False,
            )
            _end_live_carol(saved)
        else:
            saved = serializer.save()
            if updates.get("is_published") is False:
                _end_live_carol(saved)

    @action(detail=True, methods=["post"], url_path="approve")
    def approve(self, request, pk=None):
        programme = self.get_object()
        if not _can_manage_programme(request.user, programme, PermissionCodes.EVENTS_UPDATE):
            return error_response("You are not authorised to approve this Carol programme.", status=403)
        if not user_has_completed_required_mfa(request.user):
            return error_response("Complete your required authenticator setup before approving the programme.", status=403)
        from .models import CarolProgrammeItem
        unlicensed_items = CarolProgrammeItem.objects.filter(
            section__programme=programme,
            section__is_published=True,
            is_published=True,
        ).filter(
            Q(lyrics__gt="") | Q(chorus__gt="") | Q(audio_url__gt=""),
            publication_rights_confirmed=False,
        )
        if unlicensed_items.exists():
            return error_response(
                "Confirm that all published lyrics and audio are public-domain, original, or appropriately licensed before approving the programme.",
                status=400,
            )
        if programme.is_published:
            return error_response("Unpublish the programme before approving a new version.", status=409)
        published_sections = programme.sections.filter(is_published=True)
        if not published_sections.exists():
            return error_response("Add and publish at least one official programme section before approval.", status=400)
        if not CarolProgrammeItem.objects.filter(section__in=published_sections, is_published=True).exists():
            return error_response("Add and publish at least one official programme item before approval.", status=400)
        programme.is_approved = True
        programme.approved_by = request.user
        programme.approved_at = timezone.now()
        programme.save(update_fields=["is_approved", "approved_by", "approved_at", "updated_at"])
        return success_response({
            "id": str(programme.id),
            "is_approved": programme.is_approved,
            "approved_at": programme.approved_at,
        }, message="Carol programme approved and ready to publish.")

    @action(detail=False, methods=["get"], url_path=r"public/(?P<slug>[^/.]+)")
    def public(self, request, slug=None):
        seasonal, _ = ChristmasModeSettings.objects.get_or_create(pk=1)
        if not seasonal.carol_hub_enabled or not seasonal.event_visibility_enabled:
            return error_response("The Carol programme is not available yet.", status=404)
        programme = CarolProgramme.objects.filter(
            slug=slug,
            is_published=True,
            is_approved=True,
            event__is_public=True,
            event__branch__is_active=True,
        ).select_related(
            "event", "event__branch", "event__location",
        ).prefetch_related(
            "sections__items", "announcements", "live_state",
        ).first()
        if programme is None:
            return error_response("The Carol programme is not available yet.", status=404)
        return success_response(CarolProgrammePublicSerializer(programme).data)

    @action(detail=True, methods=["post"], url_path="attendance-session")
    def attendance_session(self, request, pk=None):
        """Create or return the Carol's own voluntary attendance session.

        The event schedule row is locked to prevent concurrent administrators
        from creating duplicate sessions for the same Carol occurrence.
        The normal ChapelFlow usher scanner continues to perform all scans.
        """
        from apps.events.models import EventSchedule

        programme = self.get_object()
        if not _can_manage_programme(request.user, programme, PermissionCodes.ATTENDANCE_CREATE):
            return error_response("You are not authorised to open Carol attendance.", status=403)
        if not user_has_completed_required_mfa(request.user):
            return error_response("Complete your required authenticator setup before opening attendance.", status=403)

        now = timezone.now()
        with transaction.atomic():
            schedule = EventSchedule.objects.select_for_update().filter(
                event_id=programme.event_id,
                is_cancelled=False,
                occurrence_start__gte=now - timedelta(days=1),
            ).order_by("occurrence_start").first()
            if schedule is None or schedule.occurrence_end <= now:
                return error_response("No current or upcoming Carol event occurrence is available for check-in.", status=400)

            session = AttendanceSession.objects.select_for_update().filter(
                event_schedule=schedule,
            ).order_by("-opened_at").first()

            if session is None:
                available_fields = {
                    name
                    for field in AttendanceSession._meta.concrete_fields
                    for name in (field.name, field.attname)
                }
                session_values = {
                    "branch_id": programme.event.branch_id,
                    "event_schedule": schedule,
                    "label": programme.title,
                    "attendance_requirement": AttendanceRequirement.OPTIONAL,
                    "window_opens_at": schedule.occurrence_start,
                    "window_closes_at": schedule.occurrence_end,
                    "venue": programme.event.location.name if programme.event.location_id else "",
                    "is_open": True,
                    "state": "OPEN",
                    "opened_at": now,
                    "started_at": now,
                    "created_by": request.user,
                    "opened_by": request.user,
                }
                session_values = {
                    key: value for key, value in session_values.items()
                    if key in available_fields
                }
                session = AttendanceSession.objects.create(**session_values)
            else:
                if session.attendance_requirement == AttendanceRequirement.REQUIRED:
                    if session.records.exists() or not session.is_open or getattr(session, "state", "OPEN") != "OPEN":
                        return error_response(
                            "A historical or compulsory attendance session already exists for this Carol occurrence. "
                            "Do not reuse it; ask Chapel administration to create a new event occurrence.",
                            status=409,
                        )
                    session.attendance_requirement = AttendanceRequirement.OPTIONAL
                    session.save(update_fields=["attendance_requirement"])
                if not session.is_open or getattr(session, "state", "OPEN") != "OPEN":
                    return error_response("The existing Carol attendance session is paused or closed. Resume it through the existing Chapel attendance controls; this action will not bypass that state.", status=409)

        return success_response(
            {
                "id": str(session.id),
                "event_schedule": str(schedule.id),
                "label": getattr(session, "label", programme.title),
                "attendance_requirement": session.attendance_requirement,
                "is_open": session.is_open,
            },
            message="Carol voluntary attendance session is ready. Use the existing ChapelFlow usher QR scanner.",
        )

    @action(detail=True, methods=["get"], url_path="attendance-report")
    def attendance_report(self, request, pk=None):
        """Branch-scoped Carol register built from the existing attendance records."""
        from apps.attendance.serializers import AttendanceRecordSerializer

        programme = self.get_object()
        if not _can_manage_programme(request.user, programme, PermissionCodes.ATTENDANCE_VIEW):
            return error_response("You are not authorised to view Carol attendance.", status=403)
        sessions = AttendanceSession.objects.filter(
            event_schedule__event=programme.event,
        ).select_related("event_schedule").order_by("-opened_at")
        records = AttendanceRecord.objects.filter(
            session__in=sessions,
        ).select_related("member", "member__user", "visitor", "session").order_by("checked_in_at")
        return success_response({
            "event_id": str(programme.event_id),
            "event_title": programme.event.title,
            "sessions": [
                {
                    "id": str(session.id),
                    "schedule_id": str(session.event_schedule_id) if session.event_schedule_id else None,
                    "label": session.label or programme.title,
                    "attendance_requirement": session.attendance_requirement,
                    "is_open": session.is_open,
                    "state": session.state,
                    "opened_at": session.opened_at,
                    "closed_at": session.closed_at,
                    "record_count": session.records.count(),
                }
                for session in sessions
            ],
            "total_check_ins": records.count(),
            "records": [
                {
                    "id": str(record.id),
                    "member_name": record.member.full_name if record.member_id else "",
                    "matric_no": record.member.user.matric_no if record.member_id and record.member.user_id else "",
                    "visitor_name": record.visitor.full_name if record.visitor_id else "",
                    "checked_in_at": record.checked_in_at,
                    "status": record.status,
                    "method": record.method,
                }
                for record in records
            ],
        })

    @action(detail=True, methods=["patch"], url_path="live")
    def live(self, request, pk=None):
        programme = self.get_object()
        if not _can_manage_programme(request.user, programme):
            return error_response("You are not authorised to control this live programme.", status=403)
        serializer = CarolLiveStateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        current_item = serializer.validated_data.get("current_item")
        if current_item and current_item.section.programme_id != programme.id:
            return error_response("The selected programme item belongs to another event.", status=400)
        if current_item and (not current_item.is_published or not current_item.section.is_published):
            return error_response("Only published programme content can be selected for Live Carol.", status=400)
        state, _ = CarolLiveState.objects.get_or_create(programme=programme)
        was_live = state.is_live
        updates = serializer.validated_data
        if updates.get("is_live") is True and not (programme.is_approved and programme.is_published):
            return error_response("Approve and publish the Carol programme before starting Live Carol.", status=409)
        target_item = updates.get("current_item", state.current_item)
        if target_item and (not target_item.is_published or not target_item.section.is_published):
            return error_response("Only a published programme item can be selected for Live Carol.", status=400)
        if updates.get("is_paused") is True and not (updates.get("is_live", state.is_live)):
            return error_response("Start Live Carol before pausing the programme.", status=400)
        for field, value in updates.items():
            setattr(state, field, value)
        state.updated_by = request.user
        if updates.get("is_live") is True and not was_live:
            state.started_at = timezone.now()
            state.ended_at = None
            state.is_paused = False
        elif updates.get("is_live") is False:
            state.ended_at = timezone.now()
            state.is_paused = False
        state.save()
        return success_response(CarolLiveStateSerializer(state).data)


class CarolSectionViewSet(BranchScopedQuerysetMixin, StandardModelViewSet):
    serializer_class = CarolSectionSerializer
    permission_classes = [HasRolePermission]
    branch_field_lookup = "programme__event__branch"
    filterset_fields = ["programme", "is_published"]
    permission_action_map = {
        "list": PermissionCodes.EVENTS_VIEW, "retrieve": PermissionCodes.EVENTS_VIEW,
        "create": PermissionCodes.EVENTS_UPDATE, "update": PermissionCodes.EVENTS_UPDATE,
        "partial_update": PermissionCodes.EVENTS_UPDATE, "destroy": PermissionCodes.EVENTS_UPDATE,
    }

    def get_base_queryset(self):
        return CarolSection.objects.select_related("programme", "programme__event")

    def get_serializer_context(self):
        context = super().get_serializer_context()
        user = self.request.user
        context["include_unpublished"] = bool(
            user and user.is_authenticated and (
                user.get_role_code() == Roles.SUPER_ADMIN
                or user.has_perm_code(PermissionCodes.EVENTS_UPDATE)
            )
        )
        return context

    def perform_create(self, serializer):
        programme = serializer.validated_data["programme"]
        if not _can_manage_programme(self.request.user, programme):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("You cannot manage this programme.")
        section = serializer.save()
        _invalidate_programme_approval(section.programme)

    def perform_update(self, serializer):
        section = self.get_object()
        if not _can_manage_programme(self.request.user, section.programme):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("You cannot manage this programme.")
        section = serializer.save()
        _invalidate_programme_approval(section.programme)

    def perform_destroy(self, instance):
        programme = instance.programme
        instance.delete()
        _invalidate_programme_approval(programme)


class CarolProgrammeItemViewSet(BranchScopedQuerysetMixin, StandardModelViewSet):
    serializer_class = CarolProgrammeItemSerializer
    permission_classes = [HasRolePermission]
    branch_field_lookup = "section__programme__event__branch"
    filterset_fields = ["section", "item_type", "is_published"]
    search_fields = ["title", "lyrics", "scripture_reference", "performer"]

    permission_action_map = {
        "list": PermissionCodes.EVENTS_VIEW, "retrieve": PermissionCodes.EVENTS_VIEW,
        "create": PermissionCodes.EVENTS_UPDATE, "update": PermissionCodes.EVENTS_UPDATE,
        "partial_update": PermissionCodes.EVENTS_UPDATE, "destroy": PermissionCodes.EVENTS_UPDATE,
    }

    def get_base_queryset(self):
        return CarolProgrammeItem.objects.select_related("section", "section__programme", "section__programme__event")

    def perform_create(self, serializer):
        section = serializer.validated_data["section"]
        if not _can_manage_programme(self.request.user, section.programme):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("You cannot manage this programme.")
        item = serializer.save()
        _invalidate_programme_approval(item.section.programme)

    def perform_update(self, serializer):
        item = self.get_object()
        programme = item.section.programme
        if not _can_manage_programme(self.request.user, programme):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("You cannot manage this programme.")
        item = serializer.save()
        _invalidate_programme_approval(item.section.programme)

    def perform_destroy(self, instance):
        programme = instance.section.programme
        instance.delete()
        _invalidate_programme_approval(programme)


class CarolAnnouncementViewSet(BranchScopedQuerysetMixin, StandardModelViewSet):
    serializer_class = CarolAnnouncementSerializer
    permission_classes = [HasRolePermission]
    branch_field_lookup = "programme__event__branch"
    filterset_fields = ["programme", "is_published", "priority"]
    permission_action_map = {
        "list": PermissionCodes.EVENTS_VIEW, "retrieve": PermissionCodes.EVENTS_VIEW,
        "create": PermissionCodes.EVENTS_UPDATE, "update": PermissionCodes.EVENTS_UPDATE,
        "partial_update": PermissionCodes.EVENTS_UPDATE, "destroy": PermissionCodes.EVENTS_UPDATE,
    }

    def get_base_queryset(self):
        return CarolAnnouncement.objects.select_related("programme", "programme__event")

    def perform_create(self, serializer):
        programme = serializer.validated_data["programme"]
        if not _can_manage_programme(self.request.user, programme):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("You cannot publish announcements for this programme.")
        published = serializer.validated_data.get("is_published", False)
        if published and not (programme.is_approved and programme.is_published):
            from rest_framework.exceptions import ValidationError
            raise ValidationError({"is_published": "Approve and publish the Carol programme before sending event announcements."})
        announcement = serializer.save(
            created_by=self.request.user,
            published_at=timezone.now() if published else None,
        )
        if published:
            _notify_carol_announcement(announcement)

    def perform_update(self, serializer):
        announcement = self.get_object()
        if not _can_manage_programme(self.request.user, announcement.programme):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("You cannot update this announcement.")
        updates = serializer.validated_data
        if updates.get("is_published") is True and not announcement.is_published:
            if not (announcement.programme.is_approved and announcement.programme.is_published):
                from rest_framework.exceptions import ValidationError
                raise ValidationError({"is_published": "Approve and publish the Carol programme before sending event announcements."})
            saved = serializer.save(published_at=timezone.now())
            _notify_carol_announcement(saved)
        elif updates.get("is_published") is False:
            serializer.save(published_at=None)
        else:
            serializer.save()


class ChristmasModeSettingsView(APIView):
    permission_classes = [AllowAny]
    permission_action_map = {"patch": PermissionCodes.EVENTS_UPDATE}

    def get(self, request):
        settings, _ = ChristmasModeSettings.objects.get_or_create(pk=1)
        active = settings.enabled
        today = timezone.localdate()
        if settings.start_date and today < settings.start_date:
            active = False
        if settings.end_date and today > settings.end_date:
            active = False
        return success_response({
            **ChristmasModeSettingsSerializer(settings).data,
            "active": active,
        })

    def patch(self, request):
        if not request.user.is_authenticated or request.user.get_role_code() != Roles.SUPER_ADMIN:
            return error_response("Only Super Admin can manage Christmas Mode.", status=403)
        if not user_has_completed_required_mfa(request.user):
            return error_response("Complete your required authenticator setup to manage seasonal settings.", status=403)
        settings, _ = ChristmasModeSettings.objects.get_or_create(pk=1)
        serializer = ChristmasModeSettingsSerializer(settings, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        start_date = serializer.validated_data.get("start_date", settings.start_date)
        end_date = serializer.validated_data.get("end_date", settings.end_date)
        if start_date and end_date and end_date < start_date:
            return error_response("Christmas Mode end date must not be before its start date.", status=400)
        serializer.save(updated_by=request.user)
        return success_response(ChristmasModeSettingsSerializer(settings).data)


class ChristmasResourceViewSet(BranchScopedQuerysetMixin, StandardModelViewSet):
    serializer_class = ChristmasResourceSerializer
    permission_classes = [HasRolePermission]
    branch_field_lookup = "programme__event__branch"
    filterset_fields = ["programme", "resource_type", "is_published"]
    search_fields = ["title", "summary", "body", "scripture_reference"]

    permission_action_map = {
        "list": PermissionCodes.EVENTS_VIEW, "retrieve": PermissionCodes.EVENTS_VIEW,
        "create": PermissionCodes.EVENTS_UPDATE, "update": PermissionCodes.EVENTS_UPDATE,
        "partial_update": PermissionCodes.EVENTS_UPDATE, "destroy": PermissionCodes.EVENTS_UPDATE,
        "public": None,
    }

    def get_permissions(self):
        if self.action == "public":
            return [AllowAny()]
        return super().get_permissions()

    def get_base_queryset(self):
        return ChristmasResource.objects.select_related("programme", "programme__event", "programme__event__branch", "upload")

    @action(detail=False, methods=["get"], url_path="public")
    def public(self, request):
        queryset = ChristmasResource.objects.filter(
            is_published=True,
            programme__is_published=True,
            programme__is_approved=True,
            programme__event__is_public=True,
            programme__event__branch__is_active=True,
        ).select_related("programme", "upload").order_by("sort_order", "-published_on", "created_at")
        programme_id = request.query_params.get("programme")
        if programme_id:
            queryset = queryset.filter(programme_id=programme_id)
        return success_response(ChristmasResourceSerializer(queryset[:100], many=True).data)

    def perform_create(self, serializer):
        programme = serializer.validated_data["programme"]
        if not _can_manage_programme(self.request.user, programme):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("You cannot manage resources for this Carol programme.")
        upload = serializer.validated_data.get("upload")
        if upload is not None or serializer.validated_data.get("media_url"):
            from common.permissions.media import user_has_media_management_access
            if not user_has_media_management_access(self.request.user):
                raise PermissionDenied("Only the authorised Media Unit or Chapel media managers can attach public media.")
            if upload is not None and upload.branch_id and upload.branch_id != programme.event.branch_id:
                raise PermissionDenied("The selected media belongs to a different chapel branch.")
        serializer.save(created_by=self.request.user)

    def perform_update(self, serializer):
        resource = self.get_object()
        if not _can_manage_programme(self.request.user, resource.programme):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("You cannot manage this Carol programme resource.")
        upload = serializer.validated_data.get("upload", resource.upload)
        media_url = serializer.validated_data.get("media_url", resource.media_url)
        if upload is not None or media_url:
            from common.permissions.media import user_has_media_management_access
            if not user_has_media_management_access(self.request.user):
                raise PermissionDenied("Only the authorised Media Unit or Chapel media managers can attach or publish public media.")
            if upload is not None and upload.branch_id and upload.branch_id != resource.programme.event.branch_id:
                raise PermissionDenied("The selected media belongs to a different chapel branch.")
        serializer.save()


class ChristmasOutreachViewSet(BranchScopedQuerysetMixin, StandardModelViewSet):
    serializer_class = ChristmasOutreachSerializer
    permission_classes = [HasRolePermission]
    branch_field_lookup = "branch"
    filterset_fields = ["branch", "is_published"]
    search_fields = ["title", "summary", "details", "location"]

    permission_action_map = {
        "list": PermissionCodes.EVENTS_VIEW, "retrieve": PermissionCodes.EVENTS_VIEW,
        "create": PermissionCodes.EVENTS_UPDATE, "update": PermissionCodes.EVENTS_UPDATE,
        "partial_update": PermissionCodes.EVENTS_UPDATE, "destroy": PermissionCodes.EVENTS_UPDATE,
        "public": None,
    }

    def get_permissions(self):
        if self.action == "public":
            return [AllowAny()]
        return super().get_permissions()

    def get_base_queryset(self):
        return ChristmasOutreachInitiative.objects.select_related("branch", "created_by")

    @action(detail=False, methods=["get"], url_path="public")
    def public(self, request):
        queryset = ChristmasOutreachInitiative.objects.filter(
            is_published=True, branch__is_active=True,
        ).order_by("sort_order", "start_date", "created_at")
        return success_response(ChristmasOutreachSerializer(queryset[:100], many=True).data)

    def perform_create(self, serializer):
        branch = serializer.validated_data["branch"]
        if not user_can_access_branch(self.request.user, branch.id):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("You cannot publish outreach for this chapel branch.")
        if not user_has_completed_required_mfa(self.request.user):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Complete your required authenticator setup before publishing outreach.")
        serializer.save(created_by=self.request.user)

    def perform_update(self, serializer):
        initiative = self.get_object()
        if not user_can_access_branch(self.request.user, initiative.branch_id):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("You cannot update this outreach initiative.")
        if not user_has_completed_required_mfa(self.request.user):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Complete your required authenticator setup before updating outreach.")
        serializer.save()


class ChristmasPrayerSubmissionViewSet(BranchScopedQuerysetMixin, StandardModelViewSet):
    serializer_class = ChristmasPrayerSubmissionSerializer
    permission_classes = [HasRolePermission]
    branch_field_lookup = "branch"
    permission_action_map = {
        "list": PermissionCodes.EVENTS_VIEW,
        "retrieve": PermissionCodes.EVENTS_VIEW,
        "public": None,
        "submit": None,
        "report": None,
        "submissions": PermissionCodes.EVENTS_VIEW,
        "moderate": PermissionCodes.EVENTS_UPDATE,
    }

    def get_permissions(self):
        if self.action == "public":
            return [AllowAny()]
        if self.action in {"submit", "report"}:
            return [IsAuthenticated()]
        return super().get_permissions()

    def get_base_queryset(self):
        return ChristmasPrayerSubmission.objects.select_related("branch", "created_by", "reviewed_by")

    @action(detail=False, methods=["get"], url_path="public")
    def public(self, request):
        queryset = ChristmasPrayerSubmission.objects.filter(
            status=ChristmasPrayerSubmission.Status.APPROVED,
            allow_public=True,
            branch__is_active=True,
        ).order_by("-reviewed_at", "-created_at")[:80]
        return success_response(ChristmasPrayerPublicSerializer(queryset, many=True).data)

    @action(detail=False, methods=["post"], url_path="submit")
    def submit(self, request):
        serializer = ChristmasPrayerCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        branch = getattr(request.user, "branch", None)
        prayer = serializer.save(
            created_by=request.user,
            branch=branch,
            status=ChristmasPrayerSubmission.Status.PENDING,
        )
        return success_response(
            {"id": str(prayer.id), "status": prayer.status},
            message="Your prayer has been submitted privately for Chapel moderation.",
            status=201,
        )

    @action(detail=True, methods=["post"], url_path="report")
    def report(self, request, pk=None):
        prayer = self.get_object()
        if prayer.status != ChristmasPrayerSubmission.Status.APPROVED or not prayer.allow_public:
            return error_response("This prayer is not available for public reporting.", status=404)
        serializer = ChristmasPrayerReportCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        report, created = ChristmasPrayerReport.objects.get_or_create(
            prayer=prayer,
            reporter=request.user,
            defaults=serializer.validated_data,
        )
        if not created:
            return error_response("You have already reported this prayer. The Chapel team can review your existing report.", status=409)
        return success_response(
            {"id": str(report.id), "status": report.status},
            message="Your report has been sent privately to the Chapel moderation team.",
            status=201,
        )

    @action(detail=False, methods=["get"], url_path="submissions")
    def submissions(self, request):
        queryset = self.get_queryset().filter(status=ChristmasPrayerSubmission.Status.PENDING)
        return success_response(ChristmasPrayerSubmissionSerializer(queryset[:100], many=True).data)

    @action(detail=True, methods=["patch"], url_path="moderate")
    def moderate(self, request, pk=None):
        prayer = self.get_object()
        if not user_has_completed_required_mfa(request.user):
            return error_response("Complete your required authenticator setup before moderating prayers.", status=403)
        if not user_can_access_branch(request.user, prayer.branch_id):
            return error_response("You cannot moderate prayers for this chapel branch.", status=403)
        serializer = ChristmasPrayerModerationSerializer(prayer, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data.get("status") == ChristmasPrayerSubmission.Status.APPROVED and not prayer.allow_public:
            return error_response("This prayer cannot be published because the author did not grant public consent.", status=400)
        serializer.save(reviewed_by=request.user, reviewed_at=timezone.now())
        if prayer.status == ChristmasPrayerSubmission.Status.REJECTED:
            prayer.reports.filter(status=ChristmasPrayerReport.Status.OPEN).update(
                status=ChristmasPrayerReport.Status.REVIEWED,
                reviewed_by=request.user,
                reviewed_at=timezone.now(),
                review_note="The prayer was removed from public display.",
            )
        return success_response(ChristmasPrayerSubmissionSerializer(prayer).data)



class ChristmasPrayerReportViewSet(BranchScopedQuerysetMixin, StandardModelViewSet):
    http_method_names = ["get", "patch", "head", "options"]
    serializer_class = ChristmasPrayerReportSerializer
    permission_classes = [HasRolePermission]
    branch_field_lookup = "prayer__branch"
    filterset_fields = ["status", "prayer"]

    permission_action_map = {
        "list": PermissionCodes.EVENTS_VIEW,
        "retrieve": PermissionCodes.EVENTS_VIEW,
        "update": PermissionCodes.EVENTS_UPDATE,
        "partial_update": PermissionCodes.EVENTS_UPDATE,
    }

    def get_base_queryset(self):
        return ChristmasPrayerReport.objects.select_related(
            "prayer", "reporter", "reviewed_by", "prayer__branch",
        )

    def get_serializer_class(self):
        if self.action in {"update", "partial_update"}:
            return ChristmasPrayerReportModerationSerializer
        return ChristmasPrayerReportSerializer

    def perform_update(self, serializer):
        report = self.get_object()
        if not user_has_completed_required_mfa(self.request.user):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Complete your required authenticator setup before reviewing reports.")
        if not user_can_access_branch(self.request.user, report.prayer.branch_id):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("You cannot review this report for another chapel branch.")
        serializer.save(reviewed_by=self.request.user, reviewed_at=timezone.now())
