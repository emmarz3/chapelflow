from datetime import timedelta

import pytest
from django.utils import timezone

from apps.attendance.models import (
    AttendanceMethod,
    AttendanceRecord,
    AttendanceRequirement,
    AttendanceSession,
    AttendanceSessionState,
    AttendanceStatus,
)
from common.constants.roles import Roles


def _make_event(branch, *, requirement=AttendanceRequirement.REQUIRED, days=2):
    from apps.events.models import Event, EventSchedule

    starts = timezone.now() - timedelta(days=days)
    event = Event.objects.create(
        branch=branch,
        title="Midweek Chapel",
        start_time=starts,
        end_time=starts + timedelta(hours=1),
        requires_registration=True,
        attendance_requirement=requirement,
    )
    schedule = EventSchedule.objects.create(
        event=event,
        occurrence_start=starts,
        occurrence_end=starts + timedelta(hours=1),
    )
    return event, schedule


def _closed_session(branch, *, label, requirement, service_date, schedule=None):
    from datetime import datetime, time

    local_start = timezone.make_aware(datetime.combine(service_date, time(9, 0)))
    return AttendanceSession.objects.create(
        branch=branch,
        event_schedule=schedule,
        label=label,
        attendance_requirement=requirement,
        is_open=False,
        state=AttendanceSessionState.CLOSED,
        closed_at=local_start + timedelta(hours=1),
        window_opens_at=local_start,
        window_closes_at=local_start + timedelta(hours=1),
    )


@pytest.mark.django_db
def test_legacy_defaults_are_compulsory_and_existing_sessions_are_not_rewritten(branch_a):
    from apps.events.models import Event

    session = AttendanceSession.objects.create(branch=branch_a, label="Legacy Sunday service")
    event, _ = _make_event(branch_a)

    assert session.attendance_requirement == AttendanceRequirement.REQUIRED
    assert event.attendance_requirement == AttendanceRequirement.REQUIRED


@pytest.mark.django_db
def test_event_default_is_snapshotted_when_attendance_session_is_first_opened(branch_a):
    from apps.attendance.services import get_or_open_session
    from apps.events.models import Event

    event, schedule = _make_event(branch_a, requirement=AttendanceRequirement.OPTIONAL)
    session = get_or_open_session(branch_a, event_schedule=schedule, label="Wednesday Midweek Chapel")

    assert session.attendance_requirement == AttendanceRequirement.OPTIONAL

    event.attendance_requirement = AttendanceRequirement.REQUIRED
    event.save(update_fields=["attendance_requirement"])
    session.refresh_from_db()

    assert session.attendance_requirement == AttendanceRequirement.OPTIONAL
    assert get_or_open_session(branch_a, event_schedule=schedule).pk == session.pk


@pytest.mark.django_db
def test_optional_event_closure_never_generates_absence_records(branch_a, member_in_branch_a):
    from apps.attendance.services import generate_absences_for_session
    from apps.events.models import EventRegistration, EventRegistrationStatus

    _, schedule = _make_event(branch_a, requirement=AttendanceRequirement.OPTIONAL)
    EventRegistration.objects.create(
        schedule=schedule,
        member=member_in_branch_a,
        status=EventRegistrationStatus.CONFIRMED,
    )
    session = AttendanceSession.objects.create(
        branch=branch_a,
        event_schedule=schedule,
        attendance_requirement=AttendanceRequirement.OPTIONAL,
        is_open=False,
        state=AttendanceSessionState.CLOSED,
        closed_at=timezone.now(),
    )

    result = generate_absences_for_session(session)

    assert result == {"absences_created": 0}
    assert not AttendanceRecord.objects.filter(session=session, member=member_in_branch_a).exists()


@pytest.mark.django_db
def test_required_event_still_generates_absence_for_confirmed_no_show(branch_a, member_in_branch_a):
    from apps.attendance.services import generate_absences_for_session
    from apps.events.models import EventRegistration, EventRegistrationStatus

    _, schedule = _make_event(branch_a, requirement=AttendanceRequirement.REQUIRED)
    EventRegistration.objects.create(
        schedule=schedule,
        member=member_in_branch_a,
        status=EventRegistrationStatus.CONFIRMED,
    )
    session = AttendanceSession.objects.create(
        branch=branch_a,
        event_schedule=schedule,
        attendance_requirement=AttendanceRequirement.REQUIRED,
        is_open=False,
        state=AttendanceSessionState.CLOSED,
        closed_at=timezone.now(),
    )

    result = generate_absences_for_session(session)

    absence = AttendanceRecord.objects.get(session=session, member=member_in_branch_a)
    assert result == {"absences_created": 1}
    assert absence.status == AttendanceStatus.ABSENT


