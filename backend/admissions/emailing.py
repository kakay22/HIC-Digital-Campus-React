"""
Sending email for the admissions module.

Every message is multipart: plain text for old clients and a designed HTML
version. Failures are logged with the real reason (never silently dropped)
and reported to the caller, so the API can tell the applicant.
"""

import logging

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from html import escape

from .mail_backend import EmailNotConfigured

logger = logging.getLogger(__name__)

BRAND = "#166a45"
INK = "#0b0f0d"
MUTED = "#5b6560"

def is_console_backend():
    return settings.EMAIL_BACKEND.endswith("console.EmailBackend")


def is_configured():
    """True when emails can really be delivered (or captured, in tests)."""
    return not settings.EMAIL_BACKEND.endswith("NotConfiguredBackend")


def uses_placeholder_credentials():
    """True when .env was copied from the example and never filled in."""
    return getattr(settings, "EMAIL_HOST_USER", "") == "youraccount@gmail.com"


def render_html(heading, paragraphs, button_label=None, button_url=None, note=None):
    """A small, table-based layout that renders reliably in mail clients."""
    body = "".join(
        f'<p style="margin:0 0 16px;font-size:15px;line-height:24px;color:{INK};">'
        f"{escape(p)}</p>"
        for p in paragraphs
    )

    button = ""
    fallback = ""

    if button_label and button_url:
        url = escape(button_url, quote=True)
        button = (
            f'<table role="presentation" cellpadding="0" cellspacing="0" '
            f'style="margin:24px 0 8px;"><tr><td style="border-radius:10px;'
            f'background:{BRAND};"><a href="{url}" style="display:inline-block;'
            f"padding:13px 24px;font-size:15px;font-weight:600;color:#ffffff;"
            f'text-decoration:none;border-radius:10px;">{escape(button_label)}</a>'
            f"</td></tr></table>"
        )
        fallback = (
            f'<p style="margin:20px 0 0;font-size:12px;line-height:18px;color:{MUTED};">'
            f"Button not working? Copy this address into your browser:<br>"
            f'<a href="{url}" style="color:{BRAND};word-break:break-all;">{url}</a></p>'
        )

    note_html = (
        f'<p style="margin:24px 0 0;font-size:13px;line-height:20px;color:{MUTED};">'
        f"{escape(note)}</p>"
        if note
        else ""
    )

    return f"""<!doctype html>
<html><body style="margin:0;padding:0;background:#f4f5f4;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f4;padding:32px 12px;">
<tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
    <tr><td style="padding:0 4px 18px;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;font-size:14px;font-weight:600;color:{INK};letter-spacing:-0.01em;">
      Holy Infant College <span style="color:{MUTED};font-weight:400;">&middot; Tacloban City</span>
    </td></tr>
    <tr><td style="background:#ffffff;border:1px solid #e4e7e5;border-radius:16px;padding:32px;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;">
      <h1 style="margin:0 0 16px;font-size:22px;line-height:28px;letter-spacing:-0.02em;color:{INK};">{escape(heading)}</h1>
      {body}{button}{fallback}{note_html}
    </td></tr>
    <tr><td style="padding:18px 4px 0;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;font-size:12px;line-height:18px;color:{MUTED};">
      You are receiving this because someone used this address for the Holy Infant College admission portal.
    </td></tr>
  </table>
</td></tr></table></body></html>"""


def send_email(to, subject, text, html=None, dev_link=None):
    """Send one message. Returns True on success, False (and logs) on failure."""
    if not to:
        return False

    message = EmailMultiAlternatives(
        subject, text, settings.DEFAULT_FROM_EMAIL, [to],
    )

    if html:
        message.attach_alternative(html, "text/html")

    try:
        message.send(fail_silently=False)
    except EmailNotConfigured:
        logger.error(
            "Email to %s was NOT sent because email is not set up. "
            "Run:  python manage.py setup_email",
            to,
        )
        return False
    except Exception:
        logger.exception("Email to %s could not be sent (%s).", to, subject)
        return False

    if is_console_backend() and dev_link:
        # The console prints the body transport-encoded ("=" becomes "=3D"
        # and long lines are wrapped), which breaks copied links.
        print(
            "\n" + "=" * 72
            + f"\n[DEV EMAIL - not really sent] {subject}\n  To: {to}"
            + f"\n  Copy THIS link (the encoded body above is unreliable):\n\n  {dev_link}\n"
            + "=" * 72 + "\n",
            flush=True,
        )

    return True
