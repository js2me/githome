"""Regenerate GitHome icons with Pillow and FFmpeg (with librsvg support)."""

import io
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
RESOURCES = ROOT / "resources"
ANDROID = ROOT / "android/app/src/main/res"
CHROME_ICONS = ROOT / "extensions/chrome/icons"
SVG = RESOURCES / "githome-mark.svg"
NS = "{http://www.w3.org/2000/svg}"
SIZES = (16, 24, 32, 48, 64, 128, 256, 512)
ANDROID_ICON_SIZES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
ANDROID_SPLASH_SIZES = {
    "mdpi": (480, 320),
    "hdpi": (800, 480),
    "xhdpi": (1280, 720),
    "xxhdpi": (1600, 960),
    "xxxhdpi": (1920, 1280),
}


def render(svg):
    with TemporaryDirectory() as directory:
        source = Path(directory) / "mark.svg"
        source.write_bytes(svg)
        png = subprocess.check_output([
            "ffmpeg", "-v", "error", "-width", "1024", "-height", "1024",
            "-i", str(source), "-frames:v", "1", "-f", "image2pipe",
            "-c:v", "png", "pipe:1",
        ])
    return Image.open(io.BytesIO(png)).convert("RGBA")


def square(image, size):
    return image.resize((size, size), Image.Resampling.LANCZOS)


def centered(canvas, image):
    offset = tuple((dimension - image.width) // 2 for dimension in canvas.size)
    canvas.paste(image, offset, image.getchannel("A"))


def generate_desktop(icon):
    for size in SIZES:
        square(icon, size).save(RESOURCES / f"icons/{size}x{size}.png")
    square(icon, 512).save(RESOURCES / "icon.png")
    icon.save(RESOURCES / "icon.ico", sizes=[(size, size) for size in SIZES if size <= 256])
    icon.save(RESOURCES / "icon.icns")


def generate_chrome(icon):
    CHROME_ICONS.mkdir(exist_ok=True)
    for size in (16, 32, 48, 128):
        square(icon, size).save(CHROME_ICONS / f"{size}.png")


def generate_android(icon, glyph, brand):
    round_mask = Image.new("L", glyph.size)
    ImageDraw.Draw(round_mask).ellipse((0, 0, glyph.width - 1, glyph.height - 1), fill=255)
    round_icon = Image.new("RGBA", glyph.size, brand)
    round_icon.putalpha(round_mask)
    round_icon.alpha_composite(glyph)

    for density, size in ANDROID_ICON_SIZES.items():
        destination = ANDROID / f"mipmap-{density}"
        adaptive_size = size * 108 // 48

        # The Android adaptive mask crops the outer 18 dp of the 108 dp canvas.
        foreground = Image.new("RGBA", (adaptive_size, adaptive_size))
        art = square(glyph, round(adaptive_size * 2 / 3))
        offset = (adaptive_size - art.width) // 2
        foreground.alpha_composite(art, (offset, offset))
        foreground.save(destination / "ic_launcher_foreground.png")
        square(icon, size).save(destination / "ic_launcher.png")
        square(round_icon, size).save(destination / "ic_launcher_round.png")

    for density, (width, height) in ANDROID_SPLASH_SIZES.items():
        art = square(glyph, round(height * 0.38))
        landscape = Image.new("RGB", (width, height), brand)
        portrait = Image.new("RGB", (height, width), brand)
        centered(landscape, art)
        centered(portrait, art)
        landscape.save(ANDROID / f"drawable-land-{density}/splash.png", optimize=True)
        portrait.save(ANDROID / f"drawable-port-{density}/splash.png", optimize=True)
        if density == "mdpi":
            landscape.save(ANDROID / "drawable/splash.png", optimize=True)

    (ANDROID / "values/ic_launcher_background.xml").write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
        f'    <color name="ic_launcher_background">{brand.upper()}</color>\n'
        '</resources>\n',
        encoding="utf-8",
    )


if __name__ == "__main__":
    source = SVG.read_bytes()
    icon = render(source)
    document = ET.fromstring(source)
    tile = document.find(f"{NS}rect")
    brand = tile.attrib["fill"]
    document.remove(tile)
    ET.register_namespace("", NS[1:-1])
    glyph = render(ET.tostring(document))
    generate_desktop(icon)
    generate_chrome(icon)
    generate_android(icon, glyph, brand)
