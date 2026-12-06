from django.urls import path

from .views import OnboardingProgressView

urlpatterns = [
    path("onboarding/progress/", OnboardingProgressView.as_view(), name="onboarding-progress"),
]
