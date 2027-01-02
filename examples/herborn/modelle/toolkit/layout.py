"""Where every material sits on the shared picture. Written by make_sheet.py, do not change by hand."""
WIDTH, HEIGHT = 2048, 2048
GUTTER = 4
CELL = 256      # leaf pictures in the lowest 256 rows: eight places side by side
DISC, DISC_SMALL = 64, 32
STRIPS, SCALE = {}, {}   # SCALE: how much finer than in the old workshop (there 80 pixels per metre)
_y = GUTTER
for _n, _h, _k in [('wood', 128, 3.2), ('fresh', 64, 3.2), ('dark', 64, 3.2), ('staves', 48, 2), ('bark', 76, 3.2), ('twig', 24, 2), ('endgrain', 64, 1), ('straw', 56, 2), ('hay', 32, 1.5), ('strawEnds', 24, 1.5), ('wicker', 48, 1.5), ('stone', 160, 3.2), ('clay', 96, 3.2), ('daub', 48, 1.5), ('iron', 32, 3.2), ('ironWorn', 16, 2), ('rope', 16, 2), ('cloth', 48, 1.5), ('leather', 16, 1), ('earth', 48, 3.2), ('barkFine', 32, 2), ('endSmall', 32, 1), ('plait', 16, 2), ('lichen', 40, 3.2), ('plaster', 160, 3.2), ('concrete', 96, 3.2), ('glass', 32, 1), ('paint', 48, 3.2)]:
    STRIPS[_n], SCALE[_n] = (_y, _h), _k
    _y += _h + 2 * GUTTER
LEAVES_TOP = HEIGHT - 256
CELLS = {"oak": [(0, 0, 256), (256, 0, 256)], "hazel": [(512, 0, 256)], "conifer": [(768, 0, 256)], "grass": [(1024, 0, 256)], "flower": [(1280, 0, 256)], "crop": [(1536, 0, 256)], "wisp": [(1792, 0, 256)]}
