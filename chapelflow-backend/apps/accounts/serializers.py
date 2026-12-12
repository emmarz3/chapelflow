from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework_simplejwt.tokens import RefreshToken

from common.constants.roles import Roles
from common.permissions.inventory import user_has_inventory_access
from common.permissions.media import user_has_media_management_access
from common.permissions.rbac import user_requires_mfa
from .models import InstitutionalAccountControl, Permission, RolePermission, User
from .institutional_offices import INSTITUTIONAL_OFFICES, DEFAULT_OFFICES_BY_ROLE


MAX_ACTIVE_ATTENDANCE_USHERS = 12


class UserPublicSerializer(serializers.ModelSerializer):
    photo_url = serializers.SerializerMethodField()
    effective_permissions = serializers.SerializerMethodField()
    mfa_required = serializers.SerializerMethodField()
    inventory_access = serializers.SerializerMethodField()
    media_access = serializers.SerializerMethodField()
    community = serializers.SerializerMethodField()
    institutional_group_name = serializers.CharField(source="institutional_group.name", read_only=True, default="")

    def get_photo_url(self, user):
        if user.photo_url:
            return user.photo_url
        from apps.members.models import Member
        return Member.objects.filter(user=user).values_list("photo_url", flat=True).first() or ""

    def get_effective_permissions(self, user):
        """Return the server-evaluated grants used by the web client manifest."""
        if user.get_role_code() == Roles.SUPER_ADMIN:
            return ["*"]
        grants = RolePermission.objects.filter(legacy_role_code=user.get_role_code())
        if user.role_obj_id:
            dynamic = RolePermission.objects.filter(role_obj=user.role_obj)
            if dynamic.exists():
                grants = dynamic
        return list(grants.values_list("permission__code", flat=True).distinct())

    def get_inventory_access(self, user):
        return user_has_inventory_access(user)

    def get_media_access(self, user):
        return user_has_media_management_access(user)

    def get_mfa_required(self, user):
        from common.permissions.rbac import is_assigned_treasurer
        return (user_requires_mfa(user) or is_assigned_treasurer(user)) and not user.mfa_enabled

    def get_community(self, user):
        # Blank legacy member records predate account classification and keep
        # their existing student experience rather than silently losing access.
        from apps.members.models import CommunityClassification, Member

        community = Member.objects.filter(user=user).values_list("community", flat=True).first()
        return community or CommunityClassification.STUDENT

    class Meta:
        model = User
        fields = [
            "id", "email", "matric_no", "first_name", "last_name",
            "full_name", "phone_number", "role", "branch", "mfa_enabled", "mfa_required",
            "is_active", "password_change_required", "date_joined", "effective_permissions",
            "inventory_access", "media_access", "community", "institutional_office",
            "institutional_group_name", "photo_url", "bio",
        ]
        read_only_fields = fields


class StudentSelfProfileSerializer(serializers.Serializer):
    """The deliberately small set of fields a student may change themselves."""

    email = serializers.EmailField(required=False)
    phone_number = serializers.CharField(max_length=20, required=False, allow_blank=True)
    address = serializers.CharField(max_length=500, required=False, allow_blank=True)
    date_of_birth = serializers.DateField(required=False, allow_null=True)
    emergency_contact_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    emergency_contact_phone = serializers.CharField(max_length=20, required=False, allow_blank=True)

    def validate_email(self, value):
        user = self.context["request"].user
        if User.objects.exclude(pk=user.pk).filter(email__iexact=value).exists():
            raise serializers.ValidationError("This email address is already in use.")
        return value.lower()

    def validate_date_of_birth(self, value):
        if value and value > timezone.localdate():
            raise serializers.ValidationError("Birthday cannot be in the future.")
        return value


