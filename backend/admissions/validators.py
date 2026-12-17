import os

from django.conf import settings
from rest_framework import serializers

# extension -> (content type, magic-byte prefix)
ALLOWED_UPLOADS = {
    ".pdf": ("application/pdf", b"%PDF-"),
    ".jpg": ("image/jpeg", b"\xff\xd8\xff"),
    ".jpeg": ("image/jpeg", b"\xff\xd8\xff"),
    ".png": ("image/png", b"\x89PNG\r\n\x1a\n"),
}


def validate_upload(uploaded_file):
    """
    Accept only PDF, JPEG and PNG, within the size limit, and confirm the
    file's real content matches its extension. The browser-supplied content
    type is never trusted.

    Returns (extension, content_type).
    """
    max_bytes = settings.ADMISSIONS_MAX_UPLOAD_MB * 1024 * 1024

    if uploaded_file.size == 0:
        raise serializers.ValidationError({"file": "The file is empty."})

    if uploaded_file.size > max_bytes:
        raise serializers.ValidationError({
            "file": (
                f"The file is too large. "
                f"Maximum size is {settings.ADMISSIONS_MAX_UPLOAD_MB} MB."
            )
        })

    extension = os.path.splitext(uploaded_file.name or "")[1].lower()

    if extension not in ALLOWED_UPLOADS:
        raise serializers.ValidationError({
            "file": "Only PDF, JPG and PNG files are accepted."
        })

    content_type, magic = ALLOWED_UPLOADS[extension]

    head = uploaded_file.read(len(magic))
    uploaded_file.seek(0)

    if not head.startswith(magic):
        raise serializers.ValidationError({
            "file": "The file content does not match its type."
        })

    return extension, content_type
