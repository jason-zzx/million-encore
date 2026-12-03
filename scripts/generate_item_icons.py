#!/usr/bin/env python3
"""Generate crisp 32x32 JRPG pixel icons for all 18 Relics and 8 Tactical Pocket Cards."""
import math
import os
from pathlib import Path
from PIL import Image, ImageDraw

from pixel_utils import pixelize_crisp, remove_white_bg

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RELIC_DIR = os.path.join(ROOT, "assets", "sprites", "relics")
CARD_DIR = os.path.join(ROOT, "assets", "sprites", "cards")
TRAINING_DIR = os.path.join(ROOT, "assets", "sprites", "trainings")
RAW_DIR = os.path.join(ROOT, "assets_raw")
LOGOS_DIR = Path(RAW_DIR) / "logos"

os.makedirs(RELIC_DIR, exist_ok=True)
os.makedirs(CARD_DIR, exist_ok=True)
os.makedirs(TRAINING_DIR, exist_ok=True)
os.makedirs(RAW_DIR, exist_ok=True)

OUTLINE = (24, 16, 36, 255)


def new_canvas() -> Image.Image:
    return Image.new("RGBA", (32, 32), (0, 0, 0, 0))


def add_pixel_outline(img: Image.Image, outline_color=OUTLINE) -> Image.Image:
    """Add a 1px 4-neighbor dark outline around opaque pixels."""
    w, h = img.size
    src = img.load()
    out = img.copy()
    dst = out.load()
    for y in range(h):
        for x in range(w):
            if src[x, y][3] == 0:
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < w and 0 <= ny < h and src[nx, ny][3] > 20:
                        dst[x, y] = outline_color
                        break
    return out


def add_cursed_aura(img: Image.Image) -> Image.Image:
    """Add dark crimson-purple pixels in corners for cursed/risk relics."""
    out = img.copy()
    px = out.load()
    aura = (158, 28, 86, 210)
    spark = (225, 65, 130, 230)
    for x, y in [(3, 5), (28, 6), (4, 27), (27, 26)]:
        if px[x, y][3] == 0:
            px[x, y] = aura
    for x, y in [(4, 4), (27, 27)]:
        if px[x, y][3] == 0:
            px[x, y] = spark
    return out


def px_rect(d: ImageDraw.ImageDraw, x1: int, y1: int, x2: int, y2: int, color):
    d.rectangle([x1, y1, x2, y2], fill=color)


def px_dot(img: Image.Image, x: int, y: int, color):
    if 0 <= x < 32 and 0 <= y < 32:
        img.putpixel((x, y), color)


# ================= 18 RELICS =================

def draw_theater_ticket() -> Image.Image:
    img = new_canvas()
    d = ImageDraw.Draw(img)
    # Red ticket body angled feel via notched stub
    px_rect(d, 4, 9, 27, 22, (201, 59, 91, 255))
    px_rect(d, 6, 11, 25, 20, (238, 186, 72, 255))
    px_rect(d, 7, 12, 24, 19, (255, 244, 210, 255))
    # Perforation & star
    for y in range(10, 22, 2):
        px_dot(img, 20, y, (180, 45, 78, 255))
    px_rect(d, 10, 14, 14, 17, (201, 59, 91, 255))
    px_dot(img, 12, 13, (201, 59, 91, 255))
    px_dot(img, 12, 18, (201, 59, 91, 255))
    px_dot(img, 9, 15, (201, 59, 91, 255))
    px_dot(img, 15, 15, (201, 59, 91, 255))
    # Notches
    for p in [(4, 15), (4, 16), (27, 15), (27, 16)]:
        px_dot(img, p[0], p[1], (0, 0, 0, 0))
    return add_pixel_outline(img)


def draw_anna_handheld() -> Image.Image:
    img = new_canvas()
    d = ImageDraw.Draw(img)
    px_rect(d, 4, 8, 27, 23, (126, 108, 168, 255))
    px_rect(d, 5, 9, 26, 11, (162, 145, 206, 255))
    # Screen
    px_rect(d, 10, 11, 21, 20, (32, 42, 72, 255))
    px_rect(d, 11, 12, 20, 19, (92, 214, 255, 255))
    px_rect(d, 13, 14, 15, 16, (255, 232, 96, 255))
    # D-pad
    px_rect(d, 6, 14, 8, 16, (44, 34, 62, 255))
    px_dot(img, 7, 13, (44, 34, 62, 255))
    px_dot(img, 7, 17, (44, 34, 62, 255))
    # A/B buttons
    px_dot(img, 24, 14, (255, 95, 145, 255))
    px_dot(img, 23, 17, (255, 216, 77, 255))
    return add_pixel_outline(img)