class InstitutionalAccountSerializer(serializers.ModelSerializer):
    """Super-admin-only serializer; intentionally never exposes credentials."""

    password = serializers.CharField(write_only=True, required=False, trim_whitespace=False)
    role = serializers.ChoiceField(choices=[
        ("CHAPLAIN", "Chaplain"), ("STUDENT_CHAPLAIN", "Student Chaplain"),
        ("UNIT_HEAD", "Unit leader"), ("FELLOWSHIP_LEADER", "Fellowship leader"),
        ("ATTENDANCE_USHER", "Attendance usher"),
        ("ASSISTANT_STUDENT_CHAPLAIN", "Assistant Student Chaplain"),
        ("HOSTEL_COORDINATOR", "Hostel Fellowship Coordinator"),
    ])
    institutional_office = serializers.ChoiceField(
        choices=[(code, label) for code, (label, _, _) in INSTITUTIONAL_OFFICES.items()],
        required=False, allow_blank=True,
    )
    last_login = serializers.DateTimeField(read_only=True)

    class Meta:
        model = User
        fields = [
            "id", "email", "first_name", "last_name", "phone_number", "role", "branch",
            "institutional_group", "institutional_office", "is_active", "password_change_required", "date_joined",
            "last_login", "last_login_ip", "created_by", "password",
        ]
        read_only_fields = ["id", "date_joined", "last_login", "last_login_ip", "created_by"]

    def validate_password(self, value):
        validate_password(value)
        return value

    def validate(self, attrs):
        if self.instance is None and not attrs.get("password"):
            raise serializers.ValidationError({"password": ["An initial password is required."]})
        if self.instance is None and not attrs.get("branch"):
            from apps.organizations.services import get_chrisland_chapel_branch
            attrs["branch"] = get_chrisland_chapel_branch()
            if not attrs["branch"]:
                raise serializers.ValidationError({"branch": ["Chrisland University Chapel is not configured yet."]})
        role = attrs.get("role", self.instance.role if self.instance else "")
        office = attrs.get(
            "institutional_office",
            self.instance.institutional_office if self.instance else "",
        )
        if not office:
            office = DEFAULT_OFFICES_BY_ROLE.get(role, "")
            if office:
                attrs["institutional_office"] = office
        office_definition = INSTITUTIONAL_OFFICES.get(office)
        if not office_definition:
            raise serializers.ValidationError({
                "institutional_office": ["Select a valid Chapel office for this account."]
            })
        if office_definition[1] != role:
            raise serializers.ValidationError({
                "institutional_office": ["The selected office is not permitted for this account role."]
            })
        group = attrs.get("institutional_group", self.instance.institutional_group if self.instance else None)
        if role == "ATTENDANCE_USHER" and group:
            raise serializers.ValidationError({"institutional_group": ["Usher accounts cannot be assigned to a group."]})
        expected_group_types = {"FELLOWSHIP_LEADER": "FELLOWSHIP", "UNIT_HEAD": "UNIT"}
        if role in expected_group_types and not group and (
            self.instance is None or "role" in attrs or "institutional_group" in attrs
        ):
            raise serializers.ValidationError({"institutional_group": ["Select a Chapel Unit or Fellowship for this leader."]})
        expected_name = office_definition[2]
        if expected_name and group and group.name != expected_name:
            raise serializers.ValidationError({
                "institutional_group": [f"This office must be assigned to the {expected_name} Unit."]
            })
        if group and role in expected_group_types and group.group_type != expected_group_types[role]:
            raise serializers.ValidationError({"institutional_group": [f"This role must be assigned to a {expected_group_types[role].lower()}."]})
        branch = attrs.get("branch", self.instance.branch if self.instance else None)
        if group and branch and group.branch_id != branch.id:
            raise serializers.ValidationError({"institutional_group": ["The group must belong to the assigned chapel branch."]})
        if group and not group.is_active:
            raise serializers.ValidationError({"institutional_group": ["Select an active Chapel Unit or Fellowship."]})
        if group and role not in expected_group_types:
            raise serializers.ValidationError({"institutional_group": ["Only unit and fellowship leaders can be assigned to a chapel group."]})
        return attrs

    def create(self, validated_data):
        request = self.context["request"]
        password = validated_data.pop("password")
        with transaction.atomic():
            if validated_data.get("role") == "ATTENDANCE_USHER":
                # A migration-created singleton makes the count+create critical section lockable.
                control, _ = InstitutionalAccountControl.objects.get_or_create(singleton=1)
                InstitutionalAccountControl.objects.select_for_update().get(pk=control.pk)
                if User.objects.filter(role="ATTENDANCE_USHER", is_active=True).count() >= MAX_ACTIVE_ATTENDANCE_USHERS:
                    raise serializers.ValidationError({"role": [f"Only {MAX_ACTIVE_ATTENDANCE_USHERS} active Attendance Usher accounts are allowed."]})
            account = User(**validated_data, created_by=request.user)
            account.set_password(password)
            account.save()
        return account

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        # The account-management API never permits role escalation or a super-admin target.
        if "role" in validated_data and instance.role == "SUPER_ADMIN":
            raise serializers.ValidationError({"role": ["The Super Admin role cannot be changed here."]})
        target_role = validated_data.get("role", instance.role)
        target_active = validated_data.get("is_active", instance.is_active)
        with transaction.atomic():
            if target_role == "ATTENDANCE_USHER" and target_active:
                control, _ = InstitutionalAccountControl.objects.get_or_create(singleton=1)
                InstitutionalAccountControl.objects.select_for_update().get(pk=control.pk)
                if User.objects.filter(role="ATTENDANCE_USHER", is_active=True).exclude(pk=instance.pk).count() >= MAX_ACTIVE_ATTENDANCE_USHERS:
                    raise serializers.ValidationError({"role": [f"Only {MAX_ACTIVE_ATTENDANCE_USHERS} active Attendance Usher accounts are allowed."]})
            for field, value in validated_data.items():
                setattr(instance, field, value)
            if password:
                instance.set_password(password)
                instance.password_change_required = True
            instance.save()
        return instance


