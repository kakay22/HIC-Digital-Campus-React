"""
ASGI entry point: normal HTTP goes to Django, WebSockets go to the messenger.

Run in production with an ASGI server, for example:
    daphne -b 127.0.0.1 -p 8000 config.asgi:application
"""

import os

from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

# Initialise Django before importing anything that touches models.
django_asgi_app = get_asgi_application()

from channels.routing import ProtocolTypeRouter, URLRouter  # noqa: E402
from channels.security.websocket import AllowedHostsOriginValidator  # noqa: E402

from admissions.routing import websocket_urlpatterns  # noqa: E402

application = ProtocolTypeRouter({
    "http": django_asgi_app,
    # Rejects browsers connecting from an origin that is not in ALLOWED_HOSTS.
    "websocket": AllowedHostsOriginValidator(URLRouter(websocket_urlpatterns)),
})