def draw_marshmallow_jar() -> Image.Image:
    img = new_canvas()
    d = ImageDraw.Draw(img)
    # Lid
    px_rect(d, 10, 4, 21, 7, (214, 141, 36, 255))
    px_rect(d, 11, 5, 20, 6, (255, 224, 110, 255))
    # Glass jar
    px_rect(d, 7, 8, 24, 26, (186, 238, 244, 255))
    px_rect(d, 9, 10, 22, 24, (218, 248, 252, 255))
    # Marshmallows inside (mint, pink, white)
    px_rect(d, 10, 17, 14, 22, (255, 175, 205, 255))
    px_rect(d, 15, 18, 19, 23, (150, 240, 220, 255))
    px_rect(d, 18, 15, 21, 20, (255, 250, 242, 255))
    px_rect(d, 11, 12, 15, 16, (255, 248, 220, 255))
    # Glass highlight
    px_rect(d, 9, 10, 9, 23, (255, 255, 255, 255))
    return add_pixel_outline(img)


def draw_unfinished_score() -> Image.Image:
    img = new_canvas()
    d = ImageDraw.Draw(img)
    px_rect(d, 6, 4, 24, 26, (248, 236, 212, 255))
    px_rect(d, 21, 4, 24, 7, (215, 192, 158, 255))
    # Staff lines
    for y in (9, 12, 15, 18, 21):
        px_rect(d, 9, y, 21, y, (140, 112, 88, 255))
    # Crimson musical notes (Julia)
    px_rect(d, 11, 13, 13, 15, (215, 56, 95, 255))
    px_rect(d, 13, 8, 13, 14, (215, 56, 95, 255))
    px_rect(d, 17, 16, 19, 18, (215, 56, 95, 255))
    px_rect(d, 19, 10, 19, 17, (215, 56, 95, 255))
    px_rect(d, 13, 8, 19, 10, (215, 56, 95, 255))
    return add_pixel_outline(img)


def draw_misaki_sewing_machine() -> Image.Image:
    img = new_canvas()
    d = ImageDraw.Draw(img)
    # Base
    px_rect(d, 5, 21, 26, 25, (90, 191, 183, 255))
    px_rect(d, 6, 22, 25, 23, (142, 226, 218, 255))
    # Vertical post & arm
    px_rect(d, 20, 9, 25, 21, (90, 191, 183, 255))
    px_rect(d, 7, 9, 25, 14, (112, 208, 198, 255))
    # Needle
    px_rect(d, 9, 15, 9, 19, (220, 230, 245, 255))
    # Wheel
    px_rect(d, 26, 11, 27, 16, (235, 196, 86, 255))
    # Thread spool on top
    px_rect(d, 17, 6, 19, 8, (255, 96, 146, 255))
    return add_pixel_outline(img)


def draw_stamina_candy() -> Image.Image:
    img = new_canvas()
    d = ImageDraw.Draw(img)
    # Gift box + ribbon
    px_rect(d, 6, 10, 25, 25, (255, 128, 172, 255))
    px_rect(d, 5, 9, 26, 13, (255, 165, 198, 255))
    px_rect(d, 14, 9, 17, 25, (255, 224, 92, 255))
    px_rect(d, 6, 16, 25, 18, (255, 224, 92, 255))
    # Ribbon bow
    px_rect(d, 10, 5, 13, 8, (255, 224, 92, 255))
    px_rect(d, 18, 5, 21, 8, (255, 224, 92, 255))
    px_rect(d, 14, 6, 17, 8, (240, 180, 48, 255))
    return add_pixel_outline(img)


def draw_platinum_mic() -> Image.Image:
    img = new_canvas()
    d = ImageDraw.Draw(img)
    # Mic head
    px_rect(d, 11, 4, 20, 13, (226, 236, 252, 255))
    px_rect(d, 13, 6, 17, 10, (255, 255, 255, 255))
    # Gold collar
    px_rect(d, 12, 13, 19, 15, (255, 212, 72, 255))
    # Handle
    px_rect(d, 14, 16, 17, 26, (148, 162, 196, 255))
    px_rect(d, 13, 25, 18, 27, (255, 212, 72, 255))
    # Star sparkle
    px_dot(img, 24, 7, (255, 230, 96, 255))
    px_dot(img, 7, 11, (130, 220, 255, 255))
    return add_pixel_outline(img)


def draw_udon_bowl() -> Image.Image:
    img = new_canvas()
    d = ImageDraw.Draw(img)
    # Noodles + toppings mound
    px_rect(d, 7, 11, 24, 15, (255, 244, 196, 255))
    px_rect(d, 10, 10, 14, 13, (255, 168, 92, 255))  # tempura
    px_rect(d, 17, 11, 20, 13, (86, 196, 98, 255))  # green onion
    # Bowl
    px_rect(d, 5, 15, 26, 21, (54, 72, 132, 255))
    px_rect(d, 8, 22, 23, 25, (42, 56, 106, 255))
    px_rect(d, 11, 25, 20, 27, (240, 232, 215, 255))
    # Steam wisps
    for x in (11, 16, 21):
        px_dot(img, x, 6, (245, 248, 255, 220))
        px_dot(img, x + 1, 8, (245, 248, 255, 220))
    return add_pixel_outline(img)


