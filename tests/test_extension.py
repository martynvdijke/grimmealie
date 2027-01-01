import json
from pathlib import Path

EXTENSION_DIR = Path(__file__).resolve().parent.parent / "extension"


def test_manifest_is_valid_mv3():
    manifest = json.loads((EXTENSION_DIR / "manifest.json").read_text())
    assert manifest["manifest_version"] == 3
    assert manifest["name"] == "Grimmealie"
    assert "activeTab" in manifest["permissions"]
    assert manifest["background"]["service_worker"] == "background.js"
    assert manifest["action"]["default_title"]


def test_extension_assets_exist():
    for name in (
        "background.js",
        "panel.js",
        "options.html",
        "options.js",
        "icons/icon16.png",
        "icons/icon32.png",
        "icons/icon48.png",
        "icons/icon128.png",
    ):
        assert (EXTENSION_DIR / name).is_file(), name


def test_panel_supports_bookmarklet_workflow():
    panel = (EXTENSION_DIR / "panel.js").read_text()
    for text in (
        "Crop region for next capture",
        "Capture another page",
        "Upload to Mealie",
        "Remove all",
        "/api/recipes/create/image",
    ):
        assert text in panel or text in (EXTENSION_DIR / "background.js").read_text()


def test_no_embedded_secrets():
    for path in EXTENSION_DIR.rglob("*"):
        if path.is_file() and path.suffix in {".js", ".html", ".json"}:
            assert "sk-" not in path.read_text(errors="ignore")
