import math
import random
import numpy as np
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(r"C:\Users\badfo\.gemini\antigravity\scratch\rain-soaked-tokyo")
OUT_DIR = ROOT / "public" / "assets" / "textures" / "road"
FONT_DIR = ROOT / "scripts" / "fonts"
OUT_DIR.mkdir(parents=True, exist_ok=True)

np.random.seed(123)
random.seed(123)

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

def height_to_normal(height_arr, strength=4.5):
    gy, gx = np.gradient(height_arr)
    nx = -gx * strength
    ny = gy * strength
    nz = np.ones_like(height_arr)
    norm = np.sqrt(nx*nx + ny*ny + nz*nz) + 1e-6
    rgb = np.stack([(nx/norm)*0.5 + 0.5, (ny/norm)*0.5 + 0.5, (nz/norm)*0.5 + 0.5], axis=-1)
    return Image.fromarray(np.clip(rgb * 255, 0, 255).astype(np.uint8))

# 1. Tokyo Municipal Cast-Iron Manhole Embossed Emblem + Sand-Cast Normal Map
def make_manhole_textures():
    sz = 1024
    # Heightfield: 0.35 base cast iron, 0.85 raised kanji & concentric Tokyo emblem ring
    h_img = Image.new("L", (sz, sz), 90)
    d = ImageDraw.Draw(h_img)
    cx, cy = sz // 2, sz // 2
    d.ellipse([54, 54, sz-54, sz-54], outline=225, width=28)
    d.ellipse([110, 110, sz-110, sz-110], outline=195, width=10)
    # Classic Tokyo stylized crest petals (6 radial arcs)
    for i in range(6):
        a = i * (math.pi / 3.0)
        x1 = cx + math.cos(a) * 145
        y1 = cy + math.sin(a) * 145
        x2 = cx + math.cos(a) * 355
        y2 = cy + math.sin(a) * 355
        d.line([(x1, y1), (x2, y2)], fill=210, width=22)
    # Embossed Japanese municipal characters "東京都" / "下水"
    f_top = get_font("sans", 108)
    f_bot = get_font("sans", 136)
    for txt, fnt, yy in (("東京都", f_top, 235), ("下水", f_bot, 540)):
        bb = d.textbbox((0,0), txt, font=fnt)
        d.text((cx - (bb[2]-bb[0])/2 - bb[0], yy), txt, font=fnt, fill=242)

    h_img = h_img.filter(ImageFilter.GaussianBlur(radius=2.2))
    h_arr = np.array(h_img, dtype=np.float32) / 255.0
    # Cast iron micro-stipple texture
    stipple = np.random.normal(0, 0.032, (sz, sz)).astype(np.float32)
    h_full = np.clip(h_arr + stipple, 0, 1)

    # Albedo: dark oxidized iron in recesses, slightly brighter worn grey steel on raised crests
    albedo = np.zeros((sz, sz, 3), dtype=np.float32)
    albedo[:, :, 0] = 34 + h_full * 64 + np.random.normal(0, 4, (sz, sz))
    albedo[:, :, 1] = 31 + h_full * 65 + np.random.normal(0, 4, (sz, sz))
    albedo[:, :, 2] = 29 + h_full * 67 + np.random.normal(0, 4, (sz, sz))
    # Subtle rust oxidation tint in recesses
    rust_mask = np.clip((0.45 - h_arr) * 2.5, 0, 1)
    albedo[:, :, 0] += rust_mask * 22
    albedo[:, :, 1] += rust_mask * 8

    Image.fromarray(np.clip(albedo, 0, 255).astype(np.uint8)).save(OUT_DIR / "manhole_tokyo_albedo.jpg", quality=92)
    height_to_normal(h_full, strength=7.5).save(OUT_DIR / "manhole_tokyo_normal.jpg", quality=92)
    print("  Generated manhole_tokyo_albedo.jpg & normal.jpg")

# 2. Rectangular Japanese Water Valve Cover ("止水栓")
def make_valve_cover():
    w, h = 512, 512
    img = Image.new("RGB", (w, h), (54, 52, 50))
    d = ImageDraw.Draw(img)
    d.rectangle([28, 28, w-28, h-28], outline=(96, 94, 90), width=14)
    f = get_font("sans", 96)
    txt = "止水栓"
    bb = d.textbbox((0,0), txt, font=f)
    d.text(((w - (bb[2]-bb[0]))/2 - bb[0], 195), txt, font=f, fill=(122, 120, 116))
    arr = np.array(img, dtype=np.float32) + np.random.normal(0, 8, (h, w, 1))
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).save(OUT_DIR / "valve_cover.jpg", quality=90)
    print("  Generated valve_cover.jpg")

