#!/usr/bin/env python3
"""Shared background removal and crisp pixel-art downscaling helpers for offline sprite generation."""

from __future__ import annotations

from collections import Counter, deque
from pathlib import Path
from PIL import Image, ImageEnhance

BBox = tuple[int, int, int, int]


def _inside_any(x: int, y: int, boxes: list[BBox] | None) -> bool:
    return bool(boxes) and any(bx0 <= x <= bx1 and by0 <= y <= by1 for bx0, by0, bx1, by1 in boxes)


def remove_white_bg(
    path: Path,
    pocket_bboxes: list[BBox] | None = None,
    exclude_bboxes: list[BBox] | None = None,
) -> Image.Image:
    """Remove solid white border background, enclosed background holes, and 1px light halo."""
    im = Image.open(path).convert("RGBA")
    w, h = im.size
    px = im.load()
    corners = [px[0, 0], px[w - 1, 0], px[0, h - 1], px[w - 1, h - 1]]
    if all(c[3] < 24 for c in corners):
        for y in range(h):
            for x in range(w):
                if px[x, y][3] < 24:
                    px[x, y] = (0, 0, 0, 0)
        return im

    def is_bg(r: int, g: int, b: int) -> bool:
        return min(r, g, b) >= 240 and (max(r, g, b) - min(r, g, b)) <= 16

    vis = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_bg(*px[x, y][:3]):
                vis[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not vis[y][x] and is_bg(*px[x, y][:3]):
                vis[y][x] = True
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
            if 0 <= nx < w and 0 <= ny < h and not vis[ny][nx] and is_bg(*px[nx, ny][:3]):
                vis[ny][nx] = True
                q.append((nx, ny))

    # Clear enclosed white background pockets surrounded by dark outline (or explicitly targeted)
    # while keeping white clothes, eyes, mouths, and bright weapon cores intact.
    vis2 = [[False] * w for _ in range(h)]
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a > 0 and not vis2[y][x] and min(r, g, b) >= 245 and (max(r, g, b) - min(r, g, b)) <= 10:
                comp: list[tuple[int, int]] = []
                boundary: list[tuple[int, int, int, int]] = []
                q2: deque[tuple[int, int]] = deque([(x, y)])
                vis2[y][x] = True
                while q2:
                    cx, cy = q2.popleft()
                    comp.append((cx, cy))
                    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        nx, ny = cx + dx, cy + dy
                        if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] > 0 and not vis2[ny][nx]:
                            nr, ng, nb, _ = px[nx, ny]
                            if min(nr, ng, nb) >= 243 and (max(nr, ng, nb) - min(nr, ng, nb)) <= 12:
                                vis2[ny][nx] = True
                                q2.append((nx, ny))
                            else:
                                boundary.append((nx, ny, dx, dy))
                if len(comp) < 80 or not boundary:
                    continue
                xs = [p[0] for p in comp]
                ys = [p[1] for p in comp]
                cx_mid = (min(xs) + max(xs)) // 2
                cy_mid = (min(ys) + max(ys)) // 2
                if _inside_any(cx_mid, cy_mid, exclude_bboxes):
                    continue
                should_clear = _inside_any(cx_mid, cy_mid, pocket_bboxes)
                if not should_clear:
                    dark_wall = 0
                    for bx, by, dx, dy in boundary:
                        for step in range(8):
                            sx, sy = bx + dx * step, by + dy * step
                            if 0 <= sx < w and 0 <= sy < h and px[sx, sy][3] > 0:
                                sr, sg, sb, _ = px[sx, sy]
                                if max(sr, sg, sb) < 110:
                                    dark_wall += 1
                                    break
                    should_clear = (dark_wall / len(boundary)) >= 0.72
                if should_clear:
                    for cx, cy in comp:
                        px[cx, cy] = (0, 0, 0, 0)

    # Strip 1px outer anti-aliased light fringe adjacent to transparency
    to_clear = [
        (x, y)
        for y in range(1, h - 1)
        for x in range(1, w - 1)
        if px[x, y][3] > 0
        and min(px[x, y][:3]) >= 215
        and (max(px[x, y][:3]) - min(px[x, y][:3])) <= 20
        and any(px[x + dx, y + dy][3] == 0 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
    ]
    for x, y in to_clear:
        px[x, y] = (0, 0, 0, 0)
    return im


def clean_stray_pixels(canvas: Image.Image, max_size: int = 2) -> Image.Image:
    w, h = canvas.size
    px = canvas.load()
    vis = [[False] * w for _ in range(h)]
    comps: list[list[tuple[int, int]]] = []
    for y in range(h):
        for x in range(w):
            if px[x, y][3] > 0 and not vis[y][x]:
                comp: list[tuple[int, int]] = []
                q: deque[tuple[int, int]] = deque([(x, y)])
                vis[y][x] = True
                while q:
                    cx, cy = q.popleft()
                    comp.append((cx, cy))
                    for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                        if 0 <= nx < w and 0 <= ny < h and not vis[ny][nx] and px[nx, ny][3] > 0:
                            vis[ny][nx] = True
                            q.append((nx, ny))
                comps.append(comp)
    if not comps:
        return canvas
    largest = max(len(c) for c in comps)
    for comp in comps:
        if len(comp) <= max_size and len(comp) < largest * 0.015:
            for cx, cy in comp:
                px[cx, cy] = (0, 0, 0, 0)
    return canvas


def add_outline(
    img: Image.Image,
    outline_col: tuple[int, int, int, int],
    outline_bottom: bool = True,
) -> Image.Image:
    w, h = img.size
    out = img.copy()
    src = img.load()
    dst = out.load()
    for y in range(h):
        for x in range(w):
            if src[x, y][3] == 0:
                if not outline_bottom and y == h - 1:
                    continue
                if any(
                    0 <= x + dx < w and 0 <= y + dy < h and src[x + dx, y + dy][3] > 0
                    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
                ):
                    dst[x, y] = outline_col
    return out


def pixelize_crisp(
    img: Image.Image,
    size: int,
    colors: int = 48,
    pad_x: int = 2,
    pad_top: int = 3,
    pad_bottom: int = 1,
    center_y: bool = False,
    outline_col: tuple[int, int, int, int] = (32, 22, 44, 255),
    color_enh: float = 1.08,
    contrast_enh: float = 1.04,
    preserve_skin_features: bool = True,
    stray_max: int = 2,
) -> Image.Image:
    """Downscale high-res pixel-styled art into a crisp, quantized pixel sprite with 1px dark outline."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            px[x, y] = (r, g, b, 255) if a >= 150 else (0, 0, 0, 0)

    bbox = rgba.getbbox()
    if bbox is None:
        return Image.new("RGBA", (size, size), (0, 0, 0, 0))

    crop = rgba.crop(bbox)
    cw, ch = crop.size
    avail_w = size - pad_x * 2
    avail_h = size - pad_top - pad_bottom
    scale = min(avail_w / cw, avail_h / ch)
    nw = max(1, round(cw * scale))
    nh = max(1, round(ch * scale))

    inter_w = min(cw, max(nw * 4, 256))
    inter_h = min(ch, max(nh * 4, 256))
    inter = crop.resize((inter_w, inter_h), Image.Resampling.NEAREST)
    rgb = ImageEnhance.Color(inter.convert("RGB")).enhance(color_enh)
    rgb = ImageEnhance.Contrast(rgb).enhance(contrast_enh)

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
            if preserve_skin_features and len(counts) > 1:
                bl = 0.299 * best_col[0] + 0.587 * best_col[1] + 0.114 * best_col[2]
                is_skin = (
                    best_col[0] >= 210
                    and best_col[1] >= 165
                    and best_col[2] >= 135
                    and (best_col[0] - best_col[2]) >= 20
                )
                if is_skin:
                    contrasting = [
                        (c, n)
                        for c, n in counts.items()
                        if (bl - (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2])) >= 45.0
                        and n >= opaque * 0.18
                    ]
                    if contrasting:
                        best_col = max(contrasting, key=lambda kv: kv[1])[0]
            spx[gx, gy] = (*best_col, 255)

    small = clean_stray_pixels(small, max_size=stray_max)
    sbb = small.getbbox()
    if sbb is None:
        return Image.new("RGBA", (size, size), (0, 0, 0, 0))
    small = small.crop(sbb)
    sw, sh = small.size

    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ox = (size - sw) // 2
    oy = (size - sh) // 2 if center_y else (size - sh - pad_bottom)
    canvas.paste(small, (ox, oy), small)
    return add_outline(canvas, outline_col=outline_col)
