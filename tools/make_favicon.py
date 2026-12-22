"""從 assets/brand-logo.png 做分頁小圖示和手機桌面圖示（規格 docs/spec-share-icon-404.md F1～F3）。
用法: python -I tools/make_favicon.py
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ASSETS = Path(__file__).resolve().parent.parent / "assets"
NAVY = (20, 44, 73)
GOLD = (240, 217, 172)
SYMBOL_BOTTOM = 290  # 標誌這條線以下是「慈惠道場」小字
WORK = 1024


def symbol_mask(logo, thicken):
    alpha = logo.getchannel("A").crop((0, 0, logo.width, SYMBOL_BOTTOM))
    alpha = alpha.crop(alpha.getbbox())
    scale = WORK / alpha.height
    big = alpha.resize((round(alpha.width * scale), WORK), Image.Resampling.LANCZOS)
    return big.filter(ImageFilter.MaxFilter(thicken)) if thicken > 1 else big


def icon(logo, size, *, fill, thicken, radius):
    mask = symbol_mask(logo, thicken)
    side = round(WORK / fill)
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    ImageDraw.Draw(canvas).rounded_rectangle((0, 0, side - 1, side - 1), round(side * radius), fill=(*NAVY, 255))
    at = ((side - mask.width) // 2, (side - mask.height) // 2)
    canvas.paste(Image.new("RGBA", mask.size, (*GOLD, 255)), at, mask)
    return canvas.resize((size, size), Image.Resampling.LANCZOS)


def main():
    logo = Image.open(ASSETS / "brand-logo.png").convert("RGBA")
    icon(logo, 32, fill=0.9, thicken=21, radius=0.2).save(ASSETS / "icon-32.png", optimize=True)
    icon(logo, 180, fill=0.74, thicken=7, radius=0).convert("RGB").save(ASSETS / "icon-180.png", optimize=True)


if __name__ == "__main__":
    main()
