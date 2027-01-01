from pathlib import Path

from playwright.async_api import BrowserContext, Page

from .crop import Region, crop_to
from .webcapture import clean_book_name


class GrimmoryCapture:
    def __init__(
        self,
        base_url: str,
        viewport_width: int = 1920,
        viewport_height: int = 1080,
    ):
        self.base_url = base_url.rstrip("/")
        self.viewport = {"width": viewport_width, "height": viewport_height}

    async def create_page(self, context: BrowserContext) -> Page:
        page = await context.new_page()
        await page.set_viewport_size(self.viewport)  # type: ignore
        return page

    async def login(
        self, context: BrowserContext, username: str, password: str
    ) -> Page:
        page = await self.create_page(context)
        await page.goto(f"{self.base_url}/login", wait_until="networkidle")
        await page.wait_for_timeout(1000)
        await page.fill(
            'input[type="text"], input[name="username"], input[placeholder*="user"]',
            username,
        )
        await page.fill('input[type="password"]', password)
        await page.click('button[type="submit"]')
        await page.wait_for_url("**/dashboard**", timeout=10000)
        return page

    async def open_book(self, context: BrowserContext, book_id: str | int) -> Page:
        page = await self.create_page(context)
        await page.goto(
            f"{self.base_url}/ebook-reader/book/{book_id}",
            wait_until="domcontentloaded",
        )
        await page.wait_for_timeout(3000)
        return page

    async def get_book_name(self, page: Page) -> str | None:
        """Best-effort lookup of the open book's original name."""
        try:
            title = await page.title()
        except Exception:  # noqa: BLE001
            title = ""
        name = clean_book_name(title)
        if name:
            return name
        try:
            raw = await page.evaluate(
                """() => {
                  const meta = document.querySelector(
                    'meta[property="og:title"], meta[name="book-title"], meta[property="book:title"]'
                  );
                  if (meta && meta.content) return meta.content;
                  const el = document.querySelector(
                    '[data-book-title], [data-testid*="book-title"], .book-title, [class*="bookTitle"]'
                  );
                  return el ? (el.getAttribute("data-book-title") || el.textContent) : "";
                }"""
            )
            return clean_book_name(str(raw) if raw else None)
        except Exception:  # noqa: BLE001
            return None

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
