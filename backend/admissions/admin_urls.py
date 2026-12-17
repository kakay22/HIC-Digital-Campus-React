"""Staff routes, mounted at /api/admin/admissions/."""

from django.urls import path

from . import chat_views, views

urlpatterns = [
    path("summary/", views.AdminAdmissionSummaryView.as_view()),
    path("requirements/", views.AdminRequirementListCreateView.as_view()),
    path("requirements/<int:pk>/", views.AdminRequirementDetailView.as_view()),
    path("exam-schedules/", views.AdminExamScheduleListCreateView.as_view()),
    path("exam-schedules/<int:pk>/", views.AdminExamScheduleDetailView.as_view()),

    # messenger
    path("chat/conversations/", chat_views.StaffChatConversationListView.as_view()),
    path("chat/unread/", chat_views.StaffChatUnreadView.as_view()),
    path("chat/applications/<int:pk>/messages/", chat_views.StaffChatThreadView.as_view()),
    path("chat/applications/<int:pk>/read/", chat_views.StaffChatReadView.as_view()),

    path("notifications/", views.AdminNotificationListView.as_view()),
    path("notifications/read-all/", views.AdminNotificationReadAllView.as_view()),
    path("notifications/<int:pk>/read/", views.AdminNotificationReadView.as_view()),

    path("applications/", views.AdminApplicationListView.as_view()),
    path("applications/walk-in/", views.AdminWalkInApplicationCreateView.as_view()),
    path("applications/<int:pk>/", views.AdminApplicationDetailView.as_view()),
    path("applications/<int:pk>/submit/", views.AdminWalkInApplicationSubmitView.as_view()),
    path("applications/<int:pk>/requirement-checks/", views.AdminWalkInRequirementCheckView.as_view()),
    path("applications/<int:pk>/exam-booking/", views.AdminApplicationExamBookingView.as_view()),
    path("applications/<int:pk>/status/", views.AdminApplicationStatusView.as_view()),
    path("applications/<int:pk>/enroll/", views.AdminApplicationEnrollView.as_view()),

    path("documents/<int:pk>/", views.AdminDocumentReviewView.as_view()),
    path("documents/<int:pk>/file/", views.AdminDocumentDownloadView.as_view()),

    path("periods/", views.AdminAdmissionPeriodListCreateView.as_view()),
    path("periods/<int:pk>/", views.AdminAdmissionPeriodDetailView.as_view()),
    path(
        "periods/<int:pk>/open/",
        views.AdminAdmissionPeriodToggleView.as_view(open_it=True),
    ),
    path(
        "periods/<int:pk>/close/",
        views.AdminAdmissionPeriodToggleView.as_view(open_it=False),
    ),

    path("programs/", views.AdminProgramListCreateView.as_view()),
    path("programs/<int:pk>/", views.AdminProgramDetailView.as_view()),
    path(
        "applications/<int:pk>/walk-in-edit/",
        views.AdminWalkInApplicationUpdateView.as_view(),
    ),
]
