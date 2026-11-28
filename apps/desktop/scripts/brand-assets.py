#!/usr/bin/env python3
# Regenerates Cutcrow's brand assets for the desktop app and the web build from
# assets/brand/icon.svg (the app icon: "c." in Bricolage Grotesque ExtraBold on a
# black squircle, the full stop in #ff4d2e):
#
#   assets/icon.png, assets/icon-dev.png    macOS icon grid (824px body, shadow)
#   assets/icon.icns                        from icon.png
#   assets/icon-win.png                     full bleed, the source of win-assets.py
#   assets/tray/*                           menu bar templates and the Windows tray icon
#   assets/dmg-background{,@2x}.png         the macOS disk image window
#   ../web/public/mark.svg                  favicon
#
# icon.ico and install-spinner.gif come from win-assets.py, run after this.
#
# Needs Pillow, rsvg-convert, and the brand fonts as TTF: CUTCROW_DISPLAY_FONT
# (Bricolage Grotesque, ExtraBold) and CUTCROW_TEXT_FONT (Satoshi, Medium).

import io
import os
import shutil
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
ASSETS = os.path.join(ROOT, 'assets')
SOURCE = os.path.join(ASSETS, 'brand', 'icon.svg')
WEB_PUBLIC = os.path.join(ROOT, '..', 'web', 'public')

ORANGE = (255, 77, 46)
INK = (17, 17, 17)

# "c" and "." from Bricolage Grotesque ExtraBold (SIL OFL), in font units, y up.
C = "M289 -14Q218 -14 167.0 7.5Q116 29 84.0 67.0Q52 105 37.0 154.0Q22 203 22 258Q22 314 37.0 364.5Q52 415 83.5 455.5Q115 496 165.5 519.0Q216 542 287 542Q371 542 422.5 510.5Q474 479 494.5 429.0Q515 379 506 321L366 310Q368 346 358.5 369.5Q349 393 330.0 404.5Q311 416 284 416Q260 416 241.5 407.0Q223 398 210.5 379.5Q198 361 191.5 333.0Q185 305 185 266Q185 216 196.5 180.0Q208 144 231.5 125.0Q255 106 291 106Q328 106 347.0 124.0Q366 142 372.0 169.5Q378 197 374 224L523 217Q529 173 519.0 131.5Q509 90 480.5 57.0Q452 24 404.5 5.0Q357 -14 289 -14Z"
DOT = "M122 -13Q71 -13 45.5 9.0Q20 31 20 77Q20 124 45.5 146.0Q71 168 122 168Q174 168 200.0 146.0Q226 124 226 77Q226 -13 122 -13Z"
GLYPH_X0, GLYPH_W, GLYPH_MID_Y = 22, 761, 264


def raster(svg: str, w: int, h: int | None = None) -> Image.Image:
    out = subprocess.run(
        ['rsvg-convert', '-w', str(w), '-h', str(h or w), '-f', 'png'],
        input=svg.encode(), capture_output=True, check=True,
    ).stdout
    return Image.open(io.BytesIO(out)).convert('RGBA')


def glyph_svg(size: float, width: float, c_fill: str, dot_fill: str | None) -> str:
    """ "c." (or "c" alone) centred in a `size` square, `width` wide. """
    s = width / GLYPH_W
    tx = (size - width) / 2 - GLYPH_X0 * s
    ty = size / 2 + GLYPH_MID_Y * s
    dot = f'<path fill="{dot_fill}" transform="translate(557 0)" d="{DOT}"/>' if dot_fill else ''
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}">'
        f'<g transform="translate({tx:.3f} {ty:.3f}) scale({s:.5f} {-s:.5f})">'
        f'<path fill="{c_fill}" d="{C}"/>{dot}</g></svg>'
    )


def font(env: str, size: int) -> ImageFont.FreeTypeFont:
    path = os.environ.get(env)
    if not path or not os.path.exists(path):
        sys.exit(f'{env} must point at the TTF (see the header of this script)')
    return ImageFont.truetype(path, size)


