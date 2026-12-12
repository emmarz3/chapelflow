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
        PermissionCodes.ATTENDANCE_VIEW,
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


def _seed_minimum_programme_content(api_client, programme_id):
    section = api_client.post("/api/v1/carol-sections/", {
        "programme": str(programme_id),
        "title": "Opening session",
        "sort_order": 1,
        "is_published": True,
    }, format="json")
    assert section.status_code == 201, section.data
    section_payload = section.data.get("data", section.data)
    item = api_client.post("/api/v1/carol-items/", {
        "section": section_payload["id"],
        "item_type": "OTHER",
        "title": "Opening prayer",
        "content": "Official opening prayer.",
        "sort_order": 1,
        "is_published": True,
    }, format="json")
    assert item.status_code == 201, item.data


def _approve_and_publish(api_client, programme_id):
    approved = api_client.post(
        f"/api/v1/carol-programmes/{programme_id}/approve/",
        {},
        format="json",
    )
    assert approved.status_code == 200, approved.data
    published = api_client.patch(
        f"/api/v1/carol-programmes/{programme_id}/",
        {"is_published": True},
        format="json",
    )
    assert published.status_code == 200, published.data
    return published


@pytest.mark.django_db
class TestCarolProgramme:
    def _event(self, branch_a):
        from apps.events.models import Event
        from apps.events.services import generate_event_schedules

        start = timezone.now() + dt.timedelta(days=2)
        event = Event.objects.create(
            branch=branch_a,
            title="Chrisland University Carol",
            start_time=start,
            end_time=start + dt.timedelta(hours=3),
            is_public=True,
            attendance_requirement="REQUIRED",
        )
        schedule = generate_event_schedules(event)[0]
        return event, schedule

    def test_published_hymnbook_is_public_and_attendance_is_optional(self, api_client, branch_a, carol_admin):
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
        unlicensed_hymn = api_client.post("/api/v1/carol-items/", {
            "section": str(section.id), "item_type": "HYMN",
            "title": "Unlicensed hymn", "lyrics": "Lyrics awaiting permission",
            "is_published": True,
        }, format="json")
        assert unlicensed_hymn.status_code == 400
        default_published_hymn = api_client.post("/api/v1/carol-items/", {
            "section": str(section.id), "item_type": "HYMN",
            "title": "Default-published hymn", "lyrics": "Rights still need confirmation",
        }, format="json")
        assert default_published_hymn.status_code == 400
        hymn_response = api_client.post("/api/v1/carol-items/", {
            "section": str(section.id), "item_type": "HYMN",
            "title": "O Come All Ye Faithful", "lyrics": "Verse one",
            "chorus": "Come and behold Him", "sort_order": 1, "is_published": True,
            "publication_rights_confirmed": True,
        }, format="json")
        assert hymn_response.status_code == 201
        hymn = CarolProgrammeItem.objects.get(section=section)
        assert hymn.lyrics == "Verse one"

        draft_item_response = api_client.post("/api/v1/carol-items/", {
            "section": str(section.id),
            "item_type": "OTHER",
            "title": "Organiser draft notes",
            "content": "Internal notes not for attendees.",
            "is_published": False,
            "sort_order": 2,
        }, format="json")
        assert draft_item_response.status_code == 201
        draft_item_id = draft_item_response.data["data"]["id"]

        premature_live = api_client.patch(
            f"/api/v1/carol-programmes/{programme.id}/live/",
            {"is_live": True, "current_item": str(hymn.id)},
            format="json",
        )
        assert premature_live.status_code == 409

        _approve_and_publish(api_client, programme.id)

        public = api_client.get("/api/v1/carol-programmes/public/chrisland-university-carol-2026/")
        assert public.status_code == 200
        assert public.data["data"]["sections"][0]["items"][0]["title"] == "O Come All Ye Faithful"

        draft_live_response = api_client.patch(
            f"/api/v1/carol-programmes/{programme.id}/live/",
            {"current_item": draft_item_id},
            format="json",
        )
        assert draft_live_response.status_code == 400

        live_response = api_client.patch(
            f"/api/v1/carol-programmes/{programme.id}/live/",
            {"is_live": True, "current_item": str(hymn.id)},
            format="json",
        )
        assert live_response.status_code == 200
        paused = api_client.patch(
            f"/api/v1/carol-programmes/{programme.id}/live/",
            {"is_paused": True},
            format="json",
        )
        assert paused.status_code == 200
        assert paused.data["data"]["is_paused"] is True
        resumed = api_client.patch(
            f"/api/v1/carol-programmes/{programme.id}/live/",
            {"is_paused": False},
            format="json",
        )
        assert resumed.status_code == 200

        # Any content edit invalidates the approval, withdraws the public version and ends live mode.
        edited_hymn = api_client.patch(
            f"/api/v1/carol-items/{hymn.id}/",
            {"lyrics": "Updated approved lyrics"},
            format="json",
        )
        assert edited_hymn.status_code == 200
        programme.refresh_from_db()
        assert not programme.is_approved
        assert not programme.is_published
        live_state = programme.live_state
        assert not live_state.is_live
        assert not live_state.is_paused
        assert live_state.ended_at is not None
        withdrawn = api_client.get("/api/v1/carol-programmes/public/chrisland-university-carol-2026/")
        assert withdrawn.status_code == 404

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

        carol_register = api_client.get(
            f"/api/v1/carol-programmes/{programme.id}/attendance-report/",
        )
        assert carol_register.status_code == 200, carol_register.data
        assert carol_register.data["data"]["event_id"] == str(event.id)
        assert carol_register.data["data"]["total_check_ins"] == 0
        assert len(carol_register.data["data"]["sessions"]) == 1
        assert carol_register.data["data"]["sessions"][0]["attendance_requirement"] == "OPTIONAL"

        # A completed OPTIONAL Carol session is visible as voluntary participation,
        # but is not a compulsory service and cannot create a missed-service absence.
        session.is_open = False
        session.state = "CLOSED"
        session.closed_at = timezone.now()
        session.save(update_fields=["is_open", "state", "closed_at"])
        monthly = api_client.get(
            "/api/v1/attendance/sessions/monthly-report/",
            {"month": timezone.localdate().strftime("%Y-%m"), "branch": str(branch_a.id)},
        )
        assert monthly.status_code == 200, monthly.data
        assert monthly.data["data"]["compulsory_session_count"] == 0
        assert monthly.data["data"]["voluntary_session_count"] == 1
        assert monthly.data["data"]["sunday_absentees"] == []

    def test_legacy_published_programme_is_hidden_until_it_is_approved(self, api_client, branch_a, carol_admin):
        from apps.events.models import CarolProgramme

        event, _ = self._event(branch_a)
        api_client.force_authenticate(user=carol_admin)
        created = api_client.post("/api/v1/carol-programmes/", {
            "event": str(event.id),
            "slug": "legacy-carol-approval-test",
            "title": "Legacy Published Carol",
            "is_published": False,
        }, format="json")
        assert created.status_code == 201
        programme = CarolProgramme.objects.get(event=event)

        # Simulate a record from before the approval workflow existed.
        programme.is_published = True
        programme.save(update_fields=["is_published", "updated_at"])
        public = api_client.get("/api/v1/carol-programmes/public/legacy-carol-approval-test/")
        assert public.status_code == 404

    def test_unpublished_announcement_does_not_appear_publicly(self, api_client, branch_a, carol_admin):
        from apps.events.models import CarolAnnouncement, CarolProgramme

        event, _ = self._event(branch_a)
        api_client.force_authenticate(user=carol_admin)
        response = api_client.post("/api/v1/carol-programmes/", {
            "event": str(event.id),
            "slug": "carol-announcement-test",
            "title": "Test Carol",
            "is_published": False,
        }, format="json")
        assert response.status_code == 201
        programme = CarolProgramme.objects.get(event=event)
        premature_announcement = api_client.post("/api/v1/carol-announcements/", {
            "programme": str(programme.id),
            "title": "Premature event update",
            "body": "This must not be broadcast while the programme is still a draft.",
            "is_published": True,
        }, format="json")
        assert premature_announcement.status_code == 400
        empty_approval = api_client.post(
            f"/api/v1/carol-programmes/{programme.id}/approve/",
            {},
            format="json",
        )
        assert empty_approval.status_code == 400
        _seed_minimum_programme_content(api_client, programme.id)
        _approve_and_publish(api_client, programme.id)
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


    def test_christmas_resources_outreach_and_prayer_moderation(self, api_client, branch_a, carol_admin):
        from apps.events.models import (
            CarolProgramme,
            ChristmasOutreachInitiative,
            ChristmasPrayerSubmission,
            ChristmasResource,
        )

        event, _ = self._event(branch_a)
        api_client.force_authenticate(user=carol_admin)
        created = api_client.post("/api/v1/carol-programmes/", {
            "event": str(event.id),
            "slug": "christmas-community-test",
            "title": "Christmas Community Test",
            "is_published": False,
        }, format="json")
        assert created.status_code == 201
        programme = CarolProgramme.objects.get(event=event)
        _seed_minimum_programme_content(api_client, programme.id)
        _approve_and_publish(api_client, programme.id)

        unconfirmed_media = api_client.post("/api/v1/christmas-resources/", {
            "programme": str(programme.id),
            "resource_type": "VIDEO",
            "title": "Unconfirmed event recording",
            "external_url": "https://media.example.test/carol.mp4",
            "is_published": True,
        }, format="json")
        assert unconfirmed_media.status_code == 400

        resource_response = api_client.post("/api/v1/christmas-resources/", {
            "programme": str(programme.id),
            "resource_type": "DEVOTIONAL",
            "title": "Christmas Day Reflection",
            "summary": "A reflection on the birth of Christ.",
            "body": "Read Luke 2 and reflect on the message of hope.",
            "scripture_reference": "Luke 2:1-20",
            "is_published": False,
        }, format="json")
        assert resource_response.status_code == 201
        resource = ChristmasResource.objects.get(programme=programme)
        hidden_resources = api_client.get(f"/api/v1/christmas-resources/public/?programme={programme.id}")
        assert hidden_resources.status_code == 200
        assert hidden_resources.data["data"] == []

        published_resource = api_client.patch(
            f"/api/v1/christmas-resources/{resource.id}/",
            {"is_published": True},
            format="json",
        )
        assert published_resource.status_code == 200
        public_resources = api_client.get(f"/api/v1/christmas-resources/public/?programme={programme.id}")
        assert public_resources.status_code == 200
        assert public_resources.data["data"][0]["title"] == "Christmas Day Reflection"

        outreach_response = api_client.post("/api/v1/christmas-outreach/", {
            "branch": str(branch_a.id),
            "title": "Christmas Kindness Visit",
            "summary": "An approved community outreach initiative.",
            "location": "Chrisland University",
            "is_published": False,
        }, format="json")
        assert outreach_response.status_code == 201
        outreach = ChristmasOutreachInitiative.objects.get(title="Christmas Kindness Visit")
        assert api_client.get("/api/v1/christmas-outreach/public/").data["data"] == []
        published_outreach = api_client.patch(
            f"/api/v1/christmas-outreach/{outreach.id}/",
            {"is_published": True},
            format="json",
        )
        assert published_outreach.status_code == 200
        assert api_client.get("/api/v1/christmas-outreach/public/").data["data"][0]["title"] == "Christmas Kindness Visit"

        private_prayer = api_client.post("/api/v1/christmas-prayers/submit/", {
            "body": "Please pray for my family this Christmas.",
            "is_anonymous": True,
            "allow_public": False,
        }, format="json")
        assert private_prayer.status_code == 201
        private_record = ChristmasPrayerSubmission.objects.get(id=private_prayer.data["data"]["id"])
        assert private_record.status == ChristmasPrayerSubmission.Status.PENDING
        assert api_client.get("/api/v1/christmas-prayers/public/").data["data"] == []

        public_prayer = api_client.post("/api/v1/christmas-prayers/submit/", {
            "body": "Thank God for His faithfulness this year.",
            "display_name": "A Chapel Member",
            "is_anonymous": False,
            "allow_public": True,
        }, format="json")
        assert public_prayer.status_code == 201
        public_record = ChristmasPrayerSubmission.objects.get(id=public_prayer.data["data"]["id"])
        assert api_client.get("/api/v1/christmas-prayers/public/").data["data"] == []

        moderated = api_client.patch(
            f"/api/v1/christmas-prayers/{public_record.id}/moderate/",
            {"status": "APPROVED"},
            format="json",
        )
        assert moderated.status_code == 200
        approved = api_client.get("/api/v1/christmas-prayers/public/")
        assert approved.status_code == 200
        assert len(approved.data["data"]) == 1
        assert approved.data["data"][0]["body"] == "Thank God for His faithfulness this year."
        assert "created_by" not in approved.data["data"][0]

        report_response = api_client.post(
            f"/api/v1/christmas-prayers/{public_record.id}/report/",
            {"reason": "Inappropriate content", "details": "Please review the public wording."},
            format="json",
        )
        assert report_response.status_code == 201
        report_id = report_response.data["data"]["id"]
        open_reports = api_client.get("/api/v1/christmas-prayer-reports/?status=OPEN")
        assert open_reports.status_code == 200
        assert len(open_reports.data["data"]) == 1
        assert open_reports.data["data"][0]["prayer_body"] == "Thank God for His faithfulness this year."
        reviewed = api_client.patch(
            f"/api/v1/christmas-prayer-reports/{report_id}/",
            {"status": "DISMISSED", "review_note": "Reviewed; no action required."},
            format="json",
        )
        assert reviewed.status_code == 200

