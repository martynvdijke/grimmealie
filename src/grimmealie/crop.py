from pathlib import Path
from typing import Literal

Region = Literal["full", "top", "bottom", "left", "right"]


def crop_to(src: Path, dst: Path, region: Region) -> None:
    """Crop *src* to *region* and write the result to *dst*."""
    from PIL import Image

    img = Image.open(src)
    w, h = img.size
    boxes = {
        "top": (0, 0, w, h // 2),
        "bottom": (0, h // 2, w, h),
        "left": (0, 0, w // 2, h),
        "right": (w // 2, 0, w, h),
    }
    img.crop(boxes[region]).save(dst)
