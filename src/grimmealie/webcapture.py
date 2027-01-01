import re
from pathlib import Path
from urllib.parse import urlparse

from playwright.async_api import Page

from .crop import Region, crop_to

_BRAND_SUFFIXES = (
    "grimmory",
    "booklore",
    "book lore",
    "reader",
    "e-book reader",
    "ebook reader",
    "library",
)
_GENERIC_TITLES = {
    "grimmory",
    "booklore",
    "book lore",
    "reader",
    "library",
    "ebook reader",
    "e-book reader",
    "book reader",
}


def clean_book_name(raw: str | None) -> str | None:
    """Extract a usable book name from a page title.

    Grimmory / BookLore often append the app name to the document title, so
    strip common site suffixes when present and ignore generic titles.
    """
    if not raw:
        return None
    text = " ".join(str(raw).split()).strip()
    if not text:
        return None
    for separator in (" | ", " - ", " — ", " – ", " :: ", " · "):
        if separator not in text:
            continue
        head, _, tail = text.partition(separator)
        head = head.strip()
        tail_lower = tail.strip().casefold()
        if head and any(brand in tail_lower for brand in _BRAND_SUFFIXES):
            text = head
            break
    text = re.sub(r"\s+", " ", text).strip()
    if not text or text.casefold() in _GENERIC_TITLES:
        return None
    return text


class WebCapture:
    def __init__(
        self,
        label: str = "site",
        viewport_width: int = 1920,
        viewport_height: int = 1080,
    ):
        self.label = label
        self.viewport = {"width": viewport_width, "height": viewport_height}

    @staticmethod
    def label_from_url(url: str) -> str:
        hostname = urlparse(url).hostname or "site"
        return hostname.replace(".", "_")

    async def capture_screenshot(
        self, page: Page, output_path: str | Path, region: Region = "full"
    ) -> Path:
        path = Path(output_path)
        await page.screenshot(path=str(path), full_page=False, scale="device")
        if region != "full":
            _crop_region(path, region)
        return path


def _crop_region(path: Path, region: Region) -> None:
    try:
        crop_to(path, path, region)
    except Exception:  # noqa: BLE001, S110
        pass
