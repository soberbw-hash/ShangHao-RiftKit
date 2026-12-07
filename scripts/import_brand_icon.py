from pathlib import Path
from PIL import Image, ImageDraw
import shutil

ROOT = Path(r"C:\Users\sober\.gemini\antigravity\scratch\ShangHao-LoL")
SRC_IMG = Path(r"C:\Users\sober\.gemini\antigravity\brain\3807301a-0b90-4280-ae3b-17772ac9b1a6\.user_uploaded\media_1796653245755_bd746fee.jpg")

BRAND_DIR = ROOT / "assets" / "brand"
BRAND_DIR.mkdir(parents=True, exist_ok=True)
MASTER_JPG = BRAND_DIR / "riftkit-icon-master.jpg"
shutil.copy2(SRC_IMG, MASTER_JPG)

img = Image.open(MASTER_JPG).convert("RGBA")
w, h = img.size
px = img.load()

# Detect bounding box of bright squircle interior and inset slightly to remove dark outer rim
xs, ys = [], []
for y in range(h):
    for x in range(w):
        r, g, b, _ = px[x, y]
        if r > 28 or g > 28 or b > 28:
            xs.append(x)
            ys.append(y)

inset = 8
min_x, max_x = min(xs) + inset, max(xs) - inset
min_y, max_y = min(ys) + inset, max(ys) - inset
cropped = img.crop((min_x, min_y, max_x + 1, max_y + 1))

# Resize to 1024x1024 master PNG and apply crisp squircle alpha mask (22.5% corner radius)
size = 1024
sq = cropped.resize((size, size), Image.Resampling.LANCZOS)
mask = Image.new("L", (size * 4, size * 4), 0)
draw = ImageDraw.Draw(mask)
radius = int(size * 4 * 0.225)
draw.rounded_rectangle((0, 0, size * 4 - 1, size * 4 - 1), radius=radius, fill=255)
mask = mask.resize((size, size), Image.Resampling.LANCZOS)
sq.putalpha(mask)

sq.save(BRAND_DIR / "riftkit-icon-1024.png", "PNG")
sq.resize((512, 512), Image.Resampling.LANCZOS).save(ROOT / "public" / "icon.png", "PNG")
sq.resize((256, 256), Image.Resampling.LANCZOS).save(ROOT / "src-tauri" / "icons" / "icon.png", "PNG")
sq.resize((32, 32), Image.Resampling.LANCZOS).save(ROOT / "src-tauri" / "icons" / "32x32.png", "PNG")
sq.resize((128, 128), Image.Resampling.LANCZOS).save(ROOT / "src-tauri" / "icons" / "128x128.png", "PNG")
sq.resize((256, 256), Image.Resampling.LANCZOS).save(ROOT / "src-tauri" / "icons" / "128x128@2x.png", "PNG")
sq.resize((256, 256), Image.Resampling.LANCZOS).save(
    ROOT / "src-tauri" / "icons" / "icon.ico",
    format="ICO",
    sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
)
print(f"Processed icon cropped=({min_x},{min_y})-({max_x},{max_y}) -> master + public + src-tauri/icons OK")