class LocalSuperAdminSetupSerializer(serializers.Serializer):
    """One-time local-development setup; the view is disabled outside DEBUG."""

    email = serializers.EmailField()
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_email(self, value):
        return value.strip().lower()

    def validate_password(self, value):
        validate_password(value)
        return value


class LoginSerializer(serializers.Serializer):
    """
    Accept the frontend/API-contract `identifier` field as well as the
    legacy `matric_no` and `email` fields used by direct API clients.
    Student IDs and emails are resolved to the same canonical account lookup.
    """
    identifier = serializers.CharField(required=False, allow_blank=False)
    matric_no = serializers.CharField(required=False, allow_blank=False)
    email = serializers.EmailField(required=False, allow_blank=False)
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    otp = serializers.CharField(required=False, allow_blank=True)

    def validate(self, attrs):
        identifier = attrs.get("identifier")
        matric_no = attrs.get("matric_no")
        email = attrs.get("email")
        password = attrs.get("password")

        # The public frontend and documented API send one identifier field.
        # Keep accepting the legacy field pair for existing integrations.
        if identifier:
            identifier = identifier.strip()
            if "@" in identifier:
                email = identifier
                matric_no = None
            else:
                matric_no = identifier
                email = None

        if not matric_no and not email:
            raise serializers.ValidationError({"identifier": ["Provide a matriculation number or an email."]})

        login_identifier = matric_no or email
        user = authenticate(
            request=self.context.get("request"),
            username=login_identifier,
            password=password,
        )

        if user is None:
            raise serializers.ValidationError({"non_field_errors": ["Invalid credentials."]})
        if not user.is_active:
            raise serializers.ValidationError({"non_field_errors": ["This account has been deactivated."]})

        attrs["user"] = user
        return attrs

    def create_tokens(self, user):
        refresh = RefreshToken.for_user(user)
        refresh["role"] = user.role
        refresh["branch_id"] = str(user.branch_id) if user.branch_id else None
        return {"access": str(refresh.access_token), "refresh": str(refresh)}


