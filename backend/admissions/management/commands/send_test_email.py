from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from admissions.emailing import is_console_backend, render_html, send_email


class Command(BaseCommand):
    help = "Send a test email to confirm SMTP settings work."

    def add_arguments(self, parser):
        parser.add_argument("to", help="Address to send the test message to")

    def handle(self, *args, **options):
        to = options["to"]

        self.stdout.write(f"Backend : {settings.EMAIL_BACKEND}")
        if not is_console_backend():
            self.stdout.write(
                f"Server  : {settings.EMAIL_HOST}:{settings.EMAIL_PORT} "
                f"(SSL={getattr(settings, 'EMAIL_USE_SSL', False)}, "
                f"TLS={getattr(settings, 'EMAIL_USE_TLS', False)})"
            )
            self.stdout.write(f"Login   : {settings.EMAIL_HOST_USER or '(none)'}")
        self.stdout.write(f"From    : {settings.DEFAULT_FROM_EMAIL}")
        self.stdout.write(f"To      : {to}\n")

        if is_console_backend():
            self.stdout.write(self.style.WARNING(
                "EMAIL_HOST is not set, so nothing is really sent. "
                "Fill in backend/.env first (see .env.example)."
            ))

        link = f"{settings.FRONTEND_URL}/admission"
        ok = send_email(
            to,
            "Holy Infant College: email test",
            f"This is a test message. If you can read it, sending works.\n\n{link}\n",
            render_html(
                "Email is working",
                ["This is a test message from the Holy Infant College system."],
                "Open the admission portal",
                link,
            ),
            dev_link=link,
        )

        if not ok:
            raise CommandError(
                "Sending failed. The reason is logged above. Common causes: wrong "
                "password (Gmail needs an App Password), wrong port/SSL setting, "
                "or the network blocks outgoing SMTP."
            )

        self.stdout.write(self.style.SUCCESS("Sent."))
