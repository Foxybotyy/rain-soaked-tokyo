import os
import json
import urllib.request
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

ROOT = Path(r"C:\Users\badfo\.gemini\antigravity\scratch\rain-soaked-tokyo")
TEX_DIR = ROOT / "public" / "assets" / "textures" / "pbr"
ENV_DIR = ROOT / "public" / "assets" / "environments"
FONT_DIR = ROOT / "scripts" / "fonts"

TEX_DIR.mkdir(parents=True, exist_ok=True)
ENV_DIR.mkdir(parents=True, exist_ok=True)
FONT_DIR.mkdir(parents=True, exist_ok=True)

HEADERS = {"User-Agent": "RainSoakedTokyo-AssetFetcher/1.0"}

# Curated CC0 photogrammetry textures from Poly Haven
POLYHAVEN_TEXTURES = [
    ("asphalt_02", "2k", ["Diffuse", "nor_gl", "Rough", "AO"]),
    ("asphalt_04", "2k", ["Diffuse", "nor_gl", "Rough"]),
    ("painted_metal_shutter", "2k", ["Diffuse", "nor_gl", "Rough", "Metal"]),
    ("rusted_shutter", "1k", ["Diffuse", "nor_gl", "Rough", "Metal"]),
    ("plastered_wall_02", "2k", ["Diffuse", "nor_gl", "Rough", "AO"]),
    ("concrete_wall_006", "2k", ["Diffuse", "nor_gl", "Rough", "AO"]),
    ("rectangular_facade_tiles", "2k", ["Diffuse", "nor_gl", "Rough"]),
    ("rectangular_facade_tiles_02", "1k", ["Diffuse", "nor_gl", "Rough"]),
    ("dark_wooden_planks", "2k", ["Diffuse", "nor_gl", "Rough"]),
    ("corrugated_iron_02", "1k", ["Diffuse", "nor_gl", "Rough", "Metal"]),
    ("brushed_concrete_03", "2k", ["Diffuse", "nor_gl", "Rough"]),
    ("brown_brick_02", "1k", ["Diffuse", "nor_gl", "Rough"]),
]

POLYHAVEN_HDRI = ("modern_evening_street", "1k")

# SIL OFL 1.1 authentic Japanese brush & mincho fonts from google/fonts
FONTS = {
    "YujiSyuku-Regular.ttf": "https://raw.githubusercontent.com/google/fonts/main/ofl/yujisyuku/YujiSyuku-Regular.ttf",
    "ShipporiMincho-Bold.ttf": "https://raw.githubusercontent.com/google/fonts/main/ofl/shipporimincho/ShipporiMincho-Bold.ttf",
    "NotoSansJP-Bold.ttf": "https://raw.githubusercontent.com/google/fonts/main/ofl/notosansjp/NotoSansJP%5Bwght%5D.ttf",
}

def fetch_json(url):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))

def download_file(url, dest: Path):
    if dest.exists() and dest.stat().st_size > 1000:
        return f"SKIP {dest.name}"
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=45) as resp:
        data = resp.read()
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)
    return f"OK   {dest.name} ({len(data)//1024} KB)"

def main():
    tasks = []
    manifest = {"textures": [], "environments": [], "fonts": []}

    print("Fetching Poly Haven file URLs...")
    for asset_id, res, maps in POLYHAVEN_TEXTURES:
        try:
            info = fetch_json(f"https://api.polyhaven.com/files/{asset_id}")
        except Exception as e:
            print(f"WARN failed metadata for {asset_id}: {e}")
            continue
        asset_dir = TEX_DIR / asset_id
        asset_dir.mkdir(parents=True, exist_ok=True)
        entry = {"id": asset_id, "license": "CC0", "source": f"https://polyhaven.com/a/{asset_id}", "files": {}}
        for map_key in maps:
            node = info.get(map_key)
            if not node:
                # Fallback check (e.g. 'arm' or 'rough_ao')
                continue
            res_node = node.get(res) or node.get("1k") or node.get("2k")
            if not res_node:
                continue
            # Prefer jpg for fast load & small size, fallback to png
            fmt = "jpg" if "jpg" in res_node else ("png" if "png" in res_node else next(iter(res_node.keys())))
            url = res_node[fmt]["url"]
            clean_name = {
                "Diffuse": f"albedo.{fmt}",
                "nor_gl": f"normal.{fmt}",
                "Rough": f"roughness.{fmt}",
                "AO": f"ao.{fmt}",
                "Metal": f"metalness.{fmt}",
            }[map_key]
            dest = asset_dir / clean_name
            tasks.append((url, dest))
            entry["files"][map_key] = f"assets/textures/pbr/{asset_id}/{clean_name}"
        manifest["textures"].append(entry)

    # Fetch Night HDRI
    hdri_id, hdri_res = POLYHAVEN_HDRI
    try:
        hinfo = fetch_json(f"https://api.polyhaven.com/files/{hdri_id}")
        hnode = hinfo.get("hdri", {}).get(hdri_res, {})
        if "hdr" in hnode:
            hurl = hnode["hdr"]["url"]
            hdest = ENV_DIR / f"{hdri_id}.hdr"
            tasks.append((hurl, hdest))
            manifest["environments"].append({
                "id": hdri_id,
                "license": "CC0",
                "source": f"https://polyhaven.com/a/{hdri_id}",
                "file": f"assets/environments/{hdri_id}.hdr"
            })
    except Exception as e:
        print(f"WARN HDRI metadata failed: {e}")

    # Fetch SIL OFL Japanese fonts
    for fname, furl in FONTS.items():
        tasks.append((furl, FONT_DIR / fname))
        manifest["fonts"].append({"file": fname, "license": "SIL OFL 1.1", "source": furl})

    print(f"Downloading {len(tasks)} files in parallel...")
    with ThreadPoolExecutor(max_workers=8) as ex:
        for res_msg in ex.map(lambda t: safe_download(*t), tasks):
            print(" ", res_msg)

    # Write license documentation
    lic_lines = [
        "# Asset Sources & Licenses\n",
        "All external photogrammetry PBR textures and HDRIs bundled in `public/assets/` are sourced from **Poly Haven** under the **CC0 1.0 Universal (Public Domain)** license.\n",
        "## Photogrammetry PBR Textures (CC0)\n",
    ]
    for t in manifest["textures"]:
        lic_lines.append(f"- **{t['id']}** — {t['license']} ({t['source']})")
    lic_lines.append("\n## Environment Maps (CC0)\n")
    for e in manifest["environments"]:
        lic_lines.append(f"- **{e['id']}** — {e['license']} ({e['source']})")
    lic_lines.append("\n## Typography Used for Baked Signage Textures (SIL OFL 1.1)\n")
    for f in manifest["fonts"]:
        lic_lines.append(f"- **{f['file']}** — {f['license']}")
    lic_lines.append("\n## 3D Models & Signage\n- All `.glb` models in `public/assets/` were authored specifically for this project in Blender 5.2 LTS (`scripts/build_blender_assets.py`).\n- All Japanese signage, menus, lanterns, and vending machine displays were authored specifically for this project (`scripts/generate_signage.py`).\n")
    (ROOT / "public" / "assets" / "ASSET_LICENSES.md").write_text("\n".join(lic_lines), encoding="utf-8")
    print("Done! Asset license manifest written.")

def safe_download(url, dest):
    try:
        return download_file(url, dest)
    except Exception as e:
        return f"FAIL {dest.name}: {e}"

if __name__ == "__main__":
    main()