@pytest.mark.django_db
def test_monthly_report_separates_required_compliance_from_optional_participation(
    api_client, super_admin, branch_a, member_in_branch_a
):

    # Use a completed calendar month so the test remains deterministic
    # when CI runs on the first days of a month.
    previous_month_end = timezone.localdate().replace(day=1) - timedelta(days=1)
    report_month = previous_month_end.replace(day=1)
    next_month = (report_month.replace(day=28) + timedelta(days=4)).replace(day=1)
    month_dates = [
        report_month + timedelta(days=offset)
        for offset in range((next_month - report_month).days)
    ]
    required_dates = [day for day in month_dates if day.weekday() != 6][:2]
    sunday_dates = [day for day in month_dates if day.weekday() == 6]
    assert len(required_dates) == 2
    assert sunday_dates

    required_one = _closed_session(
        branch_a, label="Required Sunday-independent service 1",
        requirement=AttendanceRequirement.REQUIRED, service_date=required_dates[0],
    )
    required_two = _closed_session(
        branch_a, label="Required Sunday-independent service 2",
        requirement=AttendanceRequirement.REQUIRED, service_date=required_dates[1],
    )
    optional_sunday = _closed_session(
        branch_a, label="Voluntary Sunday prayer meeting",
        requirement=AttendanceRequirement.OPTIONAL, service_date=sunday_dates[0],
    )

    AttendanceRecord.objects.create(
        session=required_one,
        member=member_in_branch_a,
        method=AttendanceMethod.MANUAL,
        status=AttendanceStatus.PRESENT,
        checked_in_at=required_one.window_opens_at + timedelta(minutes=5),
    )
    AttendanceRecord.objects.create(
        session=optional_sunday,
        member=member_in_branch_a,
        method=AttendanceMethod.MANUAL,
        status=AttendanceStatus.PRESENT,
        checked_in_at=optional_sunday.window_opens_at + timedelta(minutes=5),
    )

    api_client.force_authenticate(user=super_admin)
    response = api_client.get(
        "/api/v1/attendance/sessions/monthly-report/",
        {"month": report_month.strftime("%Y-%m"), "branch": str(branch_a.id)},
    )
    assert response.status_code == 200, response.data

    report = response.data["data"]
    student = next(row for row in report["students"] if row["id"] == str(member_in_branch_a.id))
    assert student["attendance_percentage"] == 50
    assert student["attended_services"] == 1
    assert student["total_services"] == 2
    assert student["voluntary_sessions_attended"] == 1
    assert student["total_recorded_participation"] == 2
    assert report["compulsory_session_count"] == 2
    assert report["voluntary_session_count"] == 1
    assert report["voluntary_check_ins"] == 1
    voluntary_event = next(item for item in report["voluntary_events"] if item["id"] == str(optional_sunday.id))
    assert voluntary_event["check_ins"] == 1
    assert voluntary_event["attendees"][0]["id"] == str(member_in_branch_a.id)
    assert report["voluntary_participation_trend"] == [{"date": sunday_dates[0].isoformat(), "check_ins": 1}]
    assert student["missed_sunday_services"] == []
    assert report["sunday_absentees"] == []
    assert next(item for item in report["services"] if item["id"] == str(optional_sunday.id))["attendance_requirement"] == "OPTIONAL"


@pytest.mark.django_db
def test_manual_attendance_session_api_defaults_to_required_and_accepts_optional(
    api_client, make_user, branch_a
):
    from common.constants.roles import Roles

    admin = make_user(
        email="attendance-requirement-admin@test.com",
        role=Roles.CHAPEL_ADMIN,
        branch=branch_a,
    )
    api_client.force_authenticate(user=admin)

    required_response = api_client.post(
        "/api/v1/attendance/sessions/",
        {"branch": str(branch_a.id), "label": "Sunday worship"},
        format="json",
    )
    optional_response = api_client.post(
        "/api/v1/attendance/sessions/",
        {
            "branch": str(branch_a.id),
            "label": "Wednesday chapel",
            "attendance_requirement": "OPTIONAL",
        },
        format="json",
    )

    assert required_response.status_code == 201, required_response.data
    assert optional_response.status_code == 201, optional_response.data
    assert required_response.data["data"]["attendance_requirement"] == "REQUIRED"
    assert optional_response.data["data"]["attendance_requirement"] == "OPTIONAL"


