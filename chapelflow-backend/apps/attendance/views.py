from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from common.viewsets import StandardModelViewSet, StandardReadOnlyModelViewSet
from rest_framework.permissions import IsAuthenticated
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from django.utils import timezone
from django.db import models, transaction
from datetime import date
from uuid import UUID

from apps.members.models import Member, MemberQRCode, is_student_community_member
from common.constants.attendance import AttendanceRequirement
from common.constants.roles import PermissionCodes, Roles
from common.permissions.rbac import HasRolePermission
from common.permissions.scoping import BranchScopedQuerysetMixin, user_can_access_branch
from common.utils.responses import error_response, success_response
from .models import AttendanceCheckpoint, AttendanceCorrection, AttendanceRecord, AttendanceScanAttempt, AttendanceSession, AttendanceSessionState, AttendanceStatus, CheckInDevice, VisitorAttendance
from .serializers import (
    AttendanceRecordSerializer, AttendanceSessionSerializer, CheckInDeviceSerializer,
    KioskCheckInSerializer, ManualCheckInSerializer, OfflineSyncRequestSerializer, OfflineUsherScanSerializer, QRCheckInSerializer,
    StudentUsherCodeSerializer, VisitorAttendanceSerializer,
)
from .services import (
    AttendanceError, issue_checkpoint_token, issue_offline_usher_grant, manual_check_in, qr_check_in, sync_offline_usher_scan,
    student_scan_usher_token, student_submit_checkpoint_code, sync_offline_records,
)
from common.permissions.rbac import user_has_completed_required_mfa
from .throttles import AttendanceCodeIPThrottle, AttendanceCodeUserThrottle
from apps.audit.models import AuditAction
from apps.audit.services import write_audit_log


