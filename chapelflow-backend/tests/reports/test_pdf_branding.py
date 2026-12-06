from collections import Counter

def test_report_pdf_repeats_both_logos_on_every_page(monkeypatch):
    from reportlab.pdfgen.canvas import Canvas
    from apps.reports.services import export_rows_pdf

    image_calls = Counter()
    original_draw_image = Canvas.drawImage

    def count_image_draws(canvas, *args, **kwargs):
        image_calls[canvas.getPageNumber()] += 1
        return original_draw_image(canvas, *args, **kwargs)

    monkeypatch.setattr(Canvas, "drawImage", count_image_draws)
    rows = [{"name": f"Chinólú {index}", "detail": "A structured event report record."} for index in range(100)]
    content = export_rows_pdf(rows, title="Attendee report")

    assert content.startswith(b"%PDF-")
    assert len(image_calls) > 1
    assert all(count == 2 for count in image_calls.values())
