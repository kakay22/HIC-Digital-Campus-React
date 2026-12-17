"""
Messenger REST endpoints.

Applicant routes are mounted at /api/admissions/chat/ and staff routes at
/api/admin/admissions/chat/. Both sets are served by the same classes; only
the role and the way an application is looked up differ, so an applicant can
never reach a thread that is not theirs.
"""

from django.db.models import F, Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from . import chat
from . import constants as c
from .models import Application
from .permissions import IsApplicant, IsStaffAccount

PAGE = 50
MAX_PAGE = 100


def _int(value, default=None):
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


class ChatBase(APIView):
    role = None  # chat.STAFF or chat.APPLICANT

    def get_throttles(self):
        # Only sending is limited; reading and polling are cheap.
        self.throttle_scope = "chat_send" if self.request.method == "POST" else None
        return super().get_throttles()

    def application_queryset(self, request):
        raise NotImplementedError

    def get_application(self, request, pk):
        return get_object_or_404(self.application_queryset(request), pk=pk)


class ApplicantChatMixin:
    role = chat.APPLICANT
    permission_classes = [IsApplicant]

    def application_queryset(self, request):
        return Application.objects.select_related("period", "applicant__user").filter(
            applicant=request.user.applicant_profile,
        )


class StaffChatMixin:
    role = chat.STAFF
    permission_classes = [IsStaffAccount]

    def application_queryset(self, request):
        return Application.objects.select_related("period", "applicant__user")


# ------------------------------------------------------------ list / inbox

class ChatConversationListView(ChatBase):
    def get(self, request):
        base = self.application_queryset(request).filter(applicant__isnull=False)
        params = request.query_params

        if self.role == chat.APPLICANT:
            qs = chat.conversations(base, self.role)
            # Hide withdrawn applications that never had a conversation.
            qs = qs.filter(~Q(status=c.WITHDRAWN) | Q(last_message_at__isnull=False))
        else:
            qs = chat.conversations(base, self.role)
            search = params.get("search", "").strip()

            if search:
                qs = qs.filter(
                    Q(first_name__icontains=search)
                    | Q(middle_name__icontains=search)
                    | Q(last_name__icontains=search)
                    | Q(reference_no__icontains=search)
                    | Q(email__icontains=search)
                    | Q(mobile__icontains=search)
                )
                # Searching may start a brand-new conversation, but a draft
                # nobody has written about stays out of the staff's view.
                qs = qs.filter(~Q(status=c.DRAFT) | Q(last_message_at__isnull=False))
            else:
                qs = qs.filter(last_message_at__isnull=False)

            if params.get("unread") in ("1", "true"):
                qs = qs.filter(unread__gt=0)

        qs = qs.order_by(F("last_message_at").desc(nulls_last=True), "-id")

        limit = min(max(_int(params.get("limit"), 40), 1), MAX_PAGE)
        offset = max(_int(params.get("offset"), 0), 0)
        rows = list(qs[offset: offset + limit + 1])
        has_more = len(rows) > limit
        rows = rows[:limit]

        return Response({
            "results": chat.summaries_for(rows, self.role),
            "has_more": has_more,
            "unread_total": self.unread_total(request),
        })

    def unread_total(self, request):
        if self.role == chat.APPLICANT:
            return chat.total_unread(chat.APPLICANT, request.user.applicant_profile)
        return chat.total_unread(chat.STAFF)


class ChatUnreadView(ChatBase):
    def get(self, request):
        if self.role == chat.APPLICANT:
            count = chat.total_unread(chat.APPLICANT, request.user.applicant_profile)
        else:
            count = chat.total_unread(chat.STAFF)
        return Response({"unread_count": count})


# ------------------------------------------------------------------ thread

class ChatThreadView(ChatBase):
    def get(self, request, pk):
        application = self.get_application(request, pk)
        params = request.query_params
        limit = min(max(_int(params.get("limit"), PAGE), 1), MAX_PAGE)
        after = _int(params.get("after"))
        before = _int(params.get("before"))

        messages = application.messages.select_related("sender")
        has_more = False

        if after is not None:
            # Polling / catching up after a dropped connection.
            rows = list(messages.filter(pk__gt=after).order_by("id")[:limit])
        else:
            if before is not None:
                messages = messages.filter(pk__lt=before)
            rows = list(messages.order_by("-id")[: limit + 1])
            has_more = len(rows) > limit
            rows = rows[:limit][::-1]

        return Response({
            "conversation": chat.summarize(application, self.role),
            "messages": [
                chat.serialize_message(m, application, self.role) for m in rows
            ],
            "has_more": has_more,
        })

    def post(self, request, pk):
        application = self.get_application(request, pk)

        try:
            message, created = chat.send_message(
                application,
                request.user,
                self.role,
                request.data.get("body"),
                str(request.data.get("client_id", "")),
            )
        except chat.ChatError as exc:
            return Response({"detail": exc.detail}, status=status.HTTP_400_BAD_REQUEST)

        return Response(
            {
                "message": chat.serialize_message(message, application, self.role),
                "conversation": chat.summarize(application, self.role, last=message),
            },
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class ChatReadView(ChatBase):
    def post(self, request, pk):
        application = self.get_application(request, pk)
        marked = chat.mark_read(application, self.role)
        return Response({
            "marked": marked,
            "conversation": chat.summarize(application, self.role),
        })


# --------------------------------------------------------- concrete views

class ApplicantChatConversationListView(ApplicantChatMixin, ChatConversationListView):
    pass


class ApplicantChatUnreadView(ApplicantChatMixin, ChatUnreadView):
    pass


class ApplicantChatThreadView(ApplicantChatMixin, ChatThreadView):
    pass


class ApplicantChatReadView(ApplicantChatMixin, ChatReadView):
    pass


class StaffChatConversationListView(StaffChatMixin, ChatConversationListView):
    pass


class StaffChatUnreadView(StaffChatMixin, ChatUnreadView):
    pass


class StaffChatThreadView(StaffChatMixin, ChatThreadView):
    pass


class StaffChatReadView(StaffChatMixin, ChatReadView):
    pass