def draw_kotori_tea() -> Image.Image:
    img = new_canvas()
    d = ImageDraw.Draw(img)
    # Teacup & saucer
    px_rect(d, 8, 14, 21, 22, (255, 250, 242, 255))
    px_rect(d, 10, 14, 19, 16, (186, 78, 42, 255))  # amber black tea
    px_rect(d, 22, 15, 25, 20, (255, 250, 242, 255))
    px_rect(d, 22, 16, 24, 19, (0, 0, 0, 0))
    px_rect(d, 6, 23, 24, 25, (232, 210, 176, 255))
    # Golden feather accent
    px_rect(d, 12, 18, 16, 20, (255, 212, 72, 255))
    px_dot(img, 14, 8, (255, 248, 235, 220))
    px_dot(img, 15, 10, (255, 248, 235, 220))
    return add_pixel_outline(img)


def draw_takagi_megaphone() -> Image.Image:
    img = new_canvas()
    d = ImageDraw.Draw(img)
    # Cone expanding right to left -> actually left small handle to right wide bell
    px_rect(d, 5, 13, 10, 18, (214, 48, 72, 255))
    px_rect(d, 11, 11, 16, 20, (248, 245, 240, 255))
    px_rect(d, 17, 8, 24, 23, (226, 56, 82, 255))
    px_rect(d, 22, 7, 25, 24, (255, 216, 77, 255))
    # Handle
    px_rect(d, 10, 20, 13, 26, (68, 56, 84, 255))
    # Sound waves
    px_dot(img, 27, 11, (255, 232, 110, 255))
    px_dot(img, 28, 15, (255, 232, 110, 255))
    px_dot(img, 27, 19, (255, 232, 110, 255))
    return add_pixel_outline(img)


def draw_golden_penlight() -> Image.Image:
    img = new_canvas()
    d = ImageDraw.Draw(img)
    # Glowing blade
    px_rect(d, 13, 4, 18, 18, (255, 216, 64, 255))
    px_rect(d, 14, 5, 17, 17, (255, 248, 182, 255))
    # Handle
    px_rect(d, 13, 19, 18, 27, (240, 242, 248, 255))
    px_rect(d, 14, 21, 17, 23, (214, 56, 98, 255))
    # Sparkles
    for x, y in [(9, 8), (22, 10), (8, 15), (23, 16)]:
        px_dot(img, x, y, (255, 238, 120, 255))
    return add_pixel_outline(img)


def draw_mirai_hairpin() -> Image.Image:
    img = new_canvas()
    d = ImageDraw.Draw(img)
    # Double pink hairclips + golden star
    px_rect(d, 5, 12, 22, 15, (255, 92, 146, 255))
    px_rect(d, 7, 17, 24, 20, (255, 138, 178, 255))
    # Star gem
    px_rect(d, 18, 8, 24, 14, (255, 216, 72, 255))
    px_rect(d, 20, 10, 22, 12, (255, 252, 220, 255))
    return add_pixel_outline(img)


def draw_yuriko_glasses() -> Image.Image:
    img = new_canvas()
    d = ImageDraw.Draw(img)
    # Emerald frame glasses
    px_rect(d, 4, 12, 13, 19, (64, 196, 142, 255))
    px_rect(d, 6, 14, 11, 17, (176, 246, 255, 255))
    px_rect(d, 18, 12, 27, 19, (64, 196, 142, 255))
    px_rect(d, 20, 14, 25, 17, (176, 246, 255, 255))
    px_rect(d, 14, 14, 17, 15, (255, 212, 72, 255))
    px_dot(img, 7, 14, (255, 255, 255, 255))
    px_dot(img, 21, 14, (255, 255, 255, 255))
    return add_pixel_outline(img)


def draw_tsumugi_kimono_ribbon() -> Image.Image:
    img = new_canvas()
    d = ImageDraw.Draw(img)
    # Indigo butterfly kimono ribbon + gold center
    px_rect(d, 5, 9, 13, 17, (84, 96, 208, 255))
    px_rect(d, 18, 9, 26, 17, (84, 96, 208, 255))
    px_rect(d, 7, 11, 11, 15, (148, 158, 246, 255))
    px_rect(d, 20, 11, 24, 15, (148, 158, 246, 255))
    # Tails
    px_rect(d, 9, 18, 13, 25, (64, 74, 178, 255))
    px_rect(d, 18, 18, 22, 25, (64, 74, 178, 255))
    # Center knot
    px_rect(d, 13, 11, 18, 17, (255, 214, 78, 255))
    return add_pixel_outline(img)


