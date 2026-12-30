# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Where every material sits on the shared texture sheet.

A strip is a horizontal band that repeats from left to right. The grain of wood and straw runs
left to right. Rows count from the top of the picture. New strips go into FREE, at the end, so that
finished models keep their place.
"""

WIDTH, HEIGHT = 1024, 2048
GUTTER = 8  # pixels above and below each strip, filled with its edge pixels (for mipmaps)
CELL = 128  # grid of the leaf pictures
DISC = 64   # size of an end grain picture, for posts and logs
DISC_SMALL = 32  # the same for everything under about 10 cm: calm, without cracks

_ORDER = [
    # name, height in pixels
    ("wood", 96),        # weathered grey-brown timber
    ("fresh", 64),       # hewn or split not long ago, pale
    ("dark", 64),        # old, tarred or smoked
    ("staves", 64),      # four narrow boards of 16 pixels with their joints
    ("bark", 128),       # oak bark, for trunks and logs
    ("twig", 32),        # thin smooth bark: rods, branches
    ("endgrain", DISC),  # discs side by side, not a repeating strip: left half weathered, right half fresh
    ("straw", 96),
    ("hay", 64),
    ("strawEnds", 32),   # cut ends of straw
    ("wicker", 64),
    ("stone", 128),
    ("clay", 48),
    ("daub", 96),        # clay plaster with straw
    ("iron", 48),
    ("ironWorn", 16),
    ("rope", 16),
    ("cloth", 64),       # undyed wool or linen, take `tone` for other colours
    ("leather", 32),
    ("earth", 48),
    ("barkFine", 48),    # smooth bark of young oak, ash and hazel, for thin wood
    ("endSmall", DISC_SMALL),  # like endgrain, small
    ("plait", 16),       # willow plaited to a rim or a handle
    ("lichen", 32),      # upper side of a stone that has lain in the rain for long
]

STRIPS = {}
_y = GUTTER
for _name, _h in _ORDER:
    STRIPS[_name] = (_y, _h)
    _y += _h + 2 * GUTTER
FREE = _y  # first free row; ends at LEAVES_TOP

LEAVES_TOP = HEIGHT - 2 * CELL
# Pictures with transparent background: name: list of (x, y below LEAVES_TOP, size). The size follows
# from the size on the model, so that all leaves have pixels of about 1 cm: a card of 1.2 m takes
# 128 pixels, one of half a metre takes 64.
CELLS = {
    "oak": [(0, 0, 128), (128, 0, 128), (256, 0, 128), (384, 0, 128)],
    "hazel": [(512, 0, 64), (576, 0, 64), (512, 64, 64), (576, 64, 64)],
    "grass": [(640, 0, 64), (704, 0, 64), (640, 64, 64), (704, 64, 64)],
    "wisp": [(768, 0, 128)],
}
