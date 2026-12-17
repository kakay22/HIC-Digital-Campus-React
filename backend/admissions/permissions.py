from rest_framework.permissions import BasePermission


class IsApplicant(BasePermission):
    """A signed-in, non-staff user who has an applicant profile."""

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and not user.is_staff
            and not user.is_superuser
            and hasattr(user, "applicant_profile")
        )


class IsStaffAccount(BasePermission):
    """Same rule the evaluation module uses for administrators."""

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and (user.is_staff or user.is_superuser)
        )