@pytest.mark.django_db
def test_event_linked_session_api_inherits_optional_event_default(api_client, make_user, branch_a):
    from apps.attendance.models import AttendanceSession

    admin = make_user(
        email="event-session-admin@test.com",
        role=Roles.CHAPEL_ADMIN,
        branch=branch_a,
    )
    _, schedule = _make_event(branch_a, requirement=AttendanceRequirement.OPTIONAL)
    api_client.force_authenticate(user=admin)

    response = api_client.post(
        "/api/v1/attendance/sessions/",
        {
            "branch": str(branch_a.id),
            "event_schedule": str(schedule.id),
            "label": "Voluntary prayer meeting",
        },
        format="json",
    )

    assert response.status_code == 201, response.data
    session = AttendanceSession.objects.get(id=response.data["data"]["id"])
    assert session.attendance_requirement == AttendanceRequirement.OPTIONAL


@pytest.mark.django_db
def test_optional_event_offline_sync_keeps_registration_attended_and_is_idempotent(
    branch_a, member_in_branch_a, make_user
):
    from uuid import uuid4
    from apps.attendance.services import generate_absences_for_session, sync_offline_records
    from apps.events.models import EventRegistration, EventRegistrationStatus

    _, schedule = _make_event(branch_a, requirement=AttendanceRequirement.OPTIONAL)
    registration = EventRegistration.objects.create(
        schedule=schedule,
        member=member_in_branch_a,
        status=EventRegistrationStatus.CONFIRMED,
    )
    session = AttendanceSession.objects.create(
        branch=branch_a,
        event_schedule=schedule,
        attendance_requirement=AttendanceRequirement.OPTIONAL,
        is_open=False,
        state=AttendanceSessionState.CLOSED,
        closed_at=timezone.now(),
    )
    assert generate_absences_for_session(session) == {"absences_created": 0}
    submitted_by = make_user(
        email="offline-usher@test.com",
        role=Roles.CHAPEL_ADMIN,
        branch=branch_a,
    )
    client_record_id = str(uuid4())
    payload = {
        "client_record_id": client_record_id,
        "member_id": str(member_in_branch_a.id),
        "session_id": str(session.id),
        "checked_in_at": timezone.now(),
        "method": AttendanceMethod.SELF_CHECK_IN,
    }

    first = sync_offline_records(records=[payload], branch=branch_a, submitted_by=submitted_by)
    second = sync_offline_records(records=[payload], branch=branch_a, submitted_by=submitted_by)

    registration.refresh_from_db()
    assert first[0]["status"] == "synced"
    assert second[0]["status"] == "already_synced"
    assert registration.attended is True
    assert AttendanceRecord.objects.filter(session=session, member=member_in_branch_a).count() == 1
    assert generate_absences_for_session(session) == {"absences_created": 0}


@pytest.mark.django_db
def test_optional_session_cannot_be_corrected_to_absent(api_client, make_user, branch_a, member_in_branch_a):
    admin = make_user(
        email="attendance-correction-admin@test.com",
        role=Roles.CHAPEL_ADMIN,
        branch=branch_a,
    )
    session = AttendanceSession.objects.create(
        branch=branch_a,
        label="Voluntary worship night",
        attendance_requirement=AttendanceRequirement.OPTIONAL,
    )
    record = AttendanceRecord.objects.create(
        session=session,
        member=member_in_branch_a,
        method=AttendanceMethod.MANUAL,
        status=AttendanceStatus.PRESENT,
        checked_in_at=timezone.now(),
    )
    api_client.force_authenticate(user=admin)

    response = api_client.post(
        f"/api/v1/attendance/records/{record.id}/correct/",
        {"status": "ABSENT", "reason": "No absence for a voluntary event"},
        format="json",
    )

    assert response.status_code == 400
    record.refresh_from_db()
    assert record.status == AttendanceStatus.PRESENT


@pytest.mark.django_db
def test_optional_only_activity_does_not_trigger_repeated_absence_follow_up(
    branch_a, member_in_branch_a
):
    from apps.attendance.services import detect_repeated_absence

    _closed_session(
        branch_a,
        label="Voluntary midweek gathering",
        requirement=AttendanceRequirement.OPTIONAL,
        service_date=timezone.localdate(),
    )

    assert detect_repeated_absence(member_in_branch_a, threshold_weeks=3) is False


