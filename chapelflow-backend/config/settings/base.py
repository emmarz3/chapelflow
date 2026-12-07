"""
ChapelFlow base settings, shared by development and production.
"""
import os
from datetime import timedelta
from pathlib import Path

import environ
from corsheaders.defaults import default_headers

BASE_DIR = Path(__file__).resolve().parent.parent.parent

env = environ.Env(
    DEBUG=(bool, False),
)
environ.Env.read_env(os.path.join(BASE_DIR, ".env"))

LEGACY_DEVELOPMENT_SECRET_KEY = "unsafe-dev-secret-change-me"
DEVELOPMENT_SECRET_KEY = "unsafe-development-secret-key-change-me-local-only"
SECRET_KEY = env("SECRET_KEY", default=DEVELOPMENT_SECRET_KEY)
DEBUG = env.bool("DEBUG", default=False)
ALLOWED_HOSTS = env.list("ALLOWED_HOSTS", default=["localhost", "127.0.0.1"])

# --------------------------------------------------------------------------
# Applications
# --------------------------------------------------------------------------
DJANGO_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
]

THIRD_PARTY_APPS = [
    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "django_filters",
    "corsheaders",
    "rangefilter",
    "drf_spectacular",
    "django_celery_results",
]

LOCAL_APPS = [
    "apps.accounts",
    "apps.organizations",
    "apps.university",
    "apps.members",
    "apps.visitors",
    "apps.households",
    "apps.ministries",
    "apps.groups",
    "apps.events",
    "apps.attendance",
    "apps.finance",
    "apps.advertising",
    "apps.communications",
    "apps.notifications",
    "apps.prayer",
    "apps.pastoral",
    "apps.volunteers",
    "apps.reports",
    "apps.uploads",
    "apps.audit",
    "apps.moderation",
    "apps.dashboard",
    "apps.operations",
    "apps.social",
    "apps.onboarding",
]

INSTALLED_APPS = DJANGO_APPS + THIRD_PARTY_APPS + LOCAL_APPS

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "common.middleware.audit_middleware.AuditContextMiddleware",
    "common.middleware.request_id.RequestIDMiddleware",
    "common.middleware.slow_requests.SlowRequestMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

# --------------------------------------------------------------------------
# Database
# --------------------------------------------------------------------------
if env("DATABASE_HOST", default=""):
    DATABASES = {"default": {
        "ENGINE": "django.db.backends.postgresql",
        "HOST": env("DATABASE_HOST"),
        "PORT": env.int("DATABASE_PORT", default=5432),
        "NAME": env("DATABASE_NAME", default="chapelflow"),
        "USER": env("DATABASE_USER", default="chapelflow"),
        "PASSWORD": env("DATABASE_PASSWORD"),
        "OPTIONS": {"sslmode": "require"},
    }}
else:
    DATABASES = {"default": env.db(
        "DATABASE_URL",
        default="postgres://chapelflow:chapelflow@localhost:5433/chapelflow",
    )}

# --------------------------------------------------------------------------
# Auth
# --------------------------------------------------------------------------
AUTH_USER_MODEL = "accounts.User"

AUTHENTICATION_BACKENDS = [
    "apps.accounts.backends.MatricOrEmailBackend",
    "django.contrib.auth.backends.ModelBackend",
]

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 8}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# --------------------------------------------------------------------------
# I18N
# --------------------------------------------------------------------------
LANGUAGE_CODE = "en-us"
TIME_ZONE = env("TIME_ZONE", default="Africa/Lagos")
USE_I18N = True
USE_TZ = True

