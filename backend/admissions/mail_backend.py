from django.core.mail.backends.base import BaseEmailBackend


class EmailNotConfigured(Exception):
    """Raised when something tries to send email but no mail server is set up."""


class NotConfiguredBackend(BaseEmailBackend):
    """
    Used when EMAIL_HOST is not set.

    Printing emails to the terminal looks like it works but never reaches
    anyone, and the printed links are corrupted. Failing loudly is more honest:
    the caller logs a clear message and the app tells the user.
    """

    def send_messages(self, email_messages):
        raise EmailNotConfigured(
            "Email is not set up. Run:  python manage.py setup_email"
        )