@pytest.mark.django_db
def test_close_required_event_session_generates_absences_when_requested(
    api_client, make_user, branch_a, member_in_branch_a
):
    from apps.events.models import EventRegistration, EventRegistrationStatus

    admin = make_user(
        email="close-required-event-admin@test.com",
        role=Roles.CHAPEL_ADMIN,
        branch=branch_a,
    )
    _, schedule = _make_event(branch_a, requirement=AttendanceRequirement.REQUIRED)
    EventRegistration.objects.create(
        schedule=schedule,
        member=member_in_branch_a,
        status=EventRegistrationStatus.CONFIRMED,
    )
    session = AttendanceSession.objects.create(
        branch=branch_a,
        event_schedule=schedule,
        attendance_requirement=AttendanceRequirement.REQUIRED,
    )
    api_client.force_authenticate(user=admin)

    response = api_client.post(
        f"/api/v1/attendance/sessions/{session.id}/close/",
        {"generate_absences": True},
        format="json",
    )

    assert response.status_code == 200, response.data
    record = AttendanceRecord.objects.get(session=session, member=member_in_branch_a)
    assert record.status == AttendanceStatus.ABSENT


@pytest.mark.django_db
def test_close_optional_event_session_never_generates_absences_even_when_requested(
    api_client, make_user, branch_a, member_in_branch_a
):
    from apps.events.models import EventRegistration, EventRegistrationStatus

    admin = make_user(
        email="close-optional-event-admin@test.com",
        role=Roles.CHAPEL_ADMIN,
        branch=branch_a,
    )
    _, schedule = _make_event(branch_a, requirement=AttendanceRequirement.OPTIONAL)
    EventRegistration.objects.create(
        schedule=schedule,
        member=member_in_branch_a,
        status=EventRegistrationStatus.CONFIRMED,
    )
    session = AttendanceSession.objects.create(
        branch=branch_a,
        event_schedule=schedule,
        attendance_requirement=AttendanceRequirement.OPTIONAL,
    )
    api_client.force_authenticate(user=admin)

    response = api_client.post(
        f"/api/v1/attendance/sessions/{session.id}/close/",
        {"generate_absences": True},
        format="json",
    )

    assert response.status_code == 200, response.data
    assert not AttendanceRecord.objects.filter(session=session, member=member_in_branch_a).exists()


@pytest.mark.django_db
def test_event_registration_no_show_analytics_ignore_optional_attendance_sessions(
    branch_a, member_in_branch_a
):
    from apps.attendance.services import attendance_analytics
    from apps.events.models import EventRegistration, EventRegistrationStatus

    _, required_schedule = _make_event(branch_a, requirement=AttendanceRequirement.REQUIRED)
    _, optional_schedule = _make_event(branch_a, requirement=AttendanceRequirement.OPTIONAL)
    EventRegistration.objects.create(
        schedule=required_schedule,
        member=member_in_branch_a,
        status=EventRegistrationStatus.CONFIRMED,
    )
    EventRegistration.objects.create(
        schedule=optional_schedule,
        member=member_in_branch_a,
        status=EventRegistrationStatus.CONFIRMED,
    )
    required_session = AttendanceSession.objects.create(
        branch=branch_a,
        event_schedule=required_schedule,
        attendance_requirement=AttendanceRequirement.REQUIRED,
        is_open=False,
        state=AttendanceSessionState.CLOSED,
        closed_at=timezone.now(),
    )
    optional_session = AttendanceSession.objects.create(
        branch=branch_a,
        event_schedule=optional_schedule,
        attendance_requirement=AttendanceRequirement.OPTIONAL,
        is_open=False,
        state=AttendanceSessionState.CLOSED,
        closed_at=timezone.now(),
    )

    analytics = attendance_analytics(
        AttendanceRecord.objects.filter(session__branch=branch_a),
        days=30,
    )

    assert analytics["registrations_considered"] == 1
    assert analytics["no_show_rate"] == 100.0
    assert AttendanceRecord.objects.filter(session__in=[required_session, optional_session]).count() == 0


