"""服務頁故事插畫：彩色原圖 → 網頁用的兩層（黑白線稿、彩色），網頁捲動時先畫線稿再上色。
做法照 story-to-handdrawn-video 的「黑白層由彩色圖轉出，保證位置對齊」：
彩色轉灰階，再把淡的顏色推成紙白、只留墨線和濃墨，最後染成和紙一樣的暖色調。
用法：python tools/make_story_layers.py assets/raw/story/scene-3-yuandan-v5.png yuandan
（名稱用 services.html 的 data-scene；規格 docs/spec-services-sketch.md）
輸出 assets/story/scene-<名稱>-line.webp、scene-<名稱>-color.webp（寬 900）
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image

PAPER = np.array([247, 242, 232], np.float32)
INK = np.array([38, 36, 34], np.float32)
WIDTH = 900

src, name = Path(sys.argv[1]), sys.argv[2]
out_dir = Path(__file__).resolve().parent.parent / "assets" / "story"
out_dir.mkdir(parents=True, exist_ok=True)

color = Image.open(src).convert("RGB")
color = color.resize((WIDTH, round(color.height * WIDTH / color.width)), Image.LANCZOS)
gray = np.asarray(color.convert("L"), np.float32) / 255
# 0.78 以上（淡彩、紙）→ 全白；0.25 以下（墨線）→ 全墨；中間照比例，再用 1.6 次方讓淡墨更淡
ink = np.clip((0.78 - gray) / (0.78 - 0.25), 0, 1) ** 1.6
line = PAPER * (1 - ink[..., None]) + INK * ink[..., None]
Image.fromarray(line.astype(np.uint8)).save(
    out_dir / f"scene-{name}-line.webp", quality=82
)
color.save(out_dir / f"scene-{name}-color.webp", quality=82)
print(out_dir / f"scene-{name}-line.webp", out_dir / f"scene-{name}-color.webp")