def draw_theater_spotlight() -> Image.Image:
    img = new_canvas()
    d = ImageDraw.Draw(img)
    # Spotlight housing
    px_rect(d, 5, 7, 16, 17, (58, 62, 86, 255))
    px_rect(d, 14, 9, 17, 15, (255, 232, 110, 255))
    # Tri-color light beam cone
    px_rect(d, 18, 9, 25, 11, (255, 96, 150, 230))
    px_rect(d, 18, 12, 26, 14, (255, 224, 96, 230))
    px_rect(d, 18, 15, 25, 17, (86, 196, 255, 230))
    # Bracket
    px_rect(d, 8, 18, 12, 25, (126, 134, 162, 255))
    return add_pixel_outline(img)


def draw_minako_mega_fried_rice() -> Image.Image:
    img = new_canvas()
    d = ImageDraw.Draw(img)
    # Towering mountain of fried rice!
    px_rect(d, 11, 5, 20, 9, (255, 212, 86, 255))
    px_rect(d, 8, 9, 23, 15, (242, 182, 62, 255))
    px_rect(d, 6, 14, 25, 18, (230, 154, 48, 255))
    # Shrimp & egg bits
    px_dot(img, 14, 7, (255, 96, 92, 255))
    px_dot(img, 18, 11, (255, 96, 92, 255))
    px_dot(img, 11, 13, (96, 208, 112, 255))
    # Bowl
    px_rect(d, 5, 18, 26, 24, (192, 42, 64, 255))
    px_rect(d, 9, 24, 22, 27, (148, 28, 48, 255))
    return add_cursed_aura(add_pixel_outline(img))


def draw_twins_prank_spring() -> Image.Image:
    img = new_canvas()
    d = ImageDraw.Draw(img)
    # Box
    px_rect(d, 8, 16, 23, 26, (255, 204, 62, 255))
    px_rect(d, 10, 18, 21, 24, (228, 72, 122, 255))
    # Spring
    px_rect(d, 13, 11, 18, 16, (186, 202, 224, 255))
    # Pop-out mischievous star head
    px_rect(d, 10, 4, 21, 11, (255, 112, 162, 255))
    px_dot(img, 13, 7, (36, 20, 42, 255))
    px_dot(img, 18, 7, (36, 20, 42, 255))
    return add_cursed_aura(add_pixel_outline(img))


def draw_takagi_rush_contract() -> Image.Image:
    img = new_canvas()
    d = ImageDraw.Draw(img)
    # Aged contract scroll
    px_rect(d, 7, 5, 24, 26, (238, 214, 172, 255))
    px_rect(d, 6, 4, 25, 7, (142, 86, 48, 255))
    px_rect(d, 6, 24, 25, 27, (142, 86, 48, 255))
    for y in (10, 13, 16):
        px_rect(d, 10, y, 21, y, (98, 62, 42, 255))
    # Crimson wax seal
    px_rect(d, 16, 18, 22, 23, (196, 32, 58, 255))
    px_rect(d, 18, 19, 20, 21, (255, 120, 140, 255))
    return add_cursed_aura(add_pixel_outline(img))


def draw_momoko_step_stool() -> Image.Image:
    img = new_canvas()
    d = ImageDraw.Draw(img)
    # Warm wooden two-tier step stool + peach star badge
    px_rect(d, 9, 10, 22, 13, (226, 168, 96, 255))
    px_rect(d, 10, 11, 21, 12, (248, 204, 132, 255))
    px_rect(d, 6, 16, 25, 19, (206, 144, 76, 255))
    px_rect(d, 7, 17, 24, 18, (238, 186, 112, 255))
    # Legs
    px_rect(d, 9, 13, 11, 16, (164, 108, 52, 255))
    px_rect(d, 20, 13, 22, 16, (164, 108, 52, 255))
    px_rect(d, 7, 19, 10, 26, (164, 108, 52, 255))
    px_rect(d, 21, 19, 24, 26, (164, 108, 52, 255))
    # Peach star badge on front
    px_rect(d, 14, 14, 17, 17, (255, 134, 168, 255))
    px_dot(img, 15, 15, (255, 240, 196, 255))
    return add_pixel_outline(img)


