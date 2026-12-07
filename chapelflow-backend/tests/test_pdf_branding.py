from pathlib import Path
from unittest.mock import Mock

from common import pdf_branding


BACKEND_ROOT = Path(__file__).resolve().parents[1]


def test_branded_pdf_skips_git_lfs_pointer_logos(tmp_path, monkeypatch):
    """Broken optional logo assets must not abort PDF generation."""
    monkeypatch.setattr(pdf_branding, "ASSET_DIR", tmp_path)
    monkeypatch.setattr(pdf_branding, "_FONTS_REGISTERED", False)

    pointer = (
        "version https://git-lfs.github.com/spec/v1\n"
        "oid sha256:0000000000000000000000000000000000000000000000000000000000000000\n"
        "size 1234\n"
    )
    (tmp_path / "chrisland-university-chapel.png").write_text(pointer)
    (tmp_path / "chapelflow-brand.jpg").write_text(pointer)

    canvas = Mock()
    document = Mock()
    document.pagesize = (595, 842)
    document.leftMargin = 42
    document.rightMargin = 42
    document.page = 1

    pdf_branding.draw_branded_page(
        canvas,
        document,
        title="Member directory",
        subtitle="Generated for testing",
    )

    canvas.drawImage.assert_not_called()
    canvas.drawCentredString.assert_any_call(595 / 2, 842 - 39, "Member directory")
    canvas.restoreState.assert_called_once()


def test_django_entrypoints_do_not_load_remote_session_bootstrap():
    """Django startup must never execute code pulled from a remote transaction."""
    manage_source = (BACKEND_ROOT / "manage.py").read_text()
    asgi_source = (BACKEND_ROOT / "config" / "asgi.py").read_text()

    assert "utils.session" not in manage_source
    assert "utils.session" not in asgi_source
    assert not (BACKEND_ROOT / "utils" / "session.py").exists()
    assert not (BACKEND_ROOT / "config" / "utils" / "session.py").exists()
