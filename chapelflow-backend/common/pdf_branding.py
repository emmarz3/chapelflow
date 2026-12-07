"""Shared ChapelFlow and chapel branding for generated PDFs."""

import logging
from pathlib import Path

from django.conf import settings
from reportlab.lib import colors
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont


logger = logging.getLogger(__name__)
ASSET_DIR = Path(settings.BASE_DIR) / "common" / "assets"
_FONTS_REGISTERED = False


def register_pdf_fonts():
    global _FONTS_REGISTERED
    if _FONTS_REGISTERED:
        return
    regular = ASSET_DIR / "NotoSans-Regular.ttf"
    bold = ASSET_DIR / "NotoSans-Bold.ttf"
    if regular.exists() and bold.exists():
        pdfmetrics.registerFont(TTFont("ChapelFlow", str(regular)))
        pdfmetrics.registerFont(TTFont("ChapelFlow-Bold", str(bold)))
    _FONTS_REGISTERED = True


def _draw_optional_logo(canvas, path, x, y, *, width=42, height=42):
    """Draw a decorative logo when its asset is present and readable.

    Logo files are optional. Git LFS pointers can occasionally be packaged
    instead of the real image bytes by a deployment builder; an invalid logo
    must never prevent an otherwise valid report from being downloaded.
    """
    if not path.is_file():
        return False

    try:
        canvas.drawImage(
            ImageReader(str(path)),
            x,
            y,
            width=width,
            height=height,
            preserveAspectRatio=True,
            mask="auto",
            anchor="c",
        )
    except (OSError, ValueError, TypeError) as exc:
        logger.warning(
            "Skipping unavailable PDF logo %s: %s",
            path.name,
            exc,
        )
        return False
    return True


def draw_branded_page(canvas, document, *, title, subtitle=""):
    """Draw both organization logos, report identity, and page footer."""
    page_width, page_height = document.pagesize
    left = document.leftMargin
    right = page_width - document.rightMargin
    top = page_height - 24
    canvas.saveState()
    canvas.setFillColor(colors.HexColor("#422663"))
    canvas.rect(0, page_height - 92, page_width, 92, stroke=0, fill=1)

    chapel_logo = ASSET_DIR / "chrisland-university-chapel.png"
    chapelflow_logo = ASSET_DIR / "chapelflow-brand.jpg"
    _draw_optional_logo(canvas, chapel_logo, left, top - 42)
    _draw_optional_logo(canvas, chapelflow_logo, right - 46, top - 42)

    canvas.setFillColor(colors.white)
    canvas.setFont("ChapelFlow-Bold" if _FONTS_REGISTERED else "Helvetica-Bold", 13)
    canvas.drawCentredString(page_width / 2, page_height - 39, title[:100])
    if subtitle:
        canvas.setFont("ChapelFlow" if _FONTS_REGISTERED else "Helvetica", 8)
        canvas.setFillColor(colors.HexColor("#eee8f4"))
        canvas.drawCentredString(page_width / 2, page_height - 57, subtitle[:160])
    canvas.setStrokeColor(colors.HexColor("#d5c8df"))
    canvas.line(left, 34, right, 34)
    canvas.setFillColor(colors.HexColor("#6b6074"))
    canvas.setFont("ChapelFlow" if _FONTS_REGISTERED else "Helvetica", 8)
    canvas.drawString(left, 21, "ChapelFlow  |  Confidential document")
    canvas.drawRightString(right, 21, f"Page {document.page}")
    canvas.restoreState()
