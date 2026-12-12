from rest_framework.routers import DefaultRouter

from django.urls import path
from .views import EventRegistrationViewSet, EventTypeViewSet, EventViewSet, LocationViewSet
from .carol_views import (
    CarolAnnouncementViewSet, CarolProgrammeItemViewSet, CarolProgrammeViewSet,
    CarolSectionViewSet, ChristmasModeSettingsView, ChristmasOutreachViewSet,
    ChristmasPrayerSubmissionViewSet, ChristmasPrayerReportViewSet, ChristmasResourceViewSet,
)

router = DefaultRouter()
router.register("events", EventViewSet, basename="event")
router.register("event-types", EventTypeViewSet, basename="event-type")
router.register("locations", LocationViewSet, basename="location")
router.register("event-registrations", EventRegistrationViewSet, basename="event-registration")
router.register("carol-programmes", CarolProgrammeViewSet, basename="carol-programme")
router.register("carol-sections", CarolSectionViewSet, basename="carol-section")
router.register("carol-items", CarolProgrammeItemViewSet, basename="carol-item")
router.register("carol-announcements", CarolAnnouncementViewSet, basename="carol-announcement")
router.register("christmas-resources", ChristmasResourceViewSet, basename="christmas-resource")
router.register("christmas-prayers", ChristmasPrayerSubmissionViewSet, basename="christmas-prayer")
router.register("christmas-prayer-reports", ChristmasPrayerReportViewSet, basename="christmas-prayer-report")
router.register("christmas-outreach", ChristmasOutreachViewSet, basename="christmas-outreach")

urlpatterns = [
    path("christmas/settings/", ChristmasModeSettingsView.as_view(), name="christmas-mode-settings"),
] + router.urls
