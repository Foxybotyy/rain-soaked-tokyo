import random
import numpy as np
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(r"C:\Users\badfo\.gemini\antigravity\scratch\rain-soaked-tokyo")
OUT_DIR = ROOT / "public" / "assets" / "textures" / "buildings"
FONT_DIR = ROOT / "scripts" / "fonts"
OUT_DIR.mkdir(parents=True, exist_ok=True)

np.random.seed(777)
random.seed(777)

def get_font(kind, size):
    candidates = {
        "brush": [FONT_DIR / "YujiSyuku-Regular.ttf", Path(r"C:\Windows\Fonts\YuGothB.ttc")],
        "serif": [FONT_DIR / "ShipporiMincho-Bold.ttf", Path(r"C:\Windows\Fonts\YuGothB.ttc")],
        "sans":  [FONT_DIR / "NotoSansJP-Bold.ttf", Path(r"C:\Windows\Fonts\YuGothB.ttc")],
    }[kind]
    for p in candidates:
        if p.exists():
            try:
                return ImageFont.truetype(str(p), size)
            except Exception:
                continue
    return ImageFont.load_default()

def weather(img, grime=0.18):
    arr = np.array(img.convert("RGB"), dtype=np.float32)
    h, w, _ = arr.shape
    arr += np.random.normal(0, 6.0, (h, w, 1))
    yy = np.linspace(0, 1, h).reshape(h, 1, 1)
    arr -= (np.exp(-yy * 4.0) * grime * 90 + (yy ** 2.4) * grime * 70)
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))

# 1. Authentic Tokyo Blue/White Metal Municipal Block Address Plates ("高円寺南 3-24-8")
def make_address_plates():
    for num, fname in (("3-24-8", "addr_plate_1.jpg"), ("3-24-10", "addr_plate_2.jpg"), ("3-25-2", "addr_plate_3.jpg")):
        w, h = 256, 384
        img = Image.new("RGB", (w, h), (22, 92, 62)) # Classic Tokyo municipal green/teal address plate!
        d = ImageDraw.Draw(img)
        d.rectangle([10, 10, w-10, h-10], outline=(232, 236, 232), width=6)
        f1 = get_font("sans", 42)
        f2 = get_font("sans", 52)
        d.text((28, 36), "杉並区", font=f1, fill=(240, 242, 238))
        d.text((24, 108), "高円寺南", font=f1, fill=(240, 242, 238))
        d.line([(24, 184), (w-24, 184)], fill=(230, 236, 232), width=4)
        bb = d.textbbox((0,0), num, font=f2)
        d.text(((w - (bb[2]-bb[0]))/2, 224), num, font=f2, fill=(244, 246, 242))
        weather(img, 0.22).save(OUT_DIR / fname, quality=90)
        print(f"  Generated {fname}")

# 2. Wooden Hanging Door Plaques ("営業中" Open, "準備中" Closed/Preparing, "入口" Entrance)
def make_door_plaques():
    specs = [
        ("営業中", "plaque_open.jpg", (184, 146, 98), (24, 18, 14)),
        ("準備中", "plaque_closed.jpg", (134, 108, 76), (34, 24, 18)),
        ("入口",   "plaque_entrance.jpg", (68, 46, 30), (236, 224, 198)),
    ]
    for txt, fname, bg, fg in specs:
        w, h = 256, 512
        img = Image.new("RGB", (w, h), bg)
        d = ImageDraw.Draw(img)
        d.rectangle([14, 14, w-14, h-14], outline=fg, width=6)
        f = get_font("brush", 104 if len(txt) == 3 else 132)
        y = 58 if len(txt) == 3 else 108
        for ch in txt:
            bb = d.textbbox((0,0), ch, font=f)
            d.text((w//2 - (bb[2]-bb[0])/2 - bb[0], y), ch, font=f, fill=fg)
            y += int(f.size * 1.15)
        weather(img, 0.24).save(OUT_DIR / fname, quality=90)
        print(f"  Generated {fname}")

# 3. Weathered Japanese Neighborhood Poster / Notice Board ("町内会お知らせ" / Ramen Special)
def make_posters():
    # Local neighborhood bulletin poster
    w, h = 512, 768
    img = Image.new("RGB", (w, h), (228, 220, 202))
    d = ImageDraw.Draw(img)
    d.rectangle([18, 18, w-18, 148], fill=(32, 68, 118))
    d.text((54, 48), "高円寺商店街", font=get_font("sans", 64), fill=(244, 244, 238))
    d.text((48, 188), "防犯パトロール実施中", font=get_font("sans", 42), fill=(176, 36, 28))
    d.line([(36, 260), (w-36, 260)], fill=(120, 116, 108), width=3)
    lines = ["・夜間の路上喫煙禁止", "・ゴミ出しは朝8時まで", "・自転車は駐輪場へ", "高円寺南三丁目町会"]
    y = 300
    f = get_font("serif", 38)
    for ln in lines:
        d.text((48, y), ln, font=f, fill=(38, 34, 30))
        y += 88
    weather(img, 0.30).save(OUT_DIR / "poster_notice.jpg", quality=90)

    # Retro Japanese Beer / Izakaya Wall Poster
    img2 = Image.new("RGB", (w, h), (178, 42, 30))
    d2 = ImageDraw.Draw(img2)
    d2.rectangle([22, 22, w-22, h-22], outline=(238, 206, 128), width=10)
    d2.ellipse([106, 190, 406, 490], fill=(238, 192, 78))
    d2.text((88, 56), "生ビール", font=get_font("brush", 96), fill=(250, 244, 228))
    d2.text((150, 285), "極上", font=get_font("brush", 108), fill=(154, 28, 20))
    d2.text((76, 560), "今夜の一杯に。", font=get_font("serif", 52), fill=(248, 238, 214))
    weather(img2, 0.28).save(OUT_DIR / "poster_beer.jpg", quality=90)
    print("  Generated poster_notice.jpg & poster_beer.jpg")

if __name__ == "__main__":
    print("Generating Japanese architectural plaques, address plates & posters...")
    make_address_plates()
    make_door_plaques()
    make_posters()
    print("Done!")