@pytest.mark.django_db
def test_used_attendance_session_cannot_be_reclassified(api_client, make_user, branch_a, member_in_branch_a):
    admin = make_user(
        email="attendance-reclassify-admin@test.com",
        role=Roles.CHAPEL_ADMIN,
        branch=branch_a,
    )
    session = AttendanceSession.objects.create(
        branch=branch_a,
        label="Compulsory chapel service",
        attendance_requirement=AttendanceRequirement.REQUIRED,
    )
    AttendanceRecord.objects.create(
        session=session,
        member=member_in_branch_a,
        method=AttendanceMethod.MANUAL,
        status=AttendanceStatus.PRESENT,
        checked_in_at=timezone.now(),
    )
    api_client.force_authenticate(user=admin)

    response = api_client.patch(
        f"/api/v1/attendance/sessions/{session.id}/",
        {"attendance_requirement": "OPTIONAL"},
        format="json",
    )

    assert response.status_code == 400, response.data
    session.refresh_from_db()
    assert session.attendance_requirement == AttendanceRequirement.REQUIRED


@pytest.mark.django_db
def test_closed_attendance_session_cannot_be_reclassified_even_without_records(
    api_client, make_user, branch_a
):
    admin = make_user(
        email="closed-attendance-reclassify-admin@test.com",
        role=Roles.CHAPEL_ADMIN,
        branch=branch_a,
    )
    session = AttendanceSession.objects.create(
        branch=branch_a,
        label="Closed compulsory service",
        attendance_requirement=AttendanceRequirement.REQUIRED,
        is_open=False,
        state=AttendanceSessionState.CLOSED,
        closed_at=timezone.now(),
    )
    api_client.force_authenticate(user=admin)

    response = api_client.patch(
        f"/api/v1/attendance/sessions/{session.id}/",
        {"attendance_requirement": "OPTIONAL"},
        format="json",
    )

    assert response.status_code == 400, response.data
    session.refresh_from_db()
    assert session.attendance_requirement == AttendanceRequirement.REQUIRED


@pytest.mark.django_db
def test_student_pass_separates_required_rate_from_optional_participation(
    api_client, branch_a, member_in_branch_a
):
    today = timezone.localdate()
    required_attended = _closed_session(
        branch_a,
        label="Compulsory Sunday service",
        requirement=AttendanceRequirement.REQUIRED,
        service_date=today,
    )
    required_missed = _closed_session(
        branch_a,
        label="Compulsory midweek service",
        requirement=AttendanceRequirement.REQUIRED,
        service_date=today,
    )
    optional_attended = _closed_session(
        branch_a,
        label="Voluntary prayer meeting",
        requirement=AttendanceRequirement.OPTIONAL,
        service_date=today,
    )

    for session in (required_attended, optional_attended):
        AttendanceRecord.objects.create(
            session=session,
            member=member_in_branch_a,
            method=AttendanceMethod.MANUAL,
            status=AttendanceStatus.PRESENT,
            checked_in_at=session.window_opens_at + timedelta(minutes=5),
        )

    api_client.force_authenticate(user=member_in_branch_a.user)
    response = api_client.get("/api/v1/attendance/pass/")

    assert response.status_code == 200, response.data
    summary = response.data["data"]["attendance_summary"]
    assert summary["total_services"] == 2
    assert summary["attended_services"] == 1
    assert summary["missed_services"] == 1
    assert summary["percentage"] == 50
    assert summary["voluntary_sessions_attended"] == 1
    assert summary["total_recorded_participation"] == 2


@pytest.mark.django_db
def test_event_api_updates_default_without_reclassifying_existing_session(api_client, make_user, branch_a):
    from apps.attendance.services import get_or_open_session
    from apps.events.models import Event, EventSchedule

    admin = make_user(
        email="event-requirement-admin@test.com",
        role=Roles.CHAPEL_ADMIN,
        branch=branch_a,
    )
    api_client.force_authenticate(user=admin)
    starts = timezone.now() + timedelta(days=4)
    response = api_client.post(
        "/api/v1/events/",
        {
            "branch": str(branch_a.id),
            "title": "Wednesday Midweek Chapel",
            "start_time": starts.isoformat(),
            "end_time": (starts + timedelta(hours=1)).isoformat(),
            "attendance_requirement": "OPTIONAL",
            "requires_registration": True,
        },
        format="json",
    )
    assert response.status_code == 201, response.data
    event_id = response.data["data"]["id"]
    event = Event.objects.get(id=event_id)
    schedule = EventSchedule.objects.get(event=event)
    session = get_or_open_session(branch_a, event_schedule=schedule)
    assert session.attendance_requirement == AttendanceRequirement.OPTIONAL

    updated = api_client.patch(
        f"/api/v1/events/{event_id}/",
        {"attendance_requirement": "REQUIRED"},
        format="json",
    )
    assert updated.status_code == 200, updated.data
    event.refresh_from_db()
    session.refresh_from_db()
    assert event.attendance_requirement == AttendanceRequirement.REQUIRED
    assert session.attendance_requirement == AttendanceRequirement.OPTIONAL


