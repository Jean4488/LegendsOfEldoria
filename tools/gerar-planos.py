"""Prepara os três planos de cada pintura no computador de edição."""

import json
import re
import cv2 as cv
import numpy as np
from PIL import Image
from pathlib import Path

root = Path(__file__).resolve().parents[1] / "cutscene/art"
# Silhuetas em coordenadas de referência de 480 x 270.
far = [
    [
        (24, 75),
        (51, 43),
        (100, 25),
        (146, 48),
        (155, 23),
        (233, 25),
        (250, -30),
        (510, -30),
        (510, 117),
        (461, 132),
        (419, 145),
        (389, 156),
        (328, 169),
        (266, 174),
        (206, 169),
        (163, 163),
        (143, 140),
        (150, 112),
        (133, 111),
        (122, 93),
        (110, 90),
        (99, 51),
        (94, 78),
        (79, 73),
        (73, 94),
        (39, 105),
        (18, 103),
    ],
    [
        (24, 81),
        (45, 65),
        (63, 29),
        (93, -25),
        (511, -25),
        (510, 76),
        (467, 104),
        (418, 132),
        (420, 156),
        (392, 176),
        (356, 191),
        (329, 207),
        (290, 221),
        (243, 231),
        (199, 220),
        (167, 209),
        (147, 197),
        (114, 200),
        (79, 174),
        (57, 177),
        (49, 161),
        (52, 99),
    ],
    [
        (52, 28),
        (109, 27),
        (113, 43),
        (151, 54),
        (156, 28),
        (177, 26),
        (206, -20),
        (503, -20),
        (503, 278),
        (444, 275),
        (433, 250),
        (414, 239),
        (419, 200),
        (371, 186),
        (355, 181),
        (350, 161),
        (341, 151),
        (332, 165),
        (323, 173),
        (254, 173),
        (248, 179),
        (161, 178),
        (153, 162),
        (146, 176),
        (118, 175),
        (118, 155),
        (109, 154),
        (104, 166),
        (98, 177),
        (75, 175),
        (75, 101),
        (83, 111),
        (135, 114),
        (101, 89),
        (69, 72),
        (68, 46),
    ],
    [
        (83, -25),
        (510, -25),
        (510, 77),
        (454, 92),
        (425, 115),
        (398, 141),
        (356, 158),
        (351, 173),
        (285, 176),
        (248, 174),
        (205, 171),
        (186, 153),
        (181, 129),
        (161, 118),
        (143, 114),
        (137, 88),
        (94, 65),
    ],
    [
        (151, 65),
        (184, 63),
        (195, 32),
        (216, 45),
        (236, 27),
        (257, 42),
        (281, 55),
        (298, 80),
        (312, 42),
        (345, 22),
        (360, -25),
        (520, -25),
        (520, 177),
        (451, 171),
        (451, 140),
        (393, 138),
        (388, 177),
        (348, 177),
        (321, 168),
        (287, 160),
        (275, 136),
        (245, 135),
        (229, 117),
        (206, 111),
        (189, 102),
        (168, 101),
    ],
    [
        (29, 89),
        (57, 54),
        (98, 40),
        (125, 47),
        (140, 29),
        (155, 43),
        (180, 20),
        (219, 33),
        (239, 16),
        (268, 21),
        (282, -25),
        (395, -25),
        (397, 21),
        (373, 41),
        (363, 77),
        (354, 86),
        (346, 82),
        (344, 57),
        (335, 60),
        (333, 85),
        (294, 91),
        (283, 78),
        (261, 108),
        (239, 126),
        (216, 139),
        (182, 141),
        (139, 133),
        (113, 146),
        (78, 151),
        (65, 128),
        (39, 117),
        (18, 127),
    ],
]
near = [
    [
        (-40, 128),
        (12, 133),
        (30, 152),
        (52, 172),
        (51, 194),
        (80, 202),
        (94, 215),
        (120, 219),
        (122, 241),
        (145, 245),
        (180, 281),
        (-40, 281),
    ],
    [
        (-80, -30),
        (100, -30),
        (66, 16),
        (49, 36),
        (37, 67),
        (67, 93),
        (48, 90),
        (45, 133),
        (34, 165),
        (24, 159),
        (20, 177),
        (13, 169),
        (6, 147),
        (-80, 138),
    ],
    [
        (-30, 199),
        (16, 198),
        (33, 212),
        (58, 210),
        (87, 226),
        (120, 220),
        (151, 239),
        (189, 241),
        (212, 254),
        (232, 279),
        (-30, 279),
    ],
    [
        (-80, 210),
        (19, 215),
        (32, 232),
        (48, 225),
        (60, 239),
        (92, 241),
        (100, 254),
        (144, 250),
        (162, 279),
        (-80, 279),
    ],
    [
        (-30, -30),
        (82, -30),
        (65, 26),
        (50, 42),
        (38, 76),
        (32, 115),
        (37, 145),
        (31, 165),
        (51, 175),
        (70, 200),
        (114, 210),
        (134, 232),
        (170, 248),
        (183, 278),
        (-30, 278),
    ],
    [
        (395, 279),
        (401, 245),
        (411, 231),
        (425, 227),
        (425, 216),
        (447, 209),
        (449, 201),
        (481, 185),
        (510, 184),
        (510, 279),
    ],
]


