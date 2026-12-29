"""Export the Rep app icon into browser, iOS, and PWA manifest sizes.

Source: scripts/icon-master.png (rendered from scripts/icon-master.svg).
The mark already fits within Android's circular maskable safe zone, so the
maskable icon uses the full canvas with no extra padding.

Usage: python3 scripts/icons.py  (requires Pillow)
"""

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
SOURCE = Path(__file__).resolve().parent / "icon-master.png"


def export_icon(source: Image.Image, size: int) -> Image.Image:
    return source.resize((size, size), Image.Resampling.LANCZOS)


if __name__ == "__main__":
    PUBLIC.mkdir(exist_ok=True)
    with Image.open(SOURCE) as original:
        source = original.convert("RGB")
    if source.width != source.height:
        raise ValueError("Source icon must be square")
    for filename, size in [
        ("favicon.png", 32),
        ("apple-touch-icon.png", 180),
        ("icon-192.png", 192),
        ("icon-512.png", 512),
        ("icon-maskable-512.png", 512),
    ]:
        export_icon(source, size).save(PUBLIC / filename, optimize=True)
    print("Icons generated in", PUBLIC)
