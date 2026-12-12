from types import SimpleNamespace
from io import StringIO
from unittest.mock import patch

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase
from rest_framework import serializers
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.accounts.models import User
from apps.accounts.serializers import InstitutionalAccountSerializer
from apps.audit.models import AuditLog
from apps.organizations.models import Branch, Organization


class SuperAdminAccountTests(TestCase):
    def setUp(self):
        organization = Organization.objects.create(name="Chrisland University", slug="cuc-admin-test")
        self.branch = Branch.objects.create(
            organization=organization, name="Chrisland University Chapel", branch_type="CHAPEL"
        )
        self.admin = User.objects.create_superuser(
            email="admin@example.edu", password="An-appropriately-long-test-password-123",
            first_name="Admin", last_name="One",
        )

    def test_only_twelve_active_usher_accounts_can_be_provisioned(self):
        request = SimpleNamespace(user=self.admin)
        for number in range(1, 13):
            serializer = InstitutionalAccountSerializer(
                data={
                    "email": f"usher{number}@example.edu", "first_name": "Usher", "last_name": str(number),
                    "password": "An-appropriately-long-test-password-123", "role": "ATTENDANCE_USHER",
                },
                context={"request": request},
            )
            self.assertTrue(serializer.is_valid(), serializer.errors)
            serializer.save()

        self.assertEqual(User.objects.filter(role="ATTENDANCE_USHER", is_active=True).count(), 12)

        thirteenth = InstitutionalAccountSerializer(
            data={
                "email": "usher13@example.edu", "first_name": "Usher", "last_name": "Thirteen",
                "password": "An-appropriately-long-test-password-123", "role": "ATTENDANCE_USHER",
            },
            context={"request": request},
        )
        self.assertTrue(thirteenth.is_valid(), thirteenth.errors)
        with self.assertRaises(serializers.ValidationError) as raised:
            thirteenth.save()
        self.assertIn("Only 12 active Attendance Usher accounts are allowed.", str(raised.exception))

    def test_inactive_usher_does_not_consume_one_of_twelve_active_slots(self):
        request = SimpleNamespace(user=self.admin)
        for number in range(1, 13):
            serializer = InstitutionalAccountSerializer(
                data={
                    "email": f"usher{number}@example.edu", "first_name": "Usher", "last_name": str(number),
                    "password": "An-appropriately-long-test-password-123", "role": "ATTENDANCE_USHER",
                },
                context={"request": request},
            )
            self.assertTrue(serializer.is_valid(), serializer.errors)
            serializer.save()

        first_usher = User.objects.get(email="usher1@example.edu")
        disable = InstitutionalAccountSerializer(
            first_usher,
            data={"is_active": False},
            partial=True,
            context={"request": request},
        )
        self.assertTrue(disable.is_valid(), disable.errors)
        disable.save()

        replacement = InstitutionalAccountSerializer(
            data={
                "email": "usher13@example.edu", "first_name": "Usher", "last_name": "Thirteen",
                "password": "An-appropriately-long-test-password-123", "role": "ATTENDANCE_USHER",
            },
            context={"request": request},
        )
        self.assertTrue(replacement.is_valid(), replacement.errors)
        replacement.save()
        self.assertEqual(User.objects.filter(role="ATTENDANCE_USHER", is_active=True).count(), 12)

    def test_reactivating_usher_is_blocked_when_twelve_other_active_ushers_exist(self):
        request = SimpleNamespace(user=self.admin)
        for number in range(1, 13):
            serializer = InstitutionalAccountSerializer(
                data={
                    "email": f"usher{number}@example.edu", "first_name": "Usher", "last_name": str(number),
                    "password": "An-appropriately-long-test-password-123", "role": "ATTENDANCE_USHER",
                },
                context={"request": request},
            )
            self.assertTrue(serializer.is_valid(), serializer.errors)
            serializer.save()

        inactive = User.objects.create_user(
            email="inactive-usher@example.edu",
            password="An-appropriately-long-test-password-123",
            first_name="Inactive",
            last_name="Usher",
            role="ATTENDANCE_USHER",
            branch=self.branch,
            is_active=False,
        )
        reactivate = InstitutionalAccountSerializer(
            inactive,
            data={"is_active": True},
            partial=True,
            context={"request": request},
        )
        self.assertTrue(reactivate.is_valid(), reactivate.errors)
        with self.assertRaises(serializers.ValidationError) as raised:
            reactivate.save()
        self.assertIn("Only 12 active Attendance Usher accounts are allowed.", str(raised.exception))

    def test_bootstrap_is_idempotent_and_refuses_a_conflicting_identity(self):
        # The existing test admin establishes the single-admin condition.
        with patch.dict("os.environ", {"SUPER_ADMIN_EMAIL": "admin@example.edu", "SUPER_ADMIN_PASSWORD": "not-used"}):
            call_command("bootstrap_super_admin")
        self.assertEqual(User.objects.filter(role="SUPER_ADMIN").count(), 1)
        with patch.dict("os.environ", {"SUPER_ADMIN_EMAIL": "other@example.edu", "SUPER_ADMIN_PASSWORD": "not-used"}):
            with self.assertRaises(CommandError):
                call_command("bootstrap_super_admin")

    def test_bootstrap_syncs_existing_password_to_environment(self):
        new_password = "Current-env-password-123!"
        output = StringIO()
        with patch.dict("os.environ", {
            "SUPER_ADMIN_EMAIL": "admin@example.edu",
            "SUPER_ADMIN_PASSWORD": new_password,
        }, clear=False):
            call_command("bootstrap_super_admin", stdout=output)

        self.admin.refresh_from_db()
        self.assertTrue(self.admin.check_password(new_password))
        self.assertIn("password was synced to match", output.getvalue())

        output = StringIO()
        with patch.dict("os.environ", {
            "SUPER_ADMIN_EMAIL": "admin@example.edu",
            "SUPER_ADMIN_PASSWORD": new_password,
        }, clear=False):
            call_command("bootstrap_super_admin", stdout=output)
        self.assertIn("Super Admin already exists; no account was created.", output.getvalue())

    def test_explicit_password_reset_emits_warning(self):
        output = StringIO()
        with patch.dict("os.environ", {
            "SUPER_ADMIN_EMAIL": "admin@example.edu",
            "SUPER_ADMIN_PASSWORD": "Reset-password-123!",
            "RESET_SUPER_ADMIN_PASSWORD": "true",
        }, clear=False):
            call_command("bootstrap_super_admin", stdout=output)

        self.admin.refresh_from_db()
        self.assertTrue(self.admin.check_password("Reset-password-123!"))
        self.assertIn("RESET_SUPER_ADMIN_PASSWORD is set", output.getvalue())

    def test_super_admin_issues_temporary_password_and_user_must_replace_it(self):
        account = User.objects.create_user(
            email="leader@example.edu",
            password="Original-password-123!",
            role="UNIT_HEAD",
            branch=self.branch,
        )
        client = APIClient()
        client.force_authenticate(self.admin)

        response = client.post(f"/api/v1/auth/institutional-accounts/{account.id}/password-reset/")

        self.assertEqual(response.status_code, 200)
        temporary_password = response.data["data"]["temporary_password"]
        self.assertGreaterEqual(len(temporary_password), 12)
        account.refresh_from_db()
        self.assertTrue(account.check_password(temporary_password))
        self.assertFalse(account.check_password("Original-password-123!"))
        self.assertTrue(account.password_change_required)

        audit = AuditLog.objects.get(
            action="PASSWORD_CHANGE",
            resource_id=str(account.id),
            user=self.admin,
        )
        self.assertNotIn(temporary_password, str(audit.metadata))

        # A real JWT is restricted to identity/password endpoints until the
        # temporary credential has been replaced.
        client.force_authenticate(user=None)
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {AccessToken.for_user(account)}")
        blocked = client.get("/api/v1/auth/sessions/")
        self.assertEqual(blocked.status_code, 401)

        changed = client.post("/api/v1/auth/change-password/", {
            "old_password": temporary_password,
            "new_password": "A-new-private-password-456!",
        })
        self.assertEqual(changed.status_code, 200)
        account.refresh_from_db()
        self.assertFalse(account.password_change_required)
        self.assertTrue(account.check_password("A-new-private-password-456!"))

    def test_non_super_admin_cannot_issue_temporary_password(self):
        account = User.objects.create_user(
            email="leader2@example.edu",
            password="Original-password-123!",
            role="UNIT_HEAD",
            branch=self.branch,
        )
        chapel_admin = User.objects.create_user(
            email="chapel-admin@example.edu",
            password="Chapel-admin-password-123!",
            role="CHAPEL_ADMIN",
            branch=self.branch,
        )
        client = APIClient()
        client.force_authenticate(chapel_admin)

        response = client.post(f"/api/v1/auth/institutional-accounts/{account.id}/password-reset/")

        self.assertEqual(response.status_code, 403)
        account.refresh_from_db()
        self.assertTrue(account.check_password("Original-password-123!"))

    def test_account_directory_lists_all_roles_without_password_material(self):
        student = User.objects.create_user(
            email="student@example.edu", password="Student-password-123!", role="MEMBER", branch=self.branch,
        )
        client = APIClient()
        client.force_authenticate(self.admin)

        response = client.get("/api/v1/auth/admin/accounts/?search=student")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["data"]["count"], 1)
        account = response.data["data"]["items"][0]
        self.assertEqual(account["id"], str(student.id))
        self.assertEqual(account["role"], "MEMBER")
        self.assertNotIn("password", account)
        self.assertNotIn(student.password, str(response.data))

        client.force_authenticate(student)
        self.assertEqual(client.get("/api/v1/auth/admin/accounts/").status_code, 403)

    def test_admin_can_reset_student_password_but_cannot_reset_super_admin(self):
        student = User.objects.create_user(
            email="student2@example.edu", password="Original-password-123!", role="MEMBER", branch=self.branch,
        )
        client = APIClient()
        client.force_authenticate(self.admin)
        self.assertEqual(client.post(f"/api/v1/auth/admin/accounts/{self.admin.id}/password-reset/").status_code, 404)
        response = client.post(f"/api/v1/auth/admin/accounts/{student.id}/password-reset/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Cache-Control"], "no-store")
        student.refresh_from_db()
        self.assertTrue(student.check_password(response.data["data"]["temporary_password"]))
        self.assertTrue(student.password_change_required)

    def test_delete_institutional_account_revokes_access_and_preserves_history(self):
        from apps.social.models import SocialPost

        leader = User.objects.create_user(
            email="leader-to-remove@example.edu", password="Original-password-123!",
            role="UNIT_HEAD", branch=self.branch,
        )
        post = SocialPost.objects.create(branch=self.branch, author=leader, caption="Prior ministry update")
        client = APIClient()
        client.force_authenticate(self.admin)
        response = client.delete(f"/api/v1/auth/institutional-accounts/{leader.id}/")
        self.assertEqual(response.status_code, 200)
        leader.refresh_from_db()
        self.assertFalse(leader.is_active)
        self.assertIsNotNone(leader.deleted_at)
        self.assertFalse(leader.has_usable_password())
        self.assertEqual(SocialPost.objects.get(pk=post.pk).author_id, leader.id)
        listed = client.get("/api/v1/auth/institutional-accounts/")
        self.assertNotIn(str(leader.id), str(listed.data))
        self.assertEqual(client.delete(f"/api/v1/auth/institutional-accounts/{leader.id}/").status_code, 404)
        self.assertEqual(client.post(f"/api/v1/auth/admin/accounts/{leader.id}/password-reset/").status_code, 404)

        student = User.objects.create_user(
            email="student-not-institutional@example.edu", password="Student-password-123!",
            role="MEMBER", branch=self.branch,
        )
        self.assertEqual(client.delete(f"/api/v1/auth/institutional-accounts/{student.id}/").status_code, 404)
        self.assertEqual(client.delete(f"/api/v1/auth/institutional-accounts/{self.admin.id}/").status_code, 404)

    def test_public_password_reset_request_directs_user_to_super_admin(self):
        client = APIClient()

        response = client.post("/api/v1/auth/password-reset/", {"email": "unknown@example.edu"})

        self.assertEqual(response.status_code, 200)
        self.assertIn("Super Admin", response.data["message"])
