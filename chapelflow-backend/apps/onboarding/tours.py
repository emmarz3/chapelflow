from apps.members.models import CommunityClassification, Member
from common.constants.roles import Roles

from .models import OnboardingAudience


TOUR_VERSIONS = {audience: 1 for audience, _ in OnboardingAudience.choices}

TOUR_STEP_IDS = {
    OnboardingAudience.STUDENT_MEMBER: {
        "dashboard", "profile_menu", "notification_control", "portal_navigation",
        "chapel_pass", "attendance_history", "communities", "join_community",
        "events", "giving", "announcements", "prayer_care", "upper_room",
        "notifications", "profile",
    },
    OnboardingAudience.STAFF_MEMBER: {
        "dashboard", "profile_menu", "notification_control", "portal_navigation",
        "events", "announcements", "prayer_care", "upper_room", "giving",
        "notifications", "profile",
    },
    OnboardingAudience.GUEST_MEMBER: {
        "dashboard", "profile_menu", "notification_control", "portal_navigation",
        "events", "announcements", "prayer_care", "upper_room", "giving",
        "notifications", "profile",
    },
    OnboardingAudience.UNIT_LEADER: {
        "dashboard", "profile_menu", "notification_control", "portal_navigation",
        "leadership_notices", "operations", "community", "members", "events",
        "prayer_care", "upper_room", "notifications", "profile",
    },
    OnboardingAudience.FELLOWSHIP_LEADER: {
        "dashboard", "profile_menu", "notification_control", "portal_navigation",
        "leadership_notices", "operations", "community", "members", "events",
        "prayer_care", "upper_room", "notifications", "profile",
    },
    OnboardingAudience.CHAPLAIN: {
        "dashboard", "profile_menu", "notification_control", "portal_navigation",
        "operations", "attendance", "control_room", "community_oversight",
        "leadership_notices", "members", "sermons_gallery", "gallery", "events",
        "prayer_care", "upper_room", "notifications", "profile",
    },
    OnboardingAudience.STUDENT_CHAPLAIN: {
        "dashboard", "profile_menu", "notification_control", "portal_navigation",
        "operations", "attendance", "control_room", "community_oversight",
        "leadership_notices", "members", "gallery", "events", "prayer_care",
        "upper_room", "notifications", "profile",
    },
}

STEP_PERMISSION_CODES = {
    "communities": "groups.view",
    "community": "groups.view",
    "members": "members.view",
    "attendance": "attendance.view",
    "control_room": "attendance.create",
    "events": "events.view",
}


def audience_for_user(user) -> str | None:
    """Resolve the same selected dashboard context used by the web client."""
    role_code = user.get_role_code()
    if role_code == Roles.MEMBER:
        community = (
            Member.objects.filter(user=user)
            .values_list("community", flat=True)
            .first()
            or CommunityClassification.STUDENT
        )
        return {
            CommunityClassification.STUDENT: OnboardingAudience.STUDENT_MEMBER,
            CommunityClassification.STAFF: OnboardingAudience.STAFF_MEMBER,
            CommunityClassification.GUEST: OnboardingAudience.GUEST_MEMBER,
        }.get(community)
    if role_code in {
        Roles.UNIT_HEAD,
        Roles.UNIT_LEADER,
        Roles.MINISTRY_GROUP_LEADER,
    }:
        return OnboardingAudience.UNIT_LEADER
    if role_code == Roles.FELLOWSHIP_LEADER:
        return OnboardingAudience.FELLOWSHIP_LEADER
    if role_code == Roles.CHAPLAIN:
        return OnboardingAudience.CHAPLAIN
    if role_code == Roles.STUDENT_CHAPLAIN:
        return OnboardingAudience.STUDENT_CHAPLAIN
    return None


def accessible_step_ids(user, audience: str) -> set[str]:
    steps = TOUR_STEP_IDS.get(audience, set())
    allowed = {
        step_id
        for step_id in steps
        if step_id not in STEP_PERMISSION_CODES
        or user.has_perm_code(STEP_PERMISSION_CODES[step_id])
    }
    if "sermons_gallery" in allowed or "gallery" in allowed:
        from common.permissions.media import user_has_media_management_access

        if not user_has_media_management_access(user):
            allowed.discard("sermons_gallery")
            allowed.discard("gallery")
    return allowed
