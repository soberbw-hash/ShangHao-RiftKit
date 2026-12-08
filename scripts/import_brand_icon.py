from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw
import shutil

ROOT = Path(r"C:\Users\sober\.gemini\antigravity\scratch\ShangHao-LoL")
SRC_IMG = Path(r"C:\Users\sober\.gemini\antigravity\brain\3807301a-0b90-4280-ae3b-17772ac9b1a6\.user_uploaded\media_1796656133782_2c64ef93.jpg")

BRAND_DIR = ROOT / "assets" / "brand"
BRAND_DIR.mkdir(parents=True, exist_ok=True)
MASTER_JPG = BRAND_DIR / "riftkit-icon-master.jpg"
if SRC_IMG.exists():
    shutil.copy2(SRC_IMG, MASTER_JPG)

img = Image.open(MASTER_JPG).convert("RGBA")
w, h = img.size
px = img.load()

# 1. 找到外围亮区边界并向内微缩，裁掉最外层黑边
xs, ys = [], []
for y in range(h):
    for x in range(w):
        r, g, b, _ = px[x, y]
        if max(r, g, b) > 30:
            xs.append(x)
            ys.append(y)

inset = 10
min_x, max_x = min(xs) + inset, max(xs) - inset
min_y, max_y = min(ys) + inset, max(ys) - inset
cropped = img.crop((min_x, min_y, max_x + 1, max_y + 1))

# 2. 放缩至 1024x1024 并用贴合圆角曲率的超椭圆遮罩（24.2% 圆角）叠加边缘暗角清理，彻底消除四角黑边
size = 1024
sq = cropped.resize((size, size), Image.Resampling.LANCZOS)
sq_px = sq.load()

# Flood-fill exterior near-black pixels from all 4 corners before rounding
visited = [[False] * size for _ in range(size)]
q = deque()
for cx, cy in [(0, 0), (size - 1, 0), (0, size - 1), (size - 1, size - 1)]:
    q.append((cx, cy))
    visited[cy][cx] = True

while q:
    x, y = q.popleft()
    r, g, b, _ = sq_px[x, y]
    if max(r, g, b) <= 34:
        sq_px[x, y] = (0, 0, 0, 0)
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < size and 0 <= ny < size and not visited[ny][nx]:
                visited[ny][nx] = True
                q.append((nx, ny))

# Intersect with crisp smooth 4x-supersampled squircle alpha mask
mask = Image.new("L", (size * 4, size * 4), 0)
draw = ImageDraw.Draw(mask)
radius = int(size * 4 * 0.242)
draw.rounded_rectangle((0, 0, size * 4 - 1, size * 4 - 1), radius=radius, fill=255)
mask = mask.resize((size, size), Image.Resampling.LANCZOS)

alpha = sq.getchannel("A")
a_px = alpha.load()
m_px = mask.load()
for y in range(size):
    for x in range(size):
        a_px[x, y] = min(a_px[x, y], m_px[x, y])
sq.putalpha(alpha)

sq.save(BRAND_DIR / "riftkit-icon-1024.png", "PNG", optimize=True)
sq.resize((512, 512), Image.Resampling.LANCZOS).save(ROOT / "public" / "icon.png", "PNG", optimize=True)
sq.resize((256, 256), Image.Resampling.LANCZOS).save(ROOT / "src-tauri" / "icons" / "icon.png", "PNG", optimize=True)
sq.resize((32, 32), Image.Resampling.LANCZOS).save(ROOT / "src-tauri" / "icons" / "32x32.png", "PNG", optimize=True)
sq.resize((128, 128), Image.Resampling.LANCZOS).save(ROOT / "src-tauri" / "icons" / "128x128.png", "PNG", optimize=True)
sq.resize((256, 256), Image.Resampling.LANCZOS).save(ROOT / "src-tauri" / "icons" / "128x128@2x.png", "PNG", optimize=True)
sq.resize((256, 256), Image.Resampling.LANCZOS).save(
    ROOT / "src-tauri" / "icons" / "icon.ico",
    format="ICO",
    sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
)
print(f"Processed icon cropped=({min_x},{min_y})-({max_x},{max_y}) -> zero-black-corner PNG + ICO OK")
