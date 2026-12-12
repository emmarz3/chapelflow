import datetime as dt

import pytest
from django.utils import timezone


def _grant(role, *codes):
    from apps.accounts.models import Permission, RolePermission
    for code in codes:
        permission, _ = Permission.objects.get_or_create(code=code)
        RolePermission.objects.get_or_create(legacy_role_code=role, permission=permission)


@pytest.fixture
def carol_admin(branch_a):
    from apps.accounts.models import User
    from common.constants.roles import PermissionCodes, Roles

    _grant(
        Roles.CHAPEL_ADMIN,
        PermissionCodes.EVENTS_VIEW,
        PermissionCodes.EVENTS_CREATE,
        PermissionCodes.EVENTS_UPDATE,
        PermissionCodes.EVENTS_DELETE,
        PermissionCodes.ATTENDANCE_CREATE,
    )
    user = User.objects.create_user(
        email="carol-admin@test.com",
        password="Pass12345!",
        role=Roles.CHAPEL_ADMIN,
        branch=branch_a,
    )
    user.mfa_enabled = True
    user.save(update_fields=["mfa_enabled"])
    return user


@pytest.mark.django_db
class TestCarolProgramme:
    def _event(self, branch_a):
        from apps.events.models import Event
        from apps.events.services import generate_event_schedules

        start = timezone.now() + dt.timedelta(days=2)
        event = Event.objects.create(
            branch=branch_a,
            title="Chrisland University Carol",
            description="University Carol",
            start_time=start,
            end_time=start + dt.timedelta(hours=3),
            is_public=True,
            attendance_requirement="REQUIRED",
        )
        schedule = generate_event_schedules(event)[0]
        return event, schedule

    def test_published_hymnbook_is_public_and_attendance_is_optional(self, api_client, branch_a, carol_admin):
        from apps.events.models import AttendanceSession if False else Event
        from apps.events.models import CarolProgramme, CarolProgrammeItem, CarolSection
        from apps.attendance.models import AttendanceSession
        from common.constants.attendance import AttendanceRequirement

        event, schedule = self._event(branch_a)
        api_client.force_authenticate(user=carol_admin)

        created = api_client.post("/api/v1/carol-programmes/", {
            "event": str(event.id),
            "slug": "chrisland-university-carol-2026",
            "title": "Chrisland University Carol",
            "subtitle": "Digital Order of Service",
            "theme": "A Season of Joy and Worship",
            "is_published": False,
        }, format="json")
        assert created.status_code == 201
        programme = CarolProgramme.objects.get(event=event)
        event.refresh_from_db()
        assert event.attendance_requirement == AttendanceRequirement.OPTIONAL
        assert not programme.is_published

        hidden = api_client.get("/api/v1/carol-programmes/public/chrisland-university-carol-2026/")
        assert hidden.status_code == 404

        section_response = api_client.post("/api/v1/carol-sections/", {
            "programme": str(programme.id), "title": "Congregational Hymns",
            "sort_order": 1, "is_published": True,
        }, format="json")
        assert section_response.status_code == 201
        section = CarolSection.objects.get(programme=programme)
        hymn_response = api_client.post("/api/v1/carol-items/", {
            "section": str(section.id), "item_type": "HYMN",
            "title": "O Come All Ye Faithful", "lyrics": "Verse one",
            "chorus": "Come and behold Him", "sort_order": 1, "is_published": True,
        }, format="json")
        assert hymn_response.status_code == 201
        hymn = CarolProgrammeItem.objects.get(section=section)
        assert hymn.lyrics == "Verse one"

        published = api_client.patch(
            f"/api/v1/carol-programmes/{programme.id}/",
            {"is_published": True},
            format="json",
        )
        assert published.status_code == 200

        public = api_client.get("/api/v1/carol-programmes/public/chrisland-university-carol-2026/")
        assert public.status_code == 200
        assert public.data["data"]["sections"][0]["items"][0]["title"] == "O Come All Ye Faithful"

        session_response = api_client.post(
            f"/api/v1/carol-programmes/{programme.id}/attendance-session/",
            {},
            format="json",
        )
        assert session_response.status_code == 200
        session = AttendanceSession.objects.get(event_schedule=schedule)
        assert session.attendance_requirement == AttendanceRequirement.OPTIONAL
        assert session.is_open is True
        assert session_response.data["data"]["attendance_requirement"] == "OPTIONAL"

    def test_unpublished_announcement_does_not_appear_publicly(self, api_client, branch_a, carol_admin):
        from apps.events.models import CarolAnnouncement, CarolProgramme

        event, _ = self._event(branch_a)
        api_client.force_authenticate(user=carol_admin)
        response = api_client.post("/api/v1/carol-programmes/", {
            "event": str(event.id),
            "slug": "carol-announcement-test",
            "title": "Test Carol",
            "is_published": True,
        }, format="json")
        assert response.status_code == 201
        programme = CarolProgramme.objects.get(event=event)
        api_client.post("/api/v1/carol-announcements/", {
            "programme": str(programme.id),
            "title": "Rehearsal update",
            "body": "The rehearsal time has been confirmed.",
            "is_published": False,
        }, format="json")
        assert CarolAnnouncement.objects.filter(programme=programme, is_published=False).exists()
        public = api_client.get("/api/v1/carol-programmes/public/carol-announcement-test/")
        assert public.status_code == 200
        assert public.data["data"]["announcements"] == []
