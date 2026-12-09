import math
from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np

ROOT = Path(r"C:\Users\badfo\.gemini\antigravity\scratch\rain-soaked-tokyo")
OUT_DIR = ROOT / "public" / "assets" / "textures" / "props"
OUT_DIR.mkdir(parents=True, exist_ok=True)

def make_botanical_leaf_maps():
    """
    Generates high-resolution 1024x1024 botanical leaf Albedo + Tangent-Space Normal Map
    with realistic central midrib, curved lateral pinnate veins, natural emerald-to-forest
    color gradient, tiny aged tip browning, raindrop micro-mottling & crisp embossed vein relief!
    UV convention: u in [0..1] across leaf width (center midrib at u=0.5), v in [0..1] base -> tip.
    """
    w, h = 1024, 1024
    # Coordinate grids: u [-1..1] from center midrib, v [0..1] base (bottom y=h-1) to tip (top y=0)
    xs = np.linspace(-1.0, 1.0, w, dtype=np.float32)[None, :]
    ys = np.linspace(1.0, 0.0, h, dtype=np.float32)[:, None]  # v=1 at top (tip), v=0 at bottom (petiole base)
    abs_u = np.abs(xs)

    rng = np.random.default_rng(2026)
    # Multi-scale organic chlorophyll mottling
    def smooth_noise(gh, gw, seed_off=0):
        r = np.random.default_rng(2026 + seed_off)
        g = r.normal(0.0, 1.0, (gh, gw)).astype(np.float32)
        im = Image.fromarray(np.clip((g * 0.25 + 0.5) * 255, 0, 255).astype(np.uint8))
        return np.array(im.resize((w, h), Image.BICUBIC), dtype=np.float32) / 255.0

    mottle_macro = smooth_noise(12, 12, 1)
    mottle_fine  = smooth_noise(64, 48, 2)

    # 1. Central raised midrib spine (thickest at base v=0, tapering smoothly toward tip v=1)
    midrib_half_w = 0.048 * (1.0 - ys * 0.72) + 0.008
    midrib = np.exp(-np.square(abs_u / midrib_half_w))

    # 2. Curved secondary lateral veins (sweeping forward & outward from central midrib!)
    vein_phase = (ys * 15.0 - np.power(abs_u, 1.15) * 4.2) * math.pi * 2.0
    vein_wave = np.power(np.clip(np.cos(vein_phase) * 0.5 + 0.5, 0.0, 1.0), 6.0)
    vein_env = (1.0 - midrib * 0.8) * np.clip(1.0 - abs_u * 0.88, 0.0, 1.0) * np.sin(np.clip(ys, 0.0, 1.0) * math.pi)
    lateral_veins = vein_wave * vein_env

    # 3. Fine longitudinal parallel striation micro-veins (classic Japanese Aspidistra / Cast-Iron Plant look!)
    fine_stripes = (np.sin(abs_u * 95.0 + ys * 6.0) * 0.5 + 0.5) * 0.22

    # Compose realistic deep Japanese evergreen botanical albedo
    # Rich chlorophyll green: darker velvety forest green across blade, slightly brighter lime along midrib & veins!
    r = 0.095 + 0.065 * ys + 0.055 * (mottle_macro - 0.5) + 0.025 * (mottle_fine - 0.5)
    g = 0.215 + 0.095 * (1.0 - abs_u * 0.45) + 0.070 * (mottle_macro - 0.5) + 0.032 * (mottle_fine - 0.5)
    b = 0.068 + 0.028 * (1.0 - ys * 0.5) + 0.022 * (mottle_macro - 0.5)

    # Brighter yellowish-sage central midrib & crisp secondary veins
    r += midrib * 0.14 + lateral_veins * 0.045 + fine_stripes * 0.015
    g += midrib * 0.18 + lateral_veins * 0.075 + fine_stripes * 0.030
    b += midrib * 0.05 + lateral_veins * 0.020

    # Subtle realistic dry/weathered brown tip & occasional tiny urban spot right near v > 0.92!
    tip_brown = np.clip((ys - 0.90) / 0.10, 0.0, 1.0) * (0.45 + 0.55 * mottle_macro)
    r = r * (1.0 - tip_brown * 0.6) + 0.34 * tip_brown * 0.6
    g = g * (1.0 - tip_brown * 0.6) + 0.24 * tip_brown * 0.6
    b = b * (1.0 - tip_brown * 0.6) + 0.10 * tip_brown * 0.6

    albedo = np.stack([r, g, b], axis=-1)
    albedo_u8 = np.clip(albedo * 255.0, 0, 255).astype(np.uint8)
    Image.fromarray(albedo_u8).save(OUT_DIR / "leaf_botanical_albedo.jpg", quality=92)

    # 4. Derive crisp Tangent-Space Normal Map directly from botanical height field (midrib + curved veins + micro grain!)
    height = (
        midrib * 0.85
        + lateral_veins * 0.36
        + fine_stripes * 0.14
        + (mottle_fine - 0.5) * 0.12
    ).astype(np.float32)

    # Finite-difference gradients
    gx = np.zeros_like(height)
    gy = np.zeros_like(height)
    gx[:, 1:-1] = (height[:, 2:] - height[:, :-2]) * 18.0
    gy[1:-1, :] = (height[2:, :] - height[:-2, :]) * 18.0

    nz = np.ones_like(height)
    nx = -gx
    ny = gy
    norm_len = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    nx /= norm_len
    ny /= norm_len
    nz /= norm_len

    nmap = np.stack([nx * 0.5 + 0.5, ny * 0.5 + 0.5, nz * 0.5 + 0.5], axis=-1)
    nmap_u8 = np.clip(nmap * 255.0, 0, 255).astype(np.uint8)
    Image.fromarray(nmap_u8).save(OUT_DIR / "leaf_botanical_normal.jpg", quality=92)
    print("  Generated leaf_botanical_albedo.jpg & leaf_botanical_normal.jpg")

if __name__ == "__main__":
    print("Generating botanical leaf textures...")
    make_botanical_leaf_maps()
    print("Done!")
