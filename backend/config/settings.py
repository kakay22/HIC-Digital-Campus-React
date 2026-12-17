
import os
from pathlib import Path
from datetime import timedelta

from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent


def load_env_file(path):
    """
    Load KEY=value lines from backend/.env into the process environment.

    Real environment variables always win. This exists so email and other
    settings can be configured by editing one file, with no shell exports
    (which is awkward on Windows) and without adding a dependency.
    """
    if not path.exists():
        return

    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()

        if not line or line.startswith("#") or "=" not in line:
            continue

        key, _, value = line.partition("=")
        value = value.strip()

        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]

        os.environ.setdefault(key.strip(), value)


load_env_file(BASE_DIR / ".env")


def env_bool(name, default=False):
    value = os.environ.get(name)

    if value is None:
        return default

    return value.strip().lower() in ("1", "true", "yes", "on")


def env_list(name, default):
    value = os.environ.get(name)

    if value is None:
        return list(default)

    return [item.strip() for item in value.split(",") if item.strip()]


# Security
#
# Secure by default: with no environment variables set the server refuses to
# start in production mode and tells you what is missing. For local
# development put DJANGO_DEBUG=1 in backend/.env (see .env.example).
DEBUG = env_bool("DJANGO_DEBUG", False)

_DEV_SECRET_KEY = (
    "django-insecure-local-development-only-change-before-deployment"
)

SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "").strip()

if not SECRET_KEY:
    if DEBUG:
        SECRET_KEY = _DEV_SECRET_KEY
    else:
        raise ImproperlyConfigured(
            "DJANGO_SECRET_KEY is not set. For local development add "
            "DJANGO_DEBUG=1 to backend/.env. For a real deployment generate a "
            "key with:  python -c \"from django.core.management.utils import "
            "get_random_secret_key as g; print(g())\"  and put it in "
            "DJANGO_SECRET_KEY."
        )

if not DEBUG and SECRET_KEY == _DEV_SECRET_KEY:
    raise ImproperlyConfigured("Do not use the development secret key in production.")

_DEV_HOSTS = ["127.0.0.1", "localhost", "192.168.0.159"]

ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", _DEV_HOSTS if DEBUG else [])

if not DEBUG and not ALLOWED_HOSTS:
    raise ImproperlyConfigured(
        "DJANGO_ALLOWED_HOSTS is not set. Example: "
        "DJANGO_ALLOWED_HOSTS=admissions.holyinfant.edu.ph"
    )

# Serve the Django admin from a path of your choosing (less obvious to bots).
ADMIN_URL = os.environ.get("DJANGO_ADMIN_URL", "admin/").strip().lstrip("/")
if ADMIN_URL and not ADMIN_URL.endswith("/"):
    ADMIN_URL += "/"

# Applications
INSTALLED_APPS = [
    # Must come first so `runserver` also speaks WebSocket (the messenger).
    "daphne",
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework_simplejwt.token_blacklist",

    # Third-party
    "rest_framework",
    "corsheaders",
    "django_filters",
    "channels",

    # Local
    "evaluation",
    "admissions",
]

# Middleware
MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

if not DEBUG:
    # Serves the collected static files (Django admin pages) in production.
    MIDDLEWARE.insert(
        MIDDLEWARE.index("django.middleware.security.SecurityMiddleware") + 1,
        "whitenoise.middleware.WhiteNoiseMiddleware",
    )

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

# Database
#
# SQLite is fine for a single-server school deployment. For heavier use set
# DB_ENGINE=postgres and the DB_* variables (install requirements-prod.txt).
if os.environ.get("DB_ENGINE", "sqlite").lower() in ("postgres", "postgresql"):
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": os.environ.get("DB_NAME", "hic"),
            "USER": os.environ.get("DB_USER", "hic"),
            "PASSWORD": os.environ.get("DB_PASSWORD", ""),
            "HOST": os.environ.get("DB_HOST", "127.0.0.1"),
            "PORT": os.environ.get("DB_PORT", "5432"),
            "CONN_MAX_AGE": int(os.environ.get("DB_CONN_MAX_AGE", "60")),
        }
    }
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": Path(os.environ.get("SQLITE_PATH", BASE_DIR / "db.sqlite3")),
            "OPTIONS": {
                "timeout": 20,
                # Write-ahead logging lets people read while someone writes,
                # which matters now that messages arrive all day.
                "init_command": "PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;",
                "transaction_mode": "IMMEDIATE",
            },
        }
    }

