import numpy as np
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(r"C:\Users\badfo\.gemini\antigravity\scratch\rain-soaked-tokyo")
OUT_DIR = ROOT / "public" / "assets" / "textures" / "props"
FONT_DIR = ROOT / "scripts" / "fonts"
OUT_DIR.mkdir(parents=True, exist_ok=True)

np.random.seed(505)

def get_font(kind, size):
    candidates = {
        "sans":  [FONT_DIR / "NotoSansJP-Bold.ttf", Path(r"C:\Windows\Fonts\YuGothB.ttc")],
        "serif": [FONT_DIR / "ShipporiMincho-Bold.ttf", Path(r"C:\Windows\Fonts\YuGothB.ttc")],
    }[kind]
    for p in candidates:
        if p.exists():
            try:
                return ImageFont.truetype(str(p), size)
            except Exception:
                continue
    return ImageFont.load_default()

def weather_metal(img, grime=0.22, rust_edges=True):
    arr = np.array(img.convert("RGB"), dtype=np.float32)
    h, w, _ = arr.shape
    arr += np.random.normal(0, 5.5, (h, w, 1))
    yy = np.linspace(0, 1, h).reshape(h, 1, 1)
    # Rain runoff streaks & lower dirt grime
    col_n = np.convolve(np.random.rand(w), np.ones(5)/5.0, mode="same").reshape(1, w, 1)
    arr -= np.exp(-yy * 4.2) * col_n * grime * 140.0
    arr -= (yy ** 2.6) * grime * 115.0
    if rust_edges:
        xx = np.linspace(-1, 1, w).reshape(1, w, 1)
        edge = np.clip((np.abs(xx) - 0.84) * 6.5, 0, 1)
        arr[:, :, 0] = arr[:, :, 0] * (1 - edge[:, :, 0] * 0.45) + 92 * edge[:, :, 0] * 0.45
        arr[:, :, 1] = arr[:, :, 1] * (1 - edge[:, :, 0] * 0.55) + 46 * edge[:, :, 0] * 0.55
        arr[:, :, 2] = arr[:, :, 2] * (1 - edge[:, :, 0] * 0.65) + 28 * edge[:, :, 0] * 0.65
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))

def draw_vertical(d, text, cx, y0, font, fill, spacing=1.08):
    y = y0
    for ch in text:
        bb = d.textbbox((0,0), ch, font=font)
        d.text((cx - (bb[2]-bb[0])/2 - bb[0], y), ch, font=font, fill=fill)
        y += int(font.size * spacing)