@pytest.mark.django_db
def test_dashboard_compulsory_rate_uses_required_member_session_opportunities_only(
    make_user, branch_a, member_in_branch_a
):
    from apps.dashboard.services import get_attendance_rate
    from apps.members.models import Member, MembershipStatus

    admin = make_user(
        email="attendance-rate-admin@test.com",
        role=Roles.CHAPEL_ADMIN,
        branch=branch_a,
    )
    today = timezone.localdate()
    required_one = _closed_session(
        branch_a,
        label="Required service attended",
        requirement=AttendanceRequirement.REQUIRED,
        service_date=today,
    )
    required_two = _closed_session(
        branch_a,
        label="Required service missed",
        requirement=AttendanceRequirement.REQUIRED,
        service_date=today,
    )
    optional = _closed_session(
        branch_a,
        label="Voluntary midweek gathering",
        requirement=AttendanceRequirement.OPTIONAL,
        service_date=today,
    )
    AttendanceRecord.objects.create(
        session=required_one,
        member=member_in_branch_a,
        method=AttendanceMethod.MANUAL,
        status=AttendanceStatus.PRESENT,
        checked_in_at=required_one.window_opens_at + timedelta(minutes=5),
    )
    AttendanceRecord.objects.create(
        session=optional,
        member=member_in_branch_a,
        method=AttendanceMethod.MANUAL,
        status=AttendanceStatus.PRESENT,
        checked_in_at=optional.window_opens_at + timedelta(minutes=5),
    )

    active_members = Member.objects.filter(
        branch=branch_a,
        membership_status=MembershipStatus.ACTIVE,
    ).count()
    assert active_members > 0
    expected = round((1 / (active_members * 2)) * 100, 1)
    assert get_attendance_rate(admin) == expected


@pytest.mark.django_db
def test_manual_check_in_records_optional_participation_without_requiring_absence(
    api_client, make_user, branch_a, member_in_branch_a
):
    admin = make_user(
        email="manual-optional-admin@test.com",
        role=Roles.CHAPEL_ADMIN,
        branch=branch_a,
    )
    session = AttendanceSession.objects.create(
        branch=branch_a,
        label="Voluntary midweek chapel",
        attendance_requirement=AttendanceRequirement.OPTIONAL,
    )
    api_client.force_authenticate(user=admin)

    response = api_client.post(
        "/api/v1/attendance/manual/",
        {"session_id": str(session.id), "member_id": str(member_in_branch_a.id)},
        format="json",
    )

    assert response.status_code == 201, response.data
    record = AttendanceRecord.objects.get(session=session, member=member_in_branch_a)
    assert record.status == AttendanceStatus.PRESENT
    assert record.session.attendance_requirement == AttendanceRequirement.OPTIONAL


@pytest.mark.django_db
def test_events_report_separates_required_and_optional_check_ins(branch_a):
    from apps.reports.services import events_report

    event, schedule = _make_event(branch_a, requirement=AttendanceRequirement.OPTIONAL)
    required = AttendanceSession.objects.create(
        branch=branch_a,
        event_schedule=schedule,
        label="Required occurrence check-in",
        attendance_requirement=AttendanceRequirement.REQUIRED,
    )
    optional = AttendanceSession.objects.create(
        branch=branch_a,
        event_schedule=schedule,
        label="Voluntary occurrence check-in",
        attendance_requirement=AttendanceRequirement.OPTIONAL,
    )

    AttendanceRecord.objects.create(
        session=required,
        method=AttendanceMethod.MANUAL,
        status=AttendanceStatus.PRESENT,
        checked_in_at=timezone.now(),
    )
    AttendanceRecord.objects.create(
        session=optional,
        method=AttendanceMethod.MANUAL,
        status=AttendanceStatus.LATE,
        checked_in_at=timezone.now(),
    )
    AttendanceRecord.objects.create(
        session=optional,
        method=AttendanceMethod.MANUAL,
        status=AttendanceStatus.ABSENT,
        checked_in_at=timezone.now(),
    )

    result = next(row for row in events_report(branch_a, {}) if row["id"] == event.id)

    assert result["total_attendance"] == 2
    assert result["compulsory_check_ins"] == 1
    assert result["voluntary_participation"] == 1