# 3. Authentic Worn Japanese Asphalt Paint Stencil Decals ("止まれ" STOP & "徐行" SLOW)
def make_road_stencil(text_chars, fname, include_stop_bar=False):
    w, h = 1024, 1024
    # Alpha mask of painted road markings
    mask = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(mask)
    if include_stop_bar:
        # Thick weathered Japanese stop bar at top of stencil
        d.rectangle([120, 48, w-120, 138], fill=235)
    f = get_font("sans", 230 if len(text_chars) == 3 else 290)
    y = 205 if include_stop_bar else 160
    step = 250 if len(text_chars) == 3 else 350
    for ch in text_chars:
        bb = d.textbbox((0,0), ch, font=f)
        cw = bb[2] - bb[0]
        # Elongate slightly vertically like real road perspective-painted kanji!
        d.text((w//2 - cw/2 - bb[0], y), ch, font=f, fill=240)
        y += step

    m_arr = np.array(mask, dtype=np.float32) / 255.0
    # Heavy realistic tire abrasion, aggregate chipping & longitudinal scuffing!
    yy, xx = np.mgrid[0:h, 0:w]
    # Coarse chipping & tire tracks wearing right through the center
    chip_coarse = np.array(Image.fromarray((np.random.rand(128, 128) * 255).astype(np.uint8)).resize((w, h), Image.BILINEAR), dtype=np.float32) / 255.0
    chip_fine = np.random.rand(h, w).astype(np.float32)
    tire_wear = 1.0 - 0.55 * np.exp(-((xx / w - 0.35) ** 2) / 0.025) - 0.55 * np.exp(-((xx / w - 0.65) ** 2) / 0.025)
    alpha = m_arr * np.clip((chip_coarse * 0.78 + chip_fine * 0.38 - 0.28) * 2.2, 0, 1) * tire_wear
    alpha = np.clip(alpha * 0.84, 0, 1)

    # Dirty faded off-white/greyish-beige road paint (NEVER bright clean pure white!)
    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    grime = 178 + (chip_coarse - 0.5) * 44
    rgba[:, :, 0] = np.clip(grime + 4, 0, 255)
    rgba[:, :, 1] = np.clip(grime + 2, 0, 255)
    rgba[:, :, 2] = np.clip(grime - 6, 0, 255)
    rgba[:, :, 3] = np.clip(alpha * 255, 0, 255)

    Image.fromarray(rgba, mode="RGBA").save(OUT_DIR / fname)
    print(f"  Generated {fname}")

# 4. Damp Discarded Japanese Convenience-Store Receipt Texture
def make_receipt():
    w, h = 256, 512
    img = Image.new("RGBA", (w, h), (222, 218, 206, 238))
    d = ImageDraw.Draw(img)
    f = get_font("sans", 22)
    d.text((52, 24), "領収書", font=get_font("sans", 32), fill=(55, 55, 58, 210))
    d.line([(24, 74), (w-24, 74)], fill=(90, 90, 95, 190), width=2)
    for i in range(10):
        yy = 96 + i * 32
        d.rectangle([28, yy, 140 + (i*19)%45, yy + 10], fill=(80, 82, 86, 155))
        d.rectangle([185, yy, 228, yy + 10], fill=(70, 72, 76, 170))
    d.line([(24, 424), (w-24, 424)], fill=(90, 90, 95, 190), width=2)
    d.text((34, 444), "合計  ¥648", font=f, fill=(45, 45, 48, 220))
    img.save(OUT_DIR / "decal_receipt.png")
    print("  Generated decal_receipt.png")

# 5. Subtle Organic Oil / Grime Puddle Sheen Decal (restrained dark oil patina!)
def make_oil_stain():
    sz = 512
    yy, xx = np.mgrid[0:sz, 0:sz]
    dx = (xx / sz - 0.5) * 2.0
    dy = (yy / sz - 0.5) * 2.0
    r = np.sqrt(dx*dx + dy*dy)
    ang = np.arctan2(dy, dx)
    wobble = 0.14 * np.sin(ang * 3.0 + 0.5) + 0.08 * np.cos(ang * 5.0 - 1.2)
    mask = np.clip((0.78 + wobble - r) * 2.2, 0, 1) ** 1.6
    # Very dark oily charcoal with an extremely subtle restrained mineral iridescence along thin film edge
    edge = np.exp(-((r - 0.45) ** 2) / 0.04) * mask
    rgba = np.zeros((sz, sz, 4), dtype=np.uint8)
    rgba[:, :, 0] = np.clip(18 + edge * 28, 0, 255)
    rgba[:, :, 1] = np.clip(20 + edge * 36, 0, 255)
    rgba[:, :, 2] = np.clip(24 + edge * 42, 0, 255)
    rgba[:, :, 3] = np.clip(mask * 120, 0, 255)
    Image.fromarray(rgba, mode="RGBA").save(OUT_DIR / "decal_oil_stain.png")
    print("  Generated decal_oil_stain.png")

if __name__ == "__main__":
    print("Generating authentic Japanese road hardware & stencil decal textures...")
    make_manhole_textures()
    make_valve_cover()
    make_road_stencil(["止", "ま", "れ"], "decal_tomare.png", include_stop_bar=True)
    make_road_stencil(["徐", "行"], "decal_joko.png", include_stop_bar=False)
    make_receipt()
    make_oil_stain()
    print("All road decal textures ready!")