# Realtime messenger
#
# With REDIS_URL set, messages reach every server process (needed when you
# run more than one worker). Without it an in-memory layer is used, which is
# correct for a single process such as `daphne` or `runserver`.
REDIS_URL = os.environ.get("REDIS_URL", "").strip()

if REDIS_URL:
    CHANNEL_LAYERS = {
        "default": {
            "BACKEND": "channels_redis.core.RedisChannelLayer",
            "CONFIG": {"hosts": [REDIS_URL]},
        }
    }
else:
    CHANNEL_LAYERS = {
        "default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}
    }

# Password validation
AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.CommonPasswordValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.NumericPasswordValidator",
    },
]

# Internationalization
LANGUAGE_CODE = "en-us"
TIME_ZONE = "Asia/Manila"

USE_I18N = True
USE_TZ = True

# Static files
STATIC_URL = "static/"
STATIC_ROOT = Path(os.environ.get("STATIC_ROOT", BASE_DIR / "staticfiles"))
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {
        "BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"
        if not DEBUG
        else "django.contrib.staticfiles.storage.StaticFilesStorage",
    },
}

# Email
#
# With EMAIL_HOST set (in backend/.env) Django sends real email over SMTP.
# The easy way to set it up:   python manage.py setup_email
# Without it, sending fails with a clear message (and the admin dashboard
# shows a warning). Set EMAIL_CONSOLE=1 only if you want emails printed in
# the terminal instead.
EMAIL_HOST = os.environ.get("EMAIL_HOST", "").strip()

if EMAIL_HOST:
    EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"
    EMAIL_PORT = int(os.environ.get("EMAIL_PORT", "587"))
    EMAIL_HOST_USER = os.environ.get("EMAIL_HOST_USER", "").strip()
    # Gmail shows app passwords in groups of four; spaces are not part of it.
    EMAIL_HOST_PASSWORD = os.environ.get("EMAIL_HOST_PASSWORD", "").replace(" ", "")
    EMAIL_USE_SSL = env_bool("EMAIL_USE_SSL", False)
    EMAIL_USE_TLS = env_bool("EMAIL_USE_TLS", not EMAIL_USE_SSL)
    EMAIL_TIMEOUT = int(os.environ.get("EMAIL_TIMEOUT", "20"))
elif env_bool("EMAIL_CONSOLE", False):
    # Opt-in for people who only want to see emails in the terminal.
    EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"
    EMAIL_HOST_USER = ""
else:
    # Not configured: sending fails loudly instead of pretending to work.
    EMAIL_BACKEND = "admissions.mail_backend.NotConfiguredBackend"
    EMAIL_HOST_USER = ""

DEFAULT_FROM_EMAIL = os.environ.get("DEFAULT_FROM_EMAIL") or (
    f"Holy Infant College <{EMAIL_HOST_USER}>"
    if EMAIL_HOST_USER
    else "Holy Infant College <no-reply@localhost>"
)

# React frontend
#
# In production the React app and the API are normally served from the SAME
# origin (see deploy/nginx.conf), so no cross-origin access is needed and
# CORS stays closed. Only list origins here if the front end lives elsewhere.
_DEV_FRONTEND_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://192.168.0.159:5173",
]

CORS_ALLOWED_ORIGINS = env_list(
    "CORS_ALLOWED_ORIGINS", _DEV_FRONTEND_ORIGINS if DEBUG else []
)

CSRF_TRUSTED_ORIGINS = env_list(
    "CSRF_TRUSTED_ORIGINS", _DEV_FRONTEND_ORIGINS if DEBUG else []
)

# Public address of the React app. Used to build the links inside applicant
# verification, password-reset and message emails. Those links open on the
# APPLICANT's device, so "localhost" only works on the server itself.
_frontend_url = os.environ.get("FRONTEND_URL", "").strip()

if not _frontend_url:
    if not DEBUG:
        raise ImproperlyConfigured(
            "FRONTEND_URL is not set. It is the public address of the site, "
            "for example https://admissions.holyinfant.edu.ph"
        )
    _frontend_url = "http://192.168.0.159:5173"

FRONTEND_URL = _frontend_url.rstrip("/")

