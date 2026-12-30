"""Models Pip the pig and the farmer. Usage:
blender -b --factory-startup -P tools/blender/characters.py -- js/three/characters.data.js"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sculpt import *  # noqa: F401,F403,E402

OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1])

# ================================================================ Pip
# Egg-shaped body and a big head in one skin, about one unit in radius.
trunk = melt(.5, ell((-.28, -.02, 0), (.98, .88, .88)), ell((.62, .26, 0), (.82, .78, .8)))
cheeks = sym(ball((.98, -.02, .4), .36))
snout = tin((1.5, .2, 0), .36, .2, .11, (0, 0, -math.pi / 2 + .08))
brow = sym(ell((1.02, .74, .33), (.26, .2, .26)))
pig = melt(.16, melt(.3, trunk, cheeks, brow), snout)
nostrils = sym(ell((1.7, .24, .13), (.1, .115, .062)))
calm = cut(pig, nostrils, .03)
snout_ink = lambda P: np.maximum(1.4 - P[:, 0], snout(P) - .035)
belly_ink = lambda P: ell((.0, -.72, 0), (.95, .52, .66))(P)
nose_hole = grow(nostrils, .012)
BOX = ((-1.5, -1.15, -1.15), (2.0, 1.35, 1.15))

# Closed mouth: a smiling crease under the snout that runs up into the cheeks.
on_face = settle(pig, A((1.02, .06, .72), (1.16, -.12, .6), (1.3, -.25, .4), (1.42, -.32, .2), (1.46, -.34, 0)), 6)
smile = sym(limb([tuple(p) for p in on_face], [.022, .04, .046, .048, .048]))
skin('bodyCalm', cut(calm, smile, .03), *BOX, .034, 5200, 'body',
     [('snout', belly_ink), ('snout', snout_ink), ('ink', nose_hole), ('ink', grow(smile, .006))], shade_with=trunk)

# Screaming mouth: a big cave with a tongue and two rows of teeth.
cave = melt(.12, ell((1.2, -.4, 0), (.52, .36, .47)), ell((1.1, -.6, 0), (.4, .24, .36)))
jaw = melt(.22, pig, ell((.98, -.62, 0), (.52, .34, .56)))
scream = cut(cut(jaw, nostrils, .03), cave, .05)
skin('bodyScream', scream, *BOX, .034, 5600, 'body',
     [('snout', lambda P: np.maximum(belly_ink(P), P[:, 0] - .62)), ('snout', snout_ink), ('ink', nose_hole), ('mouth', grow(cave, .012))], shade_with=trunk)
tongue = melt(.08, limb([(.78, -.66, 0), (1.12, -.62, 0), (1.42, -.7, .03), (1.6, -.9, .06)], [.2, .22, .2, .13], ((0, 1, 0), .5)))
skin('tongue', tongue, (.4, -1.2, -.4), (1.9, -.3, .45), .025, 420, 'tongue')
teeth = [brick((1.42 - abs(k) * .045, -.135 - abs(k) * .012, k * .135), (.055, .085, .062), .035, (0, -k * .16, 0)) for k in (-2, -1, 0, 1, 2)]
teeth += [brick((1.3 - abs(k) * .05, -.74, k * .13), (.05, .06, .058), .03, (0, -k * .16, 0)) for k in (-1.5, -.5, .5, 1.5)]
skin('teeth', melt(0, *teeth), (.9, -.95, -.5), (1.65, .1, .5), .017, 900, 'teeth')

# Floppy ear (left side, mirrored in the game). Pivot at its root.
ear = limb([(0, 0, 0), (-.05, .26, .1), (.03, .47, .24), (.2, .5, .4), (.34, .36, .47)], [.17, .25, .24, .17, .05], ((.55, -.35, .75), .32))
hollow = limb([(.05, .06, .06), (.03, .27, .17), (.1, .43, .3), (.22, .44, .41)], [.06, .15, .14, .07], ((.55, -.35, .75), .5))
skin('ear', cut(ear, grow(lambda P: hollow(P - A(.075, -.045, .1)), 0), .05), (-.5, -.3, -.4), (.75, .95, .85), .022, 900, 'body', [('ear', grow(lambda P: hollow(P - A(.075, -.045, .1)), .012))])

# Leg with a cloven hoof. Pivot at the hip.
shank = limb([(0, .1, 0), (0, -.14, 0), (.03, -.36, 0)], [.27, .22, .185])
hoof = cut(melt(.03, tin((.045, -.46, 0), .2, .11, .05)), brick((.25, -.5, 0), (.17, .2, .022), .015), .02)
skin('leg', melt(.02, shank, hoof), (-.4, -.75, -.4), (.45, .45, .4), .022, 760, 'body', [('hoof', lambda P: P[:, 1] + .375)])

# Curly tail.
curl = [(-.02, 0, 0), (-.14, .05, 0)] + [(-.2 - .035 * k, .06 + .13 * math.sin(k * .9), .13 * math.cos(k * .9)) for k in range(1, 9)]
skin('tail', limb(curl, [.075, .07, .065, .06, .05, .035]), (-.75, -.25, -.3), (.15, .35, .3), .018, 700, 'body')

# Feathered wing, reaching out along +z. Pivot at the shoulder.
arm = limb([(.1, 0, 0), (.24, .06, .4), (.2, .08, .85), (0, .06, 1.2)], [.13, .15, .12, .07], ((0, 1, 0), .62))
feathers = []
for i, (z, back, wide, y) in enumerate([(.16, .62, .15, 0), (.36, .8, .16, .012), (.57, .9, .16, 0), (.78, .92, .155, .012), (.98, .86, .145, 0), (1.15, .7, .125, .012)]):
    lean = .1 + i * .075
    feathers.append(limb([(.12, .05 + y, z), (-back * .5, .035 + y, z + lean * .55), (-back, -.02 + y, z + lean)], [.1, wide, wide * .55], ((0, 1, 0), .3)))
short = [limb([(.14, .1, z), (-.2, .1, z + .05), (-.36, .07, z + .08)], [.08, .12, .07], ((0, 1, 0), .34)) for z in (.2, .4, .6, .8, .98)]
skin('feather', melt(.02, melt(.03, *feathers), melt(.05, arm, *short)), (-1.25, -.2, -.25), (.55, .35, 1.85), .023, 2600, 'feather',
     [('feather2', lambda P: melt(0, arm, *short)(P) - .004)])

# ================================================================ the farmer
# About 3.2 units tall, facing +z, feet at y = 0.
leg = sym  # legs are mirrored on x below, so build them by hand
def xsym(f):
    def g(P):
        Q = P.copy()
        Q[:, 0] = np.abs(Q[:, 0])
        return f(Q)
    return g


legs = xsym(limb([(.2, .95, 0), (.25, .55, .02), (.27, .24, 0)], [.27, .23, .22]))
boots = xsym(melt(.08, limb([(.27, .3, 0), (.27, .16, .02)], [.2, .19]), ell((.28, .13, .16), (.2, .15, .31))))
boots = lambda P, b=boots: np.maximum(b(P), -P[:, 1])
torso = melt(.2, ell((0, 1.12, .04), (.56, .5, .5)), ell((0, 1.56, 0), (.46, .42, .36)))
bib = brick((0, 1.36, .36), (.3, .34, .3), .06)
strap = xsym(limb([(.24, 1.6, .5), (.27, 1.95, .16), (.22, 1.75, -.4), (.1, 1.2, -.6)], [.065] * 4))
trousers = lambda P: np.minimum(np.minimum(P[:, 1] - 1.16, bib(P)), strap(P))
body = melt(.1, torso, legs)
buttons = xsym(ell((.21, 1.6, .47), (.05, .05, .05)))
skin('farmerBody', melt(.02, melt(.03, body, boots), buttons), (-.75, -.05, -.65), (.75, 2.1, .75), .03, 3600, 'shirt',
     [('denim', lambda P: np.maximum(trousers(P), .3 - P[:, 1])), ('boot', lambda P: P[:, 1] - .33), ('brass', grow(buttons, .008))])

head = melt(.12, ell((0, 2.34, 0), (.43, .45, .42)), ell((0, 2.17, .12), (.36, .27, .33)), limb([(0, 1.8, 0), (0, 2.1, 0)], [.2, .2]))
ears = xsym(ell((.44, 2.3, 0), (.1, .14, .08)))
nose = ell((0, 2.29, .5), (.15, .14, .16))
skin('farmerHead', melt(.05, melt(.04, head, ears), nose), (-.65, 1.65, -.55), (.65, 2.95, .8), .028, 2000, 'skin', [('nose', grow(nose, .02))])
# Beard with tufts, and a moustache over it.
beard = melt(.1, ell((0, 2.02, .2), (.42, .3, .34)), *[limb([(x, 1.98, .3), (x * 1.05, 1.76 + abs(x) * .35, .36 - abs(x) * .2)], [.14, .04]) for x in (-.34, -.18, 0, .18, .34)])
beard = cut(beard, ell((0, 2.52, .25), (.42, .36, .5)), .06)
tash = xsym(limb([(.02, 2.19, .55), (.18, 2.16, .52), (.34, 2.2, .38)], [.09, .1, .03]))
brows = xsym(limb([(.09, 2.55, .42), (.2, 2.58, .39), (.31, 2.53, .31)], [.05, .06, .03]))
skin('farmerHair', melt(.02, beard, tash, brows), (-.6, 1.6, -.25), (.6, 2.75, .8), .024, 2200, 'hair')
# Straw hat: dented crown, wavy brim, red band.
def brim(P):
    r = np.hypot(P[:, 0], P[:, 2])
    a = np.arctan2(P[:, 2], P[:, 0])
    y = P[:, 1] - 2.6 - .1 * np.maximum(r - .45, 0) * (1 + 1.1 * np.cos(2 * a)) + .07 * np.maximum(r - .5, 0)
    q = np.stack([r - .93, np.abs(y) - .03], 1)
    return (np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - .025) * .85


crown = cut(limb([(0, 2.6, 0), (0, 2.86, 0), (0, 3.0, 0)], [.47, .43, .36]), ell((0, 3.42, 0), (.15, .2, .4)), .12)
crown = lambda P, c=crown: np.maximum(c(P), 2.56 - P[:, 1])
skin('farmerHat', melt(.06, crown, brim), (-1.1, 2.35, -1.1), (1.1, 3.5, 1.1), .034, 2200, 'straw',
     [('band', lambda P: np.maximum(np.maximum(np.abs(P[:, 1] - 2.73) - .065, np.hypot(P[:, 0], P[:, 2]) - .56), -1))])
# Arm hanging down from the shoulder, with a mitten hand and thumb.
sleeve = limb([(0, 0, 0), (.05, -.32, .02), (.05, -.6, .1)], [.2, .17, .155])
cuff = tin((.05, -.62, .1), .175, .05, .03)
hand = melt(.05, ell((.05, -.83, .13), (.13, .17, .15)), limb([(0, -.74, .2), (-.05, -.86, .3)], [.06, .055]))
skin('farmerArm', melt(.02, melt(.02, sleeve, cuff), hand), (-.35, -1.15, -.3), (.35, .3, .5), .023, 900, 'shirt', [('skin', lambda P: P[:, 1] + .672)])

import props  # noqa: F401,E402  (adds its parts)
export(OUT, 'tools/blender/characters.py')