def draw_umi_ballet_shoes() -> Image.Image:
    img = new_canvas()
    d = ImageDraw.Draw(img)
    # Coral pink ballet shoes & crossing ribbons
    px_rect(d, 6, 18, 14, 24, (244, 106, 144, 255))
    px_rect(d, 7, 19, 12, 22, (255, 196, 214, 255))
    px_rect(d, 16, 15, 25, 22, (244, 106, 144, 255))
    px_rect(d, 18, 16, 23, 19, (255, 196, 214, 255))
    # Ribbons & wind sparks
    px_rect(d, 9, 11, 10, 18, (255, 152, 184, 255))
    px_rect(d, 12, 9, 13, 17, (255, 152, 184, 255))
    px_rect(d, 19, 8, 20, 15, (255, 152, 184, 255))
    px_rect(d, 22, 10, 23, 15, (255, 152, 184, 255))
    px_dot(img, 6, 12, (124, 220, 255, 255))
    px_dot(img, 26, 9, (255, 234, 112, 255))
    return add_pixel_outline(img)


def draw_tomoka_sky_fan() -> Image.Image:
    img = new_canvas()
    d = ImageDraw.Draw(img)
    # White feathered fan with sky-blue jewel & gold ribs
    px_rect(d, 6, 9, 25, 18, (248, 252, 255, 255))
    px_rect(d, 8, 7, 23, 10, (232, 244, 255, 255))
    px_rect(d, 10, 18, 21, 21, (198, 224, 252, 255))
    # Ribs & handle
    px_rect(d, 15, 11, 16, 26, (242, 196, 72, 255))
    px_rect(d, 11, 13, 12, 21, (226, 178, 62, 255))
    px_rect(d, 19, 13, 20, 21, (226, 178, 62, 255))
    # Sky sapphire jewel
    px_rect(d, 14, 19, 17, 22, (76, 181, 255, 255))
    px_dot(img, 15, 20, (224, 248, 255, 255))
    return add_pixel_outline(img)


def draw_theater_lift_platform() -> Image.Image:
    img = new_canvas()
    d = ImageDraw.Draw(img)
    # Metallic stage lift platform with hazard stripes & tri-color stage lights
    px_rect(d, 5, 18, 26, 23, (78, 88, 122, 255))
    px_rect(d, 6, 19, 25, 21, (245, 200, 62, 255))
    for x in range(7, 25, 4):
        px_rect(d, x, 19, x + 1, 21, (36, 34, 52, 255))
    # Hydraulic pillars
    px_rect(d, 9, 23, 12, 27, (112, 124, 158, 255))
    px_rect(d, 19, 23, 22, 27, (112, 124, 158, 255))
    # Upward golden arrow + tri-color lights
    px_rect(d, 14, 8, 17, 16, (255, 224, 82, 255))
    px_rect(d, 12, 10, 19, 12, (255, 224, 82, 255))
    px_rect(d, 15, 6, 16, 8, (255, 246, 184, 255))
    px_dot(img, 8, 16, (255, 92, 147, 255))
    px_dot(img, 15, 17, (76, 181, 255, 255))
    px_dot(img, 23, 16, (255, 216, 77, 255))
    return add_pixel_outline(img)


def draw_takagi_credit_card() -> Image.Image:
    img = new_canvas()
    d = ImageDraw.Draw(img)
    # Black & gold VIP executive card
    px_rect(d, 4, 8, 27, 23, (34, 32, 48, 255))
    px_rect(d, 5, 9, 26, 22, (48, 46, 68, 255))
    # Gold trim & chip
    px_rect(d, 5, 9, 26, 10, (242, 196, 72, 255))
    px_rect(d, 7, 13, 11, 16, (255, 222, 98, 255))
    # 765 Gold stripe
    px_rect(d, 14, 14, 24, 15, (242, 196, 72, 255))
    px_rect(d, 14, 18, 21, 19, (206, 164, 62, 255))
    px_dot(img, 24, 19, (255, 92, 147, 255))
    return add_pixel_outline(img)