class AttendanceSessionViewSet(BranchScopedQuerysetMixin, StandardModelViewSet):
    serializer_class = AttendanceSessionSerializer
    permission_classes = [HasRolePermission]
    filterset_fields = ["branch", "is_open", "event_schedule"]
    permission_action_map = {
        "list": PermissionCodes.ATTENDANCE_VIEW, "retrieve": PermissionCodes.ATTENDANCE_VIEW,
        "monthly_report": PermissionCodes.ATTENDANCE_VIEW,
        "create": PermissionCodes.ATTENDANCE_CREATE, "update": PermissionCodes.ATTENDANCE_CREATE,
        "partial_update": PermissionCodes.ATTENDANCE_CREATE, "destroy": PermissionCodes.ATTENDANCE_CREATE,
        "close": PermissionCodes.ATTENDANCE_CREATE,
        "pause": PermissionCodes.ATTENDANCE_CREATE,
        "resume": PermissionCodes.ATTENDANCE_CREATE,
        "set_member_stats_exclusion": PermissionCodes.ATTENDANCE_CREATE,
    }

    def get_base_queryset(self):
        return AttendanceSession.objects.select_related("branch", "event_schedule", "event_schedule__event")

    def perform_create(self, serializer):
        # Explicit session choice wins. When an event-linked session omits the
        # field, snapshot the event default now so later event edits cannot
        # silently rewrite this occurrence's attendance rules.
        requirement = self.request.data.get("attendance_requirement")
        schedule = serializer.validated_data.get("event_schedule")
        if requirement is None:
            requirement = (
                schedule.event.attendance_requirement
                if schedule is not None
                else AttendanceRequirement.REQUIRED
            )
        serializer.save(attendance_requirement=requirement)

    @action(detail=False, methods=["get"], url_path="monthly-report")
    def monthly_report(self, request):
        """Return compulsory compliance and voluntary participation for one month."""
        from common.constants.roles import Roles
        if request.user.get_role_code() not in {
            Roles.SUPER_ADMIN, Roles.CHAPEL_ADMIN, Roles.CHAPLAIN, Roles.STUDENT_CHAPLAIN,
        }:
            return error_response("This attendance report is restricted to Chapel leadership.", status=403)
        month_value = request.query_params.get("month", "")
        branch_id = request.query_params.get("branch", "")
        try:
            year, month = (int(part) for part in month_value.split("-", 1))
            period_start = date(year, month, 1)
            period_end = date(year + (month == 12), 1 if month == 12 else month + 1, 1)
        except (TypeError, ValueError):
            return error_response("month must use YYYY-MM format.", status=400)
        if not branch_id:
            return error_response("branch is required.", status=400)
        try:
            branch_id = UUID(branch_id)
        except (TypeError, ValueError):
            return error_response("branch must be a valid chapel branch ID.", status=400)
        if not user_can_access_branch(request.user, branch_id):
            return error_response("Attendance report not found.", status=404)

        report_now = timezone.now()
        sessions = list(self.filter_queryset(self.get_queryset()).filter(
            branch_id=branch_id,
            exclude_from_member_stats=False,
        ).filter(
            models.Q(state=AttendanceSessionState.CLOSED)
            | models.Q(is_open=False)
            | models.Q(window_closes_at__lt=report_now)
        ).select_related("event_schedule", "event_schedule__event"))
        period_sessions = []
        required_sessions = []
        voluntary_sessions = []
        sunday_sessions = []
        for session in sessions:
            service_time = session.window_opens_at or session.opened_at
            service_date = timezone.localtime(service_time).date()
            if period_start <= service_date < period_end:
                period_sessions.append((session, service_date))
                if session.attendance_requirement == AttendanceRequirement.REQUIRED:
                    required_sessions.append((session, service_date))
                    if service_date.weekday() == 6:
                        sunday_sessions.append((session, service_date))
                else:
                    voluntary_sessions.append((session, service_date))

        from apps.members.models import CommunityClassification, Member, MembershipStatus
        students = list(Member.objects.filter(
            branch_id=branch_id,
            membership_status__in=[MembershipStatus.ACTIVE, MembershipStatus.PENDING],
        ).filter(models.Q(community=CommunityClassification.STUDENT) | models.Q(community__isnull=True) | models.Q(community=""))
          .select_related("department", "user").order_by("academic_level", "last_name", "first_name"))
        session_ids = [session.id for session, _ in period_sessions]
        attendance = AttendanceRecord.objects.filter(
            session_id__in=session_ids,
            member_id__in=[student.id for student in students],
        ).values_list("session_id", "member_id", "status", "checked_in_at")
        by_student = {}
        for session_id, member_id, status, checked_in_at in attendance:
            by_student.setdefault(str(member_id), {})[str(session_id)] = {
                "status": status,
                "checked_in_at": checked_in_at,
            }

        services = [{
            "id": str(session.id),
            "date": service_date.isoformat(),
            "title": session.label or (session.event_schedule.event.title if session.event_schedule_id else "Chapel service"),
            "is_sunday": service_date.weekday() == 6,
            "attendance_requirement": session.attendance_requirement,
        } for session, service_date in period_sessions]

        optional_session_ids = [session.id for session, _ in voluntary_sessions]
        voluntary_checkins_by_session = dict(
            AttendanceRecord.objects.filter(
                session_id__in=optional_session_ids,
                status__in=[AttendanceStatus.PRESENT, AttendanceStatus.LATE],
            ).values("session_id").annotate(check_ins=models.Count("id")).values_list("session_id", "check_ins")
        )
        voluntary_attendees_by_session = {}
        for record in AttendanceRecord.objects.filter(
            session_id__in=optional_session_ids,
            member_id__in=[student.id for student in students],
            status__in=[AttendanceStatus.PRESENT, AttendanceStatus.LATE],
        ).select_related("member", "member__department", "member__user").order_by("member__last_name", "member__first_name"):
            member = record.member
            voluntary_attendees_by_session.setdefault(str(record.session_id), []).append({
                "id": str(member.id),
                "name": member.full_name,
                "identifier": member.user.matric_no if member.user_id else "",
                "department": member.department.name if member.department_id else "",
                "level": member.academic_level or "",
                "status": record.status,
            })
        voluntary_events = [{
            "id": str(session.id),
            "date": service_date.isoformat(),
            "title": session.label or (session.event_schedule.event.title if session.event_schedule_id else "Voluntary chapel activity"),
            "check_ins": voluntary_checkins_by_session.get(session.id, 0),
            "attendees": voluntary_attendees_by_session.get(str(session.id), []),
        } for session, service_date in voluntary_sessions]
        voluntary_check_ins = sum(item["check_ins"] for item in voluntary_events)
        daily_voluntary_activity = {}
        for event in voluntary_events:
            daily_voluntary_activity[event["date"]] = daily_voluntary_activity.get(event["date"], 0) + event["check_ins"]
        voluntary_participation_trend = [
            {"date": activity_date, "check_ins": check_ins}
            for activity_date, check_ins in sorted(daily_voluntary_activity.items())
        ]

        student_rows = []
        for student in students:
            records = by_student.get(str(student.id), {})
            required_attended = sum(
                1 for service in required_sessions
                if records.get(str(service[0].id), {}).get("status") in {"PRESENT", "LATE"}
            )
            required_excused = sum(
                1 for service in required_sessions
                if records.get(str(service[0].id), {}).get("status") == "EXCUSED"
            )
            denominator = max(0, len(required_sessions) - required_excused)
            voluntary_attended = sum(
                1 for service in voluntary_sessions
                if records.get(str(service[0].id), {}).get("status") in {"PRESENT", "LATE"}
            )
            missed_sundays = [
                service[1].isoformat() for service in sunday_sessions
                if records.get(str(service[0].id), {}).get("status") not in {"PRESENT", "LATE", "EXCUSED"}
            ]
            checked_in = [
                record["checked_in_at"] for record in records.values()
                if record["status"] in {"PRESENT", "LATE"} and record["checked_in_at"]
            ]
            student_rows.append({
                "id": str(student.id), "name": student.full_name,
                "identifier": student.user.matric_no if student.user_id else "",
                "email": student.email, "phone": student.phone_number,
                "programme": student.department.name if student.department_id else "",
                "department": student.department.name if student.department_id else "",
                "level": student.academic_level or "", "status": student.membership_status,
                "attendance_percentage": round(required_attended * 100 / denominator, 1) if denominator else None,
                "attended_services": required_attended, "total_services": denominator,
                "voluntary_sessions_attended": voluntary_attended,
                "total_recorded_participation": required_attended + voluntary_attended,
                "last_seen": max(checked_in).isoformat() if checked_in else "",
                "missed_sunday_services": missed_sundays,
                "service_attendance": {service_id: data["status"] for service_id, data in records.items()},
            })
        return success_response({
            "month": month_value, "branch_id": branch_id,
            "services": services,
            "students": student_rows,
            "sunday_absentees": [student for student in student_rows if student["missed_sunday_services"]],
            "compulsory_session_count": len(required_sessions),
            "voluntary_session_count": len(voluntary_sessions),
            "voluntary_check_ins": voluntary_check_ins,
            "voluntary_events": sorted(voluntary_events, key=lambda item: item["check_ins"], reverse=True),
            "voluntary_participation_trend": voluntary_participation_trend,
        })

    @action(detail=True, methods=["post"], url_path="member-stats-exclusion")
    def set_member_stats_exclusion(self, request, pk=None):
        """Exclude or restore one completed session in every member's attendance totals.

        Raw attendance records, check-ins, and corrections are never deleted.
        Only the member-facing reporting baseline changes.
        """
        if request.user.get_role_code() != Roles.SUPER_ADMIN:
            return error_response("Only the Super Admin can reset attendance totals for everyone.", status=403)
        if not user_has_completed_required_mfa(request.user):
            return error_response("Complete multi-factor authentication before changing attendance totals.", status=403)

        excluded = request.data.get("excluded")
        if not isinstance(excluded, bool):
            return error_response("excluded must be true or false.", status=400)
        reason = request.data.get("reason")
        reason = reason.strip() if isinstance(reason, str) else ""
        if not reason or len(reason) > 500:
            return error_response("Enter a reason of up to 500 characters.", status=400)

        session = self.get_object()
        now = timezone.now()
        is_completed = (
            session.state == AttendanceSessionState.CLOSED
            or not session.is_open
            or bool(session.window_closes_at and session.window_closes_at <= now)
        )
        if excluded and not is_completed:
            return error_response("Only a completed attendance session can be excluded from member totals.", status=400)

        with transaction.atomic():
            locked_session = AttendanceSession.objects.select_for_update().get(pk=session.pk)
            if locked_session.exclude_from_member_stats == excluded:
                return success_response(
                    AttendanceSessionSerializer(locked_session).data,
                    message="This session already has the requested attendance reporting status.",
                )

            affected_members = locked_session.records.filter(
                member__isnull=False,
            ).values("member_id").distinct().count()
            locked_session.exclude_from_member_stats = excluded
            if excluded:
                locked_session.member_stats_excluded_at = now
                locked_session.member_stats_excluded_by = request.user
                locked_session.member_stats_exclusion_reason = reason
                update_fields = [
                    "exclude_from_member_stats", "member_stats_excluded_at",
                    "member_stats_excluded_by", "member_stats_exclusion_reason",
                ]
            else:
                # Keep the last exclusion metadata for context; the audit trail
                # records both the exclusion and restoration actions.
                update_fields = ["exclude_from_member_stats"]
            locked_session.save(update_fields=update_fields)

        write_audit_log(
            AuditAction.UPDATE,
            "attendance.AttendanceSession",
            locked_session.id,
            user=request.user,
            metadata={
                "transition": "member_stats_excluded" if excluded else "member_stats_restored",
                "reason": reason,
                "affected_members": affected_members,
                "records_preserved": True,
            },
        )
        return success_response(
            AttendanceSessionSerializer(locked_session).data,
            message=(
                "This session is now excluded from every student's attendance totals."
                if excluded
                else "This session has been restored to students' attendance totals."
            ),
        )

    def destroy(self, request, *args, **kwargs):
        session = self.get_object()
        if session.records.exists():
            return error_response(
                "This attendance session cannot be deleted because it has attendance records.",
                status=400,
            )
        return super().destroy(request, *args, **kwargs)
    
    @action(detail=True, methods=["post"])
    def close(self, request, pk=None):
        """
        POST /api/v1/attendance/sessions/{id}/close/
        
        Closes attendance session, preventing further normal check-ins.
        Optionally generates absence records for registered members who
        didn't check in (if session is event-linked).
        """
        session = self.get_object()
        
        if not session.is_open:
            return error_response("Session already closed.", status=400)
        
        session.is_open = False
        session.state = AttendanceSessionState.CLOSED
        session.closed_at = timezone.now()
        session.save(update_fields=["is_open", "state", "closed_at"])
        from apps.audit.models import AuditAction
        from apps.audit.services import write_audit_log
        write_audit_log(AuditAction.UPDATE, "attendance.AttendanceSession", session.id,
                        user=request.user, metadata={"transition": "closed"})
        
        # Optional: Generate absences for no-shows (event-linked sessions only)
        generate_absences = request.data.get("generate_absences", False)
        if generate_absences and session.event_schedule:
            from .services import generate_absences_for_session
            result = generate_absences_for_session(session)
            return success_response(
                AttendanceSessionSerializer(session).data,
                message=f"Session closed. {result['absences_created']} absence records generated."
            )
        
        return success_response(AttendanceSessionSerializer(session).data, message="Session closed.")

    @action(detail=True, methods=["post"])
    def pause(self, request, pk=None):
        session = self.get_object()
        if not session.is_open or session.state != AttendanceSessionState.OPEN:
            return error_response("Only an open attendance session can be paused.", status=400)
        session.state = AttendanceSessionState.PAUSED
        session.save(update_fields=["state"])
        from apps.audit.models import AuditAction
        from apps.audit.services import write_audit_log
        write_audit_log(AuditAction.UPDATE, "attendance.AttendanceSession", session.id,
                        user=request.user, metadata={"transition": "paused"})
        return success_response(AttendanceSessionSerializer(session).data, message="Attendance paused.")

    @action(detail=True, methods=["post"])
    def resume(self, request, pk=None):
        session = self.get_object()
        if not session.is_open or session.state != AttendanceSessionState.PAUSED:
            return error_response("Only a paused attendance session can be resumed.", status=400)
        session.state = AttendanceSessionState.OPEN
        session.save(update_fields=["state"])
        from apps.audit.models import AuditAction
        from apps.audit.services import write_audit_log
        write_audit_log(AuditAction.UPDATE, "attendance.AttendanceSession", session.id,
                        user=request.user, metadata={"transition": "resumed"})
        return success_response(AttendanceSessionSerializer(session).data, message="Attendance resumed.")


