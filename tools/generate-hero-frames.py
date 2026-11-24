"""Regenera os limites após editar os PNGs. Requer Pillow só no desenvolvimento."""
from pathlib import Path
from itertools import groupby
import json
from PIL import Image

root = Path(__file__).resolve().parents[1]
files = sorted((root / "assets/character/hero/frames").glob("*.png"))
lines = ["// Gerado por tools/generate-hero-frames.py (alfa > 10).", "const heroFrameBounds = {"]
for name, group in groupby(files, lambda f: f.stem.rsplit("_", 1)[0]):
    lines.append(f"    {name}: [")
    for index, file in enumerate(group, 1):
        if file.stem != f"{name}_{index:02}":
            raise ValueError(f"Sequência incompleta em {file}")
        with Image.open(file) as image:
            alpha = image.convert("RGBA").getchannel("A")
            box = alpha.point(lambda a: 255 if a > 10 else 0).getbbox()
            x, y, right, bottom = box or (0, 0, *image.size)
            lines.append("        " + json.dumps([x, y, right - x, bottom - y]) + ",")
    lines.append("    ],")
(root / "game/hero-frames.js").write_text("\n".join([*lines, "};", ""]))
