#!/usr/bin/env python3
"""Convert local original idol illustrations & icons into crisp 64x64 pixel PNGs."""

from __future__ import annotations

import argparse
import math
from collections import Counter
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance, ImageFont

from pixel_utils import BBox, add_outline, clean_stray_pixels, pixelize_crisp, remove_white_bg

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "assets_raw" / "idols"
RAW_ICONS_DIR = RAW_DIR / "icons"
OUT_DIR = ROOT / "assets" / "sprites" / "idols"
CONTACT_SHEET = ROOT / "assets_raw" / "contact_sheet.png"

OUTLINE_COL = (32, 22, 44, 255)

# 21 idols: (local_id, camp, accent_rgb)
IDOLS: list[tuple[str, str, tuple[int, int, int]]] = [
    ("mirai", "princess", (255, 110, 165)),
    ("yuriko", "princess", (255, 145, 185)),
    ("matsuri", "princess", (110, 235, 195)),
    ("emily", "princess", (215, 130, 235)),
    ("kotoha", "princess", (146, 207, 187)),
    ("iku", "princess", (247, 231, 142)),
    ("umi", "princess", (233, 115, 155)),
    ("shizuka", "fairy", (85, 155, 255)),
    ("julia", "fairy", (235, 75, 100)),
    ("tsumugi", "fairy", (115, 135, 230)),
    ("mizuki", "fairy", (155, 190, 255)),
    ("megumi", "fairy", (69, 67, 65)),
    ("tomoka", "fairy", (190, 227, 227)),
    ("momoko", "fairy", (239, 184, 100)),
    ("tsubasa", "angel", (255, 215, 65)),
    ("kaori", "angel", (255, 195, 85)),
    ("anna", "angel", (195, 145, 255)),
    ("konomi", "angel", (245, 135, 165)),
    ("elena", "angel", (155, 206, 146)),
    ("tamaki", "angel", (238, 118, 46)),
    ("miya", "angel", (215, 169, 107)),
]

# Non-dark-outlined enclosed background holes (e.g. gold bow & translucent fairy wings)
IDOL_POCKET_BOXES: dict[str, list[BBox]] = {
    "emily": [(680, 90, 940, 400), (735, 440, 940, 740), (580, 495, 665, 615)],
    "momoko": [(495, 495, 575, 575), (410, 570, 465, 608), (595, 255, 632, 300)],
}

# Pure-white specular highlights bordered by dark shading that must stay opaque
IDOL_EXCLUDE_BOXES: dict[str, list[BBox]] = {
    "kotoha": [(1040, 15, 1085, 145)],
    "yuriko": [(915, 215, 1235, 510)],
}


