from unittest.mock import patch
from datetime import timedelta

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.events.models import Event, EventSchedule
from apps.attendance.models import AttendanceCheckpoint, AttendanceMethod, AttendanceRecord, AttendanceRequirement, AttendanceSession, AttendanceSessionState, AttendanceStatus
from apps.attendance.services import AttendanceError, issue_checkpoint_token, issue_offline_usher_grant, student_scan_usher_token, student_submit_checkpoint_code
from apps.members.models import CommunityClassification, Member, MemberQRCode
from apps.organizations.models import Branch, Organization
from apps.volunteers.models import AssignmentStatus, VolunteerAssignment, VolunteerProfile, VolunteerRole, VolunteerStatus
from common.constants.roles import Roles


class UsherQrAttendanceTests(TestCase):
    def setUp(self):
        organization = Organization.objects.create(name="Chrisland University", slug="cuc-test")
        self.branch = Branch.objects.create(organization=organization, name="Chrisland University Chapel", branch_type="CHAPEL")
        self.usher = User.objects.create_user(email="usher@example.edu", password="safe-password-123", first_name="Usher", last_name="One", role="ATTENDANCE_USHER", branch=self.branch)
        self.usher.mfa_enabled = True
        self.usher.save(update_fields=["mfa_enabled"])
        self.student_user = User.objects.create_user(email="student@example.edu", password="safe-password-123", first_name="Student", last_name="One", role=Roles.MEMBER, branch=self.branch)
        self.student = Member.objects.create(user=self.student_user, branch=self.branch, first_name="Student", last_name="One", community=CommunityClassification.STUDENT)
        self.session = AttendanceSession.objects.create(branch=self.branch, label="Sunday service")
        self.checkpoint = AttendanceCheckpoint.objects.create(session=self.session, usher=self.usher)

    def test_live_usher_token_records_only_the_authenticated_student_once(self):
        token = issue_checkpoint_token(self.checkpoint)["token"]
        record, created = student_scan_usher_token(token=token, user=self.student_user)
        self.assertTrue(created)
        self.assertEqual(record.member_id, self.student.id)
        self.assertEqual(record.checkpoint_id, self.checkpoint.id)
        _, created = student_scan_usher_token(token=token, user=self.student_user)
        self.assertFalse(created)
        self.assertEqual(AttendanceRecord.objects.filter(session=self.session, member=self.student).count(), 1)

    def test_usher_qr_and_manual_code_share_a_twenty_second_rotation(self):
        issued = issue_checkpoint_token(self.checkpoint)
        self.assertEqual(issued["rotation_seconds"], 20)
        self.assertRegex(issued["code"], r"^\d{6}$")

    def test_offline_usher_scan_syncs_once_after_service_closes(self):
        client = APIClient()
        client.force_authenticate(self.usher)
        token = MemberQRCode.objects.create(member=self.student).token
        grant = issue_offline_usher_grant(self.checkpoint)
        payload = {"grant": grant, "token": token, "session_id": str(self.session.id),
                   "client_record_id": "usher-offline-001", "checked_in_at": timezone.now().isoformat()}
        self.session.is_open = False
        self.session.state = AttendanceSessionState.CLOSED
        self.session.save(update_fields=["is_open", "state"])
        AttendanceRecord.objects.create(session=self.session, member=self.student, method=AttendanceMethod.MANUAL,
                                        status=AttendanceStatus.ABSENT, checked_in_at=timezone.now())
        first = client.post("/api/v1/attendance/offline-usher-scan/", payload, format="json")
        second = client.post("/api/v1/attendance/offline-usher-scan/", payload, format="json")
        self.assertEqual(first.status_code, 201, first.data)
        self.assertEqual(second.status_code, 200, second.data)
        self.assertEqual(AttendanceRecord.objects.filter(session=self.session, member=self.student).count(), 1)
        self.assertEqual(AttendanceRecord.objects.get(session=self.session, member=self.student).status, AttendanceStatus.PRESENT)

    def test_offline_usher_scan_rejects_other_user_and_backdated_time(self):
        client = APIClient()
        token = MemberQRCode.objects.create(member=self.student).token
        payload = {"grant": issue_offline_usher_grant(self.checkpoint), "token": token,
                   "session_id": str(self.session.id), "client_record_id": "usher-offline-002",
                   "checked_in_at": timezone.now().isoformat()}
        client.force_authenticate(self.student_user)
        self.assertEqual(client.post("/api/v1/attendance/offline-usher-scan/", payload, format="json").status_code, 400)
        client.force_authenticate(self.usher)
        payload["checked_in_at"] = (timezone.now() - timedelta(days=1)).isoformat()
        self.assertEqual(client.post("/api/v1/attendance/offline-usher-scan/", payload, format="json").status_code, 400)
        self.assertFalse(AttendanceRecord.objects.filter(session=self.session, member=self.student).exists())

    def test_student_pass_ignores_paused_session_when_selecting_code_target(self):
        from rest_framework.test import APIClient

        paused_session = AttendanceSession.objects.create(
            branch=self.branch,
            label="Paused later service",
            is_open=True,
            state=AttendanceSessionState.PAUSED,
            opened_at=timezone.now() + timedelta(seconds=1),
        )
        client = APIClient()
        client.force_authenticate(self.student_user)

        response = client.get("/api/v1/attendance/pass/")

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["data"]["session"]["id"], str(self.session.id))
        self.assertNotEqual(response.data["data"]["session"]["id"], str(paused_session.id))

    def test_student_can_record_attendance_with_the_rotating_code(self):
        issued = issue_checkpoint_token(self.checkpoint)
        client = APIClient()
        client.force_authenticate(self.student_user)

        response = client.post(
            "/api/v1/attendance/student-code/",
            {"session_id": str(self.session.id), "code": issued["code"]},
            format="json",
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["data"]["result"], "recorded")
        self.assertEqual(AttendanceRecord.objects.filter(session=self.session, member=self.student).count(), 1)

    def test_code_guessing_is_limited_and_failed_attempts_are_audited_without_codes(self):
        from apps.audit.models import AuditAction, AuditLog

        client = APIClient()
        client.force_authenticate(self.student_user)
        for _ in range(8):
            response = client.post("/api/v1/attendance/student-code/", {
                "session_id": str(self.session.id), "code": "999999",
            }, format="json")
            self.assertEqual(response.status_code, 400)
        response = client.post("/api/v1/attendance/student-code/", {
            "session_id": str(self.session.id), "code": "999999",
        }, format="json")
        self.assertEqual(response.status_code, 429)
        entries = AuditLog.objects.filter(action=AuditAction.ATTENDANCE_CODE_REJECTED)
        self.assertEqual(entries.count(), 8)
        self.assertNotIn("999999", str(entries.values_list("metadata", flat=True)))

    def test_offline_manual_code_sync_rejects_even_a_valid_past_code(self):
        issued = issue_checkpoint_token(self.checkpoint)
        client = APIClient()
        client.force_authenticate(self.student_user)
        payload = {
            "session_id": str(self.session.id),
            "code": issued["code"],
            "checked_in_at": timezone.now().isoformat(),
            "client_record_id": "offline-student-code-1",
        }

        first = client.post("/api/v1/attendance/student-code-sync/", payload, format="json")
        second = client.post("/api/v1/attendance/student-code-sync/", payload, format="json")

        self.assertEqual(first.status_code, 410)
        self.assertEqual(second.status_code, 410)
        self.assertEqual(AttendanceRecord.objects.filter(session=self.session, member=self.student).count(), 0)

    def test_student_scan_endpoint_returns_duplicate_without_creating_another_record(self):
        issued = issue_checkpoint_token(self.checkpoint)
        token = issued["token"]
        client = APIClient()
        client.force_authenticate(self.student_user)

        # Both scans must occur inside the same rotating QR window, even on slow CI runners.
        with patch("apps.attendance.services.time.time", return_value=issued["expires_at"].timestamp() - 1):
            first = client.post("/api/v1/attendance/student-scan/", {"token": token}, format="json")
            second = client.post("/api/v1/attendance/student-scan/", {"token": token}, format="json")

        self.assertEqual(first.status_code, 201)
        self.assertEqual(first.data["data"]["result"], "recorded")
        self.assertEqual(second.status_code, 200)
        self.assertEqual(second.data["data"]["result"], "duplicate")
        self.assertEqual(second.data["message"], "Attendance has already been recorded.")
        self.assertEqual(AttendanceRecord.objects.filter(session=self.session, member=self.student).count(), 1)

    def test_token_is_rejected_after_its_expires_at(self):
        issued = issue_checkpoint_token(self.checkpoint)
        token = issued["token"]
        expires_epoch = int(issued["expires_at"].timestamp())

        with patch("apps.attendance.services.time.time", return_value=expires_epoch + 1):
            with self.assertRaisesRegex(AttendanceError, "invalid or has expired"):
                student_scan_usher_token(token=token, user=self.student_user)

    def test_authenticated_usher_can_open_their_attendance_checkpoint(self):
        self.session.is_open = True
        self.session.state = AttendanceSessionState.OPEN
        self.session.save(update_fields=["is_open", "state"])
        client = APIClient()
        client.force_authenticate(self.usher)

        response = client.get("/api/v1/attendance/checkpoint/token/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["data"]["checkpoint_id"], str(self.checkpoint.id))

    def test_usher_must_complete_mfa_before_receiving_code(self):
        self.usher.mfa_enabled = False
        self.usher.save(update_fields=["mfa_enabled"])
        client = APIClient()
        client.force_authenticate(self.usher)
        response = client.get("/api/v1/attendance/checkpoint/token/")
        self.assertEqual(response.status_code, 403)

    def _create_active_rostered_usher(self, *, status=AssignmentStatus.CONFIRMED, starts_at=None, ends_at=None):
        profile = VolunteerProfile.objects.create(
            member=self.student,
            status=VolunteerStatus.ACTIVE,
        )
        return VolunteerAssignment.objects.create(
            volunteer=profile,
            role=VolunteerRole.USHER,
            status=status,
            shift_starts_at=starts_at,
            shift_ends_at=ends_at,
        )

    def test_member_with_confirmed_active_usher_shift_can_fetch_checkpoint_token(self):
        now = timezone.now()
        self._create_active_rostered_usher(
            starts_at=now - timedelta(minutes=10),
            ends_at=now + timedelta(minutes=10),
        )
        self.student_user.mfa_enabled = True
        self.student_user.save(update_fields=["mfa_enabled"])
        client = APIClient()
        client.force_authenticate(self.student_user)

        response = client.get("/api/v1/attendance/checkpoint/token/")

        self.assertEqual(response.status_code, 200)
        self.assertIn("token", response.data["data"])

        record, created = student_scan_usher_token(
            token=response.data["data"]["token"], user=self.student_user,
        )
        self.assertTrue(created)
        self.assertEqual(record.checked_in_by_id, self.student_user.id)

    def test_rostered_usher_without_mfa_cannot_fetch_checkpoint(self):
        now = timezone.now()
        self._create_active_rostered_usher(starts_at=now - timedelta(minutes=10), ends_at=now + timedelta(minutes=10))
        client = APIClient()
        client.force_authenticate(self.student_user)
        response = client.get("/api/v1/attendance/checkpoint/token/")
        self.assertEqual(response.status_code, 403)

    def test_rostered_usher_cannot_fetch_token_outside_shift_window(self):
        now = timezone.now()
        for starts_at, ends_at in (
            (now + timedelta(minutes=1), now + timedelta(hours=1)),
            (now - timedelta(hours=1), now - timedelta(minutes=1)),
        ):
            with self.subTest(starts_at=starts_at):
                self._create_active_rostered_usher(starts_at=starts_at, ends_at=ends_at)
                client = APIClient()
                client.force_authenticate(self.student_user)
                response = client.get("/api/v1/attendance/checkpoint/token/")
                self.assertEqual(response.status_code, 403)
                VolunteerAssignment.objects.all().delete()
                VolunteerProfile.objects.all().delete()

    def test_pending_usher_assignment_does_not_grant_checkpoint_access(self):
        now = timezone.now()
        self._create_active_rostered_usher(
            status=AssignmentStatus.PENDING,
            starts_at=now - timedelta(minutes=10),
            ends_at=now + timedelta(minutes=10),
        )
        client = APIClient()
        client.force_authenticate(self.student_user)

        response = client.get("/api/v1/attendance/checkpoint/token/")

        self.assertEqual(response.status_code, 403)

    def test_confirmed_assignment_without_window_or_event_does_not_grant_access(self):
        self._create_active_rostered_usher()
        client = APIClient()
        client.force_authenticate(self.student_user)

        response = client.get("/api/v1/attendance/checkpoint/token/")

        self.assertEqual(response.status_code, 403)

    def test_confirmed_event_assignment_uses_event_occurrence_window(self):
        self.student_user.mfa_enabled = True
        self.student_user.save(update_fields=["mfa_enabled"])
        now = timezone.now()
        event = Event.objects.create(
            branch=self.branch,
            title="Sunday service",
            start_time=now - timedelta(minutes=10),
            end_time=now + timedelta(minutes=10),
        )
        schedule = EventSchedule.objects.create(
            event=event,
            occurrence_start=now - timedelta(minutes=10),
            occurrence_end=now + timedelta(minutes=10),
        )
        profile = VolunteerProfile.objects.create(
            member=self.student,
            status=VolunteerStatus.ACTIVE,
        )
        VolunteerAssignment.objects.create(
            volunteer=profile,
            event_schedule=schedule,
            role=VolunteerRole.USHER,
            status=AssignmentStatus.CONFIRMED,
        )
        client = APIClient()
        client.force_authenticate(self.student_user)

        response = client.get("/api/v1/attendance/checkpoint/token/")

        self.assertEqual(response.status_code, 200)
        record, created = student_scan_usher_token(
            token=response.data["data"]["token"], user=self.student_user,
        )
        self.assertTrue(created)
        self.assertEqual(record.checked_in_by_id, self.student_user.id)

    def test_member_without_usher_assignment_gets_forbidden(self):
        client = APIClient()
        client.force_authenticate(self.student_user)

        response = client.get("/api/v1/attendance/checkpoint/token/")

        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.data["message"], "This attendance checkpoint is restricted to usher accounts.")

    def test_super_admin_can_fetch_checkpoint_token_without_roster_assignment(self):
        admin = User.objects.create_user(
            email="super-admin@example.edu",
            password="safe-password-123",
            role=Roles.SUPER_ADMIN,
            branch=self.branch,
        )
        client = APIClient()
        client.force_authenticate(admin)

        response = client.get("/api/v1/attendance/checkpoint/token/")

        self.assertEqual(response.status_code, 200)
        record, created = student_scan_usher_token(
            token=response.data["data"]["token"], user=self.student_user,
        )
        self.assertTrue(created)
        self.assertEqual(record.checked_in_by_id, admin.id)

    def test_modified_token_is_rejected(self):
        token = issue_checkpoint_token(self.checkpoint)["token"] + "tampered"
        with self.assertRaises(AttendanceError):
            student_scan_usher_token(token=token, user=self.student_user)

    def test_inactive_usher_token_is_rejected(self):
        token = issue_checkpoint_token(self.checkpoint)["token"]
        self.usher.is_active = False
        self.usher.save(update_fields=["is_active"])
        with self.assertRaises(AttendanceError):
            student_scan_usher_token(token=token, user=self.student_user)

    def test_identity_pass_is_private_and_cannot_be_used_as_a_live_usher_token(self):
        client = APIClient()
        client.force_authenticate(self.student_user)
        response = client.get("/api/v1/attendance/identity-pass/")
        self.assertEqual(response.status_code, 200)
        token = response.data["data"]["token"]
        self.assertNotIn(self.student_user.email, token)
        with self.assertRaises(AttendanceError):
            student_scan_usher_token(token=token, user=self.student_user)

    def test_staff_account_cannot_request_a_student_identity_pass(self):
        client = APIClient()
        client.force_authenticate(self.usher)
        response = client.get("/api/v1/attendance/identity-pass/")
        self.assertEqual(response.status_code, 403)

    def test_staff_and_guest_members_cannot_use_student_attendance_endpoints(self):
        token = issue_checkpoint_token(self.checkpoint)["token"]
        for community in (CommunityClassification.STAFF, CommunityClassification.GUEST):
            user = User.objects.create_user(
                email=f"{community.lower()}@example.edu",
                password="safe-password-123",
                first_name=community.title(),
                last_name="Member",
                role=Roles.MEMBER,
                branch=self.branch,
            )
            Member.objects.create(
                user=user,
                branch=self.branch,
                first_name=community.title(),
                last_name="Member",
                community=community,
            )
            client = APIClient()
            client.force_authenticate(user)
            for path in (
                "/api/v1/attendance/pass/",
                "/api/v1/attendance/identity-pass/",
                "/api/v1/attendance/history/me/",
            ):
                self.assertEqual(client.get(path).status_code, 403)
            self.assertEqual(client.post("/api/v1/attendance/student-scan/", {"token": token}).status_code, 403)
            with self.assertRaises(AttendanceError):
                student_scan_usher_token(token=token, user=user)

    def test_student_usher_qr_check_in_records_optional_participation(self):
        self.session.attendance_requirement = AttendanceRequirement.OPTIONAL
        self.session.save(update_fields=["attendance_requirement"])
        token = issue_checkpoint_token(self.checkpoint)["token"]
        client = APIClient()
        client.force_authenticate(self.student_user)

        response = client.post(
            "/api/v1/attendance/student-scan/",
            {"token": token},
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.data)
        record = AttendanceRecord.objects.get(session=self.session, member=self.student)
        self.assertEqual(record.status, AttendanceStatus.PRESENT)
        self.assertEqual(record.session.attendance_requirement, AttendanceRequirement.OPTIONAL)

    def test_student_rotating_qr_code_records_optional_participation(self):
        self.session.attendance_requirement = AttendanceRequirement.OPTIONAL
        self.session.save(update_fields=["attendance_requirement"])
        issued = issue_checkpoint_token(self.checkpoint)
        client = APIClient()
        client.force_authenticate(self.student_user)

        response = client.post(
            "/api/v1/attendance/student-code/",
            {"session_id": str(self.session.id), "code": issued["code"]},
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.data)
        record = AttendanceRecord.objects.get(session=self.session, member=self.student)
        self.assertEqual(record.status, AttendanceStatus.PRESENT)
        self.assertEqual(record.session.attendance_requirement, AttendanceRequirement.OPTIONAL)



    def test_usher_can_request_a_specific_branch_authorized_open_session(self):
        newer_session = AttendanceSession.objects.create(
            branch=self.branch,
            label="Newer open service",
            attendance_requirement=AttendanceRequirement.REQUIRED,
        )
        client = APIClient()
        client.force_authenticate(self.usher)

        selected = client.get(
            f"/api/v1/attendance/checkpoint/token/?session_id={self.session.id}",
        )
        self.assertEqual(selected.status_code, 200, selected.data)
        self.assertEqual(selected.data["data"]["session"]["id"], str(self.session.id))

        # Without an explicit session, the existing default still chooses the latest open session.
        default = client.get("/api/v1/attendance/checkpoint/token/")
        self.assertEqual(default.status_code, 200, default.data)
        self.assertEqual(default.data["data"]["session"]["id"], str(newer_session.id))

        other_branch = Branch.objects.create(
            organization=self.branch.organization,
            name="Other Chapel Branch",
            branch_type="CHAPEL",
        )
        foreign_session = AttendanceSession.objects.create(
            branch=other_branch,
            label="Another branch service",
        )
        foreign = client.get(
            f"/api/v1/attendance/checkpoint/token/?session_id={foreign_session.id}",
        )
        self.assertEqual(foreign.status_code, 404)

        closed = AttendanceSession.objects.create(
            branch=self.branch,
            label="Closed Carol rehearsal",
            is_open=False,
            state=AttendanceSessionState.CLOSED,
        )
        unavailable = client.get(
            f"/api/v1/attendance/checkpoint/token/?session_id={closed.id}",
        )
        self.assertEqual(unavailable.status_code, 409)
