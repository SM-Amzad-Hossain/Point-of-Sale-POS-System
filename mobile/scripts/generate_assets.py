#!/usr/bin/env python3
"""Generate Android launcher icons and splash icons for সেবা বাজার.

Reads the brand logo from mobile/resources/logo-footer.png and writes every
density variant into mobile/android/app/src/main/res/. Requires Pillow
(``pip install pillow``).

Usage (from the mobile/ folder):  python3 scripts/generate_assets.py
"""
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "android" / "app" / "src" / "main" / "res"
SRC = ROOT / "resources" / "logo-footer.png"

WHITE = (255, 255, 255, 255)

# density -> scale factor relative to mdpi
DENSITIES = {
    "mdpi": 1.0,
    "hdpi": 1.5,
    "xhdpi": 2.0,
    "xxhdpi": 3.0,
    "xxxhdpi": 4.0,
}

# The logo's farthest opaque pixel sits at ~0.58 x the image's longest side from
# its centre. Adaptive icons only show a 66dp circle inside the 108dp canvas
# (radius 33dp), so the logo side must stay under 33 / 0.58 ≈ 56.9dp → 50% of
# the canvas is a safe, centred fit with breathing room.
ADAPTIVE_LOGO_FRACTION = 0.50
# Legacy square icons are not masked: leave a small margin.
SQUARE_LOGO_FRACTION = 0.84
# Legacy round icons are masked to a full circle: radius ≤ 0.5 of the icon.
ROUND_LOGO_FRACTION = 0.68


def load_logo() -> Image.Image:
    """Load the brand logo and trim transparent margins."""
    logo = Image.open(SRC).convert("RGBA")
    bbox = logo.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
    return logo.crop(bbox)


def fit(logo: Image.Image, max_w: float, max_h: float) -> Image.Image:
    """Scale the logo to fit inside max_w x max_h preserving aspect ratio."""
    ratio = min(max_w / logo.width, max_h / logo.height)
    size = (max(1, round(logo.width * ratio)), max(1, round(logo.height * ratio)))
    return logo.resize(size, Image.LANCZOS)


def compose(canvas: Image.Image, logo: Image.Image) -> Image.Image:
    x = (canvas.width - logo.width) // 2
    y = (canvas.height - logo.height) // 2
    canvas.alpha_composite(logo, (x, y))
    return canvas


def save(img: Image.Image, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, optimize=True)
    print(f"  wrote {path.relative_to(ROOT)} ({img.width}x{img.height})")


def generate_icons(logo: Image.Image) -> None:
    print("Launcher icons…")
    # Adaptive icon foreground (Android 8+): 108dp canvas per density, with the
    # artwork inside the guaranteed-visible 66dp circle.
    for density, scale in DENSITIES.items():
        canvas_px = round(108 * scale)
        side = canvas_px * ADAPTIVE_LOGO_FRACTION
        fg = Image.new("RGBA", (canvas_px, canvas_px), (0, 0, 0, 0))
        compose(fg, fit(logo, side, side))
        save(fg, RES / f"mipmap-{density}" / "ic_launcher_foreground.png")
        # Android 12+ splash icon uses the same geometry (system masks the
        # inner 2/3 of the canvas to a circle).
        save(fg.copy(), RES / f"drawable-{density}" / "splash_icon.png")

    # Legacy (pre-Android 8) square + round icons.
    for density, scale in DENSITIES.items():
        px = round(48 * scale)
        square = Image.new("RGBA", (px, px), WHITE)
        side = px * SQUARE_LOGO_FRACTION
        compose(square, fit(logo, side, side))
        save(square, RES / f"mipmap-{density}" / "ic_launcher.png")

        mask = Image.new("L", (px, px), 0)
        ImageDraw.Draw(mask).ellipse((0, 0, px - 1, px - 1), fill=255)
        disc = Image.new("RGBA", (px, px), WHITE)
        round_icon = Image.new("RGBA", (px, px), (0, 0, 0, 0))
        round_icon = Image.composite(disc, round_icon, mask)
        side = px * ROUND_LOGO_FRACTION
        compose(round_icon, fit(logo, side, side))
        save(round_icon, RES / f"mipmap-{density}" / "ic_launcher_round.png")


def generate_web_logo(logo: Image.Image) -> None:
    print("Web fallback logo…")
    web_logo = fit(logo, 264, 264)
    path = ROOT / "www" / "logo.png"
    path.parent.mkdir(parents=True, exist_ok=True)
    web_logo.save(path, optimize=True)
    print(f"  wrote {path.relative_to(ROOT)} ({web_logo.width}x{web_logo.height})")


def main() -> None:
    logo = load_logo()
    print(f"Source logo: {logo.width}x{logo.height}")
    generate_icons(logo)
    generate_web_logo(logo)


if __name__ == "__main__":
    main()
