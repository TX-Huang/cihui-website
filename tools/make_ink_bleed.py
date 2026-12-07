"""主題切換的墨水暈開：一整排動畫格子（規格 docs/spec-ink-theme.md N3、N10）。
每一格是墨跡長到某個時刻的樣子，網頁用它當遮罩一格一格播（js/theme-switch.js）。
輸出 assets/ink-bleed.webp（橫排 FRAMES 格，每格 CELL×CELL，透明度＝墨）。
用法：python tools/make_ink_bleed.py
"""

from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

FRAMES = 24
CELL = 384
rng = np.random.default_rng(11)


def value_noise(size, cells):
    grid = rng.random((cells + 1, cells + 1))
    img = Image.fromarray((grid * 255).astype(np.uint8)).resize(
        (size, size), Image.BICUBIC
    )
    return np.asarray(img, dtype=np.float32) / 255


def fbm(size, octaves, base):
    total, amp, norm = np.zeros((size, size), np.float32), 1.0, 0.0
    for i in range(octaves):
        total += amp * value_noise(size, base * 2**i)
        norm += amp
        amp *= 0.5
    return total / norm


y, x = np.mgrid[0:CELL, 0:CELL].astype(np.float32)
c = (CELL - 1) / 2
dist = np.hypot(x - c, y - c) / c
angle = np.arctan2(y - c, x - c)
# 墨走得快的方向和慢的方向：大塊雜訊讓前緣伸出幾根「指頭」，細雜訊讓邊緣毛毛的
lobes = 0.06 * np.sin(angle * 3 + 0.7) + 0.035 * np.sin(angle * 7 + 2.1)
travel = (
    dist * (1 + lobes)
    + 0.22 * (fbm(CELL, 4, 3) - 0.5)
    + 0.07 * (fbm(CELL, 4, 24) - 0.5)
)
fibre = fbm(CELL, 3, 80)
spots = fbm(CELL, 3, 14)
# 網頁讓一格的內切圓剛好碰到畫面最遠的角落（inkSquare），所以墨只要蓋滿內切圓；格子四個角永遠在畫面外
on_screen = dist <= 1
end = float(travel[on_screen].max()) + 0.03


def ink_at(front):
    core = np.clip((front - travel) / 0.02, 0, 1)
    # 前緣外面一圈：沿著紙纖維滲出去的毛邊，越外面越稀
    ahead = np.clip(1 - (travel - front) / 0.10, 0, 1)
    feather = np.clip((fibre - (0.66 - 0.24 * ahead)) / 0.05, 0, 1) * ahead * 0.85
    # 再外面一點：零星的小墨點，像墨先滴到前面
    near = np.clip(1 - (travel - front) / 0.18, 0, 1)
    dots = np.clip((spots - (0.78 - 0.08 * near)) / 0.03, 0, 1) * near * 0.8
    return np.maximum(core, np.maximum(feather, dots))


def front_at(t):
    # 前段跟後段稍慢、中間平均：一路都看得到墨在長，不會一下子就蓋滿
    eased = 0.5 * t + 0.5 * (3 * t**2 - 2 * t**3)
    return 0.03 + (end - 0.03) * eased


cells = [ink_at(front_at(k / (FRAMES - 1))) for k in range(FRAMES)]
for k in range(1, FRAMES):
    if (cells[k] < cells[k - 1] - 1e-6).any():
        raise SystemExit(f"ink shrinks between frame {k - 1} and {k}")
if cells[-1][on_screen].min() < 1:
    raise SystemExit("last frame does not cover the whole screen")
cells[-1] = np.ones_like(cells[-1])

sheet = np.concatenate(cells, axis=1)
alpha = Image.fromarray((sheet * 255).round().astype(np.uint8)).filter(
    ImageFilter.GaussianBlur(0.6)
)
# 模糊會讓最後一格的邊邊淡掉一點點：最後一格直接補成全滿
alpha.paste(255, ((FRAMES - 1) * CELL, 0, FRAMES * CELL, CELL))
out = Image.new("RGBA", alpha.size, (0, 0, 0, 0))
out.putalpha(alpha)
path = Path(__file__).resolve().parent.parent / "assets" / "ink-bleed.webp"
out.save(path, quality=80, alpha_quality=70, method=6)
print(path, path.stat().st_size)