def pixelize_portrait(path: Path, size: int = 64, colors: int = 24) -> Image.Image:
    """Convert a high-res transparent portrait icon into crisp 64x64 pixel art."""
    img = Image.open(path).convert("RGBA")
    w, h = img.size
    px = img.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            px[x, y] = (r, g, b, 255) if a >= 175 else (0, 0, 0, 0)

    bbox = img.getbbox()
    if bbox is None:
        return Image.new("RGBA", (size, size), (0, 0, 0, 0))

    crop = img.crop(bbox)
    cw, ch = crop.size
    pad = 1
    scale = min((size - pad * 2) / cw, (size - pad) / ch)
    nw = max(1, round(cw * scale))
    nh = max(1, round(ch * scale))

    inter_w = min(cw, max(nw * 4, 256))
    inter_h = min(ch, max(nh * 4, 256))
    inter = crop.resize((inter_w, inter_h), Image.Resampling.NEAREST)
    rgb = ImageEnhance.Color(inter.convert("RGB")).enhance(1.18)
    rgb = ImageEnhance.Contrast(rgb).enhance(1.12)

    rgb_data = list(rgb.get_flattened_data() if hasattr(rgb, "get_flattened_data") else rgb.getdata())
    a_chan = inter.getchannel("A")
    a_data = list(a_chan.get_flattened_data() if hasattr(a_chan, "get_flattened_data") else a_chan.getdata())
    fg_pixels = [c for c, a in zip(rgb_data, a_data) if a >= 128]
    if not fg_pixels:
        return Image.new("RGBA", (size, size), (0, 0, 0, 0))

    strip = Image.new("RGB", (len(fg_pixels), 1))
    strip.putdata(fg_pixels)
    pal = strip.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    q_rgb = rgb.quantize(palette=pal, dither=Image.Dither.NONE).convert("RGB")

    ipx = inter.load()
    qpx = q_rgb.load()
    small = Image.new("RGBA", (nw, nh), (0, 0, 0, 0))
    spx = small.load()

    for gy in range(nh):
        y0 = int(gy * inter_h / nh)
        y1 = max(y0 + 1, int((gy + 1) * inter_h / nh))
        for gx in range(nw):
            x0 = int(gx * inter_w / nw)
            x1 = max(x0 + 1, int((gx + 1) * inter_w / nw))
            total = (x1 - x0) * (y1 - y0)
            counts: Counter[tuple[int, int, int]] = Counter()
            opaque = 0
            for y in range(y0, y1):
                for x in range(x0, x1):
                    if ipx[x, y][3] >= 128:
                        opaque += 1
                        counts[qpx[x, y]] += 1
            if opaque < total * 0.45:
                continue

            best_col, _ = counts.most_common(1)[0]
            if len(counts) > 1:
                bl = 0.299 * best_col[0] + 0.587 * best_col[1] + 0.114 * best_col[2]
                is_skin = best_col[0] >= 215 and best_col[1] >= 175 and best_col[2] >= 145 and (best_col[0] - best_col[2]) >= 22
                min_diff = 45.0 if is_skin else 80.0
                min_ratio = 0.16 if is_skin else 0.24
                contrasting = [
                    (c, n)
                    for c, n in counts.items()
                    if (bl - (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2])) >= min_diff and n >= opaque * min_ratio
                ]
                if contrasting:
                    best_col = max(contrasting, key=lambda kv: kv[1])[0]
            spx[gx, gy] = (*best_col, 255)

    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    canvas.paste(small, ((size - nw) // 2, size - nh), small)
    canvas = clean_stray_pixels(canvas, max_size=2)
    return add_outline(canvas, outline_col=OUTLINE_COL, outline_bottom=False)


def pixelize_stage(raw_key: str) -> Image.Image:
    """Convert a 1:1 white-background idol illustration into a crisp 64x64 stage sprite."""
    src_path = RAW_DIR / f"{raw_key}.png"
    cleaned = remove_white_bg(
        src_path,
        pocket_bboxes=IDOL_POCKET_BOXES.get(raw_key),
        exclude_bboxes=IDOL_EXCLUDE_BOXES.get(raw_key),
    )
    # pad_top=3 reserves >=2px above top outline so appeal lift (-2px) never clips head/ahoge;
    # pad_x=2 leaves >=1px transparent margin outside outline on wide poses.
    return pixelize_crisp(
        cleaned,
        size=64,
        colors=48,
        pad_x=2,
        pad_top=3,
        pad_bottom=1,
        outline_col=OUTLINE_COL,
    )


def _find_clear_sparkle(px, w: int, h: int, target_x: int, target_y: int, box: BBox) -> tuple[int, int] | None:
    x0, y0, x1, y1 = box
    candidates: list[tuple[int, int, int]] = []
    for y in range(max(1, y0), min(h - 1, y1 + 1)):
        for x in range(max(1, x0), min(w - 1, x1 + 1)):
            if all(
                px[x + dx, y + dy][3] == 0
                for dx in range(-1, 2)
                for dy in range(-1, 2)
            ):
                dist2 = (x - target_x) ** 2 + (y - target_y) ** 2
                candidates.append((dist2, x, y))
    if candidates:
        candidates.sort()
        return candidates[0][1], candidates[0][2]

    # Fallback: just require the 5-pixel cross to be clear
    for y in range(max(1, y0), min(h - 1, y1 + 1)):
        for x in range(max(1, x0), min(w - 1, x1 + 1)):
            if all(px[x + dx, y + dy][3] == 0 for dx, dy in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1))):
                dist2 = (x - target_x) ** 2 + (y - target_y) ** 2
                candidates.append((dist2, x, y))
    if candidates:
        candidates.sort()
        return candidates[0][1], candidates[0][2]
    return None


def make_appeal_frame(idle: Image.Image, accent: tuple[int, int, int]) -> Image.Image:
    """Create stage-appeal 64x64 frame with bounce lift and camp-colored pixel sparkles."""
    w, h = idle.size
    appeal = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    appeal.paste(idle, (0, -2), idle)
    px = appeal.load()
    quadrants: list[tuple[int, int, BBox]] = [
        (8, 11, (2, 3, 22, 24)),
        (55, 11, (w - 23, 3, w - 3, 24)),
        (8, 36, (2, 26, 22, 46)),
        (55, 34, (w - 23, 26, w - 3, 46)),
    ]
    for tx, ty, box in quadrants:
        pos = _find_clear_sparkle(px, w, h, tx, ty, box)
        if pos is None:
            continue
        sx, sy = pos
        px[sx, sy] = (255, 255, 240, 255)
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            px[sx + dx, sy + dy] = (*accent, 235)
    return appeal


