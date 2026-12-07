import logging
from time import monotonic

from django.db import connection


logger = logging.getLogger("chapelflow.performance")

# Emit useful request traces without logging SQL text, query parameters, or
# request paths that may contain identifiers.
SLOW_REQUEST_THRESHOLD_MS = 750
SLOW_DATABASE_THRESHOLD_MS = 300


class SlowRequestMiddleware:
    """Record request and database timings using route names, never raw paths."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        started = monotonic()
        database_stats = {"count": 0, "total_ms": 0.0, "max_ms": 0.0}

        def measure_query(execute, sql, params, many, context):
            query_started = monotonic()
            try:
                return execute(sql, params, many, context)
            finally:
                elapsed_ms = (monotonic() - query_started) * 1000
                database_stats["count"] += 1
                database_stats["total_ms"] += elapsed_ms
                database_stats["max_ms"] = max(database_stats["max_ms"], elapsed_ms)

        response = None
        try:
            with connection.execute_wrapper(measure_query):
                response = self.get_response(request)
            return response
        finally:
            duration_ms = (monotonic() - started) * 1000
            database_ms = database_stats["total_ms"]
            if duration_ms >= SLOW_REQUEST_THRESHOLD_MS or database_ms >= SLOW_DATABASE_THRESHOLD_MS:
                match = getattr(request, "resolver_match", None)
                logger.warning(
                    "slow_request method=%s route=%s status=%s duration_ms=%s "
                    "db_queries=%s db_duration_ms=%s db_max_ms=%s",
                    request.method,
                    match.view_name if match else "unresolved",
                    response.status_code if response is not None else "exception",
                    round(duration_ms),
                    database_stats["count"],
                    round(database_ms),
                    round(database_stats["max_ms"]),
                )