# Django REST Framework
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ],

    # Only views that declare a `throttle_scope` are limited; every other
    # view is unaffected. Limits are per client IP (anonymous) or per user.
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.ScopedRateThrottle",
    ],
    "DEFAULT_THROTTLE_RATES": {
        # Administrator and applicant sign-in
        "login": "10/min",
        "token_refresh": "60/min",
        "applicant_auth": "10/min",
        "applicant_register": "10/hour",
        "applicant_uploads": "60/hour",
        # Public student evaluation. Generous, because a whole classroom
        # may share one school IP address.
        "student_lookup": "600/min",
        "student_submit": "300/hour",
        # Messenger: sending only (reading and polling are not limited).
        "chat_send": "40/min",
    },
}

# No browsable HTML API in production: JSON only.
if not DEBUG:
    REST_FRAMEWORK["DEFAULT_RENDERER_CLASSES"] = [
        "rest_framework.renderers.JSONRenderer",
    ]

# JWT Authentication
SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=30),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=1),
    "ROTATE_REFRESH_TOKENS": True,
    # A rotated refresh token can no longer be reused.
    "BLACKLIST_AFTER_ROTATION": True,
    "AUTH_HEADER_TYPES": ("Bearer",),
}

# Admissions: uploaded applicant documents
#
# Stored OUTSIDE any publicly served folder. Files are only ever returned
# through authenticated API views, never through a /media/ URL.
ADMISSIONS_PRIVATE_ROOT = Path(
    os.environ.get("ADMISSIONS_PRIVATE_ROOT", BASE_DIR / "private_uploads")
)
ADMISSIONS_MAX_UPLOAD_MB = int(os.environ.get("ADMISSIONS_MAX_UPLOAD_MB", "5"))
ADMISSIONS_MAX_DOCUMENTS = 15

# Django rejects request bodies larger than this before they reach a view.
DATA_UPLOAD_MAX_MEMORY_SIZE = 12 * 1024 * 1024
FILE_UPLOAD_MAX_MEMORY_SIZE = 6 * 1024 * 1024

# Hardening that only applies outside development
#
# DJANGO_HTTPS=1 (default) assumes the site is served over HTTPS, which every
# public deployment should be. Set DJANGO_HTTPS=0 only for a plain-HTTP test
# on a private network.
if not DEBUG:
    HTTPS = env_bool("DJANGO_HTTPS", True)

    # Behind nginx/Caddy/a load balancer that terminates TLS, trust the
    # protocol it forwards. Only turn this on when such a proxy really sits
    # in front, because the header is otherwise client-controlled.
    if env_bool("DJANGO_BEHIND_PROXY", False):
        SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
        USE_X_FORWARDED_HOST = True

    # Usually the proxy does the http->https redirect; enable this only when
    # Django itself is exposed directly.
    SECURE_SSL_REDIRECT = env_bool("DJANGO_SECURE_SSL_REDIRECT", False)

    SESSION_COOKIE_SECURE = HTTPS
    CSRF_COOKIE_SECURE = HTTPS
    SESSION_COOKIE_SAMESITE = "Lax"
    CSRF_COOKIE_SAMESITE = "Lax"
    SECURE_HSTS_SECONDS = 31536000 if HTTPS else 0
    SECURE_HSTS_INCLUDE_SUBDOMAINS = HTTPS
    SECURE_HSTS_PRELOAD = False
    SECURE_CONTENT_TYPE_NOSNIFF = True
    SECURE_REFERRER_POLICY = "same-origin"
    SECURE_CROSS_ORIGIN_OPENER_POLICY = "same-origin"
    X_FRAME_OPTIONS = "DENY"

# Logging: everything to stdout/stderr, which systemd, Docker and most hosts
# collect. Set DJANGO_LOG_LEVEL=DEBUG to see more.
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "standard": {
            "format": "%(asctime)s %(levelname)s %(name)s: %(message)s",
        },
    },
    "handlers": {
        "console": {"class": "logging.StreamHandler", "formatter": "standard"},
    },
    "root": {
        "handlers": ["console"],
        "level": os.environ.get("DJANGO_LOG_LEVEL", "INFO"),
    },
    "loggers": {
        # Do not print the full request line (it can contain tokens).
        "django.server": {"handlers": ["console"], "level": "INFO", "propagate": False},
    },
}

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