@pytest.mark.django_db
def test_member_history_shows_optional_nonattendance_without_creating_absence(
    api_client, member_in_branch_a
):
    student = member_in_branch_a.user
    now = timezone.now()

    missed_optional = AttendanceSession.objects.create(
        branch=member_in_branch_a.branch,
        label="Voluntary Wednesday chapel",
        attendance_requirement=AttendanceRequirement.OPTIONAL,
        is_open=False,
        state=AttendanceSessionState.CLOSED,
        closed_at=now,
    )
    legacy_optional_absence = AttendanceSession.objects.create(
        branch=member_in_branch_a.branch,
        label="Older voluntary gathering",
        attendance_requirement=AttendanceRequirement.OPTIONAL,
        is_open=False,
        state=AttendanceSessionState.CLOSED,
        closed_at=now - timedelta(days=1),
    )
    attended_optional = AttendanceSession.objects.create(
        branch=member_in_branch_a.branch,
        label="Voluntary prayer meeting",
        attendance_requirement=AttendanceRequirement.OPTIONAL,
        is_open=False,
        state=AttendanceSessionState.CLOSED,
        closed_at=now - timedelta(days=2),
    )
    required_absence = AttendanceSession.objects.create(
        branch=member_in_branch_a.branch,
        label="Compulsory Sunday service",
        attendance_requirement=AttendanceRequirement.REQUIRED,
        is_open=False,
        state=AttendanceSessionState.CLOSED,
        closed_at=now - timedelta(days=3),
    )

    # Preserve legacy data as-is: this old optional ABSENT row must not be
    # interpreted as a penalty in the student's history.
    AttendanceRecord.objects.create(
        session=legacy_optional_absence,
        member=member_in_branch_a,
        method=AttendanceMethod.MANUAL,
        status=AttendanceStatus.ABSENT,
        checked_in_at=now - timedelta(days=1),
    )
    AttendanceRecord.objects.create(
        session=attended_optional,
        member=member_in_branch_a,
        method=AttendanceMethod.MANUAL,
        status=AttendanceStatus.PRESENT,
        checked_in_at=now - timedelta(days=2),
    )
    AttendanceRecord.objects.create(
        session=required_absence,
        member=member_in_branch_a,
        method=AttendanceMethod.MANUAL,
        status=AttendanceStatus.ABSENT,
        checked_in_at=now - timedelta(days=3),
    )

    api_client.force_authenticate(user=student)
    response = api_client.get("/api/v1/attendance/history/me/")

    assert response.status_code == 200, response.data
    rows = {row["session_id"]: row for row in response.data["data"]}

    assert rows[str(missed_optional.id)]["status"] == "not_attended"
    assert rows[str(missed_optional.id)]["attendance_requirement"] == "OPTIONAL"
    assert rows[str(legacy_optional_absence.id)]["status"] == "not_attended"
    assert rows[str(legacy_optional_absence.id)]["attendance_requirement"] == "OPTIONAL"
    assert rows[str(attended_optional.id)]["status"] == "present"
    assert rows[str(required_absence.id)]["status"] == "absent"

    # Missing the optional activity is represented only in the read model.
    assert not AttendanceRecord.objects.filter(
        session=missed_optional,
        member=member_in_branch_a,
    ).exists()


@pytest.mark.django_db
def test_event_schedule_api_keeps_saved_session_requirement_after_event_default_changes(branch_a):
    from apps.attendance.services import get_or_open_session
    from apps.events.models import Event
    from apps.events.serializers import EventScheduleSerializer

    event, schedule = _make_event(branch_a, requirement=AttendanceRequirement.OPTIONAL)
    session = get_or_open_session(
        branch_a,
        event_schedule=schedule,
        label="Voluntary Wednesday Chapel",
    )
    assert session.attendance_requirement == AttendanceRequirement.OPTIONAL

    event.attendance_requirement = AttendanceRequirement.REQUIRED
    event.save(update_fields=["attendance_requirement"])
    schedule.refresh_from_db()

    assert EventScheduleSerializer(schedule).data["attendance_requirement"] == "OPTIONAL"