class AttendanceRecordViewSet(BranchScopedQuerysetMixin, StandardReadOnlyModelViewSet):
    """
    Records are created only through the check-in/sync endpoints below,
    never directly, so duplicate-prevention and validation are always applied.

    Phase 1 fix: moved onto the shared scoping mixin (was hand-rolled
    branch-only scoping, missing Chaplain's org-wide visibility — same
    class of gap as VisitorAttendanceViewSet below).
    """
    serializer_class = AttendanceRecordSerializer
    permission_classes = [HasRolePermission]
    filterset_fields = ["session", "member", "method"]
    permission_action_map = {
        "list": PermissionCodes.ATTENDANCE_VIEW,
        "retrieve": PermissionCodes.ATTENDANCE_VIEW,
        "analytics": PermissionCodes.ATTENDANCE_VIEW,
        "member_history": PermissionCodes.ATTENDANCE_VIEW,
        "check_out": PermissionCodes.ATTENDANCE_CREATE,
        "correct": PermissionCodes.ATTENDANCE_CREATE,
    }
    branch_field_lookup = "session__branch"

    def get_base_queryset(self):
        return AttendanceRecord.objects.select_related("session", "member", "device")

    @action(detail=False, methods=["get"])
    def analytics(self, request):
        """GET /api/v1/attendance-records/analytics/?days=90 -- spec Phase 8 attendance analytics, scoped to the caller."""
        from .services import attendance_analytics
        days = int(request.query_params.get("days", 90))
        return success_response(attendance_analytics(self.filter_queryset(self.get_queryset()), days=days))

    @action(detail=False, methods=["get"], url_path="member-history")
    def member_history(self, request):
        """GET /api/v1/attendance-records/member-history/?member_id=... -- spec Phase 8 member attendance history, scoped to the caller."""
        from .services import member_attendance_history
        member_id = request.query_params.get("member_id")
        if not member_id:
            return error_response("member_id is required.", status=400)
        return success_response(member_attendance_history(self.filter_queryset(self.get_queryset()), member_id))
    
    @action(detail=True, methods=["post"], url_path="check-out")
    def check_out(self, request, pk=None):
        """
        POST /api/v1/attendance/records/{id}/check-out/
        
        Phase 7 enhancement: Check-out tracking for duration calculation.
        Validates check-out time >= check-in time (server-controlled).
        """
        record = self.get_object()
        
        if record.checked_out_at:
            return error_response("Already checked out.", status=400)
        
        record.checked_out_at = timezone.now()
        record.save(update_fields=["checked_out_at"])
        
        return success_response(AttendanceRecordSerializer(record).data, message="Checked out successfully.")

    @action(detail=True, methods=["post"])
    def correct(self, request, pk=None):
        """Correct a status only with an immutable reason and audit entry."""
        from .serializers import AttendanceCorrectionSerializer
        record = self.get_object()
        serializer = AttendanceCorrectionSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response("Validation failed.", serializer.errors, status=400)
        new_status = serializer.validated_data["status"]
        if record.session.attendance_requirement == AttendanceRequirement.OPTIONAL and new_status == "ABSENT":
            return error_response("Optional sessions cannot record non-attendance as an absence.", status=400)
        if record.status == new_status:
            return error_response("The attendance status is already set to that value.", status=400)
        correction = AttendanceCorrection.objects.create(
            record=record, previous_status=record.status, new_status=new_status,
            reason=serializer.validated_data["reason"], corrected_by=request.user,
        )
        record.status = new_status
        record.save(update_fields=["status"])
        from apps.audit.models import AuditAction
        from apps.audit.services import write_audit_log
        write_audit_log(
            AuditAction.UPDATE, "attendance.AttendanceRecord", record.id, user=request.user,
            metadata={"correction_id": str(correction.id), "previous_status": correction.previous_status,
                      "new_status": correction.new_status, "reason": correction.reason},
        )
        return success_response(AttendanceRecordSerializer(record).data, message="Attendance corrected.")


