from django.conf import settings
from django.core.files.storage import FileSystemStorage


def get_private_storage():
    """
    Storage for applicant documents.

    `base_url` is intentionally not set, so no file here ever has a public
    URL. Documents are only returned through authenticated API views.
    """
    return FileSystemStorage(location=str(settings.ADMISSIONS_PRIVATE_ROOT))