def draw_tristar_baton() -> Image.Image:
    img = new_canvas()
    d = ImageDraw.Draw(img)
    # Diagonal tri-color relay baton with Princess pink / Fairy blue / Angel gold bands + star tip
    bands = [
        ((255, 92, 147, 255), (255, 164, 198, 255)),
        ((76, 181, 255, 255), (158, 222, 255, 255)),
        ((255, 212, 68, 255), (255, 244, 168, 255)),
    ]
    for i in range(18):
        x = 6 + i
        y = 22 - i
        col, hi = bands[i // 6]
        px_rect(d, x, y, x + 2, y + 2, col)
        px_dot(img, x, y, hi)
    # Gold caps & glowing star tip
    px_rect(d, 5, 22, 8, 25, (240, 242, 248, 255))
    px_rect(d, 22, 5, 26, 9, (255, 228, 92, 255))
    px_dot(img, 24, 7, (255, 255, 240, 255))
    px_dot(img, 21, 4, (255, 238, 128, 255))
    px_dot(img, 27, 10, (255, 238, 128, 255))
    return add_pixel_outline(img)


def draw_hanasakuya_fan() -> Image.Image:
    img = new_canvas()
    cx, cy = 15.5, 25.5
    max_r = 17.2
    leaf_inner_r = 8.8
    rib_inner_r = 2.2
    half_span_deg = 55.0
    guard_deg = 48.0
    fold_count = 7
    fold_step = (guard_deg * 2) / fold_count

    for y in range(32):
        for x in range(32):
            dx = x - cx
            dy = cy - y
            r = math.hypot(dx, dy)
            if r > max_r or dy < -0.5:
                continue
            deg = math.degrees(math.atan2(dx, max(0.001, dy)))
            if abs(deg) > half_span_deg:
                continue

            # Outer lacquered guard sticks along diagonal edges
            if abs(deg) >= guard_deg:
                px_dot(img, x, y, (96, 52, 68, 255) if abs(deg) < guard_deg + 3.2 else (58, 30, 44, 255))
                continue

            fold_idx = min(fold_count - 1, max(0, int((deg + guard_deg) / fold_step)))
            is_even_fold = fold_idx % 2 == 0

            # Pointed pivot base at bottom (no straight downward handle)
            if r < rib_inner_r:
                px_dot(img, x, y, (52, 26, 40, 255))
                continue

            # Exposed radiating inner bamboo ribs
            if r < leaf_inner_r:
                px_dot(img, x, y, (228, 198, 148, 255) if is_even_fold else (112, 64, 56, 255))
                continue

            # Gold inner trim along leaf-to-rib boundary
            if r < leaf_inner_r + 1.0:
                px_dot(img, x, y, (238, 188, 72, 255))
                continue

            # Pleated crimson fan leaf with curved top-edge highlight
            if r >= max_r - 1.6:
                px_dot(img, x, y, (246, 94, 126, 255) if is_even_fold else (210, 48, 84, 255))
            else:
                px_dot(img, x, y, (224, 46, 84, 255) if is_even_fold else (174, 24, 58, 255))

    # Gold-leaf sakura petal accents on upper-left & upper-right leaf
    for px_x, px_y in [(10, 13), (11, 12), (20, 13), (21, 14)]:
        px_dot(img, px_x, px_y, (255, 224, 110, 255))
    px_dot(img, 10, 12, (255, 248, 206, 255))
    px_dot(img, 21, 13, (255, 248, 206, 255))

    # Pivot base & 2x2 gold rivet (要)
    d = ImageDraw.Draw(img)
    px_rect(d, 14, 24, 17, 26, (52, 26, 40, 255))
    px_rect(d, 15, 24, 16, 25, (255, 218, 78, 255))
    return add_pixel_outline(img)


def draw_tintme_picture_book() -> Image.Image:
    img = new_canvas()
    d = ImageDraw.Draw(img)
    # Sky-blue hardcover picture book with golden constellation stars & cream pages
    px_rect(d, 6, 5, 25, 25, (64, 146, 224, 255))
    px_rect(d, 6, 5, 9, 25, (42, 106, 184, 255))  # spine
    px_rect(d, 8, 23, 25, 26, (248, 238, 212, 255))  # cream page edge
    px_rect(d, 10, 7, 23, 21, (98, 178, 244, 255))
    # Golden constellation stars
    px_rect(d, 15, 10, 17, 12, (255, 228, 92, 255))
    px_dot(img, 12, 15, (255, 244, 168, 255))
    px_dot(img, 20, 14, (255, 244, 168, 255))
    px_dot(img, 16, 17, (255, 216, 77, 255))
    # Peach/gold ribbon bookmark
    px_rect(d, 19, 24, 21, 28, (255, 152, 128, 255))
    return add_pixel_outline(img)


# ================= 8 TACTICAL CARDS =================

def draw_card_frame(bg_top, bg_bot) -> Image.Image:
    img = new_canvas()
    d = ImageDraw.Draw(img)
    px_rect(d, 5, 3, 26, 28, (248, 242, 226, 255))
    px_rect(d, 7, 5, 24, 15, bg_top)
    px_rect(d, 7, 16, 24, 26, bg_bot)
    return img


def draw_wild_transpose() -> Image.Image:
    img = draw_card_frame((46, 34, 88, 255), (28, 22, 58, 255))
    d = ImageDraw.Draw(img)
    px_rect(d, 9, 9, 13, 15, (255, 92, 147, 255))   # Vo
    px_rect(d, 14, 11, 18, 17, (76, 181, 255, 255)) # Da
    px_rect(d, 19, 8, 22, 14, (255, 216, 77, 255))  # Vi
    px_rect(d, 11, 20, 20, 22, (255, 255, 255, 255))
    return add_pixel_outline(img)


def draw_stamina_candy_pack() -> Image.Image:
    img = draw_card_frame((138, 36, 78, 255), (96, 24, 56, 255))
    d = ImageDraw.Draw(img)
    px_rect(d, 11, 10, 20, 20, (255, 156, 196, 255))
    px_rect(d, 14, 12, 17, 18, (96, 245, 176, 255))
    px_rect(d, 12, 14, 19, 16, (96, 245, 176, 255))
    return add_pixel_outline(img)


def draw_encore_overdrive() -> Image.Image:
    img = draw_card_frame((156, 98, 24, 255), (108, 62, 14, 255))
    d = ImageDraw.Draw(img)
    # Golden lightning bolt
    px_rect(d, 14, 7, 19, 13, (255, 232, 82, 255))
    px_rect(d, 11, 13, 20, 17, (255, 248, 170, 255))
    px_rect(d, 12, 17, 17, 24, (255, 214, 58, 255))
    return add_pixel_outline(img)


def draw_guard_formation() -> Image.Image:
    img = draw_card_frame((28, 78, 128, 255), (18, 52, 92, 255))
    d = ImageDraw.Draw(img)
    px_rect(d, 10, 8, 21, 18, (107, 224, 255, 255))
    px_rect(d, 12, 18, 19, 23, (76, 181, 255, 255))
    px_rect(d, 13, 10, 18, 15, (230, 252, 255, 255))
    return add_pixel_outline(img)


def draw_sound_cleanse() -> Image.Image:
    img = draw_card_frame((24, 88, 112, 255), (20, 56, 78, 255))
    d = ImageDraw.Draw(img)
    for x, h in [(10, 8), (13, 12), (16, 14), (19, 10), (22, 6)]:
        px_rect(d, x, 22 - h, x + 1, 22, (109, 227, 209, 255))
    return add_pixel_outline(img)


def draw_double_harmony() -> Image.Image:
    img = draw_card_frame((132, 42, 78, 255), (86, 26, 52, 255))
    d = ImageDraw.Draw(img)
    # Crossed golden sword + note aura
    px_rect(d, 14, 7, 17, 20, (255, 228, 92, 255))
    px_rect(d, 11, 17, 20, 19, (255, 138, 178, 255))
    px_rect(d, 14, 20, 17, 24, (255, 248, 210, 255))
    return add_pixel_outline(img)


def draw_shield_breaker_chord() -> Image.Image:
    img = draw_card_frame((118, 42, 36, 255), (72, 24, 24, 255))
    d = ImageDraw.Draw(img)
    # Split blue shield + red shockwave crack
    px_rect(d, 9, 9, 14, 21, (92, 188, 255, 255))
    px_rect(d, 17, 9, 22, 21, (92, 188, 255, 255))
    px_rect(d, 14, 8, 17, 23, (255, 86, 112, 255))
    return add_pixel_outline(img)


def draw_quick_encore_charge() -> Image.Image:
    img = draw_card_frame((62, 44, 128, 255), (38, 28, 86, 255))
    d = ImageDraw.Draw(img)
    # Battery star
    px_rect(d, 10, 9, 21, 23, (255, 216, 77, 255))
    px_rect(d, 13, 7, 18, 9, (255, 248, 210, 255))
    px_rect(d, 12, 12, 19, 20, (255, 92, 147, 255))
    return add_pixel_outline(img)


def draw_p_business_card() -> Image.Image:
    """765PRO Producer business card with tri-color header stripe and gold P emblem."""
    img = new_canvas()
    d = ImageDraw.Draw(img)
    # Ivory card body with warm gold edge shadow
    px_rect(d, 4, 8, 27, 23, (238, 198, 112, 255))
    px_rect(d, 5, 9, 26, 22, (255, 251, 240, 255))
    # Tri-color Princess / Fairy / Angel stripe across top
    px_rect(d, 5, 9, 12, 10, (255, 77, 148, 255))
    px_rect(d, 13, 9, 19, 10, (76, 181, 255, 255))
    px_rect(d, 20, 9, 26, 10, (255, 216, 77, 255))
    # Gold 765PRO emblem box on left
    px_rect(d, 7, 13, 12, 19, (212, 151, 42, 255))
    px_rect(d, 8, 14, 11, 18, (255, 225, 90, 255))
    px_rect(d, 9, 15, 10, 16, (158, 33, 68, 255))
    # Crisp printed lines on right
    px_rect(d, 15, 13, 24, 14, (74, 47, 38, 255))
    px_rect(d, 15, 16, 22, 17, (140, 107, 83, 255))
    px_rect(d, 15, 19, 24, 20, (186, 142, 68, 255))
    return add_pixel_outline(img)


RELIC_GENERATORS = {
    "theater_ticket": draw_theater_ticket,
    "anna_handheld": draw_anna_handheld,
    "marshmallow_jar": draw_marshmallow_jar,
    "unfinished_score": draw_unfinished_score,
    "misaki_sewing_machine": draw_misaki_sewing_machine,
    "stamina_candy": draw_stamina_candy,
    "platinum_mic": draw_platinum_mic,
    "udon_bowl": draw_udon_bowl,
    "kotori_tea": draw_kotori_tea,
    "takagi_megaphone": draw_takagi_megaphone,
    "golden_penlight": draw_golden_penlight,
    "mirai_hairpin": draw_mirai_hairpin,
    "yuriko_glasses": draw_yuriko_glasses,
    "tsumugi_kimono_ribbon": draw_tsumugi_kimono_ribbon,
    "theater_spotlight": draw_theater_spotlight,
    "minako_mega_fried_rice": draw_minako_mega_fried_rice,
    "twins_prank_spring": draw_twins_prank_spring,
    "takagi_rush_contract": draw_takagi_rush_contract,
    "momoko_step_stool": draw_momoko_step_stool,
    "umi_ballet_shoes": draw_umi_ballet_shoes,
    "tomoka_sky_fan": draw_tomoka_sky_fan,
    "theater_lift_platform": draw_theater_lift_platform,
    "takagi_credit_card": draw_takagi_credit_card,
    "tristar_baton": draw_tristar_baton,
    "hanasakuya_fan": draw_hanasakuya_fan,
    "tintme_picture_book": draw_tintme_picture_book,
    "p_business_card": draw_p_business_card,
}

def generate_camp_logo(camp: str) -> Image.Image:
    """Convert original 1:1 white-background camp logo into a centered 32x32 pixel icon."""
    cleaned = remove_white_bg(LOGOS_DIR / f"{camp}.png")
    pad = 1 if camp == "princess" else 2
    return pixelize_crisp(
        cleaned,
        size=32,
        colors=32,
        pad_x=pad,
        pad_top=pad,
        pad_bottom=pad,
        center_y=True,
        outline_col=OUTLINE,
        color_enh=1.08,
        contrast_enh=1.02,
        preserve_skin_features=False,
    )


def draw_training_princess() -> Image.Image:
    return generate_camp_logo("princess")


def draw_training_fairy() -> Image.Image:
    return generate_camp_logo("fairy")


def draw_training_angel() -> Image.Image:
    return generate_camp_logo("angel")


CARD_GENERATORS = {
    "wild_transpose": draw_wild_transpose,
    "stamina_candy_pack": draw_stamina_candy_pack,
    "encore_overdrive": draw_encore_overdrive,
    "guard_formation": draw_guard_formation,
    "sound_cleanse": draw_sound_cleanse,
    "double_harmony": draw_double_harmony,
    "shield_breaker_chord": draw_shield_breaker_chord,
    "quick_encore_charge": draw_quick_encore_charge,
}


def main():
    rendered = []
    for rid, fn in RELIC_GENERATORS.items():
        img = fn()
        img.save(os.path.join(RELIC_DIR, f"{rid}.png"))
        rendered.append((f"R:{rid}", img))

    for cid, fn in CARD_GENERATORS.items():
        img = fn()
        img.save(os.path.join(CARD_DIR, f"{cid}.png"))
        rendered.append((f"C:{cid}", img))

    training_generators = {
        "princess": draw_training_princess,
        "fairy": draw_training_fairy,
        "angel": draw_training_angel,
    }
    for tid, fn in training_generators.items():
        img = fn()
        img.save(os.path.join(TRAINING_DIR, f"{tid}.png"))
        rendered.append((f"T:{tid}", img))

    # Build contact sheet (6 cols)
    cols = 6
    rows = (len(rendered) + cols - 1) // cols
    cell_w, cell_h = 136, 92
    sheet = Image.new("RGBA", (cols * cell_w, rows * cell_h), (26, 20, 44, 255))
    d = ImageDraw.Draw(sheet)

    for idx, (label, icon) in enumerate(rendered):
        r, c = divmod(idx, cols)
        x0, y0 = c * cell_w, r * cell_h
        d.rectangle([x0 + 4, y0 + 4, x0 + cell_w - 4, y0 + cell_h - 4], fill=(40, 32, 64, 255), outline=(92, 82, 130, 255))
        big = icon.resize((48, 48), Image.Resampling.NEAREST)
        sheet.paste(big, (x0 + (cell_w - 48) // 2, y0 + 10), big)
        d.text((x0 + 8, y0 + 66), label[:18], fill=(248, 245, 255, 255))

    sheet_path = os.path.join(RAW_DIR, "items_contact_sheet.png")
    sheet.save(sheet_path)
    print(f"Generated {len(RELIC_GENERATORS)} relic icons and {len(CARD_GENERATORS)} card icons.")


if __name__ == "__main__":
    main()
