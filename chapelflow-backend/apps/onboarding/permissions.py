from rest_framework.permissions import BasePermission

from common.permissions.rbac import user_has_completed_required_mfa


class IsActiveOnboardingUser(BasePermission):
    """Require an active authenticated account past any required MFA gate."""

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and user_has_completed_required_mfa(user)
        )
