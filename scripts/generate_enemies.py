#!/usr/bin/env python3
"""Generate crisp dark-outlined pixel-art PNG sprites for all 16 enemies & bosses."""

from __future__ import annotations

from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance, ImageFont

from pixel_utils import BBox, add_outline, clean_stray_pixels, pixelize_crisp, remove_white_bg

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "assets" / "sprites" / "enemies"
RAW_ENEMIES_DIR = ROOT / "assets_raw" / "enemies"
GENERATED_DIR = ROOT / "assets_raw" / "resources" / "enemies" / "generated"
CONTACT_SHEET = ROOT / "assets_raw" / "enemies_contact_sheet.png"

OUTLINE = (22, 16, 36, 255)


def load_generated_enemy_rgba(path: Path) -> Image.Image:
    """Flood-fill remove solid white background, enclosed outline pockets, and 2px light halo."""
    img = Image.open(path).convert("RGBA")
    w, h = img.size
    px = img.load()
    corners = [px[0, 0], px[w - 1, 0], px[0, h - 1], px[w - 1, h - 1]]
    if all(c[3] < 24 for c in corners):
        for y in range(h):
            for x in range(w):
                if px[x, y][3] < 24:
                    px[x, y] = (0, 0, 0, 0)
        return img

    bg = tuple(sum(c[i] for c in corners) // 4 for i in range(3))

    def bg_dist(r: int, g: int, b: int) -> float:
        return ((r - bg[0]) ** 2 + (g - bg[1]) ** 2 + (b - bg[2]) ** 2) ** 0.5

    def is_bg_candidate(r: int, g: int, b: int) -> bool:
        return bg_dist(r, g, b) <= 46.0 or (min(r, g, b) >= 225 and max(r, g, b) - min(r, g, b) <= 24)

    visited = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if not visited[y][x] and is_bg_candidate(r, g, b):
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            r, g, b, _ = px[x, y]
            if not visited[y][x] and is_bg_candidate(r, g, b):
                visited[y][x] = True
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                r, g, b, _ = px[nx, ny]
                if is_bg_candidate(r, g, b):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    vis2 = [[False] * w for _ in range(h)]
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a > 0 and not vis2[y][x] and bg_dist(r, g, b) <= 18.0:
                comp: list[tuple[int, int]] = []
                neighbors: list[tuple[int, int, int]] = []
                q2: deque[tuple[int, int]] = deque([(x, y)])
                vis2[y][x] = True
                while q2:
                    cx, cy = q2.popleft()
                    comp.append((cx, cy))
                    for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                        if not (0 <= nx < w and 0 <= ny < h) or px[nx, ny][3] == 0:
                            continue
                        nr, ng, nb, _ = px[nx, ny]
                        if bg_dist(nr, ng, nb) <= 22.0:
                            if not vis2[ny][nx]:
                                vis2[ny][nx] = True
                                q2.append((nx, ny))
                        else:
                            neighbors.append((nr, ng, nb))
                if len(comp) >= 350 and neighbors:
                    avg_d = sum(bg_dist(*px[cx, cy][:3]) for cx, cy in comp) / len(comp)
                    dark_ratio = sum(1 for nr, ng, nb in neighbors if max(nr, ng, nb) < 120) / len(neighbors)
                    if avg_d <= 14.0 and dark_ratio >= 0.72:
                        for cx, cy in comp:
                            px[cx, cy] = (0, 0, 0, 0)

    for _ in range(2):
        to_clear: list[tuple[int, int]] = []
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                if any(px[x + dx, y + dy][3] == 0 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    if bg_dist(r, g, b) <= 78.0:
                        to_clear.append((x, y))
        if not to_clear:
            break
        for x, y in to_clear:
            px[x, y] = (0, 0, 0, 0)
    return img


def pixelize_generated_sprite(img: Image.Image, size: int, pad: int) -> Image.Image:
    bbox = img.getbbox()
    if bbox is None:
        return Image.new("RGBA", (size, size), (0, 0, 0, 0))
    crop = img.crop(bbox)
    cw, ch = crop.size
    avail = size - pad * 2
    scale = min(avail / cw, avail / ch)
    nw = max(1, round(cw * scale))
    nh = max(1, round(ch * scale))

    small = crop.resize((nw, nh), Image.Resampling.BOX)
    spx = small.load()
    for y in range(nh):
        for x in range(nw):
            r, g, b, a = spx[x, y]
            spx[x, y] = (r, g, b, 255) if a >= 115 else (0, 0, 0, 0)

    rgb = ImageEnhance.Color(small.convert("RGB")).enhance(1.05)
    rgb = ImageEnhance.Contrast(rgb).enhance(1.04)
    alpha = small.getchannel("A")
    quantized = (
        rgb.quantize(colors=64, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
        .convert("RGBA")
    )
    quantized.putalpha(alpha)

    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ox = (size - nw) // 2
    oy = size - nh - pad
    canvas.paste(quantized, (ox, oy), quantized)
    canvas = clean_stray_pixels(canvas, max_size=2)
    return add_outline(canvas, outline_col=OUTLINE)


def draw_generated_enemy(filename: str, size: int, pad: int) -> Image.Image:
    src = load_generated_enemy_rgba(GENERATED_DIR / filename)
    return pixelize_generated_sprite(src, size, pad=pad)


def draw_raw_enemy(
    rel_path: str,
    size: int,
    colors: int = 48,
    pad: int = 1,
    pocket_bboxes: list[BBox] | None = None,
    exclude_bboxes: list[BBox] | None = None,
) -> Image.Image:
    cleaned = remove_white_bg(
        RAW_ENEMIES_DIR / rel_path,
        pocket_bboxes=pocket_bboxes,
        exclude_bboxes=exclude_bboxes,
    )
    return pixelize_crisp(
        cleaned,
        size=size,
        colors=colors,
        pad_x=pad,
        pad_top=pad,
        pad_bottom=pad,
        outline_col=OUTLINE,
    )


GENERATORS = [
    ("akane_doll", 64, lambda: draw_raw_enemy("akanechan_nuigurumi.png", 64, colors=48)),
    ("mini_chupa", 64, lambda: draw_raw_enemy("mini_chupa.png", 64, colors=48)),
    ("gyokai_trooper", 64, lambda: draw_generated_enemy("gyokai_trooper.png", 64, pad=1)),
    ("destrudo_grunt", 64, lambda: draw_generated_enemy("destrudo_grunt.png", 64, pad=1)),
    ("dark_sailor", 64, lambda: draw_raw_enemy("enemy-idols/sayoko.png", 64, colors=48)),
    (
        "death_chuppa",
        64,
        lambda: draw_raw_enemy(
            "death_chupa.png",
            64,
            colors=48,
            # Preserve white oval mouth
            exclude_bboxes=[(440, 490, 535, 560)],
        ),
    ),
    ("grimoire_mimic", 64, lambda: draw_generated_enemy("grimoire_mimic.png", 64, pad=1)),
    ("giroppon_golem", 64, lambda: draw_generated_enemy("giroppon_golem.png", 64, pad=1)),
    ("four_kings_shadow", 64, lambda: draw_raw_enemy("enemy-idols/arisa.png", 64, colors=48)),
    ("escape_error", 64, lambda: draw_generated_enemy("escape_error.png", 64, pad=1)),
    ("noise_phantom", 64, lambda: draw_generated_enemy("noise_phantom.png", 64, pad=1)),
    ("akane_doll_mk2", 64, lambda: draw_raw_enemy("akanechan_mk2.png", 64, colors=48)),
    (
        "boss_chupacabra",
        96,
        lambda: draw_raw_enemy(
            "boss_chupa.png",
            96,
            colors=56,
            # Clear halo gap while preserving white oval mouth
            pocket_bboxes=[(510, 160, 845, 220)],
            exclude_bboxes=[(470, 490, 550, 545)],
        ),
    ),
    ("boss_destraon", 96, lambda: draw_generated_enemy("boss_destraon.png", 96, pad=2)),
    ("boss_demon_queen", 96, lambda: draw_raw_enemy("enemy-idols/tomoka.png", 96, colors=56)),
    ("boss_million_phantom", 96, lambda: draw_generated_enemy("boss_million_phantom.png", 96, pad=2)),
]


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    CONTACT_SHEET.parent.mkdir(parents=True, exist_ok=True)

    cols, rows = 4, 4
    cell_w, cell_h = 220, 175
    sheet = Image.new("RGB", (cols * cell_w, rows * cell_h), (18, 15, 34))
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.load_default()

    for idx, (enemy_id, size, fn) in enumerate(GENERATORS):
        sprite = fn()
        assert sprite.size == (size, size)
        sprite.save(OUT_DIR / f"{enemy_id}.png")

        gx = (idx % cols) * cell_w
        gy = (idx // cols) * cell_h
        draw.rectangle([gx + 8, gy + 8, gx + cell_w - 8, gy + cell_h - 32], fill=(28, 22, 54), outline=(90, 82, 155), width=2)
        zoom = 128 if size == 96 else 96
        preview = sprite.resize((zoom, zoom), Image.Resampling.NEAREST)
        px = gx + (cell_w - zoom) // 2
        py = gy + 12 + (125 - zoom) // 2
        sheet.paste(preview, (px, py), preview)
        draw.text((gx + 12, gy + cell_h - 24), f"{enemy_id} ({size}x{size})", fill=(242, 240, 255), font=font)

    sheet.save(CONTACT_SHEET)
    print(f"Generated {len(GENERATORS)} enemy sprites -> {OUT_DIR}")


if __name__ == "__main__":
    main()
