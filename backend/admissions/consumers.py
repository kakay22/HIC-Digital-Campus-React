"""
WebSocket for the messenger.

The socket only PUSHES: new messages, read receipts and typing indicators.
Messages themselves are sent through the REST API, which keeps validation,
permissions and throttling in one place and means a dropped socket never
loses a message.

Authentication is the first frame ({"type": "auth", "token": "<access JWT>"})
rather than a query string, so the token never lands in server or proxy
access logs. A connection that does not authenticate within a few seconds is
closed. The client re-sends "auth" with a fresh token before the old one
expires; a socket whose token has lapsed is closed so the browser reconnects
with a new one.
"""

import asyncio
import time

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError

from . import chat
from .models import Application

User = get_user_model()

AUTH_TIMEOUT_SECONDS = 10
TOKEN_GRACE_SECONDS = 30
MAX_FRAME_BYTES = 4096
TYPING_MIN_INTERVAL = 0.8

CLOSE_UNAUTHORIZED = 4401


@database_sync_to_async
def authenticate(raw_token):
    """Return (user, role, token_expiry_epoch) or raise InvalidToken/TokenError."""
    authenticator = JWTAuthentication()
    validated = authenticator.get_validated_token(raw_token)
    user = authenticator.get_user(validated)

    if not user.is_active:
        raise InvalidToken("Inactive user.")

    if user.is_staff or user.is_superuser:
        role = chat.STAFF
    elif hasattr(user, "applicant_profile"):
        role = chat.APPLICANT
    else:
        raise InvalidToken("This account cannot use messaging.")

    return user, role, int(validated["exp"])


@database_sync_to_async
def relay_typing(user, role, application_id, is_typing):
    if role == chat.APPLICANT:
        # An applicant may only signal on their own application.
        owns = Application.objects.filter(
            pk=application_id, applicant__user=user,
        ).exists()
        if not owns:
            return
    chat.relay_typing(application_id, role, is_typing, user)


class ChatConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        self.user = None
        self.role = None
        self.token_exp = 0
        self.group = None
        self.last_typing = 0.0
        await self.accept()
        self._deadline = asyncio.create_task(self._close_if_unauthenticated())

    async def _close_if_unauthenticated(self):
        await asyncio.sleep(AUTH_TIMEOUT_SECONDS)
        if self.user is None:
            await self.close(code=CLOSE_UNAUTHORIZED)

    async def disconnect(self, code):
        deadline = getattr(self, "_deadline", None)
        if deadline:
            deadline.cancel()
        if getattr(self, "group", None):
            await self.channel_layer.group_discard(self.group, self.channel_name)

    # ------------------------------------------------------------ input

    async def receive(self, text_data=None, bytes_data=None, **kwargs):
        if text_data is None or len(text_data) > MAX_FRAME_BYTES:
            return
        await super().receive(text_data=text_data, **kwargs)

    async def receive_json(self, content, **kwargs):
        if not isinstance(content, dict):
            return
        kind = content.get("type")

        if kind == "auth":
            await self._handle_auth(content.get("token"))
            return

        if self.user is None:
            await self.close(code=CLOSE_UNAUTHORIZED)
            return

        if time.time() > self.token_exp + TOKEN_GRACE_SECONDS:
            await self.close(code=CLOSE_UNAUTHORIZED)
            return

        if kind == "ping":
            await self.send_json({"type": "pong"})
        elif kind == "typing":
            await self._handle_typing(content)

    async def _handle_auth(self, token):
        if not isinstance(token, str) or not token:
            await self.close(code=CLOSE_UNAUTHORIZED)
            return

        try:
            user, role, exp = await authenticate(token)
        except (InvalidToken, TokenError, User.DoesNotExist):
            await self.close(code=CLOSE_UNAUTHORIZED)
            return

        if self.user is not None and user.pk != self.user.pk:
            # A socket never changes owner.
            await self.close(code=CLOSE_UNAUTHORIZED)
            return

        first_time = self.user is None
        self.user, self.role, self.token_exp = user, role, exp

        if first_time:
            self.group = (
                chat.STAFF_GROUP if role == chat.STAFF
                else chat.applicant_group(user.pk)
            )
            await self.channel_layer.group_add(self.group, self.channel_name)
            await self.send_json({"type": "ready", "role": role})

    async def _handle_typing(self, content):
        now = time.monotonic()
        if now - self.last_typing < TYPING_MIN_INTERVAL and content.get("is_typing"):
            return
        self.last_typing = now

        try:
            application_id = int(content.get("application_id"))
        except (TypeError, ValueError):
            return

        await relay_typing(
            self.user, self.role, application_id, bool(content.get("is_typing")),
        )

    # ----------------------------------------------------------- output

    async def chat_event(self, event):
        await self.send_json(event["payload"])