class AttendanceScanAttemptViewSet(BranchScopedQuerysetMixin, StandardReadOnlyModelViewSet):
    """Read-only, token-redacted scan outcomes for authorized administrators."""
    permission_classes = [HasRolePermission]
    permission_action_map = {"list": PermissionCodes.ATTENDANCE_VIEW, "retrieve": PermissionCodes.ATTENDANCE_VIEW}
    branch_field_lookup = "session__branch"

    class ScanAttemptSerializer(serializers.ModelSerializer):
        student_name = serializers.CharField(source="student.full_name", read_only=True, allow_null=True)
        matric_no = serializers.CharField(source="student.user.matric_no", read_only=True, allow_null=True)

        class Meta:
            model = AttendanceScanAttempt
            fields = ["id", "session", "checkpoint", "student", "student_name", "matric_no", "result", "created_at"]
            read_only_fields = fields

    serializer_class = ScanAttemptSerializer
    filterset_fields = ["session", "checkpoint", "result"]

    def get_base_queryset(self):
        return AttendanceScanAttempt.objects.select_related("session", "checkpoint", "student")


class CheckInDeviceViewSet(BranchScopedQuerysetMixin, StandardModelViewSet):
    serializer_class = CheckInDeviceSerializer
    permission_classes = [HasRolePermission]
    filterset_fields = ["branch", "is_active"]
    permission_action_map = {
        "list": PermissionCodes.ATTENDANCE_VIEW, "retrieve": PermissionCodes.ATTENDANCE_VIEW,
        "create": PermissionCodes.ATTENDANCE_CREATE, "update": PermissionCodes.ATTENDANCE_CREATE,
        "partial_update": PermissionCodes.ATTENDANCE_CREATE, "destroy": PermissionCodes.ATTENDANCE_CREATE,
        "rotate_secret": PermissionCodes.ATTENDANCE_CREATE,
        "revoke": PermissionCodes.ATTENDANCE_CREATE,
    }

    def get_base_queryset(self):
        return CheckInDevice.objects.select_related("branch")

    @action(detail=True, methods=["post"], url_path="rotate-secret")
    def rotate_secret(self, request, pk=None):
        """
        POST /api/v1/check-in-devices/{id}/rotate-secret/
        Spec Phase 8: device credential rotation, independent of any user
        account. Returns the new secret ONCE, in plaintext, exactly like
        apps.members.MemberQRCode.regenerate() -- it is never stored or
        retrievable again after this response; only its hash persists.
        """
        import secrets
        device = self.get_object()
        new_secret = secrets.token_urlsafe(32)
        device.set_secret(new_secret)
        device.is_active = True
        device.save(update_fields=["secret_hash", "is_active"])
        return success_response(
            {"device_id": str(device.id), "device_secret": new_secret},
            message="Store this secret securely on the device now -- it will not be shown again.",
        )

    @action(detail=True, methods=["post"])
    def revoke(self, request, pk=None):
        """POST /api/v1/check-in-devices/{id}/revoke/ -- immediately blocks this device from checking anyone in, without touching any user account."""
        device = self.get_object()
        device.is_active = False
        device.save(update_fields=["is_active"])
        return success_response(CheckInDeviceSerializer(device).data, message="Device revoked.")


