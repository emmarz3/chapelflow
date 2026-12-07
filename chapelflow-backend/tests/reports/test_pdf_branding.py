from collections import Counter
from pathlib import Path

from django.conf import settings


def test_report_pdf_repeats_available_logos_on_every_page(monkeypatch):
    from reportlab.pdfgen import canvas as canvas_module
    from apps.reports.services import export_rows_pdf

    assets = Path(settings.BASE_DIR) / "common" / "assets"
    chapel_logo = (assets / "chrisland-university-chapel.png").read_bytes()
    chapelflow_logo = (assets / "chapelflow-brand.jpg").read_bytes()
    expected_logo_count = int(chapel_logo.startswith(b"\x89PNG\r\n\x1a\n")) + int(
        chapelflow_logo.startswith(b"\xff\xd8\xff")
    )

    image_calls = Counter()
    original_draw_image = canvas_module.Canvas.drawImage

    def count_image_draws(canvas, *args, **kwargs):
        image_calls[canvas.getPageNumber()] += 1
        return original_draw_image(canvas, *args, **kwargs)

    monkeypatch.setattr(canvas_module.Canvas, "drawImage", count_image_draws)
    rows = [
        {"name": f"Chinólú {index}", "detail": "A structured event report record."}
        for index in range(100)
    ]
    content = export_rows_pdf(rows, title="Attendee report")

    assert content.startswith(b"%PDF-")
    assert len(image_calls) > 1
    assert all(count == expected_logo_count for count in image_calls.values())
