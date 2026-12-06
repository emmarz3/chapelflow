import pytest
from django.urls import reverse
from django.db.models import Q
from rest_framework.test import APIClient

from apps.accounts.models import Permission, RolePermission
from apps.members.models import CommunityClassification, Member
from apps.onboarding.models import OnboardingProgress
from common.constants.roles import Roles


@pytest.fixture
def student_user(make_user, branch_a):
    user = make_user(
        email="onboarding-student@test.com",
        role=Roles.MEMBER,
        branch=branch_a,
    )
    Member.objects.create(
        user=user,
        branch=branch_a,
        first_name="Ada",
        last_name="Member",
        community=CommunityClassification.STUDENT,
    )
    return user


def progress_payload(**overrides):
    return {
        "tour_key": "student_member",
        "tour_version": 1,
        "status": "in_progress",
        "current_step_id": "dashboard",
        **overrides,
    }


@pytest.mark.django_db
def test_progress_requires_an_authenticated_active_user(api_client):
    response = api_client.get(reverse("onboarding-progress"))
    assert response.status_code in {401, 403}


@pytest.mark.django_db
def test_progress_is_private_and_patch_uses_authenticated_owner(
    api_client, student_user, make_user, branch_a
):
    other = make_user(
        email="other-onboarding-user@test.com",
        role=Roles.MEMBER,
        branch=branch_a,
    )
    api_client.force_authenticate(user=student_user)
    response = api_client.patch(
        reverse("onboarding-progress"),
        progress_payload(user_id=str(other.pk)),
        format="json",
    )

    assert response.status_code == 200
    assert response.data["data"]["current_step_id"] == "dashboard"
    record = OnboardingProgress.objects.get()
    assert record.user_id == student_user.pk

    second_device = APIClient()
    second_device.force_authenticate(user=student_user)
    resumed = second_device.get(reverse("onboarding-progress"))
    assert resumed.status_code == 200
    assert resumed.data["data"][0]["id"] == str(record.pk)

    api_client.force_authenticate(user=other)
    response = api_client.get(reverse("onboarding-progress"))
    assert response.status_code == 200
    assert response.data["data"] == []


@pytest.mark.django_db
def test_progress_resumes_and_terminal_statuses_are_idempotent(api_client, student_user):
    api_client.force_authenticate(user=student_user)
    url = reverse("onboarding-progress")

    started = api_client.patch(url, progress_payload(), format="json")
    assert started.status_code == 200
    started_at = started.data["data"]["started_at"]
    assert started_at

    completed = api_client.patch(
        url,
        progress_payload(status="completed", current_step_id=None),
        format="json",
    )
    assert completed.status_code == 200
    completed_at = completed.data["data"]["completed_at"]
    assert completed_at
    repeated_completion = api_client.patch(
        url,
        progress_payload(status="completed", current_step_id=None),
        format="json",
    )
    assert repeated_completion.data["data"]["completed_at"] == completed_at

    resumed = api_client.patch(url, progress_payload(), format="json")
    assert resumed.status_code == 200
    assert resumed.data["data"]["started_at"] == started_at
    assert resumed.data["data"]["completed_at"] is None

    skipped = api_client.patch(
        url,
        progress_payload(status="skipped", current_step_id=None),
        format="json",
    )
    assert skipped.status_code == 200
    skipped_at = skipped.data["data"]["skipped_at"]
    assert skipped_at
    assert skipped.data["data"]["completed_at"] is None
    repeated_skip = api_client.patch(
        url,
        progress_payload(status="skipped", current_step_id=None),
        format="json",
    )
    assert repeated_skip.data["data"]["skipped_at"] == skipped_at
    assert OnboardingProgress.objects.filter(user=student_user).count() == 1


@pytest.mark.django_db
def test_step_key_version_and_role_are_server_validated(api_client, student_user):
    api_client.force_authenticate(user=student_user)
    url = reverse("onboarding-progress")

    invalid_step = api_client.patch(
        url,
        progress_payload(current_step_id="service_control_room"),
        format="json",
    )
    assert invalid_step.status_code == 400

    invalid_version = api_client.patch(
        url,
        progress_payload(tour_version=2),
        format="json",
    )
    assert invalid_version.status_code == 400

    wrong_role = api_client.patch(
        url,
        progress_payload(tour_key="chaplain"),
        format="json",
    )
    assert wrong_role.status_code == 403
    assert not OnboardingProgress.objects.exists()


@pytest.mark.django_db
def test_permission_gated_steps_are_rejected_after_permission_revocation(
    api_client, student_user
):
    permission = Permission.objects.get(code="groups.view")
    RolePermission.objects.filter(
        Q(legacy_role_code=Roles.MEMBER) | Q(role_obj__code=Roles.MEMBER),
        permission=permission,
    ).delete()

    api_client.force_authenticate(user=student_user)
    response = api_client.patch(
        reverse("onboarding-progress"),
        progress_payload(current_step_id="communities"),
        format="json",
    )
    assert response.status_code == 400
    assert not OnboardingProgress.objects.exists()


@pytest.mark.django_db
def test_role_context_change_keeps_prior_audience_progress(api_client, student_user):
    api_client.force_authenticate(user=student_user)
    url = reverse("onboarding-progress")
    first = api_client.patch(url, progress_payload(), format="json")
    assert first.status_code == 200

    member = student_user.member_profile
    member.community = CommunityClassification.STAFF
    member.save(update_fields=["community"])

    second = api_client.patch(
        url,
        progress_payload(tour_key="staff_member"),
        format="json",
    )
    assert second.status_code == 200
    assert OnboardingProgress.objects.filter(user=student_user).count() == 2
    assert set(
        OnboardingProgress.objects.filter(user=student_user).values_list(
            "tour_key", flat=True
        )
    ) == {"student_member", "staff_member"}


@pytest.mark.django_db
def test_unsupported_roles_cannot_create_tour_records(api_client, make_user, branch_a):
    user = make_user(
        email="chapel-admin-onboarding@test.com",
        role=Roles.CHAPEL_ADMIN,
        branch=branch_a,
    )
    api_client.force_authenticate(user=user)
    response = api_client.patch(
        reverse("onboarding-progress"), progress_payload(), format="json"
    )
    assert response.status_code == 403
    assert not OnboardingProgress.objects.exists()
