import json
import urllib.request
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
import numpy as np

ROOT = Path(r"C:\Users\badfo\.gemini\antigravity\scratch\rain-soaked-tokyo")
TEX_DIR = ROOT / "public" / "assets" / "textures" / "pbr"
HEADERS = {"User-Agent": "RainSoakedTokyo-BuildingUpgrade/3.0"}

# High-res CC0 photogrammetry architectural sets (Poly Haven)
# Primary hero concrete/plaster/wood/shutter upgraded with Height & AO for channel-packed RAH!
BUILDING_ASSETS = [
    ("plastered_wall_02", "2k", ["Diffuse", "nor_gl", "Rough", "AO", "Displacement"]),
    ("concrete_wall_006", "2k", ["Diffuse", "nor_gl", "Rough", "AO", "Displacement"]),
    ("concrete_wall_008", "2k", ["Diffuse", "nor_gl", "Rough", "AO", "Displacement"]),
    ("damaged_plaster", "2k", ["Diffuse", "nor_gl", "Rough", "AO", "Displacement"]),
    ("dark_wooden_planks", "2k", ["Diffuse", "nor_gl", "Rough", "AO", "Displacement"]),
    ("rectangular_facade_tiles", "2k", ["Diffuse", "nor_gl", "Rough", "AO", "Displacement"]),
    ("rectangular_facade_tiles_02", "2k", ["Diffuse", "nor_gl", "Rough", "AO", "Displacement"]),
    ("painted_metal_shutter", "2k", ["Diffuse", "nor_gl", "Rough", "AO", "Displacement"]),
    ("rusted_shutter", "2k", ["Diffuse", "nor_gl", "Rough", "AO", "Displacement"]),
    ("brown_brick_02", "2k", ["Diffuse", "nor_gl", "Rough", "AO", "Displacement"]),
    ("corrugated_iron_02", "2k", ["Diffuse", "nor_gl", "Rough", "AO", "Metal"]),
]

NAME_MAP = {
    "Diffuse": "albedo",
    "nor_gl": "normal",
    "Rough": "roughness",
    "AO": "ao",
    "Displacement": "height",
    "Metal": "metalness",
}

def fetch_json(url):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.loads(r.read().decode("utf-8"))

def download(url, dest: Path):
    if dest.exists() and dest.stat().st_size > 2000:
        return f"SKIP {dest.parent.name}/{dest.name}"
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=50) as r:
        data = r.read()
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)
    return f"OK   {dest.parent.name}/{dest.name} ({len(data)//1024} KB)"

def safe_dl(url, dest):
    try:
        return download(url, dest)
    except Exception as e:
        return f"FAIL {dest.parent.name}/{dest.name}: {e}"

def pack_rah(asset_dir: Path):
    r_path = asset_dir / "roughness.jpg"
    if not r_path.exists():
        return
    out = asset_dir / "packed_rah.jpg"
    r_img = Image.open(r_path).convert("L")
    w, h = r_img.size
    r = np.array(r_img)
    ao_path = asset_dir / "ao.jpg"
    h_path = asset_dir / "height.jpg"
    if ao_path.exists():
        g = np.array(Image.open(ao_path).convert("L").resize((w, h), Image.BILINEAR))
    else:
        g = np.full((h, w), 255, dtype=np.uint8)
    if h_path.exists():
        b = np.array(Image.open(h_path).convert("L").resize((w, h), Image.BILINEAR))
    else:
        b = np.full((h, w), 128, dtype=np.uint8)
    packed = np.stack([r, g, b], axis=-1)
    Image.fromarray(packed, mode="RGB").save(out, quality=91)
    print(f"  Packed {asset_dir.name}/packed_rah.jpg ({w}x{h}, {out.stat().st_size//1024} KB)")

def main():
    tasks = []
    for aid, res, maps in BUILDING_ASSETS:
        try:
            info = fetch_json(f"https://api.polyhaven.com/files/{aid}")
        except Exception as e:
            print(f"WARN {aid}: {e}")
            continue
        out_dir = TEX_DIR / aid
        for m in maps:
            node = info.get(m)
            if not node:
                continue
            rnode = node.get(res) or node.get("2k") or node.get("1k")
            if not rnode:
                continue
            fmt = "jpg" if "jpg" in rnode else ("png" if "png" in rnode else next(iter(rnode.keys())))
            url = rnode[fmt]["url"]
            dest = out_dir / f"{NAME_MAP[m]}.jpg"
            tasks.append((url, dest))

    print(f"Fetching {len(tasks)} building PBR + AO + Height maps...")
    with ThreadPoolExecutor(max_workers=8) as ex:
        for msg in ex.map(lambda t: safe_dl(*t), tasks):
            if not msg.startswith("SKIP"):
                print(" ", msg)

    print("Packing Roughness+AO+Height channels for WebGPU binding efficiency...")
    for aid, _, _ in BUILDING_ASSETS:
        pack_rah(TEX_DIR / aid)

    # Document new CC0 textures in ASSET_LICENSES.md
    lic_path = ROOT / "public" / "assets" / "ASSET_LICENSES.md"
    txt = lic_path.read_text(encoding="utf-8")
    for aid in ("concrete_wall_008", "damaged_plaster"):
        line = f"- **{aid} (2K + AO + Displacement)** — CC0 (https://polyhaven.com/a/{aid})"
        if aid not in txt:
            txt = txt.replace("## Environment Maps (CC0)", line + "\n\n## Environment Maps (CC0)")
    lic_path.write_text(txt, encoding="utf-8")
    print("Building PBR sets ready!")

if __name__ == "__main__":
    main()
