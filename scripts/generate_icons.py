import math
import os
import struct
import zlib


def clamp(v: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return lo if v < lo else (hi if v > hi else v)


def mix(a: tuple[float, float, float], b: tuple[float, float, float], t: float) -> tuple[float, float, float]:
    t = clamp(t)
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)


def sd_rounded_box(px: float, py: float, bx: float, by: float, r: float) -> float:
    qx = abs(px) - bx + r
    qy = abs(py) - by + r
    return math.hypot(max(qx, 0.0), max(qy, 0.0)) + min(max(qx, qy), 0.0) - r


def sd_box(px: float, py: float, cx: float, cy: float, hw: float, hh: float) -> float:
    dx = abs(px - cx) - hw
    dy = abs(py - cy) - hh
    return math.hypot(max(dx, 0.0), max(dy, 0.0)) + min(max(dx, dy), 0.0)


def sd_lol_monogram(nx: float, ny: float) -> float:
    """Sculpted LOL-inspired serif/chamfered L + subtle hextech notch in normalized [-1, 1] space."""
    # Vertical stem of L
    d_stem = sd_box(nx, ny, -0.14, 0.0, 0.135, 0.44)
    # Bottom foot of L
    d_foot = sd_box(nx, ny, 0.08, 0.325, 0.34, 0.115)
    # Top serif flare
    d_top_serif = sd_box(nx, ny, -0.18, -0.39, 0.20, 0.055)
    # Bottom right angled/serif tip
    d_end_serif = sd_box(nx, ny, 0.37, 0.275, 0.06, 0.14)
    return min(d_stem, d_foot, d_top_serif, d_end_serif)


def sample_pixel(nx: float, ny: float) -> tuple[float, float, float, float]:
    # Outer squircle badge: radius 0.86, corner 0.28
    d_outer = sd_rounded_box(nx, ny, 0.86, 0.86, 0.28)
    if d_outer > 0.015:
        return (0.0, 0.0, 0.0, 0.0)

    # Outer edge alpha (AA)
    alpha = clamp(1.0 - d_outer / 0.015)

    # Deep Hextech Sapphire + Ice-Blue background gradient
    t_bg = (nx + ny + 1.72) / 3.44
    deep_top = (15.0, 38.0, 74.0)      # #0F264A
    deep_mid = (22.0, 66.0, 128.0)     # #164280
    ice_bot = (47.0, 118.0, 212.0)     # #2F76D4
    col = mix(deep_top, deep_mid, clamp(t_bg * 1.3))
    col = mix(col, ice_bot, clamp((t_bg - 0.35) * 1.4))

    # Subtle radial hextech cyan glow behind L
    r_center = math.hypot(nx * 0.9, ny * 0.9)
    glow = math.exp(-r_center * r_center * 3.8)
    col = mix(col, (77.0, 168.0, 255.0), glow * 0.48)

    # Inner octagonal/hextech gold rim ring
    oct_dist = max(abs(nx), abs(ny), (abs(nx) + abs(ny)) * 0.7071) - 0.71
    if abs(oct_dist) < 0.032:
        rim_t = 1.0 - abs(oct_dist) / 0.032
        gold_rim = mix((200.0, 155.0, 60.0), (245.0, 218.0, 130.0), clamp(0.5 - ny * 0.6))
        col = mix(col, gold_rim, rim_t * 0.85)

    # Outer crisp ice-blue specular rim
    if d_outer > -0.055:
        edge_t = clamp((d_outer + 0.055) / 0.055)
        rim_col = mix((135.0, 204.0, 255.0), (240.0, 248.0, 255.0), clamp(0.6 - ny * 0.5))
        col = mix(col, rim_col, edge_t * 0.72)

    # Gold L monogram with drop shadow & metallic bevel
    d_shadow = sd_lol_monogram(nx - 0.025, ny - 0.04)
    if d_shadow < 0.04:
        sh_t = clamp(1.0 - d_shadow / 0.04)
        col = mix(col, (6.0, 14.0, 28.0), sh_t * 0.52)

    d_l = sd_lol_monogram(nx, ny)
    if d_l < 0.015:
        l_cov = clamp(1.0 - d_l / 0.015)
        gold_hi = (252.0, 232.0, 166.0)   # #FCE8A6
        gold_mid = (212.0, 166.0, 68.0)   # #D4A644
        gold_low = (146.0, 102.0, 32.0)   # #926620
        bevel_t = clamp((ny + 0.45) / 0.90)
        l_col = mix(gold_hi, gold_mid, clamp(bevel_t * 1.25))
        l_col = mix(l_col, gold_low, clamp((bevel_t - 0.55) * 1.9))
        # Inner bevel highlight
        if d_l > -0.028:
            l_col = mix(l_col, (255.0, 246.0, 210.0), 0.35)
        col = mix(col, l_col, l_cov)

    return (col[0], col[1], col[2], alpha * 255.0)


def make_png(size: int, ss: int = 3) -> bytes:
    rows = []
    inv = 1.0 / size
    sub_step = 1.0 / ss
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            r_sum = g_sum = b_sum = a_sum = 0.0
            for sy in range(ss):
                for sx in range(ss):
                    u = (x + (sx + 0.5) * sub_step) * inv
                    v = (y + (sy + 0.5) * sub_step) * inv
                    nx = u * 2.0 - 1.0
                    ny = v * 2.0 - 1.0
                    r, g, b, a = sample_pixel(nx, ny)
                    r_sum += r
                    g_sum += g
                    b_sum += b
                    a_sum += a
            cnt = ss * ss
            row.extend((
                int(clamp(r_sum / cnt, 0, 255)),
                int(clamp(g_sum / cnt, 0, 255)),
                int(clamp(b_sum / cnt, 0, 255)),
                int(clamp(a_sum / cnt, 0, 255)),
            ))
        rows.append(bytes(row))
    raw = b"".join(rows)

    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


def make_multi_ico(sizes: list[int]) -> bytes:
    images = [(s, make_png(s, ss=3 if s <= 64 else 2)) for s in sizes]
    header = struct.pack("<HHH", 0, 1, len(images))
    entries = bytearray()
    offset = 6 + 16 * len(images)
    for s, data in images:
        dim = s if s < 256 else 0
        entries.extend(struct.pack("<BBBBHHII", dim, dim, 0, 0, 1, 32, len(data), offset))
        offset += len(data)
    return header + bytes(entries) + b"".join(d for _, d in images)


root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
icons_dir = os.path.join(root, "src-tauri", "icons")
public_dir = os.path.join(root, "public")
os.makedirs(icons_dir, exist_ok=True)
os.makedirs(public_dir, exist_ok=True)

png256 = make_png(256, ss=2)
with open(os.path.join(icons_dir, "icon.png"), "wb") as f:
    f.write(png256)
with open(os.path.join(public_dir, "icon.png"), "wb") as f:
    f.write(png256)

ico_bytes = make_multi_ico([16, 32, 48, 64, 256])
with open(os.path.join(icons_dir, "icon.ico"), "wb") as f:
    f.write(ico_bytes)

print("Generated Hextech Gold-L + Ice-Blue icon.png (256x256) and multi-size icon.ico!")