# 1. Authentic Narrow Curved Enamel Tokyo Pole Sign Plate (18cm W x 1.15m H -> 256x1024)
def make_pole_plate():
    w, h = 256, 1024
    img = Image.new("RGB", (w, h), (234, 232, 224))
    d = ImageDraw.Draw(img)
    # Outer metallic enamel border
    d.rectangle([6, 6, w-6, h-6], outline=(38, 42, 48), width=8)
    # Top blue Tokyo street address block
    d.rectangle([12, 12, w-12, 245], fill=(24, 72, 146))
    d.text((48, 28), "杉並区", font=get_font("sans", 48), fill=(244, 246, 242))
    d.text((34, 96), "高円寺南", font=get_font("sans", 46), fill=(244, 246, 242))
    d.text((54, 166), "3 - 24", font=get_font("sans", 50), fill=(246, 236, 168))
    # Main vertical local clinic / shop advertisement (classic Tokyo utility pole wrap plate!)
    d.rectangle([18, 268, w-18, 820], fill=(242, 240, 234), outline=(28, 72, 138), width=6)
    draw_vertical(d, "高円寺歯科", w//2, 294, get_font("sans", 76), fill=(20, 48, 102), spacing=1.10)
    d.text((52, 748), "この先左50m", font=get_font("sans", 26), fill=(178, 36, 28))
    # Bottom arrow & municipal notice
    d.rectangle([12, 836, w-12, h-12], fill=(214, 166, 24))
    d.text((42, 868), "駐車禁止", font=get_font("sans", 42), fill=(22, 20, 18))
    d.text((32, 938), "防犯カメラ作動中", font=get_font("sans", 24), fill=(168, 24, 18))
    # Tiny bolt holes at top & bottom corners
    for bx in (24, w-24):
        for by in (24, h-24):
            d.ellipse([bx-6, by-6, bx+6, by+6], fill=(54, 48, 42))
    weather_metal(img, grime=0.25, rust_edges=True).save(OUT_DIR / "pole_sign_ad.jpg", quality=92)
    print("  Generated pole_sign_ad.jpg")

# 2. Small TEPCO Utility Pole Identification & High-Voltage Tag (高圧注意 / 電柱番号)
def make_tepco_tag():
    w, h = 256, 512
    img = Image.new("RGB", (w, h), (226, 184, 34))
    d = ImageDraw.Draw(img)
    d.rectangle([8, 8, w-8, h-8], outline=(24, 22, 20), width=8)
    d.rectangle([16, 16, w-16, 170], fill=(22, 22, 24))
    d.text((34, 48), "高圧注意", font=get_font("sans", 46), fill=(242, 202, 42))
    d.text((48, 114), "東京電力", font=get_font("sans", 36), fill=(240, 240, 236))
    d.rectangle([20, 195, w-20, 485], fill=(238, 238, 232), outline=(28, 28, 30), width=4)
    draw_vertical(d, "高円寺支", w//2, 215, get_font("sans", 44), fill=(24, 24, 28), spacing=1.02)
    d.text((48, 422), "24 - 3", font=get_font("sans", 44), fill=(182, 28, 24))
    weather_metal(img, grime=0.28, rust_edges=True).save(OUT_DIR / "pole_tepco_tag.jpg", quality=90)
    print("  Generated pole_tepco_tag.jpg")

# 3. Authentic Japanese Vending Machine Recycling Box Front Label ("あきかん・ペットボトル専用")
def make_vending_bin_label():
    w, h = 512, 768
    img = Image.new("RGB", (w, h), (236, 240, 244))
    d = ImageDraw.Draw(img)
    # Top blue header bar
    d.rectangle([0, 0, w, 175], fill=(20, 92, 176))
    d.text((54, 24), "リサイクルボックス", font=get_font("sans", 44), fill=(248, 250, 252))
    d.text((28, 96), "あきかん・ペットボトル専用", font=get_font("sans", 34), fill=(246, 232, 134))
    # Clear Can & PET Bottle pictograms in middle
    # Left icon: Aluminum can
    d.rounded_rectangle([54, 220, 226, 470], radius=18, fill=(224, 234, 244), outline=(24, 96, 176), width=6)
    d.rounded_rectangle([104, 275, 176, 405], radius=12, fill=(32, 108, 192))
    d.rectangle([108, 308, 172, 344], fill=(242, 246, 250))
    d.text((88, 422), "あきかん", font=get_font("sans", 26), fill=(22, 68, 136))
    # Right icon: PET Bottle
    d.rounded_rectangle([286, 220, 458, 470], radius=18, fill=(226, 242, 232), outline=(28, 136, 84), width=6)
    d.rounded_rectangle([344, 290, 400, 405], radius=12, fill=(34, 146, 88))
    d.rectangle([358, 260, 386, 294], fill=(34, 146, 88))
    d.rectangle([354, 250, 390, 264], fill=(240, 244, 246))
    d.text((296, 422), "ペットボトル", font=get_font("sans", 24), fill=(20, 106, 62))
    # Bottom red warning box ("Do not put burnable trash inside")
    d.rectangle([34, 515, w-34, 718], fill=(186, 36, 30))
    d.text((64, 545), "ゴミ箱ではありません", font=get_font("sans", 38), fill=(252, 248, 242))
    d.text((54, 616), "燃えるゴミ・たばこの吸殻は", font=get_font("sans", 30), fill=(250, 232, 184))
    d.text((92, 660), "入れないでください", font=get_font("sans", 32), fill=(250, 232, 184))
    weather_metal(img, grime=0.22, rust_edges=False).save(OUT_DIR / "bin_recycle_front.jpg", quality=90)
    print("  Generated bin_recycle_front.jpg")

# 4. Authentic Japanese Street Commercial Outdoor Bin Sorting Label
def make_street_bin_label():
    w, h = 512, 512
    img = Image.new("RGB", (w, h), (222, 224, 220))
    d = ImageDraw.Draw(img)
    d.rectangle([16, 16, w-16, h-16], outline=(58, 62, 66), width=10)
    d.rectangle([28, 28, w-28, 178], fill=(176, 52, 34))
    d.text((88, 64), "もえるゴミ", font=get_font("sans", 66), fill=(248, 246, 240))
    d.text((74, 226), "事業系一般廃棄物", font=get_font("sans", 44), fill=(36, 38, 42))
    d.line([(48, 305), (w-48, 305)], fill=(120, 124, 128), width=4)
    d.text((92, 340), "フタを閉めてください", font=get_font("sans", 34), fill=(52, 56, 60))
    d.text((132, 405), "BURNABLE ONLY", font=get_font("sans", 28), fill=(88, 92, 96))
    weather_metal(img, grime=0.26, rust_edges=False).save(OUT_DIR / "bin_street_label.jpg", quality=90)
    print("  Generated bin_street_label.jpg")

if __name__ == "__main__":
    print("Generating authentic Tokyo pole plates & trash bin decals...")
    make_pole_plate()
    make_tepco_tag()
    make_vending_bin_label()
    make_street_bin_label()
    print("Done!")
