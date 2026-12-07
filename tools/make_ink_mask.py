"""墨水暈開的遮罩圖（主題切換用）：中間全黑、邊緣有不規則的墨跡和細細的滲開。
輸出 assets/ink-mask.png（灰階＋透明度），網頁用它當 mask-image，從按鈕的位置放大。
用法：python tools/make_ink_mask.py
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

SIZE = 1024
rng = np.random.default_rng(7)


def value_noise(size, cells):
    grid = rng.random((cells + 1, cells + 1))
    img = Image.fromarray((grid * 255).astype(np.uint8)).resize((size, size), Image.BICUBIC)
    return np.asarray(img, dtype=np.float32) / 255


def fbm(size, octaves=5, base=4):
    total, amp, norm = np.zeros((size, size), np.float32), 1.0, 0.0
    for i in range(octaves):
        total += amp * value_noise(size, base * 2**i)
        norm += amp
        amp *= 0.5
    return total / norm


y, x = np.mgrid[0:SIZE, 0:SIZE].astype(np.float32)
c = (SIZE - 1) / 2
dist = np.hypot(x - c, y - c) / c
angle = np.arctan2(y - c, x - c)
# 邊緣不規則：用角度方向的雜訊讓半徑忽大忽小，再加細碎的紋理
lobes = 0.04 * np.sin(angle * 3 + 1.3) + 0.025 * np.sin(angle * 8 + 0.4)
edge = dist + lobes + 0.10 * (fbm(SIZE, 5, 6) - 0.5) + 0.05 * (fbm(SIZE, 4, 48) - 0.5)
core = np.clip((0.80 - edge) / 0.015, 0, 1)
# 墨往宣紙纖維裡滲：邊緣外面一圈細細的毛邊，越外面越淡、越稀
fibre = fbm(SIZE, 4, 96)
reach = np.clip((0.92 - edge) / 0.12, 0, 1)
feather = np.clip((fibre - (0.62 - 0.22 * reach)) / 0.05, 0, 1) * reach * 0.9
alpha = np.maximum(core, feather)
mask = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))
out = Image.new("LA", (SIZE, SIZE), 0)
out.putalpha(mask)
path = Path(__file__).resolve().parent.parent / "assets" / "ink-mask.png"
out.save(path, optimize=True)
print(path, path.stat().st_size)
