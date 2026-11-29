from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import check_password
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers
from .models import AuditLog, Department, Organization, ROLE_CHOICES, ROLE_SUPER_ADMIN

User = get_user_model()

class TenantSerializerMixin:
    def validate(self, attrs):
        request = self.context.get("request")
        if request and getattr(request, "organization", None):
            attrs["organization"] = request.organization
        return attrs

class OrganizationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Organization
        fields = ["id", "name", "slug", "description", "timezone", "contact_email", "created_at", "updated_at"]
        read_only_fields = ["id", "created_at", "updated_at"]

class UserSerializer(serializers.ModelSerializer):
    role_label = serializers.CharField(read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True)
    password = serializers.CharField(write_only=True, required=False, allow_blank=True)

    class Meta:
        model = User
        fields = [
            "id", "username", "email", "first_name", "last_name", "password", "role", "role_label",
            "department", "department_name", "job_title", "phone", "is_active", "is_demo", "date_joined"
        ]
        read_only_fields = ["id", "date_joined", "is_demo"]

    def validate_role(self, value):
        request = self.context.get("request")
        if value == ROLE_SUPER_ADMIN and request and request.user.role != ROLE_SUPER_ADMIN and not request.user.is_superuser:
            raise serializers.ValidationError("Only a Super Administrator can assign the Super Administrator role.")
        return value

    def validate_department(self, value):
        request = self.context.get("request")
        if value and request and request.organization and value.organization_id != request.organization.id:
            raise serializers.ValidationError("Department must belong to the current organization.")
        return value

    def create(self, validated_data):
        password = validated_data.pop("password", None)
        if password:
            validate_password(password)
        user = User.objects.create_user(**validated_data)
        if password:
            user.set_password(password)
            user.save(update_fields=["password"])
        return user

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        for key, value in validated_data.items():
            setattr(instance, key, value)
        if password:
            validate_password(password)
            instance.set_password(password)
        instance.save()
        return instance

class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True)

    def validate_current_password(self, value):
        user = self.context["request"].user
        if not check_password(value, user.password):
            raise serializers.ValidationError("Current password is incorrect.")
        return value

    def validate_new_password(self, value):
        validate_password(value, self.context["request"].user)
        return value

class DepartmentSerializer(TenantSerializerMixin, serializers.ModelSerializer):
    department_head = serializers.CharField(source="manager.username", read_only=True)

    class Meta:
        model = Department
        fields = ["id", "name", "code", "description", "manager", "department_head", "is_demo", "created_at", "updated_at"]
        read_only_fields = ["id", "is_demo", "created_at", "updated_at"]

    def validate_manager(self, value):
        request = self.context.get("request")
        if value and request and request.organization and value.organization_id != request.organization.id:
            raise serializers.ValidationError("Manager must belong to the current organization.")
        return value

class AuditLogSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source="user.username", read_only=True)

    class Meta:
        model = AuditLog
        fields = ["id", "action", "entity_type", "entity_id", "metadata", "ip_address", "user", "user_name", "created_at", "is_demo"]
        read_only_fields = fields

class RegisterSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True, style={"input_type": "password"})
    email = serializers.EmailField(required=False, allow_blank=True, default="")
    first_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    last_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    organization_name = serializers.CharField(max_length=180, write_only=True)
    organization_slug = serializers.SlugField(max_length=180, write_only=True)

    def validate_organization_slug(self, value):
        if Organization.objects.filter(slug=value).exists():
            raise serializers.ValidationError("An organization with this slug already exists.")
        return value

    def validate_username(self, value):
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("This username is already in use.")
        return value

    def validate(self, attrs):
        validate_password(attrs["password"])
        return attrs

    def create(self, validated_data):
        organization = Organization.objects.create(
            name=validated_data["organization_name"],
            slug=validated_data["organization_slug"],
        )
        department = Department.objects.create(
            organization=organization,
            name="Incident Response",
            code="IR",
            description="Default response department created during registration.",
        )
        user = User.objects.create_user(
            username=validated_data["username"],
            password=validated_data["password"],
            email=validated_data.get("email", ""),
            first_name=validated_data.get("first_name", ""),
            last_name=validated_data.get("last_name", ""),
            organization=organization,
            department=department,
            role="incident_manager",
        )
        return user

class RoleChoiceSerializer(serializers.Serializer):
    value = serializers.CharField()
    label = serializers.CharField()

class RoleCatalogSerializer(serializers.Serializer):
    roles = RoleChoiceSerializer(many=True)
