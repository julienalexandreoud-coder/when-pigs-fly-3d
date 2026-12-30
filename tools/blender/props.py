"""Props in the same style as the characters: the TNT crate of the first flights
and the farmer's overnight building site. Loaded by characters.py."""
from sculpt import *  # noqa: F401,F403

# ================================================================ TNT crate
# Open wooden crate about two units wide, seven dynamite sticks look out of it.
shell = cut(brick((0, 0, 0), (.9, .66, .9), .05), brick((0, .3, 0), (.76, .8, .76), .04), .03)
grooves = lambda P: np.minimum(np.abs(P[:, 1] + .2), np.abs(P[:, 1] - .22)) - .022
planks = cut(shell, lambda P: np.maximum(grooves(P), .86 - np.maximum(np.abs(P[:, 0]), np.abs(P[:, 2]))), .02)
posts = [brick((sx * .86, 0, sz * .86), (.13, .74, .13), .045) for sx in (1, -1) for sz in (1, -1)]
rims = [brick((0, y, z), (.9, .1, .07), .035) for y in (.6, -.6) for z in (.92, -.92)]
rims += [brick((x, y, 0), (.07, .1, .9), .035) for y in (.6, -.6) for x in (.92, -.92)]
frame = melt(.015, *posts, *rims)
sticks = [(0, 0), (.42, .1), (-.42, -.06), (.2, -.42), (-.24, .42), (.24, .46), (-.24, -.46)]
dynamite = melt(0, *[tin((x, .42 + .07 * (i % 3), z), .19, .5, .045, (.05 * (i % 2), 0, .06 - .04 * (i % 3))) for i, (x, z) in enumerate(sticks)])
tips = lambda P: 0 * P[:, 1] + .82 - P[:, 1]
fuse = limb([(0, .85, 0), (.05, 1.08, .04), (.2, 1.2, .1), (.3, 1.12, .2)], [.05, .05, .045, .04])
crate = melt(.01, planks, frame, dynamite, fuse)
skin('crate', crate, (-1.15, -.9, -1.15), (1.15, 1.35, 1.15), .03, 2000, 'plank',
     [('frame', grow(frame, .012)), ('stick', grow(dynamite, .012)), ('fuse', grow(fuse, .012))])

# ================================================================ building site
# A cannon-shaped something under a big cloth that hangs to the ground in folds,
# tied with two ropes, inside a scaffold of poles. Ground at y = 0.
barrel = limb([(-1.25, 1.25, 0), (1.35, 2.75, 0)], [.98, .8])
belly = melt(.9, barrel, ell((-.7, .75, 0), (1.55, 1.15, 1.25)), ell((.5, .7, 0), (1.1, 1.1, .95)))


def folds(P):
    a = np.arctan2(P[:, 2], P[:, 0] + .2)
    low = np.clip((2.1 - P[:, 1]) / 2.1, 0, 1)
    return (.1 * np.sin(a * 9 + .8 * np.sin(a * 3)) + .05 * np.sin(a * 17 + 1)) * low ** 1.4


def drape(P):
    low = np.clip((1.6 - P[:, 1]) / 1.6, 0, 1)
    Q = P.copy()
    k = 1 / (1 + .22 * low ** 2)
    Q[:, 0] = P[:, 0] * k
    Q[:, 2] = P[:, 2] * k
    Q[:, 1] = np.maximum(P[:, 1], .75)
    return np.maximum((belly(Q) - folds(P)) * .72, -P[:, 1])


ropes = [lambda P, x=x: np.abs((P[:, 0] - x) * .87 + (P[:, 1] - 1.8) * .5) - .07 for x in (-.75, .75)]
band = lambda P: np.minimum(ropes[0](P), ropes[1](P))
cloth = lambda P: drape(P) - .05 * np.clip(1 - np.maximum(band(P), 0) / .05, 0, 1)
patch = brick((-.35, 1.35, 1.5), (.34, .3, 1), .05, (0, 0, .2))
skin('cloth', cloth, (-3.1, -.08, -2.3), (3.1, 4.0, 2.3), .07, 3200, 'cloth', [('patch', patch), ('rope', band)], shade_with=drape)

poles = []
for x in (-2.7, 2.6):
    for z in (-1.9, 1.9):
        poles.append(limb([(x, -.1, z), (x + .04, 2, z * .99), (x, 4.1 + .1 * (x > 0) - .12 * (z > 0), z)], [.12, .105, .095]))
beams = [limb([(-3.05, y, z), (3.0, y + .1, z)], [.09, .09]) for y in (3.55,) for z in (-1.98, 1.98)]
beams += [limb([(x, 3.72, -2.35), (x, 3.68, 2.35)], [.09, .09]) for x in (-2.7, 2.6)]
brace = [limb([(-2.75, .3, -1.98), (2.65, 3.4, -1.98)], [.085, .085])]
deck = [brick((0, 3.88, z), (3.05, .055, .19), .03, (0, .015 * i, 0)) for i, z in enumerate((-1.45, -1.02, -.6))]
lash = [ell((x, y, z), (.19, .17, .19)) for x in (-2.7, 2.6) for z in (-1.94, 1.94) for y in (3.62,)]
frame2 = melt(.03, *poles, *beams, *brace, *deck, *lash)
skin('scaffold', frame2, (-3.3, -.05, -2.6), (3.3, 4.4, 2.6), .055, 2200, 'pole', [('board', grow(melt(0, *deck), .012)), ('rope', grow(melt(0, *lash), .012))])