def region(pts, im, offset):
    poly = np.array(pts) * 1280 / 480
    poly[:, 0] += offset
    m = np.zeros(im.shape[:2], "uint8")
    cv.fillPoly(m, [np.rint(poly).astype("int32")], 255)
    el = cv.getStructuringElement(cv.MORPH_ELLIPSE, (29, 29))
    g = np.where(m > 0, cv.GC_PR_FGD, cv.GC_PR_BGD).astype("uint8")
    g[cv.erode(m, el) > 0] = cv.GC_FGD
    g[cv.dilate(m, el) == 0] = cv.GC_BGD
    cv.grabCut(im, g, None, None, None, 2, cv.GC_INIT_WITH_MASK)
    return np.uint8((g & 1) * 255)


def paint_behind(im, mask, width):
    # Só a faixa revelada pelo movimento precisa de continuação. Extrapola a cor
    # do lado visível, nunca a borda do objeto que se moveu.
    # A continuação vem apenas dos pixels visíveis do lado de fora da silhueta.
    # O preenchimento de base mantém as cores suaves; a reflexão local repõe o grão.
    distance, labels = cv.distanceTransformWithLabels(
        mask, cv.DIST_L2, 5, labelType=cv.DIST_LABEL_PIXEL
    )
    y, x = np.indices(mask.shape, dtype="int32")
    visible = mask == 0
    closest = np.zeros((labels.max() + 1, 2), dtype="int32")
    closest[labels[visible]] = np.stack((x[visible], y[visible]), axis=-1)
    border_x, border_y = closest[labels].transpose(2, 0, 1)
    sample_x = np.clip(2 * border_x - x, 0, mask.shape[1] - 1)
    sample_y = np.clip(2 * border_y - y, 0, mask.shape[0] - 1)
    base = cv.inpaint(im, mask, 5, cv.INPAINT_TELEA).astype("int16")
    detail = im.astype("int16") - cv.GaussianBlur(im, (0, 0), 2).astype("int16")
    repaired = im.copy()
    band = (distance > 0) & (distance < width + 4)
    repaired[band] = np.clip((base + detail[sample_y, sample_x] // 2)[band], 0, 255)
    return repaired


def plane(im, m):
    ys, xs = np.where(m > 0)
    x, y = xs.min(), ys.min()
    right, bottom = xs.max() + 1, ys.max() + 1
    alpha = cv.GaussianBlur(m, (3, 3), 0.58)
    x = max(0, x - 1)
    y = max(0, y - 1)
    right = min(im.shape[1], right + 1)
    bottom = min(im.shape[0], bottom + 1)
    rgba = cv.cvtColor(im[y:bottom, x:right], cv.COLOR_BGR2RGBA)
    rgba[:, :, 3] = alpha[y:bottom, x:right]
    return Image.fromarray(rgba), int(x), int(y)


meta = []
for idx in range(6):
    i = idx + 1
    orig = cv.imread(str(root / f"scene-{i}.webp"))
    offset = 0
    if i in (2, 4):
        wings = cv.imread(str(root / f"margens-{i}.webp"))
        offset = 176
        orig = np.hstack([wings[:, :176], orig, wings[:, -176:]])
        orig[:, 176:208] = wings[:, 176:208]
        orig[:, -208:-176] = wings[:, 208:240]
    n = region(near[idx], orig, offset)
    f = region(far[idx], orig, offset)
    clean = paint_behind(orig, n, 86)
    back = paint_behind(clean, cv.bitwise_not(f), 46)
    far_vis = cv.dilate(f, cv.getStructuringElement(cv.MORPH_ELLIPSE, (89, 89)))
    mid_vis = cv.bitwise_not(f)
    planes = [plane(back, far_vis), plane(clean, mid_vis), plane(orig, n)]
    W = max(p.width for p, _, _ in planes)
    H = sum(p.height + 4 for p, _, _ in planes)
    sheet = Image.new("RGBA", (W, H))
    y = 0
    desc = []
    for p, x, z in planes:
        sheet.paste(p, (0, y))
        desc.append([int(y), p.width, p.height, x - offset, z])
        y += p.height + 4
    sheet.save(root / f"planos-{i}.webp", quality=86, method=4)
    meta.append(desc)
    print(i, desc, flush=True)
timeline = root.parent / "timeline.js"
source = timeline.read_text(encoding="utf-8")
for scene, planes in enumerate(meta, 1):
    pattern = rf"(art: 'art/planos-{scene}\.webp',\s*planes: )\[\[.*?\]\]"
    source, count = re.subn(
        pattern, lambda match: match[1] + json.dumps(planes), source
    )
    if count != 1:
        raise ValueError(f"Confira a definição da cena {scene} em timeline.js")
timeline.write_text(source, encoding="utf-8")