def process_all(only: set[str] | None = None, portraits_only: bool = False, stage_only: bool = False) -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    CONTACT_SHEET.parent.mkdir(parents=True, exist_ok=True)

    cols = 4
    rows = math.ceil((len(IDOLS) + 1) / cols)
    cell_w, cell_h = 380, 230
    sheet = Image.new("RGB", (cols * cell_w, rows * cell_h), (24, 21, 40))
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.load_default()

    anna_on_entry: tuple[Image.Image, Image.Image, Image.Image] | None = None

    for idx, (idol_id, _, accent) in enumerate(IDOLS):
        idol_out = OUT_DIR / idol_id
        idol_out.mkdir(parents=True, exist_ok=True)

        if only is not None and idol_id not in only:
            portrait = Image.open(idol_out / "portrait.png").convert("RGBA")
            stage_idle = Image.open(idol_out / "stage-idle.png").convert("RGBA")
            stage_appeal = Image.open(idol_out / "stage-appeal.png").convert("RGBA")
            if idol_id == "anna" and (idol_out / "stage-on-idle.png").exists():
                anna_on_entry = (
                    Image.open(idol_out / "stage-on-idle.png").convert("RGBA"),
                    Image.open(idol_out / "stage-on-appeal.png").convert("RGBA"),
                    portrait,
                )
        else:
            if stage_only and (idol_out / "portrait.png").exists():
                portrait = Image.open(idol_out / "portrait.png").convert("RGBA")
            else:
                portrait = pixelize_portrait(RAW_ICONS_DIR / f"{idol_id}.png", size=64, colors=24)
                portrait.save(idol_out / "portrait.png")

            if portraits_only:
                stage_idle = Image.open(idol_out / "stage-idle.png").convert("RGBA")
                stage_appeal = Image.open(idol_out / "stage-appeal.png").convert("RGBA")
                if idol_id == "anna" and (idol_out / "stage-on-idle.png").exists():
                    anna_on_entry = (
                        Image.open(idol_out / "stage-on-idle.png").convert("RGBA"),
                        Image.open(idol_out / "stage-on-appeal.png").convert("RGBA"),
                        portrait,
                    )
            else:
                if idol_id == "anna":
                    stage_idle = pixelize_stage("anna_off")
                    stage_appeal = make_appeal_frame(stage_idle, accent)
                    stage_on_idle = pixelize_stage("anna")
                    stage_on_appeal = make_appeal_frame(stage_on_idle, accent)
                    stage_on_idle.save(idol_out / "stage-on-idle.png")
                    stage_on_appeal.save(idol_out / "stage-on-appeal.png")
                    anna_on_entry = (stage_on_idle, stage_on_appeal, portrait)
                else:
                    stage_idle = pixelize_stage(idol_id)
                    stage_appeal = make_appeal_frame(stage_idle, accent)

                stage_idle.save(idol_out / "stage-idle.png")
                stage_appeal.save(idol_out / "stage-appeal.png")

        gx = (idx % cols) * cell_w
        gy = (idx // cols) * cell_h

        draw.rectangle([gx + 8, gy + 8, gx + 224, gy + 185], fill=(18, 16, 38), outline=accent, width=2)
        idle_z = stage_idle.resize((96, 96), Image.Resampling.NEAREST)
        appeal_z = stage_appeal.resize((96, 96), Image.Resampling.NEAREST)
        sheet.paste(idle_z, (gx + 16, gy + 48), idle_z)
        sheet.paste(appeal_z, (gx + 120, gy + 48), appeal_z)

        draw.rectangle([gx + 232, gy + 8, gx + 372, gy + 185], fill=(246, 236, 217), outline=(140, 95, 65), width=2)
        port_z = portrait.resize((128, 128), Image.Resampling.NEAREST)
        sheet.paste(port_z, (gx + 238, gy + 57), port_z)

        label = f"{idol_id} OFF 64x64" if idol_id == "anna" else f"{idol_id} 64x64"
        draw.text((gx + 14, gy + 196), label, fill=(245, 240, 230), font=font)

    if anna_on_entry is not None:
        on_idle, on_appeal, on_port = anna_on_entry
        idx = len(IDOLS)
        gx = (idx % cols) * cell_w
        gy = (idx // cols) * cell_h
        accent = (195, 145, 255)
        draw.rectangle([gx + 8, gy + 8, gx + 224, gy + 185], fill=(18, 16, 38), outline=accent, width=2)
        idle_z = on_idle.resize((96, 96), Image.Resampling.NEAREST)
        appeal_z = on_appeal.resize((96, 96), Image.Resampling.NEAREST)
        sheet.paste(idle_z, (gx + 16, gy + 48), idle_z)
        sheet.paste(appeal_z, (gx + 120, gy + 48), appeal_z)
        draw.rectangle([gx + 232, gy + 8, gx + 372, gy + 185], fill=(246, 236, 217), outline=(140, 95, 65), width=2)
        port_z = on_port.resize((128, 128), Image.Resampling.NEAREST)
        sheet.paste(port_z, (gx + 238, gy + 57), port_z)
        draw.text((gx + 14, gy + 196), "anna ON 64x64", fill=(245, 240, 230), font=font)

    sheet.save(CONTACT_SHEET)
    print(f"Processed {len(IDOLS)} idols from local artwork -> {OUT_DIR}")
    print(f"Contact sheet -> {CONTACT_SHEET}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Convert local original idol images into 64x64 pixel sprites.")
    parser.add_argument("--only", help="Comma-separated idol IDs to regenerate without touching others.")
    parser.add_argument("--portraits-only", action="store_true", help="Regenerate only portrait.png files.")
    parser.add_argument("--stage-only", action="store_true", help="Regenerate only stage sprites without overwriting portraits.")
    args = parser.parse_args()
    only_ids = {s.strip() for s in args.only.split(",") if s.strip()} if args.only else None
    process_all(only=only_ids, portraits_only=args.portraits_only, stage_only=args.stage_only)
