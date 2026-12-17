"""Applicant-facing routes, mounted at /api/admissions/."""

from django.urls import path

from . import chat_views, views

urlpatterns = [
    path("setup/", views.AdmissionSetupView.as_view()),

    # accounts
    path("auth/register/", views.ApplicantRegisterView.as_view()),
    path("auth/verify-email/", views.ApplicantVerifyEmailView.as_view()),
    path("auth/resend-verification/", views.ApplicantResendVerificationView.as_view()),
    path("auth/login/", views.ApplicantLoginView.as_view()),
    path("auth/refresh/", views.ApplicantTokenRefreshView.as_view()),
    path("auth/logout/", views.ApplicantLogoutView.as_view()),
    path("auth/me/", views.ApplicantMeView.as_view()),
    path("auth/forgot-password/", views.ApplicantForgotPasswordView.as_view()),
    path("auth/reset-password/", views.ApplicantResetPasswordView.as_view()),

    # notifications
    path("notifications/", views.NotificationListView.as_view()),
    path("notifications/read-all/", views.NotificationReadAllView.as_view()),
    path("notifications/<int:pk>/read/", views.NotificationReadView.as_view()),

    # messenger
    path("chat/conversations/", chat_views.ApplicantChatConversationListView.as_view()),
    path("chat/unread/", chat_views.ApplicantChatUnreadView.as_view()),
    path("chat/applications/<int:pk>/messages/", chat_views.ApplicantChatThreadView.as_view()),
    path("chat/applications/<int:pk>/read/", chat_views.ApplicantChatReadView.as_view()),

    # applications
    path("applications/", views.ApplicationListCreateView.as_view()),
    path("applications/<int:pk>/", views.ApplicationDetailView.as_view()),
    path("applications/<int:pk>/submit/", views.ApplicationSubmitView.as_view()),
    path("applications/<int:pk>/withdraw/", views.ApplicationWithdrawView.as_view()),
    path("applications/<int:pk>/exam-schedules/", views.AvailableExamSchedulesView.as_view()),
    path("applications/<int:pk>/exam-booking/", views.BookExamScheduleView.as_view()),
    path("applications/<int:pk>/documents/", views.ApplicationDocumentCreateView.as_view()),
    path(
        "applications/<int:pk>/documents/<int:doc_id>/",
        views.ApplicationDocumentDetailView.as_view(),
    ),
]
