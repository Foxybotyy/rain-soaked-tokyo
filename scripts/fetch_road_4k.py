import json
import urllib.request
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

ROOT = Path(r"C:\Users\badfo\.gemini\antigravity\scratch\rain-soaked-tokyo")
TEX_DIR = ROOT / "public" / "assets" / "textures" / "pbr"
HEADERS = {"User-Agent": "RainSoakedTokyo-RoadUpgrade/2.0"}

# Upgrade primary road asphalt to 4K photogrammetry + Displacement/Height + AO + secondary repair & micro-aggregate sets
ROAD_ASSETS = [
    ("asphalt_02", "4k", ["Diffuse", "nor_gl", "Rough", "AO", "Displacement"]),
    ("asphalt_04", "4k", ["Diffuse", "nor_gl", "Rough", "AO", "Displacement"]),
    ("asphalt_06", "2k", ["Diffuse", "nor_gl", "Rough", "AO", "Displacement"]),
    ("asphalt_07", "2k", ["Diffuse", "nor_gl", "Rough", "Displacement"]),
    ("brushed_concrete_03", "2k", ["AO", "Displacement"]),
]

NAME_MAP = {
    "Diffuse": "albedo",
    "nor_gl": "normal",
    "Rough": "roughness",
    "AO": "ao",
    "Displacement": "height",
}

def fetch_json(url):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.loads(r.read().decode("utf-8"))

def download(url, dest: Path, force=False):
    if dest.exists() and not force and dest.stat().st_size > 1000:
        return f"SKIP {dest.parent.name}/{dest.name}"
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=60) as r:
        data = r.read()
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)
    return f"OK   {dest.parent.name}/{dest.name} ({len(data)//1024} KB)"

def main():
    tasks = []
    for asset_id, res, maps in ROAD_ASSETS:
        info = fetch_json(f"https://api.polyhaven.com/files/{asset_id}")
        out_dir = TEX_DIR / (f"{asset_id}_4k" if res == "4k" else asset_id)
        for m in maps:
            node = info.get(m)
            if not node:
                continue
            rnode = node.get(res) or node.get("2k") or node.get("1k")
            if not rnode:
                continue
            fmt = "jpg" if "jpg" in rnode else ("png" if "png" in rnode else next(iter(rnode.keys())))
            url = rnode[fmt]["url"]
            dest = out_dir / f"{NAME_MAP[m]}.{fmt}"
            # Convert PNG height/ao to JPG only if huge? Keep native jpg/png cleanly — check extensions
            tasks.append((url, dest, True if res == "4k" else False))

    print(f"Downloading {len(tasks)} 4K/2K photogrammetry road PBR + Height maps...")
    with ThreadPoolExecutor(max_workers=6) as ex:
        for msg in ex.map(lambda t: safe_dl(*t), tasks):
            print(" ", msg)

    # Update ASSET_LICENSES.md to list asphalt_06 and asphalt_07 (all CC0 Poly Haven)
    lic_path = ROOT / "public" / "assets" / "ASSET_LICENSES.md"
    txt = lic_path.read_text(encoding="utf-8")
    additions = [
        "- **asphalt_02 (4K + Displacement)** — CC0 (https://polyhaven.com/a/asphalt_02)",
        "- **asphalt_04 (4K + Displacement)** — CC0 (https://polyhaven.com/a/asphalt_04)",
        "- **asphalt_06 (2K + Displacement)** — CC0 (https://polyhaven.com/a/asphalt_06)",
        "- **asphalt_07 (2K + Displacement)** — CC0 (https://polyhaven.com/a/asphalt_07)",
    ]
    for line in additions:
        if line not in txt:
            txt = txt.replace("## Environment Maps (CC0)", line + "\n\n## Environment Maps (CC0)")
    lic_path.write_text(txt, encoding="utf-8")
    print("Done! 4K photogrammetry road assets ready.")

def safe_dl(url, dest, force):
    try:
        return download(url, dest, force)
    except Exception as e:
        return f"FAIL {dest}: {e}"

if __name__ == "__main__":
    main()
