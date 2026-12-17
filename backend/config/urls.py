from django.conf import settings
from django.contrib import admin
from django.http import JsonResponse
from django.urls import path, include


def health(request):
    return JsonResponse({"status": "ok"})


urlpatterns = [
    path(settings.ADMIN_URL, admin.site.urls),

    # For uptime monitors and load balancers.
    path("api/health/", health),

    # Admissions (new). These prefixes do not overlap any existing route.
    path("api/admissions/", include("admissions.urls")),
    path("api/admin/admissions/", include("admissions.admin_urls")),

    path("api/", include("evaluation.urls")),
]