# --------------------------------------------------------------------------
# Static / Media
# --------------------------------------------------------------------------
STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"
PUBLIC_BACKEND_URL = env("PUBLIC_BACKEND_URL", default="http://127.0.0.1:8000")

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# --------------------------------------------------------------------------
# DRF
# --------------------------------------------------------------------------
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "common.authentication.CookieJWTAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": (
        "rest_framework.permissions.IsAuthenticated",
    ),
    "DEFAULT_PAGINATION_CLASS": "common.pagination.default.StandardResultsSetPagination",
    "PAGE_SIZE": 25,
    "DEFAULT_FILTER_BACKENDS": (
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ),
    "EXCEPTION_HANDLER": "common.exceptions.handlers.chapelflow_exception_handler",
    "DEFAULT_THROTTLE_CLASSES": (
        "rest_framework.throttling.ScopedRateThrottle",
    ),
    "NUM_PROXIES": 1,
    "DEFAULT_THROTTLE_RATES": {
        "auth": "10/min",
        "sync": "30/min",
        "attendance_scan": "20/min",
        "attendance_code_user": "8/min",
        "attendance_code_ip": "50/min",
        "reports": "20/min",
        "moderation_report": "5/hour",
        "community_post": "10/min",
        "community_comment": "20/min",
        "public": "20/min",
        "ads_public": "30/min",
        "ads_application": "5/5min",
        "ads_read": "60/min",
        "ads_checkout": "5/5min",
        "ads_image": "5/5min",
        "admin_destructive": "5/hour",
        "performance_vitals": "30/min",
    },
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
}

SPECTACULAR_SETTINGS = {
    "TITLE": "ChapelFlow API",
    "DESCRIPTION": "Church / chapel management system API",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=env.int("ACCESS_TOKEN_LIFETIME_MIN", default=15)),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=env.int("REFRESH_TOKEN_LIFETIME_DAYS", default=7)),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "UPDATE_LAST_LOGIN": True,
    "AUTH_HEADER_TYPES": ("Bearer",),
    "USER_ID_FIELD": "id",
    "USER_ID_CLAIM": "user_id",
}

# --------------------------------------------------------------------------
# CORS / CSRF
# --------------------------------------------------------------------------
CORS_ALLOWED_ORIGINS = env.list("CORS_ALLOWED_ORIGINS", default=["http://localhost:3000"])
CSRF_TRUSTED_ORIGINS = env.list("CSRF_TRUSTED_ORIGINS", default=["http://localhost:3000"])
CHAPELFLOW_PARTITIONED_COOKIES = env.bool("CHAPELFLOW_PARTITIONED_COOKIES", default=False)
CORS_ALLOW_CREDENTIALS = True
CORS_ALLOW_HEADERS = (*default_headers, "x-chapelflow-csrf")

# --------------------------------------------------------------------------
# Celery / Redis
# --------------------------------------------------------------------------
def _redis_settings(redis_url: str | None) -> dict:
    if redis_url:
        return {
            "CELERY_BROKER_URL": redis_url,
            "CACHES": {
                "default": {
                    "BACKEND": "django_redis.cache.RedisCache",
                    "LOCATION": redis_url,
                    "OPTIONS": {
                        "CLIENT_CLASS": "django_redis.client.DefaultClient",
                        "IGNORE_EXCEPTIONS": True,
                        "SOCKET_CONNECT_TIMEOUT": 2,
                        "SOCKET_TIMEOUT": 2,
                    },
                }
            },
        }
    return {
        "CELERY_BROKER_URL": "memory://",
        "CELERY_TASK_ALWAYS_EAGER": True,
        "CACHES": {
            "default": {
                "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
                "LOCATION": "chapelflow-local-cache",
            }
        },
    }


REDIS_URL = env("REDIS_URL", default=None)
if not REDIS_URL and env("REDIS_HOST", default=""):
    REDIS_URL = f"rediss://{env('REDIS_HOST')}:{env.int('REDIS_PORT', default=6379)}/0"
_REDIS_SETTINGS = _redis_settings(REDIS_URL)
CELERY_BROKER_URL = _REDIS_SETTINGS["CELERY_BROKER_URL"]
if "CELERY_TASK_ALWAYS_EAGER" in _REDIS_SETTINGS:
    CELERY_TASK_ALWAYS_EAGER = _REDIS_SETTINGS["CELERY_TASK_ALWAYS_EAGER"]
CELERY_RESULT_BACKEND = "django-db"
CELERY_ACCEPT_CONTENT = ["json"]
CELERY_TASK_SERIALIZER = "json"
CELERY_RESULT_SERIALIZER = "json"
CELERY_TASK_TRACK_STARTED = True
CELERY_TASK_TIME_LIMIT = 30 * 60