class RegisterSerializer(serializers.Serializer):
    """
    Public self-registration (spec section 3, mandatory pipeline):
    User account created -> Member record automatically created ->
    Member becomes available to Chapel. This is the ONLY normal path a
    Member is created through; see apps.members.views.MemberViewSet.create
    for why manual admin creation is blocked.
    """
    email = serializers.EmailField(required=False, allow_blank=False)
    matric_no = serializers.CharField(required=False, allow_blank=False)
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    phone_number = serializers.CharField(max_length=20, required=False, allow_blank=True)
    branch = serializers.UUIDField(required=False)
    gender = serializers.ChoiceField(choices=[("MALE", "Male"), ("FEMALE", "Female")], required=False, allow_blank=True)
    date_of_birth = serializers.DateField(required=False, allow_null=True)
    college = serializers.UUIDField(required=False, allow_null=True)
    department = serializers.UUIDField(required=False, allow_null=True)
    programme = serializers.CharField(required=False, allow_blank=False, write_only=True)
    community = serializers.ChoiceField(
        choices=[
            ("STUDENT", "Student"),
            ("STAFF", "Staff Community"),
            ("GUEST", "Guest"),
        ],
        required=False,
        allow_blank=True,
    )
    academic_level = serializers.ChoiceField(
        choices=["JUPEB", "100", "200", "300", "400", "500", "600", "POSTGRADUATE"],
        required=False,
        allow_blank=True,
    )

    def validate_password(self, value):
        validate_password(value)
        return value

    def validate_college(self, value):
        if value is None:
            return None
        from apps.university.models import College
        try:
            return College.objects.get(pk=value)
        except College.DoesNotExist:
            raise serializers.ValidationError("College not found.")

    def validate_branch(self, value):
        from apps.organizations.models import Branch
        try:
            return Branch.objects.get(pk=value)
        except Branch.DoesNotExist:
            raise serializers.ValidationError("Branch not found.")

    def validate_department(self, value):
        if value is None:
            return None
        from apps.university.models import Department
        try:
            return Department.objects.get(pk=value)
        except Department.DoesNotExist:
            raise serializers.ValidationError("Department not found.")

    def validate_email(self, value):
        if value and User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate_matric_no(self, value):
        if not value:
            return value
        from .validators import normalize_matric_no
        normalized = normalize_matric_no(value)
        if User.objects.filter(matric_no=normalized).exists():
            raise serializers.ValidationError("An account with this matriculation number already exists.")
        return value

    def validate(self, attrs):
        community = attrs.get("community") or "STUDENT"
        attrs["community"] = community
        if community == "STUDENT":
            if not attrs.get("matric_no"):
                raise serializers.ValidationError({"matric_no": ["Student registration requires a matriculation number."]})
            if not attrs.get("academic_level"):
                raise serializers.ValidationError({"academic_level": ["Select JUPEB, an undergraduate level, or Postgraduate."]})
            programme = attrs.pop("programme", None)
            if programme:
                from apps.university.models import Department
                department = Department.objects.select_related("college").filter(
                    name__iexact=programme.strip(),
                    college__university__slug="chrisland-university",
                    college__is_active=True,
                    is_active=True,
                ).first()
                if not department:
                    raise serializers.ValidationError({"programme": ["Select a current Chrisland University programme."]})
                if (attrs["academic_level"] == "JUPEB") != (department.name == "JUPEB"):
                    raise serializers.ValidationError({"programme": ["JUPEB students should select JUPEB; degree students should select their degree programme."]})
                if department.name == "Postgraduate Studies" and attrs["academic_level"] != "POSTGRADUATE":
                    raise serializers.ValidationError({"programme": ["Postgraduate Studies is for postgraduate students."]})
                attrs["department"] = department
                attrs["college"] = department.college
        else:
            if not attrs.get("email"):
                raise serializers.ValidationError({"email": ["Staff and guest registration requires an email address."]})
            # Staff and guests do not use a student matriculation number.
            attrs.pop("matric_no", None)
            attrs.pop("programme", None)
            attrs["academic_level"] = ""
        if not attrs.get("branch"):
            from apps.organizations.services import get_chrisland_chapel_branch
            attrs["branch"] = get_chrisland_chapel_branch()
            if not attrs["branch"]:
                raise serializers.ValidationError({"branch": ["Chrisland University Chapel is not configured yet."]})
        return attrs

    def create(self, validated_data):
        from django.db import IntegrityError

        from apps.members.services import self_register_member

        try:
            return self_register_member(validated_data)
        except IntegrityError:
            # Belt-and-braces for the race between validate_email/
            # validate_matric_no's existence check and this create() --
            # two concurrent registrations for the same identifier can
            # both pass validation before either commits. Surface it as
            # a normal validation error rather than a 500.
            raise serializers.ValidationError(
                {"non_field_errors": ["An account with these details already exists."]}
            )


class MFAConfirmSerializer(serializers.Serializer):
    """POST /api/v1/auth/mfa/confirm/ body — a bare 6-digit TOTP code."""
    otp = serializers.RegexField(regex=r"^\d{6}$", error_messages={"invalid": "Enter the 6-digit code from your authenticator app."})


class MFAResetSerializer(serializers.Serializer):
    """
    POST /api/v1/auth/mfa/reset/ body — administrative reset for a user
    who lost their authenticator device. `user_id` identifies the target;
    permission (Chapel Admin / Super Admin) is enforced by the view, not
    here — this serializer only validates input shape.
    """
    user_id = serializers.UUIDField()
    reason = serializers.CharField(max_length=500, required=False, allow_blank=True)


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True)

    def validate_new_password(self, value):
        validate_password(value)
        return value

    def validate_old_password(self, value):
        user = self.context["request"].user
        if not user.check_password(value):
            raise serializers.ValidationError("Old password is incorrect.")
        return value


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True)

    def validate_new_password(self, value):
        validate_password(value)
        return value


class PermissionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Permission
        fields = ["id", "code", "description"]


class PermissionCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Permission
        fields = ["code", "description"]

    def validate_code(self, value):
        if Permission.objects.filter(code=value).exists():
            raise serializers.ValidationError("A permission with this code already exists.")
        return value


class RolePermissionSummarySerializer(serializers.Serializer):
    """One row per known role (Roles.CURRENT_CHOICES only -- legacy roles
    are not exposed for new assignment here, matching RegisterSerializer
    and every other new-role-facing surface in this codebase), with the
    permission codes currently granted to it."""
    role = serializers.CharField()
    label = serializers.CharField()
    permission_codes = serializers.ListField(child=serializers.CharField())


class RolePermissionAssignSerializer(serializers.Serializer):
    permission_code = serializers.CharField()

    def validate_permission_code(self, value):
        if not Permission.objects.filter(code=value).exists():
            raise serializers.ValidationError("Unknown permission code.")
        return value
