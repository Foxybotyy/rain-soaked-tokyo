import math
import random
import numpy as np
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(r"C:\Users\badfo\.gemini\antigravity\scratch\rain-soaked-tokyo")
OUT_DIR = ROOT / "public" / "assets" / "textures" / "vending"
PBR_CONC = ROOT / "public" / "assets" / "textures" / "pbr" / "brushed_concrete_03"
FONT_DIR = ROOT / "scripts" / "fonts"
OUT_DIR.mkdir(parents=True, exist_ok=True)

np.random.seed(303)
random.seed(303)

def get_font(kind, size):
    candidates = {
        "sans":  [FONT_DIR / "NotoSansJP-Bold.ttf", Path(r"C:\Windows\Fonts\YuGothB.ttc")],
        "serif": [FONT_DIR / "ShipporiMincho-Bold.ttf", Path(r"C:\Windows\Fonts\YuGothB.ttc")],
        "brush": [FONT_DIR / "YujiSyuku-Regular.ttf", Path(r"C:\Windows\Fonts\YuGothB.ttc")],
    }[kind]
    for p in candidates:
        if p.exists():
            try:
                return ImageFont.truetype(str(p), size)
            except Exception:
                continue
    return ImageFont.load_default()

def weather_surface(img, grime=0.14):
    arr = np.array(img.convert("RGB"), dtype=np.float32)
    h, w, _ = arr.shape
    arr += np.random.normal(0, 3.8, (h, w, 1))
    yy = np.linspace(0, 1, h).reshape(h, 1, 1)
    arr -= (yy ** 3.0) * grime * 95.0
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))

# 1. Pack brushed_concrete_03 into packed_rah.jpg (Roughness + AO + Height) for fast WebGPU sidewalk shader!
def pack_sidewalk_rah():
    r_img = Image.open(PBR_CONC / "roughness.jpg").convert("L")
    w, h = r_img.size
    r = np.array(r_img)
    g = np.array(Image.open(PBR_CONC / "ao.jpg").convert("L").resize((w, h), Image.BILINEAR)) if (PBR_CONC / "ao.jpg").exists() else np.full((h, w), 255, dtype=np.uint8)
    b = np.array(Image.open(PBR_CONC / "height.jpg").convert("L").resize((w, h), Image.BILINEAR)) if (PBR_CONC / "height.jpg").exists() else np.full((h, w), 128, dtype=np.uint8)
    out = PBR_CONC / "packed_rah.jpg"
    Image.fromarray(np.stack([r, g, b], axis=-1), mode="RGB").save(out, quality=91)
    print(f"  Packed brushed_concrete_03/packed_rah.jpg ({w}x{h}, {out.stat().st_size//1024} KB)")

