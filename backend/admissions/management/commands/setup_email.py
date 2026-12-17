import getpass
import smtplib
import socket
from email.message import EmailMessage

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from admissions.emailing import render_html
from admissions.envfile import upsert_env

INTRO = """
Email setup: send real email from your Gmail account
----------------------------------------------------
Applicants will receive verification and status emails in their own inbox,
sent FROM the Gmail account you enter here.

Before you start (one time):
  1. Open  https://myaccount.google.com/security  and turn ON "2-Step Verification".
  2. Open  https://myaccount.google.com/apppasswords , create an app password
     (name it "HIC system"), and copy the 16-letter code.
  3. Use that code below. Your normal Gmail password will NOT work.
"""


class Command(BaseCommand):
    help = "Guided setup for sending real email (Gmail by default). Writes backend/.env."

    def add_arguments(self, parser):
        parser.add_argument("--user", help="Sending email address (e.g. your Gmail)")
        parser.add_argument("--password", help="Gmail app password (prompted if omitted)")
        parser.add_argument("--host", default="smtp.gmail.com")
        parser.add_argument("--port", type=int, default=587)
        parser.add_argument("--ssl", action="store_true",
                            help="Use SSL (port 465) instead of STARTTLS (port 587)")
        parser.add_argument("--from-name", default="Holy Infant College")
        parser.add_argument("--frontend-url",
                            help="Address applicants open, e.g. http://192.168.0.159:5173")
        parser.add_argument("--test-to", help="Send a test message to this address")
        parser.add_argument("--env-file", help="Path to write (default: backend/.env)")

    # ------------------------------------------------------------ helpers

    def _login(self, host, port, use_ssl, user, password):
        """Open and authenticate an SMTP connection. Raises on failure."""
        if use_ssl:
            server = smtplib.SMTP_SSL(host, port, timeout=20)
        else:
            server = smtplib.SMTP(host, port, timeout=20)
            server.ehlo()
            server.starttls()
            server.ehlo()
        server.login(user, password)
        return server

    def _explain(self, error, host):
        if isinstance(error, smtplib.SMTPAuthenticationError):
            return (
                "The server rejected the login.\n"
                "  - Gmail needs an APP PASSWORD (16 letters), not your normal password.\n"
                "  - 2-Step Verification must be turned on, or the App passwords page won't appear.\n"
                "  - Check the address is spelled exactly like the Gmail account."
            )
        if isinstance(error, (socket.timeout, TimeoutError)):
            return (f"Timed out reaching {host}. Check the internet connection, "
                    "or whether this network blocks outgoing email (port 587/465).")
        if isinstance(error, (OSError, smtplib.SMTPConnectError)):
            return (f"Could not connect to {host}. Check the internet connection "
                    "and that the host and port are correct.")
        return f"Email server error: {error}"

    # -------------------------------------------------------------- main

    def handle(self, *args, **options):
        from pathlib import Path

        env_path = Path(options["env_file"]) if options["env_file"] else settings.BASE_DIR / ".env"
        interactive = not (options["user"] and options["password"])

        if interactive:
            self.stdout.write(INTRO)

        user = (options["user"] or input("Gmail address to send from: ")).strip()
        if "@" not in user:
            raise CommandError("That does not look like an email address.")

        host, port, use_ssl = options["host"], options["port"], options["ssl"]
        if use_ssl and port == 587:
            port = 465

        password = options["password"]
        attempts = 3 if interactive else 1
        server = None

        for attempt in range(1, attempts + 1):
            if not password:
                password = getpass.getpass("App password (typing is hidden): ")
            password = password.replace(" ", "")

            self.stdout.write(f"Checking login to {host}...")
            try:
                server = self._login(host, port, use_ssl, user, password)
                break
            except Exception as error:   # report every kind of failure clearly
                self.stdout.write(self.style.ERROR(self._explain(error, host)))
                if attempt == attempts:
                    raise CommandError("Setup stopped. Nothing was saved.")
                password = None
                self.stdout.write(f"Try again ({attempt}/{attempts}).\n")

        self.stdout.write(self.style.SUCCESS("Login works."))

        frontend_url = options["frontend_url"]
        if interactive and not frontend_url:
            current = getattr(settings, "FRONTEND_URL", "")
            entered = input(f"Address applicants open in their browser [{current}]: ").strip()
            frontend_url = entered or current

        values = {
            "EMAIL_HOST": host,
            "EMAIL_PORT": port,
            "EMAIL_USE_SSL": "1" if use_ssl else "0",
            "EMAIL_USE_TLS": "0" if use_ssl else "1",
            "EMAIL_HOST_USER": user,
            "EMAIL_HOST_PASSWORD": password,
            "DEFAULT_FROM_EMAIL": f"{options['from_name']} <{user}>",
        }
        if frontend_url:
            values["FRONTEND_URL"] = frontend_url.rstrip("/")

        upsert_env(env_path, values)
        self.stdout.write(self.style.SUCCESS(f"Saved to {env_path}"))

        test_to = options["test_to"]
        if interactive and test_to is None:
            test_to = input(f"Send a test email to [{user}] (type 'skip' to skip): ").strip() or user
            if test_to.lower() == "skip":
                test_to = None

        if test_to:
            message = EmailMessage()
            message["Subject"] = "Holy Infant College: email is working"
            message["From"] = values["DEFAULT_FROM_EMAIL"]
            message["To"] = test_to
            message.set_content("Email is set up. Applicants will now receive their emails.")
            message.add_alternative(
                render_html(
                    "Email is working",
                    ["Applicants will now receive verification and status emails "
                     "in their own inbox."],
                ),
                subtype="html",
            )
            try:
                server.send_message(message)
                self.stdout.write(self.style.SUCCESS(
                    f"Test email sent to {test_to}. Check the inbox (and spam)."
                ))
            except Exception as error:
                self.stdout.write(self.style.WARNING(f"Saved, but the test email failed: {error}"))

        try:
            server.quit()
        except Exception:
            pass

        self.stdout.write(self.style.WARNING(
            "\nRESTART the server now (Ctrl+C, then: python manage.py runserver) "
            "so it picks up the new settings."
        ))