CACHES = _REDIS_SETTINGS["CACHES"]

# --------------------------------------------------------------------------
# File storage (Cloudinary / S3 / Supabase, provider abstraction lives in apps.uploads)
# --------------------------------------------------------------------------
STORAGE_PROVIDER = env("STORAGE_PROVIDER", default="local")  # local | cloudinary | s3 | supabase

CLOUDINARY_CLOUD_NAME = env("CLOUDINARY_CLOUD_NAME", default="")
CLOUDINARY_API_KEY = env("CLOUDINARY_API_KEY", default="")
CLOUDINARY_API_SECRET = env("CLOUDINARY_API_SECRET", default="")

AWS_ACCESS_KEY_ID = env("AWS_ACCESS_KEY_ID", default="")
AWS_SECRET_ACCESS_KEY = env("AWS_SECRET_ACCESS_KEY", default="")
AWS_USE_IAM_ROLE = env.bool("AWS_USE_IAM_ROLE", default=False)
AWS_STORAGE_BUCKET_NAME = env("AWS_STORAGE_BUCKET_NAME", default="")
AWS_S3_REGION_NAME = env("AWS_S3_REGION_NAME", default="")
AWS_S3_ENDPOINT_URL = env("AWS_S3_ENDPOINT_URL", default="")
AWS_S3_ADDRESSING_STYLE = env("AWS_S3_ADDRESSING_STYLE", default="auto")
UPPER_ROOM_STORAGE_PROVIDER = env("UPPER_ROOM_STORAGE_PROVIDER", default="")

# Supabase — service_role key only, never the anon/publishable key (bypasses RLS,
# so this must stay server-side). Create the bucket in the Supabase dashboard first.
SUPABASE_URL = env("SUPABASE_URL", default="")
SUPABASE_SECRET_KEY = env("SUPABASE_SECRET_KEY", default="")
SUPABASE_STORAGE_BUCKET = env("SUPABASE_STORAGE_BUCKET", default="chapelflow-uploads")

MAX_UPLOAD_SIZE_MB = env.int("MAX_UPLOAD_SIZE_MB", default=10)
MAX_MEDIA_UPLOAD_SIZE_MB = env.int("MAX_MEDIA_UPLOAD_SIZE_MB", default=100)
ALLOWED_UPLOAD_EXTENSIONS = env.list(
    "ALLOWED_UPLOAD_EXTENSIONS",
    default=["jpg", "jpeg", "png", "webp", "gif", "pdf", "mp3", "m4a", "mp4", "mov", "webm", "docx"],
)

# --------------------------------------------------------------------------
# Payments
# --------------------------------------------------------------------------
PAYSTACK_SECRET_KEY = env("PAYSTACK_SECRET_KEY", default="")  # Chapel giving account only
ADS_PAYSTACK_SECRET_KEY = env("ADS_PAYSTACK_SECRET_KEY", default="")  # Super Admin advertising account only
ADS_PAYSTACK_WEBHOOK_SECRET = env("ADS_PAYSTACK_WEBHOOK_SECRET", default="")  # Paystack whsec_ signing secret (test/live matched)
# Fail closed until the Super Admin records revenue ownership, refund/dispute handling and permitted ad categories.
ADS_POLICY_APPROVED = env.bool("ADS_POLICY_APPROVED", default=env.bool("ADVERTISING_POLICY_APPROVED", default=False))
FRONTEND_URL = env("FRONTEND_URL", default="")
SCENDEY_WAITLIST_URL = env("SCENDEY_WAITLIST_URL", default="")
PAYSTACK_CALLBACK_URL = env("PAYSTACK_CALLBACK_URL", default="")
FLUTTERWAVE_SECRET_KEY = env("FLUTTERWAVE_SECRET_KEY", default="")

