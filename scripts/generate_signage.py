import os
import math
import random
import numpy as np
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(r"C:\Users\badfo\.gemini\antigravity\scratch\rain-soaked-tokyo")
OUT_DIR = ROOT / "public" / "assets" / "textures" / "signage"
FONT_DIR = ROOT / "scripts" / "fonts"
OUT_DIR.mkdir(parents=True, exist_ok=True)

random.seed(42)
np.random.seed(42)

def get_font(kind, size):
    candidates = {
        "brush": [FONT_DIR / "YujiSyuku-Regular.ttf", FONT_DIR / "ShipporiMincho-Bold.ttf", Path(r"C:\Windows\Fonts\YuGothB.ttc")],
        "serif": [FONT_DIR / "ShipporiMincho-Bold.ttf", FONT_DIR / "YujiSyuku-Regular.ttf", Path(r"C:\Windows\Fonts\YuGothB.ttc")],
        "sans":  [FONT_DIR / "NotoSansJP-Bold.ttf", Path(r"C:\Windows\Fonts\YuGothB.ttc"), Path(r"C:\Windows\Fonts\msgothic.ttc")],
    }[kind]
    for p in candidates:
        if p.exists():
            try:
                return ImageFont.truetype(str(p), size)
            except Exception:
                continue
    return ImageFont.load_default()

def add_weathering(img, grime=0.14, streaks=True, grain=0.04):
    arr = np.array(img.convert("RGB"), dtype=np.float32)
    h, w, _ = arr.shape
    # Fine film/paper grain
    if grain > 0:
        noise = np.random.normal(0, grain * 255.0, (h, w, 1))
        arr += noise
    # Vertical rain streaks & top/bottom moisture darkening
    if streaks:
        col_noise = np.random.uniform(0.0, 1.0, (1, w, 1))
        # Smooth horizontally a bit
        k = np.ones(7) / 7.0
        col_s = np.convolve(col_noise[0, :, 0], k, mode="same").reshape(1, w, 1)
        y_grad = np.linspace(0, 1, h).reshape(h, 1, 1)
        top_drip = np.exp(-y_grad * 4.5) * col_s * grime * 160.0
        bot_grime = (y_grad ** 2.6) * grime * 120.0
        arr -= (top_drip + bot_grime)
    # Subtle edge vignette
    yy, xx = np.mgrid[0:h, 0:w]
    edge = np.maximum(np.abs(xx / w - 0.5) * 2, np.abs(yy / h - 0.5) * 2)
    arr *= (1.0 - (edge ** 4) * grime * 0.55).reshape(h, w, 1)
    arr = np.clip(arr, 0, 255).astype(np.uint8)
    return Image.fromarray(arr)

