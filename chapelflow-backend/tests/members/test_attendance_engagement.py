from datetime import timedelta

import pytest
from django.utils import timezone

from apps.attendance.models import AttendanceMethod, AttendanceRecord, AttendanceRequirement, AttendanceSession, AttendanceSessionState, AttendanceStatus
from apps.members.models import EngagementMetrics, MembershipStatus


@pytest.mark.django_db
def test_member_engagement_services_and_rate_ignore_optional_events(
    branch_a, member_in_branch_a
):
    from apps.members.tasks import recalculate_engagement_metrics

    member_in_branch_a.membership_status = MembershipStatus.ACTIVE
    member_in_branch_a.save(update_fields=["membership_status"])
    now = timezone.now()

    def closed_session(label, requirement):
        return AttendanceSession.objects.create(
            branch=branch_a,
            label=label,
            attendance_requirement=requirement,
            is_open=False,
            state=AttendanceSessionState.CLOSED,
            opened_at=now - timedelta(hours=2),
            window_opens_at=now - timedelta(hours=2),
            window_closes_at=now - timedelta(hours=1),
            closed_at=now - timedelta(hours=1),
        )

    required_present = closed_session("Required service attended", AttendanceRequirement.REQUIRED)
    required_absent = closed_session("Required service missed", AttendanceRequirement.REQUIRED)
    optional_present = closed_session("Voluntary chapel", AttendanceRequirement.OPTIONAL)

    AttendanceRecord.objects.create(
        session=required_present,
        member=member_in_branch_a,
        method=AttendanceMethod.MANUAL,
        status=AttendanceStatus.PRESENT,
        checked_in_at=now - timedelta(hours=1, minutes=50),
    )
    AttendanceRecord.objects.create(
        session=required_absent,
        member=member_in_branch_a,
        method=AttendanceMethod.MANUAL,
        status=AttendanceStatus.ABSENT,
        checked_in_at=now - timedelta(hours=1),
    )
    AttendanceRecord.objects.create(
        session=optional_present,
        member=member_in_branch_a,
        method=AttendanceMethod.MANUAL,
        status=AttendanceStatus.PRESENT,
        checked_in_at=now - timedelta(minutes=50),
    )

    result = recalculate_engagement_metrics()
    metrics = EngagementMetrics.objects.get(member=member_in_branch_a)

    assert result["metrics_updated"] >= 1
    assert metrics.services_attended_30d == 1
    assert metrics.services_attended_90d == 1
    assert float(metrics.attendance_rate_30d) == 50.0
    assert metrics.last_service_date == (now - timedelta(hours=1, minutes=50)).date()
    assert metrics.days_since_last_activity == 0
