#!/usr/bin/env python3
"""Generate 4 atmospheric JRPG pixel-art scenic map backgrounds (480x270) for Acts 1-4."""
import math
import os
import random
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAP_DIR = os.path.join(ROOT, "public", "assets", "maps")
RAW_DIR = os.path.join(ROOT, "assets_raw")

os.makedirs(MAP_DIR, exist_ok=True)
os.makedirs(RAW_DIR, exist_ok=True)

W, H = 480, 270


def vgrad(draw: ImageDraw.ImageDraw, stops):
    for y in range(H):
        t = y / (H - 1)
        idx = 0
        while idx < len(stops) - 2 and t > stops[idx + 1][0]:
            idx += 1
        t0, c0 = stops[idx]
        t1, c1 = stops[idx + 1]
        f = max(0.0, min(1.0, (t - t0) / max(1e-5, t1 - t0)))
        col = tuple(int(c0[k] + (c1[k] - c0[k]) * f) for k in range(3))
        draw.line([(0, y), (W, y)], fill=col)


def draw_courtyard() -> Image.Image:
    """Act 1: 765 剧场暴走游园庭院 - warm sunlit parchment-gold courtyard with distant coastal cliff & theater banners."""
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    vgrad(d, [
        (0.0, (218, 228, 245)),
        (0.38, (248, 224, 186)),
        (0.62, (238, 198, 146)),
        (1.0, (214, 178, 130)),
    ])

    # Distant sparkling sea horizon & steep Chupacabra coastal cliff (right)
    d.rectangle([0, 145, W, 178], fill=(154, 194, 218))
    for sx in range(20, 310, 18):
        d.line([(sx, 154 + (sx % 3) * 4), (sx + 8, 154 + (sx % 3) * 4)], fill=(235, 246, 255))
    cliff_poly = [(315, 175), (345, 118), (372, 114), (398, 92), (435, 96), (480, 74), (480, 178)]
    d.polygon(cliff_poly, fill=(148, 124, 108))
    d.polygon([(398, 92), (435, 96), (480, 74), (480, 118), (410, 128)], fill=(176, 148, 126))

    # Distant rolling green park hills
    d.polygon([(0, 178), (0, 142), (90, 132), (195, 148), (310, 138), (395, 178)], fill=(138, 172, 118))

    # Theater stone courtyard promenade & warm flagstones
    d.rectangle([0, 174, W, H], fill=(228, 204, 166))
    d.rectangle([0, 172, W, 176], fill=(168, 128, 94))
    for gy in range(186, H, 18):
        d.line([(0, gy), (W, gy)], fill=(208, 180, 142))
        offset = 14 if ((gy // 18) % 2) else 0
        for gx in range(offset, W, 32):
            d.line([(gx, gy), (gx, min(H, gy + 18))], fill=(208, 180, 142))

    # Theater arches on left
    for ax in (14, 72):
        d.rectangle([ax, 76, ax + 44, 174], fill=(158, 52, 74))
        d.rectangle([ax + 4, 82, ax + 40, 174], fill=(242, 224, 188))
        d.pieslice([ax + 4, 82, ax + 40, 118], 180, 360, fill=(122, 34, 54))
    d.rectangle([0, 62, 132, 80], fill=(132, 38, 60))
    d.rectangle([0, 60, 132, 65], fill=(238, 188, 78))

    # Overhead tri-color festival bunting across courtyard
    flags = [(232, 78, 122), (76, 165, 232), (242, 198, 68)]
    for i, fx in enumerate(range(12, W - 12, 22)):
        sag = int(math.sin((fx / W) * math.pi) * 20)
        y0 = 14 + sag
        d.polygon([(fx, y0), (fx + 14, y0), (fx + 7, y0 + 14)], fill=flags[i % 3])
    return img


def draw_tokusatsu() -> Image.Image:
    """Act 2: 星光特摄都市 - twilight neon skyline & sweeping hero searchlights."""
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    vgrad(d, [
        (0.0, (14, 22, 54)),
        (0.55, (28, 44, 92)),
        (1.0, (18, 28, 58)),
    ])

    rng = random.Random(202)
    for _ in range(42):
        d.point((rng.randint(0, W - 1), rng.randint(4, 110)), fill=(210, 228, 255))

    # Twin sweeping searchlights
    for ox, shift, col in [(135, 65, (64, 138, 214)), (345, -75, (224, 182, 72))]:
        # Soft translucent beam blended manually with base sky
        for y in range(0, 195):
            half_w = 8 + (195 - y) * 0.28
            cx = ox + ((195 - y) / 195.0) * shift
            x1 = max(0, int(cx - half_w))
            x2 = min(W - 1, int(cx + half_w))
            for x in range(x1, x2, 2):
                px = img.getpixel((x, y))
                blend = tuple(min(255, int(px[k] * 0.84 + col[k] * 0.16)) for k in range(3))
                img.putpixel((x, y), blend)

    # Skyline buildings
    x = 0
    idx = 0
    while x < W:
        bw = 26 + ((idx * 19) % 30)
        bh = 65 + ((idx * 43) % 95)
        y_top = 198 - bh
        body = (18, 26, 56) if idx % 2 == 0 else (24, 34, 72)
        d.rectangle([x, y_top, x + bw - 2, 198], fill=body)
        win_col = (94, 196, 255) if idx % 3 == 0 else (255, 118, 166) if idx % 3 == 1 else (255, 222, 112)
        for wy in range(y_top + 8, 190, 9):
            for wx in range(x + 4, x + bw - 6, 7):
                if (wx + wy + idx) % 5 != 0:
                    d.rectangle([wx, wy, wx + 3, wy + 4], fill=win_col)
        x += bw
        idx += 1

    # Elevated highway deck + city plaza floor
    d.rectangle([0, 196, W, H], fill=(16, 22, 46))
    d.rectangle([0, 194, W, 198], fill=(76, 181, 255))
    for rx in range(18, W, 44):
        d.rectangle([rx, 206, rx + 20, 210], fill=(255, 216, 77))
    return img


def draw_castle() -> Image.Image:
    """Act 3: 剑与魔法魔王城 - crimson full moon over Demon Queen's gothic spires."""
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    vgrad(d, [
        (0.0, (24, 8, 28)),
        (0.55, (56, 18, 48)),
        (1.0, (22, 8, 24)),
    ])

    rng = random.Random(303)
    for _ in range(36):
        d.point((rng.randint(0, W - 1), rng.randint(6, 130)), fill=(255, 215, 225))

    # Crimson Full Moon + halo
    mx, my = 250, 86
    d.ellipse([mx - 58, my - 58, mx + 58, my + 58], fill=(92, 24, 52))
    d.ellipse([mx - 40, my - 40, mx + 40, my + 40], fill=(238, 92, 126))
    d.ellipse([mx - 34, my - 34, mx + 34, my + 34], fill=(255, 132, 152))

    # Distant jagged mountains
    d.polygon([(0, 210), (0, 158), (75, 126), (145, 168), (225, 134), (315, 166), (400, 122), (W, 154), (W, 210)], fill=(38, 12, 34))

    # Demon Castle Spires Silhouette (centered around moon)
    spires = [(184, 78, 22), (222, 54, 34), (274, 46, 38), (326, 74, 24)]
    for sx, sy, sw in spires:
        d.rectangle([sx, sy + 28, sx + sw, 212], fill=(24, 10, 28))
        d.polygon([(sx - 4, sy + 28), (sx + sw // 2, sy), (sx + sw + 4, sy + 28)], fill=(44, 16, 46))
        # Glowing violet stained window
        d.rectangle([sx + sw // 2 - 4, sy + 44, sx + sw // 2 + 4, sy + 64], fill=(214, 112, 255))

    # Battlement stone terrace floor
    d.rectangle([0, 206, W, H], fill=(28, 10, 28))
    for bx in range(0, W, 32):
        d.rectangle([bx, 194, bx + 18, 208], fill=(42, 16, 42))
    return img


def draw_rift() -> Image.Image:
    """Act 4: 765 时空裂隙 - cosmic prism energy ribbons & shattered stage pillars."""
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    vgrad(d, [
        (0.0, (12, 7, 34)),
        (0.5, (38, 18, 86)),
        (1.0, (14, 8, 38)),
    ])

    rng = random.Random(404)
    for i in range(70):
        c = (255, 255, 255) if i % 3 else (186, 156, 255)
        d.point((rng.randint(0, W - 1), rng.randint(4, H - 4)), fill=c)

    # Tri-color cosmic ribbons weaving across void
    ribbons = [
        (78, (255, 92, 147)),
        (112, (76, 181, 255)),
        (146, (255, 216, 77)),
    ]
    for base_y, col in ribbons:
        pts = []
        for x in range(0, W + 8, 8):
            y = base_y + int(math.sin(x * 0.02 + base_y) * 26)
            pts.append((x, y))
        for i in range(len(pts) - 1):
            d.line([pts[i], pts[i + 1]], fill=col, width=4)

    # Concentric dimensional portal rings in center
    for rad, col in [(76, (162, 112, 255)), (52, (255, 118, 178)), (30, (255, 224, 102))]:
        d.ellipse([240 - rad * 2, 128 - rad // 2, 240 + rad * 2, 128 + rad // 2], outline=col, width=2)

    # Floating broken stage pillars
    for px, py, pw, ph in [(36, 132, 24, 72), (82, 164, 18, 52), (384, 148, 22, 66), (428, 118, 26, 80)]:
        d.rectangle([px, py, px + pw, py + ph], fill=(34, 22, 68), outline=(146, 122, 218))
        d.rectangle([px - 4, py - 5, px + pw + 4, py + 2], fill=(64, 48, 112))
    return img


MAPS = {
    "courtyard": draw_courtyard,
    "tokusatsu": draw_tokusatsu,
    "castle": draw_castle,
    "rift": draw_rift,
}


def main():
    previews = []
    for key, fn in MAPS.items():
        img = fn()
        out_path = os.path.join(MAP_DIR, f"{key}.png")
        img.save(out_path)
        previews.append((key, img))

    sheet = Image.new("RGB", (W * 2 + 24, H * 2 + 24), (18, 14, 34))
    d = ImageDraw.Draw(sheet)
    for idx, (key, img) in enumerate(previews):
        r, c = divmod(idx, 2)
        x0, y0 = 8 + c * (W + 8), 8 + r * (H + 8)
        sheet.paste(img, (x0, y0))
        d.rectangle([x0 + 6, y0 + 6, x0 + 130, y0 + 24], fill=(14, 10, 28))
        d.text((x0 + 12, y0 + 9), key.upper(), fill=(255, 225, 90))

    sheet_path = os.path.join(RAW_DIR, "map_backgrounds_sheet.png")
    sheet.save(sheet_path)
    print("Generated 4 Act map background PNGs.")


if __name__ == "__main__":
    main()