def draw_vertical_text(draw, text, x_center, y_start, font, fill, line_spacing=1.08, stroke_width=0, stroke_fill=None):
    y = y_start
    for ch in text:
        if ch in ("ー", "―", "-"):
            # Authentic Japanese vertical tategaki choonpu (vertical brush dash)
            bar_h = int(font.size * 0.72)
            bar_w = max(4, int(font.size * 0.085))
            x0 = x_center - bar_w / 2
            y0 = y + int(font.size * 0.14)
            draw.rounded_rectangle([x0, y0, x0 + bar_w, y0 + bar_h], radius=bar_w // 2, fill=fill)
            y += int(font.size * line_spacing)
            continue
        bbox = draw.textbbox((0, 0), ch, font=font)
        cw = bbox[2] - bbox[0]
        draw.text((x_center - cw / 2 - bbox[0], y), ch, font=font, fill=fill, stroke_width=stroke_width, stroke_fill=stroke_fill)
        y += int(font.size * line_spacing)

def save_tex(img, name):
    path = OUT_DIR / name
    img.save(path, quality=92)
    print(f"  Generated {name} ({img.size[0]}x{img.size[1]})")

# 1. Hero Ramen Shop Header Sign ("自家製麺・中華そば 暁")
def make_ramen_hero_sign():
    w, h = 1024, 1024
    img = Image.new("RGB", (w, h), (236, 224, 198))
    d = ImageDraw.Draw(img)
    # Subtle warm wood-board vertical planks
    for x in range(0, w, 128):
        d.line([(x, 0), (x, h)], fill=(208, 192, 165), width=3)
    # Dark outer border
    d.rectangle([28, 28, w-28, h-28], outline=(42, 32, 24), width=16)
    d.rectangle([52, 52, w-52, h-52], outline=(95, 76, 56), width=4)
    # Top subtitle
    f_sub = get_font("serif", 66)
    sub = "自家製麺 中華そば"
    sb = d.textbbox((0,0), sub, font=f_sub)
    d.text(((w - (sb[2]-sb[0]))/2, 92), sub, font=f_sub, fill=(48, 34, 24))
    # Huge bold calligraphy kanji "暁"
    f_big = get_font("brush", 560)
    kanji = "暁"
    kb = d.textbbox((0,0), kanji, font=f_big)
    kw, kh = kb[2]-kb[0], kb[3]-kb[1]
    d.text(((w - kw)/2 - kb[0], 210 - kb[1]), kanji, font=f_big, fill=(22, 18, 15))
    # Red traditional hanko stamp seal in lower right
    d.rectangle([758, 758, 902, 908], fill=(175, 36, 28), outline=(140, 24, 18), width=4)
    f_seal = get_font("serif", 52)
    d.text((804, 768), "麺", font=f_seal, fill=(242, 232, 212))
    d.text((804, 830), "処", font=f_seal, fill=(242, 232, 212))
    # Small side tagline
    f_side = get_font("serif", 42)
    draw_vertical_text(d, "東京醤油らーめん", 132, 245, f_side, fill=(65, 48, 36), line_spacing=1.08)
    img = add_weathering(img, grime=0.22, streaks=True, grain=0.035)
    save_tex(img, "sign_ramen_hero.jpg")

# 2. Hero Ramen White/Cream Paper Lantern ("ラーメン")
def make_lantern_ramen():
    w, h = 1024, 1024
    img = Image.new("RGB", (w, h), (252, 236, 202))
    d = ImageDraw.Draw(img)
    # Horizontal bamboo wire ribs + soft warm internal glow gradient (brighter in middle!)
    arr = np.array(img, dtype=np.float32)
    yy = np.linspace(0, 1, h).reshape(h, 1, 1)
    glow = 0.72 + 0.34 * np.sin(yy * math.pi)
    ribs = 1.0 - 0.14 * (np.abs(np.sin(yy * math.pi * 16)) ** 6)
    arr = arr * glow * ribs
    # Subtle paper fibers
    arr += np.random.normal(0, 5.5, (h, w, 1))
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(img)
    # Draw bold vertical "ラーメン" on two opposite sides of the cylinder (u=0.25 and u=0.75)
    f_lan = get_font("brush", 170)
    for cx in (256, 768):
        draw_vertical_text(d, "ラーメン", cx, 130, f_lan, fill=(18, 14, 12), line_spacing=1.08)
        # Small red stamp accent
        d.ellipse([cx + 75, 760, cx + 135, 820], fill=(186, 38, 28))
    img = add_weathering(img, grime=0.10, streaks=False, grain=0.025)
    save_tex(img, "lantern_ramen.jpg")

# 3. Red Izakaya / Yakitori Paper Lantern ("やきとり" / "酒処")
def make_lantern_red(text, fname):
    w, h = 1024, 1024
    img = Image.new("RGB", (w, h), (218, 52, 26))
    arr = np.array(img, dtype=np.float32)
    yy = np.linspace(0, 1, h).reshape(h, 1, 1)
    # Brighter amber-red glow in core
    glow = 0.65 + 0.45 * np.sin(yy * math.pi)
    ribs = 1.0 - 0.16 * (np.abs(np.sin(yy * math.pi * 16)) ** 6)
    arr[:, :, 0] *= glow[:, :, 0] * ribs[:, :, 0]
    arr[:, :, 1] *= (glow[:, :, 0] * 1.15) * ribs[:, :, 0]
    arr[:, :, 2] *= glow[:, :, 0] * ribs[:, :, 0]
    arr += np.random.normal(0, 4.5, (h, w, 1))
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(img)
    f_lan = get_font("brush", 165)
    for cx in (256, 768):
        draw_vertical_text(d, text, cx, 135, f_lan, fill=(18, 12, 10), line_spacing=1.08, stroke_width=4, stroke_fill=(248, 210, 145))
    img = add_weathering(img, grime=0.12, streaks=False, grain=0.02)
    save_tex(img, fname)

# 4. Traditional Fabric Noren Curtain ("中華そば")
def make_noren():
    w, h = 1024, 512
    img = Image.new("RGB", (w, h), (92, 24, 22))
    # Subtle woven linen fabric texture
    arr = np.array(img, dtype=np.float32)
    yy, xx = np.mgrid[0:h, 0:w]
    weave = (np.sin(xx * 0.9) * 4.0 + np.sin(yy * 0.9) * 4.0).reshape(h, w, 1)
    arr += weave + np.random.normal(0, 5, (h, w, 1))
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(img)
    # 4 vertical panel slit seams & top rod hem
    d.rectangle([0, 0, w, 34], fill=(64, 16, 15))
    for i in range(1, 4):
        sx = i * (w // 4)
        d.line([(sx, 40), (sx, h)], fill=(22, 8, 8), width=8)
    f_nor = get_font("brush", 155)
    chars = ["中", "華", "そ", "ば"]
    for i, ch in enumerate(chars):
        cx = i * (w // 4) + (w // 8)
        bb = d.textbbox((0,0), ch, font=f_nor)
        cw, chh = bb[2]-bb[0], bb[3]-bb[1]
        d.text((cx - cw/2 - bb[0], 190 - bb[1]), ch, font=f_nor, fill=(240, 228, 204))
    img = add_weathering(img, grime=0.15, streaks=False, grain=0.02)
    save_tex(img, "noren_ramen.jpg")

# 5. Ramen Menu A-Frame & Side Menu Board
def make_ramen_menu():
    w, h = 768, 1024
    img = Image.new("RGB", (w, h), (30, 24, 20))
    d = ImageDraw.Draw(img)
    # Cream paper menu sheet mounted on dark wood board
    d.rectangle([38, 42, w-38, h-42], fill=(238, 226, 200), outline=(92, 64, 42), width=6)
    # Header banner
    d.rectangle([58, 62, w-58, 185], fill=(154, 34, 24))
    f_hdr = get_font("brush", 74)
    t = "中華そば 暁"
    bb = d.textbbox((0,0), t, font=f_hdr)
    d.text(((w - (bb[2]-bb[0]))/2, 80), t, font=f_hdr, fill=(250, 242, 222))
    # Stylized ramen bowl artwork circle
    cx, cy = w//2, 345
    d.ellipse([cx-130, cy-110, cx+130, cy+110], fill=(38, 30, 26), outline=(170, 50, 32), width=8)
    d.ellipse([cx-108, cy-88, cx+108, cy+88], fill=(198, 134, 56))
    # Chashu slices, egg, green onion, nori
    d.ellipse([cx-75, cy-48, cx+12, cy+26], fill=(176, 108, 72), outline=(120, 62, 38), width=4)
    d.ellipse([cx+18, cy-42, cx+84, cy+28], fill=(246, 238, 212))
    d.ellipse([cx+34, cy-24, cx+68, cy+12], fill=(228, 138, 24))
    d.rectangle([cx-95, cy-80, cx-48, cy-20], fill=(24, 38, 24))
    for _ in range(28):
        ox = cx + random.randint(-55, 55)
        oy = cy + random.randint(-10, 62)
        d.ellipse([ox-7, oy-5, ox+7, oy+5], fill=(74, 146, 58))
    # Menu items
    f_item = get_font("serif", 42)
    f_price = get_font("sans", 38)
    items = [
        ("醤油ラーメン", "¥850"),
        ("味玉中華そば", "¥980"),
        ("特製チャーシュー麺", "¥1,150"),
        ("手作り焼き餃子(5個)", "¥450"),
        ("生ビール・瓶ビール", "¥600"),
    ]
    y = 495
    for name, price in items:
        d.text((84, y), name, font=f_item, fill=(32, 24, 18))
        pb = d.textbbox((0,0), price, font=f_price)
        d.text((w - 84 - (pb[2]-pb[0]), y + 4), price, font=f_price, fill=(148, 32, 24))
        d.line([(84, y + 60), (w - 84, y + 60)], fill=(196, 180, 152), width=2)
        y += 82
    f_foot = get_font("sans", 28)
    d.text((135, 922), "営業時間 18:00〜翌2:00 / 定休日 水曜", font=f_foot, fill=(84, 68, 52))
    img = add_weathering(img, grime=0.18, streaks=True, grain=0.03)
    save_tex(img, "aframe_ramen.jpg")

# 6. Illuminated Sidewalk Box Sign (Midground Left Izakaya)
def make_izakaya_box_sign():
    w, h = 768, 1024
    img = Image.new("RGB", (w, h), (252, 246, 232))
    d = ImageDraw.Draw(img)
    d.rectangle([24, 24, w-24, h-24], outline=(198, 42, 28), width=18)
    # Red circular emblem at top
    d.ellipse([w//2 - 140, 82, w//2 + 140, 362], fill=(205, 38, 24))
    f_em = get_font("brush", 118)
    d.text((w//2 - 118, 145), "焼鳥", font=f_em, fill=(255, 248, 232))
    f_big = get_font("brush", 92)
    t = "大衆酒場 とり八"
    bb = d.textbbox((0,0), t, font=f_big)
    d.text(((w - (bb[2]-bb[0]))/2, 415), t, font=f_big, fill=(24, 18, 16))
    f_sub = get_font("sans", 48)
    lines = ["備長炭 炭火焼き鳥", "名物 もつ煮込み ¥480", "生ビール ¥490 / サワー ¥390", "お一人様大歓迎！"]
    y = 560
    for idx, ln in enumerate(lines):
        bb = d.textbbox((0,0), ln, font=f_sub)
        col = (196, 36, 24) if idx == 1 else (36, 28, 24)
        d.text(((w - (bb[2]-bb[0]))/2, y), ln, font=f_sub, fill=col)
        y += 96
    img = add_weathering(img, grime=0.10, streaks=True, grain=0.02)
    save_tex(img, "stand_izakaya.jpg")

# 7. Vertical Projecting Tokyo Lightbox Signs
def make_vertical_sign(fname, bg_color, border_color, text_main, text_color, sub_text="", accent_color=None, font_kind="brush"):
    w, h = 512, 1536
    img = Image.new("RGB", (w, h), bg_color)
    d = ImageDraw.Draw(img)
    d.rectangle([18, 18, w-18, h-18], outline=border_color, width=16)
    if accent_color:
        d.rectangle([38, 38, w-38, 240], fill=accent_color)
    if sub_text:
        f_sub = get_font("sans", 56)
        sb = d.textbbox((0,0), sub_text, font=f_sub)
        d.text(((w - (sb[2]-sb[0]))/2, 105), sub_text, font=f_sub, fill=(252, 248, 240))
    f_main = get_font(font_kind, 185 if len(text_main) <= 5 else 155)
    y_start = 290 if accent_color else 120
    draw_vertical_text(d, text_main, w//2, y_start, f_main, fill=text_color, line_spacing=1.12)
    img = add_weathering(img, grime=0.16, streaks=True, grain=0.025)
    save_tex(img, fname)

# 8. Horizontal Storefront Fascia Signs
def make_horizontal_sign(fname, bg_color, text_main, text_color, sub_text="", font_kind="brush"):
    w, h = 1536, 384
    img = Image.new("RGB", (w, h), bg_color)
    d = ImageDraw.Draw(img)
    d.rectangle([14, 14, w-14, h-14], outline=text_color, width=8)
    f_m = get_font(font_kind, 175)
    bb = d.textbbox((0,0), text_main, font=f_m)
    d.text(((w - (bb[2]-bb[0]))/2, 54 if not sub_text else 34), text_main, font=f_m, fill=text_color)
    if sub_text:
        f_s = get_font("sans", 52)
        sb = d.textbbox((0,0), sub_text, font=f_s)
        d.text(((w - (sb[2]-sb[0]))/2, 275), sub_text, font=f_s, fill=text_color)
    img = add_weathering(img, grime=0.18, streaks=True, grain=0.03)
    save_tex(img, fname)

# 9. Vending Machine Backlit Display Backplane (Shelf Graphics + Hot/Cold Price Badges)
def make_vending_display(fname, tint=(236, 244, 252)):
    w, h = 1024, 1024
    img = Image.new("RGB", (w, h), tint)
    d = ImageDraw.Draw(img)
    # 3 backlit display rows with crisp white fluorescent top gradient & blue/red temperature strips
    row_ys = [(40, 315), (360, 635), (680, 955)]
    f_price = get_font("sans", 26)
    f_temp = get_font("sans", 20)
    prices = ["¥150", "¥140", "¥130", "¥160", "¥140", "¥130", "¥150", "¥130", "¥140", "¥130"]
    for r_idx, (y0, y1) in enumerate(row_ys):
        # Soft fluorescent overhead highlight strip
        d.rectangle([16, y0, w-16, y0+32], fill=(255, 255, 255))
        # Subtle shelf backdrop pattern
        d.rectangle([16, y0+32, w-16, y1-48], fill=(tint[0]-8, tint[1]-6, tint[2]-2))
        # Price & Hot/Cold strip along bottom of row
        d.rectangle([16, y1-48, w-16, y1], fill=(242, 244, 246))
        for c in range(10):
            x0 = 24 + c * 98
            is_hot = (r_idx == 2 and c >= 5)
            badge_col = (212, 42, 30) if is_hot else (22, 106, 206)
            label = "あったか〜い" if is_hot else "つめた〜い"
            d.rectangle([x0, y1-44, x0+88, y1-22], fill=badge_col)
            d.text((x0+4, y1-43), label[:4], font=f_temp, fill=(255, 255, 255))
            d.text((x0+14, y1-22), prices[(c + r_idx*3) % len(prices)], font=f_price, fill=(24, 28, 34))
    save_tex(img, fname)

# 10. Utility Pole Municipal Wrap Sign
def make_pole_wrap():
    w, h = 512, 1024
    img = Image.new("RGB", (w, h), (222, 224, 220))
    d = ImageDraw.Draw(img)
    # Blue address top header
    d.rectangle([0, 0, w, 240], fill=(24, 68, 146))
    f_top = get_font("sans", 56)
    d.text((76, 36), "杉並区", font=f_top, fill=(246, 246, 242))
    d.text((46, 120), "高円寺南 3-24", font=get_font("sans", 52), fill=(246, 246, 242))
    # White center vertical clinic/local advertisement
    d.rectangle([28, 270, w-28, 790], fill=(238, 236, 228), outline=(36, 78, 148), width=8)
    draw_vertical_text(d, "高円寺歯科医院", w//2, 300, get_font("sans", 62), fill=(24, 54, 112), line_spacing=1.06)
    # Yellow warning footer
    d.rectangle([0, 820, w, 1024], fill=(214, 168, 28))
    d.text((88, 862), "駐車禁止", font=get_font("sans", 80), fill=(22, 20, 18))
    d.text((66, 954), "防犯カメラ作動中", font=get_font("sans", 42), fill=(176, 26, 20))
    img = add_weathering(img, grime=0.28, streaks=True, grain=0.04)
    save_tex(img, "pole_wrap.jpg")

# 11. Warm & Dim Japanese Window Interior Textures (with curtains/blinds/condensation)
def make_window_textures():
    for mode, fname in (("lit", "window_lit.jpg"), ("warm", "window_warm.jpg"), ("dark", "window_dark.jpg")):
        w, h = 512, 512
        if mode == "lit":
            base = (196, 174, 134)
        elif mode == "warm":
            base = (224, 152, 74)
        else:
            base = (20, 24, 30)
        img = Image.new("RGB", (w, h), base)
        arr = np.array(img, dtype=np.float32)
        yy, xx = np.mgrid[0:h, 0:w]
        # Vertical pleated curtain folds!
        curtain = 0.82 + 0.18 * np.sin(xx * 0.14 + np.sin(yy * 0.015) * 1.4)
        # Ceiling light falloff inside room
        lamp = 1.12 - 0.55 * np.sqrt(((xx / w - 0.5) ** 2) * 1.3 + ((yy / h - 0.30) ** 2))
        lamp = np.clip(lamp, 0.25, 1.25)
        arr *= (curtain * lamp).reshape(h, w, 1)
        # Horizontal venetian blind / shoji hints on upper half
        if mode == "lit":
            shoji = 1.0 - 0.12 * ((yy % 64) < 3)
            arr *= shoji.reshape(h, w, 1)
        img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
        d = ImageDraw.Draw(img)
        # Interior window frame / center sash divider
        d.line([(w//2, 0), (w//2, h)], fill=(26, 24, 22), width=14)
        d.rectangle([0, 0, w-1, h-1], outline=(24, 24, 26), width=18)
        img = add_weathering(img, grime=0.22, streaks=True, grain=0.03)
        save_tex(img, fname)

def main():
    print("Generating authentic high-res Japanese signage & lantern textures...")
    make_ramen_hero_sign()
    make_lantern_ramen()
    make_lantern_red("やきとり", "lantern_yakitori.jpg")
    make_lantern_red("もつ煮酒", "lantern_izakaya.jpg")
    make_noren()
    make_ramen_menu()
    make_izakaya_box_sign()
    make_vertical_sign("vsign_yakitori.jpg", (236, 128, 42), (168, 36, 22), "やきとり八", (252, 246, 230), sub_text="炭火焼", accent_color=(180, 34, 22), font_kind="brush")
    make_vertical_sign("vsign_izakaya.jpg", (236, 242, 248), (34, 78, 146), "大衆酒場", (22, 46, 98), sub_text="居酒屋", accent_color=(28, 72, 138), font_kind="serif")
    make_vertical_sign("vsign_bar.jpg", (238, 222, 184), (72, 44, 28), "スナック宵", (48, 24, 18), sub_text="2F", accent_color=(112, 42, 34), font_kind="serif")
    make_vertical_sign("vsign_soba.jpg", (242, 236, 218), (42, 42, 38), "そば満月", (24, 22, 20), sub_text="手打", accent_color=(46, 62, 48), font_kind="brush")
    make_vertical_sign("vsign_clinic.jpg", (232, 240, 244), (36, 118, 124), "理容サロン", (24, 68, 74), sub_text="営業中", accent_color=(36, 118, 124), font_kind="sans")
    make_horizontal_sign("hsign_yakitori.jpg", (236, 220, 182), "炭火焼鳥 とり八", (42, 22, 16), sub_text="名物もつ煮・生ビール・地酒", font_kind="brush")
    make_horizontal_sign("hsign_gyoza.jpg", (184, 38, 28), "餃子・中華 龍園", (252, 244, 214), sub_text="お持ち帰りできます", font_kind="brush")
    make_horizontal_sign("hsign_liquor.jpg", (28, 56, 92), "酒・たばこ・日用品 鈴木商店", (244, 246, 248), sub_text="深夜12時まで営業", font_kind="sans")
    make_horizontal_sign("hsign_bar.jpg", (34, 26, 24), "Bar 宵待草", (232, 198, 132), sub_text="WHISKY & COCKTAILS", font_kind="serif")
    make_vending_display("vm_display_white.jpg", (240, 246, 252))
    make_vending_display("vm_display_blue.jpg", (228, 240, 255))
    make_pole_wrap()
    make_window_textures()
    print("All signage textures generated successfully!")

if __name__ == "__main__":
    main()