class VisitorAttendanceViewSet(BranchScopedQuerysetMixin, StandardModelViewSet):
    """Phase 1 fix: same de-duplication/Chaplain-scope fix as AttendanceRecordViewSet above."""
    serializer_class = VisitorAttendanceSerializer
    permission_classes = [HasRolePermission]
    filterset_fields = ["session", "follow_up_status"]
    permission_action_map = {
        "list": PermissionCodes.ATTENDANCE_VIEW, "retrieve": PermissionCodes.ATTENDANCE_VIEW,
        "create": PermissionCodes.ATTENDANCE_CREATE, "update": PermissionCodes.ATTENDANCE_CREATE,
        "partial_update": PermissionCodes.ATTENDANCE_CREATE, "destroy": PermissionCodes.ATTENDANCE_CREATE,
    }
    branch_field_lookup = "session__branch"

    def get_base_queryset(self):
        return VisitorAttendance.objects.select_related("session", "invited_by")


class QRCheckInView(APIView):
    """Staff-only legacy scan of a member's personal QR.

    Students cannot use this endpoint; self-attendance is exclusively the
    live usher-token endpoint below.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if request.user.get_role_code() == "MEMBER":
            return error_response("Students must scan a live usher QR code to record attendance.", status=403)
        serializer = QRCheckInSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        session = AttendanceSession.objects.filter(id=data["session_id"]).first()
        if not session or not user_can_access_branch(request.user, session.branch_id):
            return error_response("Attendance session not found.", status=404)

        device = None
        if data.get("device_id"):
            device = CheckInDevice.objects.filter(id=data["device_id"]).first()

        try:
            record, created = qr_check_in(
                token=data["token"], session=session, device=device, checked_in_by=request.user,
            )
        except AttendanceError as exc:
            return error_response(str(exc), status=400)

        message = "Checked in successfully." if created else "Already checked in for this session."
        return success_response(AttendanceRecordSerializer(record).data, message=message, status=201 if created else 200)


class UsherCheckpointTokenView(APIView):
    """Return only the logged-in usher's live QR for the current service."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        is_usher_role = request.user.get_role_code() in {Roles.ATTENDANCE_USHER, Roles.SUPER_ADMIN}
        if not is_usher_role:
            from apps.volunteers.services import is_active_usher

            is_usher_role = is_active_usher(request.user)
        if not is_usher_role:
            return error_response("This attendance checkpoint is restricted to usher accounts.", status=403)
        if not user_has_completed_required_mfa(request.user):
            return error_response("Set up your authenticator before using the usher checkpoint.", status=403)
        requested_session_id = request.query_params.get("session_id", "").strip()
        if requested_session_id:
            from uuid import UUID
            try:
                session_uuid = UUID(requested_session_id)
            except (TypeError, ValueError, AttributeError):
                return error_response("session_id must be a valid attendance session ID.", status=400)
            session = AttendanceSession.objects.select_related("branch").filter(
                pk=session_uuid,
            ).first()
            if session is None or not user_can_access_branch(request.user, session.branch_id):
                return error_response("Attendance session not found.", status=404)
            if not session.is_open or session.state != AttendanceSessionState.OPEN:
                return error_response("The selected attendance session is not open.", status=409)
        else:
            session = AttendanceSession.objects.filter(
                branch_id=request.user.branch_id,
                is_open=True,
                state=AttendanceSessionState.OPEN,
            ).order_by("-opened_at").first()
            if not session:
                return error_response("No attendance session is currently open.", status=404)
        try:
            checkpoint, _ = AttendanceCheckpoint.objects.get_or_create(session=session, usher=request.user)
            token = issue_checkpoint_token(checkpoint)
        except AttendanceError as exc:
            return error_response(str(exc), status=400)
        return success_response({
            "checkpoint_id": str(checkpoint.id),
            "checkpoint_name": request.user.full_name or "Attendance checkpoint",
            "successful_scans": AttendanceRecord.objects.filter(checkpoint=checkpoint).count(),
            "session": AttendanceSessionSerializer(session).data,
            "offline_grant": issue_offline_usher_grant(checkpoint),
            **token,
        })


