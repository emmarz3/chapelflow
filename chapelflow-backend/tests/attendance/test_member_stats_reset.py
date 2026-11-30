from datetime import timedelta

import pytest
from django.utils import timezone

from apps.attendance.models import AttendanceMethod, AttendanceRecord, AttendanceSession, AttendanceSessionState, AttendanceStatus
from common.constants.roles import Roles


@pytest.mark.django_db
def test_super_admin_can_exclude_and_restore_a_session_for_all_members(
    api_client, make_user, branch_a, member_in_branch_a
):
    admin = make_user(email="attendance-reset-admin@test.com", role=Roles.SUPER_ADMIN, is_superuser=True)
    now = timezone.now()
    session = AttendanceSession.objects.create(
        branch=branch_a,
        label="Initial live demonstration",
        is_open=False,
        state=AttendanceSessionState.CLOSED,
        closed_at=now - timedelta(minutes=5),
    )
    record = AttendanceRecord.objects.create(
        session=session,
        member=member_in_branch_a,
        method=AttendanceMethod.MANUAL,
        status=AttendanceStatus.ABSENT,
        checked_in_at=now - timedelta(minutes=5),
    )

    api_client.force_authenticate(user=admin)
    response = api_client.post(
        f"/api/v1/attendance/sessions/{session.id}/member-stats-exclusion/",
        {"excluded": True, "reason": "Initial live demonstration before official tracking."},
        format="json",
    )
    assert response.status_code == 200, response.data

    session.refresh_from_db()
    assert session.exclude_from_member_stats is True
    assert session.member_stats_excluded_by_id == admin.id
    assert session.member_stats_exclusion_reason
    assert AttendanceRecord.objects.filter(pk=record.pk).exists()

    report_month = timezone.localtime(now).strftime("%Y-%m")
    report_response = api_client.get(
        "/api/v1/attendance/sessions/monthly-report/",
        {"month": report_month, "branch": str(branch_a.id)},
    )
    assert report_response.status_code == 200, report_response.data
    assert report_response.data["data"]["services"] == []

    api_client.force_authenticate(user=member_in_branch_a.user)
    pass_response = api_client.get("/api/v1/attendance/pass/")
    assert pass_response.status_code == 200, pass_response.data
    summary = pass_response.data["data"]["attendance_summary"]
    assert summary["total_services"] == 0
    assert summary["attended_services"] == 0
    assert summary["missed_services"] == 0

    history_response = api_client.get("/api/v1/attendance/history/me/")
    assert history_response.status_code == 200
    assert history_response.data["data"] == []

    api_client.force_authenticate(user=admin)
    restore = api_client.post(
        f"/api/v1/attendance/sessions/{session.id}/member-stats-exclusion/",
        {"excluded": False, "reason": "Restore after confirming the demonstration was valid."},
        format="json",
    )
    assert restore.status_code == 200, restore.data
    session.refresh_from_db()
    assert session.exclude_from_member_stats is False
    # Last exclusion metadata remains available while the append-only audit
    # log captures the restoration reason and actor.
    assert session.member_stats_exclusion_reason


@pytest.mark.django_db
def test_only_super_admin_can_reset_attendance_for_everyone(
    api_client, make_user, branch_a
):
    session = AttendanceSession.objects.create(
        branch=branch_a,
        label="Closed session",
        is_open=False,
        state=AttendanceSessionState.CLOSED,
        closed_at=timezone.now(),
    )
    chapel_admin = make_user(
        email="attendance-reset-chapel-admin@test.com",
        role=Roles.CHAPEL_ADMIN,
        branch=branch_a,
    )
    api_client.force_authenticate(user=chapel_admin)
    response = api_client.post(
        f"/api/v1/attendance/sessions/{session.id}/member-stats-exclusion/",
        {"excluded": True, "reason": "Incorrect demonstration session."},
        format="json",
    )
    assert response.status_code == 403
    session.refresh_from_db()
    assert session.exclude_from_member_stats is False


@pytest.mark.django_db
def test_open_session_and_missing_reason_cannot_be_excluded(
    api_client, make_user, branch_a
):
    admin = make_user(email="attendance-reset-open@test.com", role=Roles.SUPER_ADMIN, is_superuser=True)
    open_session = AttendanceSession.objects.create(branch=branch_a, label="Current live session")
    api_client.force_authenticate(user=admin)

    missing_reason = api_client.post(
        f"/api/v1/attendance/sessions/{open_session.id}/member-stats-exclusion/",
        {"excluded": True, "reason": ""},
        format="json",
    )
    assert missing_reason.status_code == 400

    open_response = api_client.post(
        f"/api/v1/attendance/sessions/{open_session.id}/member-stats-exclusion/",
        {"excluded": True, "reason": "Do not reset an active session."},
        format="json",
    )
    assert open_response.status_code == 400
    open_session.refresh_from_db()
    assert open_session.exclude_from_member_stats is False