# --------------------------------------------------------------------------
# Email / SMS / Push
# --------------------------------------------------------------------------
EMAIL_HOST = env("EMAIL_HOST", default="")
EMAIL_PORT = env.int("EMAIL_PORT", default=587)
EMAIL_TIMEOUT = env.int("EMAIL_TIMEOUT", default=15)
EMAIL_HOST_USER = env("EMAIL_HOST_USER", default="")
EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD", default="")
EMAIL_USE_TLS = env.bool("EMAIL_USE_TLS", default=True)
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", default=EMAIL_HOST_USER or "no-reply@chapelflow.app")
EMAIL_VERIFICATION_REQUIRED = env.bool("EMAIL_VERIFICATION_REQUIRED", default=False)
WEB_PUSH_PUBLIC_KEY = env("WEB_PUSH_PUBLIC_KEY", default="")
WEB_PUSH_PRIVATE_KEY = env("WEB_PUSH_PRIVATE_KEY", default="")
WEB_PUSH_SUBJECT = env("WEB_PUSH_SUBJECT", default="mailto:" + DEFAULT_FROM_EMAIL)

SMS_API_KEY = env("SMS_API_KEY", default="")
SMS_CHANNEL_ENABLED = env.bool("SMS_CHANNEL_ENABLED", default=False)
SMS_PROVIDER = env("SMS_PROVIDER", default="termii")
SMS_SENDER_ID = env("SMS_SENDER_ID", default="N-Alert")  # Termii's shared/default sender ID, no registration required

PUSH_NOTIFICATION_KEY = env("PUSH_NOTIFICATION_KEY", default="")  # legacy, unused by FCM v1
FIREBASE_PROJECT_ID = env("FIREBASE_PROJECT_ID", default="")
FIREBASE_SERVICE_ACCOUNT_JSON = env("FIREBASE_SERVICE_ACCOUNT_JSON", default="")  # full JSON as one line

# --------------------------------------------------------------------------
# ChapelFlow-specific
# --------------------------------------------------------------------------
MATRIC_NUMBER_REGEX = env(
    "MATRIC_NUMBER_REGEX",
    default=r"^[A-Z]{2,6}/[0-9]{2,4}/[0-9]{3,6}$",
)
QR_TOKEN_TTL_HOURS = env.int("QR_TOKEN_TTL_HOURS", default=24 * 30)
ATTENDANCE_DUPLICATE_WINDOW_MIN = env.int("ATTENDANCE_DUPLICATE_WINDOW_MIN", default=120)
MFA_ENFORCED_ROLES = env.list(
    "MFA_ENFORCED_ROLES",
    default=["SUPER_ADMIN", "CHAPEL_ADMIN", "FINANCE_OFFICER", "ATTENDANCE_USHER"],
)
MFA_ENFORCE_ROLE_OBJECTS = env.bool("MFA_ENFORCE_ROLE_OBJECTS", default=True)

# --------------------------------------------------------------------------
# Deployment-readiness checks (Phase 1) -- import registers the
# `@register(..., deploy=True)` checks in common/checks.py so they're
# available to `manage.py check --deploy` under every settings module
# (dev/test/production all load this file via `from .base import *`).
# All settings referenced above must already be defined by this point.
# --------------------------------------------------------------------------
import common.checks  # noqa: E402,F401

# --------------------------------------------------------------------------
# Logging
# --------------------------------------------------------------------------
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "verbose": {
            "format": "[{asctime}] {levelname} {name} {request_id} - {message}",
            "style": "{",
        },
        "simple": {"format": "{levelname} {message}", "style": "{"},
    },
    "filters": {
        "request_id": {"()": "common.middleware.request_id.RequestIDLogFilter"},
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "verbose",
            "filters": ["request_id"],
        },
    },
    "root": {"handlers": ["console"], "level": "INFO"},
    "loggers": {
        "django": {"handlers": ["console"], "level": "INFO", "propagate": False},
        "chapelflow.security": {"handlers": ["console"], "level": "INFO", "propagate": False},
        "chapelflow.payments": {"handlers": ["console"], "level": "INFO", "propagate": False},
        "chapelflow.audit": {"handlers": ["console"], "level": "INFO", "propagate": False},
    },
}