class OfflineUsherScanView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "sync"

    def post(self, request):
        if not user_has_completed_required_mfa(request.user):
            return error_response("Set up your authenticator before synchronizing scans.", status=403)
        serializer = OfflineUsherScanSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            record, created = sync_offline_usher_scan(user=request.user, **serializer.validated_data)
        except AttendanceError as exc:
            return error_response(str(exc), status=400)
        return success_response({"record": AttendanceRecordSerializer(record).data,
                                 "result": "recorded" if created else "duplicate"},
                                status=201 if created else 200)


class StudentUsherScanView(APIView):
    """Record the authenticated student's scan of an usher's live QR token."""
    permission_classes = [IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "attendance_scan"

    def post(self, request):
        member = Member.objects.filter(user=request.user).first()
        if request.user.get_role_code() != Roles.MEMBER or not is_student_community_member(member):
            return error_response("Attendance is available only to student accounts.", status=403)
        from .serializers import StudentUsherScanSerializer
        serializer = StudentUsherScanSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            record, created = student_scan_usher_token(
                token=serializer.validated_data["token"], user=request.user,
            )
        except AttendanceError as exc:
            return error_response(str(exc), status=400)
        return success_response(
            {"record": AttendanceRecordSerializer(record).data, "result": "recorded" if created else "duplicate"},
            message="Attendance recorded." if created else "Attendance has already been recorded.",
            status=201 if created else 200,
        )


class StudentUsherCodeView(APIView):
    """Record a student check-in using the usher's short rotating code."""
    permission_classes = [IsAuthenticated]
    throttle_classes = [AttendanceCodeUserThrottle, AttendanceCodeIPThrottle]

    def post(self, request):
        serializer = StudentUsherCodeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        session = AttendanceSession.objects.filter(id=serializer.validated_data["session_id"]).first()
        if not session:
            return error_response("Attendance session not found.", status=404)
        try:
            record, created = student_submit_checkpoint_code(
                code=serializer.validated_data["code"], session=session, user=request.user,
            )
        except AttendanceError as exc:
            write_audit_log(AuditAction.ATTENDANCE_CODE_REJECTED, "attendance.session", str(session.id),
                            metadata={"reason": "invalid_or_ineligible"}, user=request.user)
            return error_response(str(exc), status=400)
        return success_response(
            {"record": AttendanceRecordSerializer(record).data, "result": "recorded" if created else "duplicate"},
            message="Attendance recorded." if created else "Attendance has already been recorded.",
            status=201 if created else 200,
        )


class StudentUsherCodeSyncView(APIView):
    """Reject legacy queued student codes: client timestamps cannot prove presence."""
    permission_classes = [IsAuthenticated]

    def post(self, request):
        return error_response("Offline student codes cannot verify attendance. Scan the live usher QR or enter the current code while online.", status=410)


class ManualCheckInView(APIView):
    """POST /api/v1/attendance/manual/"""
    permission_classes = [HasRolePermission]
    permission_action_map = {"post": PermissionCodes.ATTENDANCE_CREATE}

    def post(self, request):
        serializer = ManualCheckInSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        session = AttendanceSession.objects.filter(id=data["session_id"]).first()
        if not session or not user_can_access_branch(request.user, session.branch_id):
            return error_response("Attendance session not found.", status=404)

        member = Member.objects.filter(id=data["member_id"], branch_id=session.branch_id).first()
        if not member:
            return error_response("Member not found in this branch.", status=404)

        record, created = manual_check_in(member=member, session=session, checked_in_by=request.user)
        message = "Checked in successfully." if created else "Already checked in for this session."
        return success_response(AttendanceRecordSerializer(record).data, message=message, status=201 if created else 200)


class KioskCheckInView(APIView):
    """POST /api/v1/attendance/check-in/  (device-authenticated kiosk endpoint)"""
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = KioskCheckInSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        session = AttendanceSession.objects.filter(id=data["session_id"]).first()
        if not session:
            return error_response("Attendance session not found.", status=404)

        # Deliberately NOT filtering by is_active here: kiosk_check_in()
        # itself must be the one to reject an inactive device (with a
        # clear "deactivated" error) rather than this view silently
        # treating an inactive device the same as a nonexistent one.
        device = CheckInDevice.objects.filter(id=data["device_id"]).first()
        if device is None:
            return error_response("Device not found.", status=404)

        from .services import kiosk_check_in
        try:
            record, created = kiosk_check_in(
                token=data["token"], session=session, device=device, device_secret=data["device_secret"],
            )
        except AttendanceError as exc:
            return error_response(str(exc), status=400)

        message = "Checked in successfully." if created else "Already checked in for this session."
        return success_response(AttendanceRecordSerializer(record).data, message=message, status=201 if created else 200)


class OfflineSyncView(APIView):
    """
    POST /api/v1/attendance/sync/

    Idempotent: safe to call repeatedly with the same records (e.g. after
    a dropped connection). Each record's client_record_id determines
    whether it's a new record or a no-op re-submission.
    """
    permission_classes = [HasRolePermission]
    permission_action_map = {"post": PermissionCodes.ATTENDANCE_CREATE}
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "sync"

    def post(self, request):
        serializer = OfflineSyncRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        branch_id = request.user.branch_id
        from common.constants.roles import Roles
        if request.user.role in Roles.GLOBAL_SCOPE_ROLES:
            # Global roles must specify which branch this offline batch belongs to
            # via the first record's session; validated per-record in the service.
            branch = None
        else:
            from apps.organizations.models import Branch
            branch = Branch.objects.filter(id=branch_id).first()
            if not branch:
                return error_response("No branch assigned to this account.", status=403)

        if branch is None:
            # Resolve branch from the sessions referenced in the payload (super admin path).
            from .models import AttendanceSession as Sess
            session_ids = {r["session_id"] for r in serializer.validated_data["records"]}
            branches = set(Sess.objects.filter(id__in=session_ids).values_list("branch_id", flat=True))
            if len(branches) != 1:
                return error_response("Offline batch must belong to a single branch.", status=400)
            from apps.organizations.models import Branch
            branch = Branch.objects.get(id=branches.pop())

        results = sync_offline_records(
            records=serializer.validated_data["records"], branch=branch, submitted_by=request.user,
        )
        return success_response({"results": results}, message="Sync processed.")


class MemberAttendancePassView(APIView):
    """Return the authenticated member's display-safe attendance pass state."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        member = Member.objects.select_related("department").filter(user=request.user).first()
        if request.user.get_role_code() != Roles.MEMBER or not is_student_community_member(member):
            return error_response("This pass is available only to student accounts.", status=403)
        # Match the usher checkpoint selector exactly. A paused session may
        # retain is_open=True for administration, but it must never be offered
        # as the target for a rotating attendance code.
        session = (
            AttendanceSession.objects.select_related("event_schedule__event").filter(
                branch=member.branch,
                is_open=True,
                state=AttendanceSessionState.OPEN,
            )
            .order_by("-opened_at")
            .first()
        )
        now = timezone.now()
        completed_sessions = AttendanceSession.objects.filter(
            branch=member.branch,
            exclude_from_member_stats=False,
            attendance_requirement=AttendanceRequirement.REQUIRED,
        ).filter(
            models.Q(state=AttendanceSessionState.CLOSED)
            | models.Q(is_open=False)
            | models.Q(window_closes_at__lt=now)
        )
        completed_session_ids = completed_sessions.values_list("id", flat=True)
        member_session_records = AttendanceRecord.objects.filter(
            member=member,
            session_id__in=completed_session_ids,
        )
        attended_services = member_session_records.filter(
            status__in=["PRESENT", "LATE"],
        ).values("session_id").distinct().count()
        excused_services = member_session_records.filter(
            status="EXCUSED",
        ).values("session_id").distinct().count()
        total_services = completed_sessions.count()
        eligible_services = max(total_services - excused_services, 0)
        missed_services = max(eligible_services - attended_services, 0)
        voluntary_sessions = AttendanceSession.objects.filter(
            branch=member.branch,
            exclude_from_member_stats=False,
            attendance_requirement=AttendanceRequirement.OPTIONAL,
        ).filter(
            models.Q(state=AttendanceSessionState.CLOSED)
            | models.Q(is_open=False)
            | models.Q(window_closes_at__lt=now)
        )
        voluntary_sessions_attended = AttendanceRecord.objects.filter(
            member=member,
            session__in=voluntary_sessions,
            status__in=["PRESENT", "LATE"],
        ).values("session_id").distinct().count()
        session_state = None
        if session is not None:
            session_state = session.state.lower()
            if session.window_opens_at and session.window_opens_at > now:
                session_state = "upcoming"
            elif session.window_closes_at and session.window_closes_at <= now:
                session_state = "closed"
        return success_response({
            "student": {
                "name": member.full_name,
                "identifier": request.user.matric_no or request.user.email or "",
                "programme": getattr(member.department, "name", None),
                "level": member.academic_level or None,
                "photoUrl": member.photo_url or None,
            },
            "passStatus": "active" if member.membership_status == "ACTIVE" else "inactive",
            "session": None if session is None else {
                "id": str(session.id),
                "title": session.label or (session.event_schedule.event.title if session.event_schedule_id else "Chapel service"),
                "state": session_state,
                "opens_at": session.window_opens_at or session.opened_at,
                "closes_at": session.window_closes_at,
                "attendance_requirement": session.attendance_requirement,
            },
            # A student's identity QR is deliberately not returned here. It
            # lives behind a separate self-only endpoint and is never accepted
            # by the live usher-token scanner.
            "token": None,
            "imageDataUrl": None,
            "expiresAt": None,
            "attendance_summary": {
                "total_services": total_services,
                "attended_services": attended_services,
                "missed_services": missed_services,
                "percentage": round((attended_services / eligible_services) * 100, 1) if eligible_services else None,
                "voluntary_sessions_attended": voluntary_sessions_attended,
                "total_recorded_participation": attended_services + voluntary_sessions_attended,
            },
        })


class MemberIdentityPassView(APIView):
    """Return the caller's opaque, self-only chapel identity QR token.

    This is not a student self-service attendance credential. The student
    scan endpoint accepts only short-lived signed usher checkpoint tokens, so
    presenting this pass cannot self-register the student for a service.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        member = Member.objects.filter(user=request.user).first()
        if request.user.get_role_code() != Roles.MEMBER or not is_student_community_member(member):
            return error_response("This pass is available only to student accounts.", status=403)
        qr, _ = MemberQRCode.objects.get_or_create(member=member)
        if not qr.is_active:
            return error_response("Your chapel identity pass is inactive.", status=403)
        return success_response({"token": qr.token, "issued_at": qr.created_at})


class MemberAttendanceHistoryView(APIView):
    """Return only the caller's attendance records, newest first."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        member = Member.objects.filter(user=request.user).first()
        if request.user.get_role_code() != Roles.MEMBER or not is_student_community_member(member):
            return error_response("Attendance is available only to student accounts.", status=403)
        now = timezone.now()
        records = list(
            AttendanceRecord.objects.filter(
                member=member,
                session__exclude_from_member_stats=False,
            ).filter(
                models.Q(session__attendance_requirement=AttendanceRequirement.REQUIRED)
                | models.Q(
                    session__attendance_requirement=AttendanceRequirement.OPTIONAL,
                    status__in=[AttendanceStatus.PRESENT, AttendanceStatus.LATE],
                )
            ).select_related(
                "session", "session__event_schedule", "session__event_schedule__event",
            ).order_by("-checked_in_at")[:100]
        )

        # Voluntary non-attendance is part of the student's history, but it is
        # not an AttendanceRecord and must never be persisted as ABSENT.
        # Build a read-only history item from the saved session classification.
        completed_optional_sessions = AttendanceSession.objects.filter(
            branch_id=member.branch_id,
            attendance_requirement=AttendanceRequirement.OPTIONAL,
            exclude_from_member_stats=False,
        ).filter(
            models.Q(state=AttendanceSessionState.CLOSED)
            | models.Q(is_open=False)
            | models.Q(window_closes_at__lte=now)
        ).select_related("event_schedule", "event_schedule__event")

        attended_optional_session_ids = set(
            AttendanceRecord.objects.filter(
                member=member,
                session__in=completed_optional_sessions,
                status__in=[AttendanceStatus.PRESENT, AttendanceStatus.LATE],
            ).values_list("session_id", flat=True)
        )

        history = [
            {
                "session_id": str(record.session_id),
                "title": record.session.label or (
                    record.session.event_schedule.event.title
                    if record.session.event_schedule_id
                    else "Chapel service"
                ),
                "date": record.checked_in_at,
                "recorded_at": record.checked_in_at,
                "status": str(record.status).lower(),
                "attendance_requirement": record.session.attendance_requirement,
            }
            for record in records
        ]

        for session in completed_optional_sessions:
            if session.id in attended_optional_session_ids:
                continue
            service_time = session.window_opens_at or session.opened_at
            history.append({
                "session_id": str(session.id),
                "title": session.label or (
                    session.event_schedule.event.title
                    if session.event_schedule_id
                    else "Voluntary chapel activity"
                ),
                "date": service_time,
                "recorded_at": service_time,
                "status": "not_attended",
                "attendance_requirement": AttendanceRequirement.OPTIONAL,
            })

        history.sort(key=lambda item: item["recorded_at"], reverse=True)
        return success_response(history[:100])


class SelfCheckInView(APIView):
    """
    POST /api/v1/attendance/self-check-in/
    
    CRITICAL Phase 7 security enhancement: Member self-check-in endpoint
    that derives member from authenticated user, preventing impersonation.
    
    Unlike QRCheckInView (which accepts any QR token), this endpoint:
    - Derives member from request.user.member relationship
    - Does NOT accept member_id or token from client
    - Prevents Member A from checking in as Member B
    - Intended for mobile app self-service check-in
    """
    permission_classes = [IsAuthenticated]
    
    def post(self, request):
        from .serializers import SelfCheckInSerializer
        serializer = SelfCheckInSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        
        # CRITICAL: Derive member from authenticated user (server-side)
        member = Member.objects.filter(user=request.user).first()
        if request.user.get_role_code() != Roles.MEMBER or not is_student_community_member(member):
            return error_response("Attendance is available only to student accounts.", status=403)
        
        session = AttendanceSession.objects.filter(id=data["session_id"]).first()
        if not session:
            return error_response("Attendance session not found.", status=404)
        
        # Validate session is open
        if not session.is_open:
            return error_response("This attendance session is closed.", status=400)
        
        # Validate member can access session's branch
        if not user_can_access_branch(request.user, session.branch_id):
            return error_response("Attendance session not found.", status=404)  # Don't leak existence
        
        # Validate member belongs to session's branch
        if member.branch_id != session.branch_id:
            return error_response("Cannot check in to another branch's session.", status=403)
        
        from .services import self_check_in
        try:
            record, created = self_check_in(member=member, session=session)
        except AttendanceError as exc:
            return error_response(str(exc), status=400)
        
        message = "Checked in successfully." if created else "Already checked in for this session."
        return success_response(AttendanceRecordSerializer(record).data, message=message, status=201 if created else 200)