# 2. High-Res Japanese Beverage Label Atlas (8 vertical bands across 1024x512!)
# Used directly on the 30 individually UV-mapped 3D cans & contoured PET bottles inside the vending machines!
def make_drink_label_atlas():
    w, h = 1024, 512
    img = Image.new("RGB", (w, h), (240, 240, 240))
    d = ImageDraw.Draw(img)

    # 8 iconic authentic Japanese vending machine beverages:
    drinks = [
        # (bg, accent, title, sub, textCol)
        ((32, 118, 52),  (22, 78, 34),   "緑茶",     "静岡茶葉", (245, 242, 210)), # Green Tea (Oi Ocha style)
        ((236, 244, 252),(24, 112, 206), "天然水",   "南アルプス",(20, 88, 176)),  # Natural Mineral Water
        ((22, 92, 186),  (242, 246, 252),"イオン水", "SPORTS",   (250, 252, 255)), # Pocari/Aquarius Sports Drink
        ((198, 28, 28),  (26, 22, 22),   "コーラ",   "SPARKLING",(252, 248, 242)), # Cola
        ((240, 198, 34), (224, 128, 18), "レモンC",  "VC1000",   (42, 32, 16)),    # CC Lemon / Vitamin Drink
        ((96, 52, 24),   (48, 24, 12),   "烏龍茶",   "特級茶葉", (246, 228, 186)), # Oolong / Barley Tea
        ((32, 30, 34),   (186, 146, 72), "珈琲",     "BLACK",    (244, 232, 204)), # Canned Black Coffee (Boss/Georgia)
        ((226, 204, 164),(156, 76, 36),  "微糖",     "CAFE AU LAIT",(52, 28, 16)), # Milk Coffee / Corn Soup
    ]

    band_w = w // 8
    f_big = get_font("brush", 40)
    f_sub = get_font("sans", 16)

    for idx, (bg, acc, title, sub, tcol) in enumerate(drinks):
        x0 = idx * band_w
        x1 = x0 + band_w
        d.rectangle([x0, 0, x1, h], fill=bg)
        # Decorative upper & lower Japanese label stripes
        d.rectangle([x0, 0, x1, 68], fill=acc)
        d.rectangle([x0, h-74, x1, h], fill=acc)
        d.rectangle([x0, 72, x1, 82], fill=(242, 236, 214))
        d.rectangle([x0, h-84, x1, h-74], fill=(242, 236, 214))
        # Subtle white front badge circle/ribbon
        d.rounded_rectangle([x0+14, 118, x1-14, 380], radius=12, outline=tcol, width=3)
        # Vertical kanji title
        y = 148
        for ch in title:
            bb = d.textbbox((0,0), ch, font=f_big)
            d.text((x0 + band_w//2 - (bb[2]-bb[0])/2 - bb[0], y), ch, font=f_big, fill=tcol)
            y += 50
        sb = d.textbbox((0,0), sub, font=f_sub)
        d.text((x0 + band_w//2 - (sb[2]-sb[0])/2, 396), sub, font=f_sub, fill=tcol)
        # Tiny nutritional/barcode lines on back half
        d.rectangle([x0+18, h-56, x1-18, h-20], fill=(240, 240, 236))

    img.save(OUT_DIR / "drink_labels.jpg", quality=92)
    print("  Generated drink_labels.jpg (8 authentic Japanese drinks)")

# 3. Ultra-Detailed Vending Showcase Backdrop (with crisp shelf shadow gradients, ¥130-¥160 price tags, HOT/COLD & 1 SOLD-OUT pill!)
def make_showcase_back(fname, bg_tint=(232, 240, 248)):
    w, h = 1024, 1024
    img = Image.new("RGB", (w, h), bg_tint)
    d = ImageDraw.Draw(img)

    rows = [(28, 326), (356, 654), (684, 982)]
    prices = ["¥160", "¥140", "¥150", "¥160", "¥140", "¥130", "¥150", "¥130", "¥140", "¥130"]
    f_pr = get_font("sans", 24)
    f_sm = get_font("sans", 16)

    for r_i, (y0, y1) in enumerate(rows):
        # Overhead fluorescent tube bright strip + subtle vertical falloff across back panel!
        for yy in range(y0, y1 - 62):
            t = (yy - y0) / max(1, (y1 - 62 - y0))
            boost = int((1.0 - t * 0.32) * 28)
            col = tuple(min(255, max(0, c + boost - 14)) for c in bg_tint)
            d.line([(16, yy), (w-16, yy)], fill=col)
        # Fluorescent tube glow strip right at top of bay
        d.rectangle([20, y0, w-20, y0+18], fill=(255, 255, 255))
        # Crisp metallic shelf price rail along bottom of each tier
        d.rectangle([16, y1-62, w-16, y1], fill=(238, 240, 242))
        d.line([(16, y1-62), (w-16, y1-62)], fill=(140, 146, 154), width=3)

        for c in range(10):
            x0 = 22 + c * 98
            is_hot = (r_i == 2 and c >= 5)
            is_sold = (r_i == 1 and c == 6)
            pill_col = (206, 40, 28) if is_hot else (22, 102, 202)
            lbl = "あったか〜い" if is_hot else "つめた〜い"
            # Hot/Cold colored header bar
            d.rounded_rectangle([x0+2, y1-56, x0+90, y1-32], radius=4, fill=pill_col)
            d.text((x0+7, y1-54), lbl[:5], font=f_sm, fill=(255, 255, 255))
            # Price number or glowing red "売り切れ" (Sold Out) indicator!
            if is_sold:
                d.rectangle([x0+4, y1-28, x0+88, y1-6], fill=(42, 18, 16))
                d.text((x0+14, y1-27), "売切", font=f_sm, fill=(255, 86, 48))
            else:
                d.text((x0+16, y1-29), prices[(c + r_i * 3) % len(prices)], font=f_pr, fill=(24, 28, 34))

    img.save(OUT_DIR / fname, quality=92)
    print(f"  Generated {fname}")

# 4. Crisp Vending Machine Mid-Deck Control Console Graphic (Suica/IC pad, 1000円 bill guide, coins, LED "140")
def make_console_panel():
    w, h = 1024, 512
    img = Image.new("RGB", (w, h), (34, 37, 42))
    d = ImageDraw.Draw(img)
    d.rectangle([10, 10, w-10, h-10], outline=(76, 82, 90), width=6)

    # Left half: Electronic money IC card reader graphic (Suica / PASMO / nanaco style wave pad)
    d.rounded_rectangle([38, 42, 430, 468], radius=22, fill=(24, 48, 88), outline=(92, 168, 246), width=6)
    d.text((92, 68), "電子マネー対応", font=get_font("sans", 38), fill=(238, 246, 255))
    d.ellipse([134, 140, 334, 340], outline=(118, 198, 255), width=8)
    d.ellipse([166, 172, 302, 308], outline=(168, 224, 255), width=5)
    d.text((190, 212), "IC", font=get_font("sans", 66), fill=(246, 252, 255))
    d.text((82, 375), "カードをタッチしてください", font=get_font("sans", 24), fill=(198, 224, 248))

    # Right half: Digital LED readout, 1000円 bill slot instructions & coin instructions
    # 7-segment dark glass display box
    d.rounded_rectangle([476, 44, 728, 152], radius=10, fill=(14, 16, 18), outline=(88, 92, 98), width=4)
    d.text((518, 62), "¥140", font=get_font("sans", 64), fill=(255, 68, 36))
    # 1000 Yen bill insertion arrow plate
    d.rounded_rectangle([476, 188, 728, 330], radius=10, fill=(46, 50, 56), outline=(104, 110, 118), width=3)
    d.text((514, 204), "紙幣投入口", font=get_font("sans", 30), fill=(236, 240, 244))
    d.text((528, 248), "1000円札のみ", font=get_font("sans", 24), fill=(138, 232, 164))
    d.rectangle([504, 290, 700, 314], fill=(12, 14, 16))
    # Coin slot & return instructions on far right
    d.rounded_rectangle([762, 44, 982, 468], radius=12, fill=(46, 50, 56), outline=(104, 110, 118), width=3)
    d.text((806, 64), "硬貨投入口", font=get_font("sans", 28), fill=(236, 240, 244))
    d.text((786, 106), "10・50・100・500円", font=get_font("sans", 18), fill=(192, 198, 206))
    d.ellipse([828, 154, 916, 242], fill=(168, 174, 182), outline=(80, 84, 90), width=6)
    d.rectangle([866, 174, 878, 224], fill=(14, 14, 16))
    d.text((814, 296), "返却レバー", font=get_font("sans", 26), fill=(236, 240, 244))
    d.text((816, 398), "おつり・返却", font=get_font("sans", 24), fill=(224, 212, 166))

    weather_surface(img, grime=0.10).save(OUT_DIR / "vm_console_panel.jpg", quality=92)
    print("  Generated vm_console_panel.jpg")

# 5. Authentic Lower Promotional Branding Panels (White Machine + Blue Machine!)
def make_promo_panels():
    # White machine: Clean natural tea/water minimalist Japanese promo plate + disaster-relief badge!
    w, h = 1024, 512
    img = Image.new("RGB", (w, h), (236, 238, 236))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, w, 92], fill=(32, 122, 68))
    d.text((46, 20), "おいしさ、毎日。天然水・緑茶・珈琲", font=get_font("sans", 42), fill=(248, 250, 248))
    d.text((48, 138), "DRINK", font=get_font("sans", 88), fill=(36, 86, 146))
    d.text((370, 156), "24時間営業", font=get_font("sans", 56), fill=(46, 50, 56))
    # Classic Tokyo Disaster-Relief Community Vending Sticker (災害救援ベンダー!)
    d.rounded_rectangle([48, 286, 560, 456], radius=14, fill=(246, 246, 242), outline=(188, 38, 30), width=8)
    d.rectangle([52, 290, 556, 356], fill=(188, 38, 30))
    d.text((92, 302), "災害救援自販機", font=get_font("sans", 40), fill=(252, 248, 244))
    d.text((84, 374), "緊急時には飲料を無償提供します", font=get_font("sans", 26), fill=(38, 34, 32))
    d.text((620, 320), "住所表示", font=get_font("sans", 26), fill=(86, 92, 98))
    d.text((620, 362), "杉並区高円寺南3-24", font=get_font("sans", 32), fill=(34, 38, 44))
    weather_surface(img, grime=0.20).save(OUT_DIR / "vm_promo_white.jpg", quality=92)

    # Blue machine: Deep crisp Suntory/Asahi-inspired navy blue coffee & sparkling brand plate!
    img2 = Image.new("RGB", (w, h), (24, 62, 136))
    d2 = ImageDraw.Draw(img2)
    d2.polygon([(0, 0), (w, 0), (w, 175), (0, 240)], fill=(34, 96, 188))
    d2.text((48, 34), "REFRESH & COFFEE", font=get_font("sans", 64), fill=(246, 250, 255))
    d2.text((52, 120), "挽きたての香り・冷たい爽快感", font=get_font("sans", 34), fill=(214, 234, 252))
    d2.rounded_rectangle([48, 280, 480, 450], radius=14, fill=(240, 244, 248))
    d2.text((76, 308), "つめた〜い / あったか〜い", font=get_font("sans", 28), fill=(22, 58, 128))
    d2.text((76, 366), "各種電子マネーご利用可能", font=get_font("sans", 28), fill=(38, 42, 48))
    d2.text((545, 328), "空き容器は横の", font=get_font("sans", 32), fill=(236, 242, 248))
    d2.text((545, 378), "リサイクルボックスへ", font=get_font("sans", 32), fill=(246, 224, 128))
    weather_surface(img2, grime=0.20).save(OUT_DIR / "vm_promo_blue.jpg", quality=92)
    print("  Generated vm_promo_white.jpg & vm_promo_blue.jpg")

if __name__ == "__main__":
    print("Packing sidewalk RAH & generating ultra-realistic Japanese vending textures...")
    pack_sidewalk_rah()
    make_drink_label_atlas()
    make_showcase_back("vm_showcase_white.jpg", (234, 242, 250))
    make_showcase_back("vm_showcase_blue.jpg", (222, 236, 252))
    make_console_panel()
    make_promo_panels()
    print("Done!")
