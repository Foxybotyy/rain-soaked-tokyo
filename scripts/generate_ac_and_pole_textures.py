import os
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

def weather_surface(img, grime=0.22):
    arr = np.array(img, dtype=np.float32)
    h, w, _ = arr.shape
    rng = np.random.default_rng(7711)
    # Fine surface patina + top-to-bottom rain darkening streaks
    noise = rng.normal(0.0, 7.0 * grime, (h, w, 1))
    cols = rng.normal(0.0, 1.0, (1, w, 1))
    cols = np.convolve(cols.ravel(), np.ones(7)/7.0, mode='same').reshape(1, w, 1)
    y_grad = np.linspace(1.0, 0.72, h).reshape(h, 1, 1)
    streaks = np.clip(cols, 0, 2.0) * (1.0 - y_grad) * (36.0 * grime)
    arr = np.clip(arr + noise - streaks, 0, 255).astype(np.uint8)
    return Image.fromarray(arr)

def make_ac_brand_panel():
    w, h = 512, 512
    # Slightly sun-yellowed Japanese outdoor condenser ivory-beige enamel
    img = Image.new("RGB", (w, h), (212, 207, 194))
    d = ImageDraw.Draw(img)

    # Crisp dark-blue Japanese industrial AC manufacturer badge (DAIKOKU / DAIKIN inspired)
    d.polygon([(36, 48), (108, 48), (82, 118), (36, 118)], fill=(22, 92, 168))
    d.polygon([(112, 48), (144, 48), (118, 118), (86, 118)], fill=(54, 152, 214))
    d.text((160, 56), "DAIKOKU", font=get_font(48), fill=(26, 74, 134))
    d.text((162, 114), "INVERTER · R32 冷媒", font=get_font(22), fill=(72, 76, 82))

    # Horizontal pressed sheet-metal accent seam
    d.line([(28, 160), (w - 28, 160)], fill=(154, 150, 140), width=4)

    # Authentic metallic silver model specification sticker plate
    d.rounded_rectangle([38, 198, w - 38, 368], radius=8, fill=(228, 230, 232), outline=(120, 124, 128), width=3)
    d.rectangle([42, 202, w - 42, 244], fill=(46, 52, 60))
    d.text((58, 208), "ルームエアコン 室外機  RZ-402J", font=get_font(22), fill=(242, 244, 246))
    d.text((58, 258), "定格電圧  単相 100V / 200V   50/60Hz", font=get_font(18), fill=(36, 40, 44))
    d.text((58, 286), "冷房能力  4.0 kW    暖房能力  5.0 kW", font=get_font(18), fill=(36, 40, 44))
    d.text((58, 314), "冷媒種類  R32 (0.85kg)   IPX4 防雨形", font=get_font(18), fill=(36, 40, 44))
    # Tiny crisp barcode bars
    for bx in range(320, 456, 6):
        bw = 2 if (bx % 12 == 0) else 4
        d.rectangle([bx, 336, bx + bw, 358], fill=(24, 26, 28))

    # Yellow/red outdoor fan caution sticker near bottom!
    d.rounded_rectangle([38, 392, w - 38, 474], radius=8, fill=(238, 206, 44), outline=(56, 52, 46), width=3)
    d.rectangle([42, 396, 152, 470], fill=(198, 42, 30))
    d.text((56, 414), "注 意", font=get_font(30), fill=(252, 250, 246))
    d.text((168, 404), "回転中のファンに指や棒を", font=get_font(20), fill=(28, 26, 24))
    d.text((168, 434), "絶対に入れないでください", font=get_font(20), fill=(28, 26, 24))

    weather_surface(img, grime=0.28).save(OUT_DIR / "ac_brand_panel.jpg", quality=92)
    print("  Generated ac_brand_panel.jpg")

def make_pole_hazard_band():
    w, h = 512, 256
    # Authentic Tokyo backstreet narrow-road reflective yellow/black diagonal hazard sleeve
    img = Image.new("RGB", (w, h), (218, 178, 26))
    d = ImageDraw.Draw(img)
    stripe_w = 46
    for x in range(-h, w + h, stripe_w * 2):
        d.polygon([(x, 0), (x + stripe_w, 0), (x + stripe_w - h, h), (x - h, h)], fill=(24, 25, 28))
    # Top & bottom weathered white reflective border strips
    d.rectangle([0, 0, w, 18], fill=(224, 224, 218))
    d.rectangle([0, h - 18, w, h], fill=(224, 224, 218))
    # Center white warning text plaque box ("電柱注意 / 接触注意")
    d.rounded_rectangle([118, 72, 394, 184], radius=10, fill=(242, 240, 232), outline=(28, 28, 30), width=5)
    d.text((152, 86), "電柱注意", font=get_font(52), fill=(196, 36, 26))
    d.text((156, 146), "通行・接触注意", font=get_font(26), fill=(30, 32, 36))

    weather_surface(img, grime=0.35).save(OUT_DIR / "pole_hazard_band.jpg", quality=92)
    print("  Generated pole_hazard_band.jpg")

if __name__ == "__main__":
    print("Generating ultra-realistic A/C condenser & utility pole hazard textures...")
    make_ac_brand_panel()
    make_pole_hazard_band()
    print("Done!")
