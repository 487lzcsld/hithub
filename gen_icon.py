#!/usr/bin/env python3
"""Generate hithub's launcher icon and adaptive foreground with Pillow."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent
RES = ROOT / "res"
SS = 4  # supersampling factor
BASE = 512

LEGACY_SIZES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
FOREGROUND_SIZES = {"mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}


def vertical_gradient(size, top, bottom):
    w, h = size
    mask = Image.linear_gradient("L").resize((w, h))
    return Image.composite(Image.new("RGBA", size, bottom), Image.new("RGBA", size, top), mask)


def rounded_mask(size, radius):
    mask = Image.new("L", size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size[0] - 1, size[1] - 1), radius=radius, fill=255)
    return mask


def make_background(size):
    """Deep ink to emerald gradient with a soft glow."""
    bg = vertical_gradient((size, size), (10, 19, 33, 255), (7, 48, 38, 255))
    glow = Image.radial_gradient("L").resize((size, size))
    glow = glow.point(lambda v: int(255 - v) * 0.20)
    glow_color = Image.new("RGBA", (size, size), (63, 185, 80, 255))
    bg = Image.composite(glow_color, bg, glow)
    # Fine diagonal highlight
    shine = Image.new("RGBA", (size, size), (255, 255, 255, 0))
    d = ImageDraw.Draw(shine)
    d.polygon([(0, int(size * 0.55)), (0, 0), (int(size * 0.60), 0)], fill=(255, 255, 255, 10))
    bg = Image.alpha_composite(bg, shine)
    return bg


def make_logo(size):
    """Transparent square with white code brackets and a green download arrow."""
    s = size
    k = s / BASE
    canvas = Image.new("RGBA", (s, s), (0, 0, 0, 0))

    def sc(points):
        return [(x * k, y * k) for x, y in points]

    # Brighter and deeper emerald, top to bottom.
    arrow_img = vertical_gradient((s, s), (96, 223, 120, 255), (46, 160, 67, 255))
    arrow_mask = Image.new("L", (s, s), 0)
    am = ImageDraw.Draw(arrow_mask)
    stem_w = max(1, int(38 * k))
    am.line(sc([(256, 152), (256, 288)]), fill=255, width=stem_w, joint="curve")
    am.ellipse((256 * k - stem_w / 2, 152 * k - stem_w / 2, 256 * k + stem_w / 2, 152 * k + stem_w / 2), fill=255)
    am.polygon(sc([(196, 272), (316, 272), (256, 350)]), fill=255)
    arrow = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    arrow.paste(arrow_img, (0, 0), arrow_mask)
    canvas = Image.alpha_composite(canvas, arrow)

    # Brackets are slightly off-white for a calmer contrast.
    brackets = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    bd = ImageDraw.Draw(brackets)
    bw = max(1, int(34 * k))
    for pts in (
        [(176, 174), (126, 256), (176, 338)],
        [(336, 174), (386, 256), (336, 338)],
    ):
        bd.line(sc(pts), fill=(240, 246, 252, 255), width=bw, joint="curve")
        for x, y in pts:
            bd.ellipse((x * k - bw / 2, y * k - bw / 2, x * k + bw / 2, y * k + bw / 2), fill=(240, 246, 252, 255))
    canvas = Image.alpha_composite(canvas, brackets)
    return canvas


def add_shadow(layer, offset_y=9, blur=7, opacity=120):
    alpha = layer.getchannel("A")
    shadow = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    black = Image.new("RGBA", layer.size, (0, 0, 0, opacity))
    shadow.paste(black, (0, offset_y), alpha)
    return shadow.filter(ImageFilter.GaussianBlur(blur))


def render_legacy(px):
    size = px * SS
    bg = make_background(size).convert("RGBA")
    # Inset a subtle ring for depth.
    ring = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(ring).rounded_rectangle((2 * SS, 2 * SS, size - 2 * SS, size - 2 * SS),
                                           radius=int(size * 0.235), outline=(255, 255, 255, 30), width=2 * SS)
    bg = Image.alpha_composite(bg, ring)

    logo_full = make_logo(size)
    logo = logo_full.crop((int(size * 0.16), int(size * 0.16), int(size * 0.84), int(size * 0.84)))
    logo = logo.resize((int(size * 0.76), int(size * 0.76)), Image.LANCZOS)
    shadow = add_shadow(logo, offset_y=10 * SS, blur=8 * SS, opacity=110)
    shadow_layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    shadow_layer.paste(shadow, ((size - shadow.width) // 2, (size - shadow.height) // 2), shadow)
    bg = Image.alpha_composite(bg, shadow_layer)
    bg.paste(logo, ((size - logo.width) // 2, (size - logo.height) // 2), logo)

    # Rounded square crop (launchers can apply their own shape too).
    result = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    result.paste(bg, (0, 0), rounded_mask((size, size), int(size * 0.235)))
    return result.resize((px, px), Image.LANCZOS)


def render_foreground(px):
    size = px * SS
    logo = make_logo(size)
    # Keep the mark inside the adaptive icon's central safe zone.
    logo = logo.resize((int(size * 0.92), int(size * 0.92)), Image.LANCZOS)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    shadow = add_shadow(logo, offset_y=9 * SS, blur=8 * SS, opacity=100)
    shadow_layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    shadow_layer.paste(shadow, ((size - shadow.width) // 2, (size - shadow.height) // 2), shadow)
    canvas = Image.alpha_composite(canvas, shadow_layer)
    canvas.alpha_composite(logo, ((size - logo.width) // 2, (size - logo.height) // 2))
    return canvas.resize((px, px), Image.LANCZOS)


def main():
    for density, px in LEGACY_SIZES.items():
        folder = RES / f"mipmap-{density}"
        folder.mkdir(parents=True, exist_ok=True)
        render_legacy(px).save(folder / "ic_launcher.png")
    for density, px in FOREGROUND_SIZES.items():
        folder = RES / f"mipmap-{density}"
        folder.mkdir(parents=True, exist_ok=True)
        render_foreground(px).save(folder / "ic_foreground.png")
    anydpi = RES / "mipmap-anydpi-v26"
    anydpi.mkdir(parents=True, exist_ok=True)
    adaptive = """<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/icon_bg" />
    <foreground android:drawable="@mipmap/ic_foreground" />
</adaptive-icon>
"""
    (anydpi / "ic_launcher.xml").write_text(adaptive, encoding="utf-8")
    # A 512 px master for the README / marketing preview.
    render_legacy(512).save(ROOT / "icon-512.png")
    print("icons generated")


if __name__ == "__main__":
    main()
