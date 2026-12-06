"""Finish the generated students for the globe.

Input: tools/people/cut/<name>.png, the FLUX images with the background
removed by rembg (birefnet-general) on the VM. This script paints over
the brand logo the model put on some laptop lids (lid colour, then a
mustard sticker), crops to the figure, scales to 600 px tall and writes
public/people/<name>.webp.

Run: python3 tools/people/cutout.py
"""

from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

ROOT = Path(__file__).resolve().parent
OUT = ROOT.parent.parent / "public" / "people"
OUT.mkdir(parents=True, exist_ok=True)

# Logo centres on the 832x1216 originals, found by eye.
LOGOS = {
    "coat-braids": (541, 480),
    "coat-glasses-sitting": (424, 850),
    "locs-laptop-sitting": (381, 783),
    "coat-hijab-laptop": (531, 427),
}

def grade(im):
    """Relight a figure for the violet scene: shadows multiply toward the
    globe's violet, highlights take a faint lilac, like the sea's planes."""
    rgb = im.convert("RGB")
    lum = rgb.convert("L")
    shade = lum.point(lambda v: int(255 * ((1 - v / 255) ** 1.4) * 0.7))
    violet = Image.new("RGB", rgb.size, (96, 70, 200))
    dark = ImageChops.multiply(rgb, Image.new("RGB", rgb.size, (150, 128, 235)))
    out = Image.composite(dark, rgb, shade)
    lift = lum.point(lambda v: int(255 * max(0, v / 255 - 0.7) / 0.3 * 0.22))
    out = Image.composite(ImageChops.screen(out, violet), out, lift)
    out.putalpha(im.getchannel("A"))
    return out


for src in sorted((ROOT / "cut").glob("*.png")):
    im = Image.open(src).convert("RGBA")
    if src.stem in LOGOS:
        x, y = LOGOS[src.stem]
        lid = im.getpixel((x - 44, y))
        d = ImageDraw.Draw(im)
        d.ellipse((x - 30, y - 38, x + 30, y + 38), fill=lid)
        d.ellipse((x - 8, y - 8, x + 8, y + 8), fill=(255, 207, 74, 255))
    im = grade(im)
    im = im.crop(im.getbbox())
    im = im.resize((round(im.width * 600 / im.height), 600), Image.LANCZOS)
    im.save(OUT / f"{src.stem}.webp", quality=88)
    print(src.stem, im.size)
