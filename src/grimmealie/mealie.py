from pathlib import Path
from typing import Any

import httpx

IMPORT_TAG = "import"


def build_import_tags(book_name: str | None = None) -> list[str]:
    """Return the tags applied to every imported recipe."""
    tags = [IMPORT_TAG]
    if book_name:
        cleaned = " ".join(str(book_name).split()).strip()
        if cleaned and cleaned.casefold() != IMPORT_TAG.casefold():
            tags.append(cleaned)
    return tags


def merge_tag_names(existing: list[str], desired: list[str]) -> list[str]:
    """Merge tag names case-insensitively while preserving order."""
    merged: list[str] = []
    seen: set[str] = set()
    for name in [*existing, *desired]:
        cleaned = " ".join(str(name).split()).strip()
        key = cleaned.casefold()
        if not cleaned or key in seen:
            continue
        seen.add(key)
        merged.append(cleaned)
    return merged


class MealieClient:
    def __init__(self, base_url: str, api_key: str):
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key

    @property
    def _headers(self) -> dict:
        return {"Authorization": f"Bearer {self.api_key}"}

    @staticmethod
    def _extract_slug(data: Any) -> str:
        if isinstance(data, str):
            return data.strip()
        return str(data)

    def _existing_tag_names(self, client: httpx.Client, slug: str) -> list[str]:
        try:
            resp = client.get(
                f"{self.base_url}/api/recipes/{slug}",
                headers=self._headers,
                timeout=30,
            )
            if resp.status_code != 200:
                return []
            data = resp.json()
            if not isinstance(data, dict):
                return []
            names: list[str] = []
            for tag in data.get("tags") or []:
                name = tag.get("name") if isinstance(tag, dict) else tag
                if name:
                    names.append(str(name))
            return names
        except Exception:  # noqa: BLE001
            return []

    def _add_import_metadata_with_client(
        self,
        client: httpx.Client,
        slug: str,
        book_name: str | None = None,
    ) -> None:
        if not slug:
            return
        desired = build_import_tags(book_name)
        try:
            existing = self._existing_tag_names(client, slug)
            tags = merge_tag_names(existing, desired)
            resp = client.patch(
                f"{self.base_url}/api/recipes/{slug}",
                headers=self._headers,
                json={"tags": tags},
                timeout=30,
            )
            resp.raise_for_status()
        except Exception:  # noqa: BLE001, S110
            pass

    def add_import_metadata(self, slug: str, book_name: str | None = None) -> None:
        """Tag an imported recipe and, when known, its original book name.

        This is best-effort: a tagging failure must not make a successful recipe
        import look like a failure.
        """
        if not slug:
            return
        try:
            with httpx.Client() as client:
                self._add_import_metadata_with_client(client, slug, book_name)
        except Exception:  # noqa: BLE001, S110
            pass

    def create_recipe_from_images(
        self,
        image_paths: list[str | Path],
        translate_language: str | None = None,
        book_name: str | None = None,
    ) -> str:
        params = {}
        if translate_language:
            params["translateLanguage"] = translate_language

        files = []
        for path in image_paths:
            p = Path(path)
            files.append(("images", (p.name, p.read_bytes(), "image/png")))

        with httpx.Client() as client:
            try:
                resp = client.post(
                    f"{self.base_url}/api/recipes/create/image",
                    headers=self._headers,
                    files=files,
                    params=params,
                    timeout=120,
                )
            except httpx.RequestError as e:
                raise RuntimeError(
                    f"Could not reach Mealie at {self.base_url}: {e}. "
                    "Check the Mealie URL, network connection, and try again."
                ) from e
            resp.raise_for_status()
            slug = self._extract_slug(resp.json())
            self._add_import_metadata_with_client(client, slug, book_name)
            return slug

    def create_recipe_from_images_async(
        self,
        image_paths: list[str | Path],
        translate_language: str | None = None,
        book_name: str | None = None,
    ) -> str:
        return self.create_recipe_from_images(
            image_paths, translate_language, book_name
        )
