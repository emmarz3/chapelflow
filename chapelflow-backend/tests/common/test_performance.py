from unittest.mock import patch
from urllib.parse import urlencode

import pytest
from django.test import RequestFactory
from django.http import HttpResponse
from django.db import connection

from common.middleware.slow_requests import SlowRequestMiddleware


@pytest.mark.django_db
def test_web_vitals_accepts_anonymous_coarse_grained_metrics(api_client):
    payload = {
        "metric": "LCP",
        "value": "1840.5",
        "route_group": "home",
        "device": "mobile",
        "navigation_type": "navigate",
    }
    with patch("common.performance.logger.info") as log:
        response = api_client.generic(
            "POST",
            "/api/v1/observability/vitals/",
            urlencode(payload),
            content_type="application/x-www-form-urlencoded",
        )

    assert response.status_code == 202
    log.assert_called_once()
    assert "web_vital" in log.call_args.args[0]
    assert log.call_args.args[1:] == ("LCP", 1840.5, "home", "mobile", "navigate")


@pytest.mark.django_db
@pytest.mark.parametrize(
    "payload",
    [
        {"metric": "SQL", "value": "5", "route_group": "home", "device": "desktop"},
        {"metric": "LCP", "value": "-1", "route_group": "home", "device": "desktop"},
        {"metric": "CLS", "value": "12", "route_group": "home", "device": "desktop"},
        {"metric": "LCP", "value": "10", "route_group": "/app/members/12345", "device": "desktop"},
        {"metric": "INP", "value": "10", "route_group": "app", "device": "phone"},
    ],
)
def test_web_vitals_rejects_unbounded_or_identifying_dimensions(api_client, payload):
    response = api_client.generic(
        "POST",
        "/api/v1/observability/vitals/",
        urlencode(payload),
        content_type="application/x-www-form-urlencoded",
    )
    assert response.status_code == 400


@pytest.mark.django_db
def test_slow_request_middleware_logs_database_count_and_duration(caplog):
    request = RequestFactory().get("/test/")
    factory = iter((0.0, 0.0, 0.4, 0.8))
    middleware_module = "common.middleware.slow_requests.monotonic"

    def response(_request):
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
        return HttpResponse("ok")

    caplog.set_level("WARNING", logger="chapelflow.performance")
    with patch(middleware_module, side_effect=lambda: next(factory)):
        result = SlowRequestMiddleware(response)(request)

    assert result.status_code == 200
    assert "slow_request" in caplog.text
    assert "db_queries=1" in caplog.text
    assert "db_duration_ms=400" in caplog.text
