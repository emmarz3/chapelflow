import logging
import math

from rest_framework import serializers
from rest_framework.parsers import FormParser, JSONParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.status import HTTP_202_ACCEPTED
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView


logger = logging.getLogger("chapelflow.performance")


class WebVitalSerializer(serializers.Serializer):
    metric = serializers.ChoiceField(choices=("LCP", "INP", "CLS", "FCP", "TTFB"))
    value = serializers.FloatField(min_value=0, max_value=120000)
    route_group = serializers.ChoiceField(choices=("home", "auth", "app", "public", "other"))
    device = serializers.ChoiceField(choices=("mobile", "desktop"))
    navigation_type = serializers.ChoiceField(
        choices=("navigate", "reload", "back_forward", "prerender", "unknown"),
        default="unknown",
    )

    def validate_value(self, value):
        if not math.isfinite(value):
            raise serializers.ValidationError("Metric value must be finite.")
        metric = self.initial_data.get("metric")
        if metric == "CLS" and value > 10:
            raise serializers.ValidationError("CLS value is outside the accepted range.")
        return value


class WebVitalsView(APIView):
    """Receive anonymous, coarse-grained Web Vitals without creating user profiles."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "performance_vitals"
    parser_classes = [FormParser, JSONParser]

    def post(self, request):
        serializer = WebVitalSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        logger.info(
            "web_vital metric=%s value=%s route_group=%s device=%s navigation_type=%s",
            data["metric"],
            round(data["value"], 4),
            data["route_group"],
            data["device"],
            data["navigation_type"],
        )
        return Response(status=HTTP_202_ACCEPTED)
