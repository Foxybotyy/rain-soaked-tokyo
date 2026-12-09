import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import numpy as np

ROOT = Path(r"C:\Users\badfo\.gemini\antigravity\scratch\rain-soaked-tokyo")
OUT_DIR = ROOT / "public" / "assets" / "textures" / "props"
FONT_DIR = ROOT / "scripts" / "fonts"
OUT_DIR.mkdir(parents=True, exist_ok=True)

def get_font(size):
    p = FONT_DIR / "NotoSansJP-Bold.ttf"
    if p.exists():
        return ImageFont.truetype(str(p), size)
    return ImageFont.load_default()

def make_cone_reflective():
    """
    Authentic Japanese 3M-style diamond-grade micro-prism reflective cone collar texture:
    Subtle honeycomb hexagonal prismatic cell grid + tiny vertical Tokyo caution print + realistic scuffs & road dust!
    """
    w, h = 1024, 256
    img = Image.new("RGB", (w, h), (228, 232, 236))
    d = ImageDraw.Draw(img)

    # Fine silver-grey prismatic honeycomb diamond cell grid (signature of real retro-reflective tape!)
    cell = 18
    for y in range(-cell, h + cell, cell):
        for x in range(-cell, w + cell, cell):
            ox = (cell // 2) if ((y // cell) % 2 == 1) else 0
            cx, cy = x + ox, y
            d.polygon([
                (cx, cy - cell // 2), (cx + cell // 2, cy),
                (cx, cy + cell // 2), (cx - cell // 2, cy)
            ], outline=(196, 202, 210))

    # Subtle faded top/bottom tape edge adhesive darkening
    d.rectangle([0, 0, w, 6], fill=(168, 170, 174))
    d.rectangle([0, h - 6, w, h], fill=(164, 166, 170))

    # Authentic subtle black stamped municipal text repeated around band ("駐 輪 禁 止" / "足元注意")
    f = get_font(44)
    for tx in (110, 622):
        d.text((tx, 96), "足元注意", font=f, fill=(38, 40, 44))

    # Realistic road-grime scuffs, diagonal tire/boot scratches & rain weathering
    arr = np.array(img, dtype=np.float32)
    rng = np.random.default_rng(4409)
    grime = rng.normal(0.0, 9.0, (h, w, 1))
    # Subtle blotchy dirt patches
    small = rng.normal(0.0, 1.0, (16, 64, 1))
    blotch = np.array(Image.fromarray(np.clip((small[:, :, 0] * 0.5 + 0.5) * 255, 0, 255).astype(np.uint8)).resize((w, h), Image.BILINEAR), dtype=np.float32)[:, :, None] / 255.0
    arr = arr * (0.78 + 0.24 * blotch) + grime
    # Diagonal dark rubber scuff marks
    scuff_img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    sd = ImageDraw.Draw(scuff_img)
    for sx, sy, ex, ey, wd in [
        (310, 40, 395, 210, 4), (318, 52, 388, 198, 2),
        (780, 110, 860, 240, 5), (50, 140, 130, 225, 3)
    ]:
        sd.line([(sx, sy), (ex, ey)], fill=(78, 76, 72), width=wd)

    scuff_img.save(OUT_DIR / "cone_reflective.jpg", quality=92)
    print("  Generated cone_reflective.jpg")

def make_cone_bar_stripes():
    """Classic yellow & black diagonal striped Japanese PVC cone connecting bar (コーンバー)."""
    w, h = 1024, 128
    img = Image.new("RGB", (w, h), (222, 182, 24))
    d = ImageDraw.Draw(img)
    sw = 64
    for x in range(0, w + sw, sw * 2):
        d.rectangle([x, 0, x + sw, h], fill=(22, 23, 26))
    arr = np.array(img, dtype=np.float32)
    rng = np.random.default_rng(912)
    arr = np.clip(arr + rng.normal(0, 7.5, arr.shape), 0, 255).astype(np.uint8)
    Image.fromarray(arr).save(OUT_DIR / "cone_bar_stripes.jpg", quality=92)
    print("  Generated cone_bar_stripes.jpg")

def make_bike_reg_sticker():
    """Authentic Tokyo Metropolitan Police yellow bicycle registration sticker (東京都 防犯登録)."""
    w, h = 256, 256
    img = Image.new("RGB", (w, h), (236, 198, 28))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([8, 8, w - 8, h - 8], radius=14, outline=(28, 30, 32), width=6)
    d.rectangle([14, 16, w - 14, 72], fill=(28, 30, 34))
    d.text((34, 24), "自転車防犯登録", font=get_font(28), fill=(246, 244, 236))
    d.text((38, 92), "東京 · 杉並", font=get_font(34), fill=(26, 28, 30))
    d.text((32, 148), "K-482917", font=get_font(38), fill=(186, 32, 24))
    d.text((48, 204), "警視庁防犯協会", font=get_font(22), fill=(36, 38, 42))
    img.save(OUT_DIR / "bike_reg_sticker.jpg", quality=92)
    print("  Generated bike_reg_sticker.jpg")

if __name__ == "__main__":
    print("Generating realistic traffic cone & Japanese bicycle textures...")
    make_cone_reflective()
    make_cone_bar_stripes()
    make_bike_reg_sticker()
    print("Done!")
