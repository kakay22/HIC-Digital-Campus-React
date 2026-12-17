from django.core.checks import Warning, register

from .emailing import is_configured, uses_placeholder_credentials


@register()
def email_is_configured(app_configs, **kwargs):
    """Shown every time the server starts until email is set up."""
    if not is_configured():
        return [
            Warning(
                "Email is not set up, so applicants will NOT receive "
                "verification or status emails.",
                hint="Run:  python manage.py setup_email",
                id="admissions.W001",
            )
        ]

    if uses_placeholder_credentials():
        return [
            Warning(
                "backend/.env still contains the example email address "
                "(youraccount@gmail.com), so email cannot work.",
                hint="Run:  python manage.py setup_email",
                id="admissions.W002",
            )
        ]

    return []