def save(im: Image.Image, *parts: str) -> None:
    path = os.path.join(*parts)
    im.save(path, optimize=True)
    print(f'wrote {os.path.relpath(path, ROOT)}')


def macos_icon(svg: str) -> Image.Image:
    """Apple's grid: an 824px body on a 1024 canvas, with the system's soft shadow."""
    body = raster(svg, 824)
    canvas = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
    shadow = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
    shadow.paste((0, 0, 0, 90), (100, 112), body.getchannel('A'))
    canvas.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(18)))
    canvas.alpha_composite(body, (100, 100))
    return canvas


def icons() -> None:
    svg = open(SOURCE).read()
    save(raster(svg, 1024), ASSETS, 'icon-win.png')
    mac = macos_icon(svg)
    save(mac, ASSETS, 'icon.png')
    path = os.path.join(ASSETS, 'icon.icns')
    mac.save(path, sizes=[(16, 16), (32, 32), (64, 64), (128, 128), (256, 256), (512, 512), (1024, 1024)])
    print(f'wrote {os.path.relpath(path, ROOT)}')
    # Dev builds: the same mark on graphite, to tell them apart in the dock.
    save(macos_icon(svg.replace('fill="#0b0b0b"', 'fill="#3b3b3d"')), ASSETS, 'icon-dev.png')
    shutil.copyfile(SOURCE, os.path.join(WEB_PUBLIC, 'mark.svg'))
    print('wrote ../web/public/mark.svg')


def tray() -> None:
    # macOS menu bar templates: black and alpha only, the system tints them. Idle is
    # the "c"; while Cutcrow works (a render, an agent's edit) its full stop shows.
    for scale in (1, 2):
        suffix = '@2x' if scale == 2 else ''
        n = 18 * scale
        save(raster(glyph_svg(18, 16, '#000', None), n), ASSETS, 'tray', f'idleTemplate{suffix}.png')
        save(raster(glyph_svg(18, 16, '#000', '#000'), n), ASSETS, 'tray', f'busyTemplate{suffix}.png')
        save(raster(open(SOURCE).read(), 16 * scale), ASSETS, 'tray', f'win{suffix}.png')


def dmg() -> None:
    # Drawn at 2x; the 1x is a downscale. The app sits at (188, 217) and the
    # Applications link at (470, 217), in 1x points (forge.config.ts).
    w, h = 658 * 2, 498 * 2
    im = Image.new('RGBA', (w, h), (250, 250, 250, 255))
    d = ImageDraw.Draw(im)
    display = font('CUTCROW_DISPLAY_FONT', 30 * 2)
    text = font('CUTCROW_TEXT_FONT', 13 * 2)
    word, dot = 'cutcrow', '.'
    ww = d.textlength(word, font=display)
    dw = d.textlength(dot, font=display)
    x = (w - ww - dw) / 2
    d.text((x, 62 * 2), word, font=display, fill=INK)
    d.text((x + ww, 62 * 2), dot, font=display, fill=ORANGE)
    # The arrow from the app to Applications.
    y = 217 * 2
    d.line((282 * 2, y, 374 * 2, y), fill=(196, 196, 196), width=4)
    d.line((364 * 2, y - 10 * 2, 376 * 2, y, 364 * 2, y + 10 * 2), fill=(196, 196, 196), width=4, joint='curve')
    cap = 'Drag Cutcrow into Applications'
    d.text(((w - d.textlength(cap, font=text)) / 2, 330 * 2), cap, font=text, fill=(138, 138, 138))
    save(im, ASSETS, 'dmg-background@2x.png')
    save(im.resize((658, 498), Image.LANCZOS), ASSETS, 'dmg-background.png')


if __name__ == '__main__':
    what = sys.argv[1:] or ['icons', 'tray', 'dmg']
    for target in what:
        {'icons': icons, 'tray': tray, 'dmg': dmg}[target]()
