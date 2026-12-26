"""Builds the four refinements of the logo from the first concept.

python tools/build-logo.py [output folder] [scale]
Needs numpy, scipy, opencv-python and Pillow. Every version is made the same way on every run.
"""
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra

ROOT = Path(__file__).resolve().parent.parent
OUT = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / 'brand'
S = float(sys.argv[2]) if len(sys.argv) > 2 else 2
# Measured in the first concept, in its own pixels.
CENTRE, OUTER, INNER = (672.7, 280.6), 198.5, 176.0
LIGHT = (723.0, 321.0)
TEXT_TOP, SUB_TOP, TEXT_END = 500, 640, 690
AMBER = np.array([1.0, 0.60, 0.22], np.float32)
MIST = np.array([0.47, 0.545, 0.495], np.float32)

src = np.asarray(Image.open(ROOT / 'brand/source/first-concept.png').convert('RGB'))
H, W = (int(n * S) for n in src.shape[:2])
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32) / S


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def blur(a, r):
    return cv2.GaussianBlur(a, (0, 0), max(r * S, 0.3))


def clouds(seed, size, octaves=5, stretch=1.0):
    """Soft noise from 0 to 1. `size` is the width of the largest shapes in source pixels."""
    rng, total, out, gain = np.random.default_rng(seed), 0, np.zeros((H, W), np.float32), 1.0
    for _ in range(octaves):
        h, w = max(3, int(src.shape[0] / size * stretch) + 3), max(3, int(src.shape[1] / size) + 3)
        out += gain * cv2.resize(rng.random((h, w), np.float32), (W, H), interpolation=cv2.INTER_CUBIC)
        total, gain, size = total + gain, gain * 0.55, size / 2
    out /= total
    return np.clip((out - out.mean()) / (out.std() * 5) + 0.5, 0, 1)


def warped(field, seed, by):
    dx, dy = (clouds(seed + i, 130, 3) - 0.5 for i in range(2))
    return cv2.remap(field, (xx + dx * by * 2) * S, (yy + dy * by * 2) * S, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)


# ------------------------------------------------------------ the artwork, larger and crisp
def enlarge():
    clean = cv2.bilateralFilter(src, 5, 14, 2).astype(np.float32) / 255
    big = np.clip(cv2.resize(clean, (W, H), interpolation=cv2.INTER_CUBIC), 0, 1)
    soft = big.copy()
    for _ in range(int(3 * S)):
        g = cv2.cvtColor(big, cv2.COLOR_RGB2GRAY)
        lap = cv2.Laplacian(cv2.GaussianBlur(g, (0, 0), S * 0.7), cv2.CV_32F)
        grow, shrink = cv2.dilate(big, np.ones((3, 3), np.uint8)), cv2.erode(big, np.ones((3, 3), np.uint8))
        k = np.clip(np.abs(lap) * 400, 0, 1)[..., None] * 0.35
        big = np.where((lap < 0)[..., None], big + (grow - big) * k, big + (shrink - big) * k)
    return cv2.GaussianBlur(big, (0, 0), 0.6), soft


art, _ = enlarge()
lum = cv2.cvtColor(art, cv2.COLOR_RGB2GRAY)
radius = np.hypot(xx - CENTRE[0], yy - CENTRE[1])
to_light = np.hypot(xx - LIGHT[0], yy - LIGHT[1])
is_text = yy > TEXT_TOP
under = blur(cv2.erode(lum, np.ones((int(9 * S) | 1,) * 2, np.uint8)), 6)
stone = smooth(0.055, 0.15, lum - under) * smooth(0.2, 0.3, lum)
stone[is_text] = smooth(0.2, 0.34, lum[is_text])
# Loose dust of the first concept is replaced, so only large solid parts count as the emblem.
labels, count = ndi.label(stone > 0.5)
sizes = ndi.sum_labels(np.ones_like(labels), labels, np.arange(count + 1))
sizes[0] = 0
solid = blur((sizes[labels] > 60 * S * S).astype(np.float32), 0.25)
in_disc = smooth(OUTER + 0.6, OUTER - 0.6, radius)
in_window = smooth(INNER + 1, INNER - 1, radius)
horizon = 306 + 6 * np.sin(xx / 40)
ground = in_disc * smooth(-2, 6, yy - horizon)
plates = ground * smooth(0.13, 0.24, lum)
ring = solid * smooth(INNER - 4, INNER, radius) * (~is_text)
spikes = solid * (1 - in_disc) * (~is_text) * (radius < 245)
city = in_window * smooth(0.2, 0.34, lum) * smooth(4, -4, yy - horizon)
letters = np.where(is_text, stone, 0)
wall = np.maximum.reduce([ring, spikes, plates, city])


# ------------------------------------------------------------ the disease
def grow(seed, starts, allowed, targets, wander=2.4):
    """Threads that spread like roots: cheapest ways through uneven ground, joined into one tree."""
    step = 2
    gh, gw = src.shape[0] // step, src.shape[1] // step
    rng = np.random.default_rng(seed)
    free = cv2.resize(allowed, (gw, gh), interpolation=cv2.INTER_AREA)
    cost = np.exp(rng.normal(0, 0.55, (gh, gw)) + ndi.gaussian_filter(rng.normal(0, 1, (gh, gw)), 3) * 3 * wander / 2.4) + (1 - np.clip(free, 0, 1)) * 60
    ids = np.arange(gh * gw).reshape(gh, gw)
    rows, cols, vals = [], [], []
    for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1)):
        a = ids[: gh - dy, max(0, -dx): gw - max(0, dx)]
        b = ids[dy:, max(0, dx): gw + min(0, dx)]
        rows.append(a.ravel()); cols.append(b.ravel())
        vals.append(((cost.ravel()[a] + cost.ravel()[b]) / 2 * np.hypot(dx, dy)).ravel())
    graph = coo_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), shape=(gh * gw,) * 2).tocsr()
    origin = [ids[int(y / step), int(x / step)] for x, y in starts]
    far, before, _ = dijkstra(graph, directed=False, indices=origin, return_predecessors=True, min_only=True)
    chance = (free > 0.6) * cv2.resize(targets[0], (gw, gh), interpolation=cv2.INTER_AREA)
    picks = rng.choice(gh * gw, targets[1], replace=False, p=(chance / chance.sum()).ravel())
    flow = {}
    for node in picks:
        while before[node] >= 0:
            flow[(node, before[node])] = flow.get((node, before[node]), 0) + 1
            node = before[node]
    jitter = rng.normal(0, 0.55, (gh * gw, 2))
    at = lambda n: ((n % gw + 0.5) * step + jitter[n, 0], (n // gw + 0.5) * step + jitter[n, 1])
    layer = np.zeros((H, W), np.float32)
    for (a, b), n in flow.items():
        (x0, y0), (x1, y1) = at(a), at(b)
        width = 0.34 * n ** 0.46
        cv2.line(layer, (int(x0 * S * 16), int(y0 * S * 16)), (int(x1 * S * 16), int(y1 * S * 16)), 1.0, max(1, round(width * S)), cv2.LINE_AA, 4)
    return np.clip(blur(layer, 0.24) * 1.25, 0, 1)


def colonies(seed, coverage):
    """Lichen-like patches: Gray-Scott reaction and diffusion, kept to a few places on the emblem."""
    x0, y0, x1, y1 = 440, 70, 906, 492
    h, w = int((y1 - y0) * 1.7), int((x1 - x0) * 1.7)
    rng = np.random.default_rng(seed)
    a, b = np.ones((h, w), np.float32), np.zeros((h, w), np.float32)
    for y, x in zip(rng.integers(0, h, 2600), rng.integers(0, w, 2600)):
        b[y: y + 3, x: x + 3] = 0.6
    kernel = np.array([[0.05, 0.2, 0.05], [0.2, -1, 0.2], [0.05, 0.2, 0.05]], np.float32)
    for _ in range(3200):
        r = a * b * b
        a += 0.42 * cv2.filter2D(a, -1, kernel, borderType=cv2.BORDER_REFLECT) - r + 0.037 * (1 - a)
        b += 0.21 * cv2.filter2D(b, -1, kernel, borderType=cv2.BORDER_REFLECT) + r - (0.037 + 0.06) * b
    pattern = np.zeros((H, W), np.float32)
    ax, ay, bx, by = (int(n * S) for n in (x0, y0, x1, y1))
    pattern[ay:by, ax:bx] = cv2.resize(b, (bx - ax, by - ay), interpolation=cv2.INTER_CUBIC)
    # Growths are full in the middle of a patch and break up into threads and dots at its rim.
    return smooth(0.0, 0.05, pattern - (0.36 - 0.24 * coverage)) * (coverage > 0.02)


def spores(seed, count, where, sizes=(0.3, 1.15), out_of_focus=0.05):
    """Fine dust with depth: mostly pinpoints, a few soft discs close to the eye."""
    rng = np.random.default_rng(seed)
    layer, bokeh = np.zeros((H, W), np.float32), np.zeros((H, W), np.float32)
    p = cv2.resize(where, (src.shape[1], src.shape[0]), interpolation=cv2.INTER_AREA)
    p = np.clip(p, 0, None)
    picks = rng.choice(p.size, count, p=(p / p.sum()).ravel())
    for i in picks:
        x, y = i % src.shape[1] + rng.random(), i // src.shape[1] + rng.random()
        near = rng.random() < out_of_focus
        r = (rng.uniform(1.6, 3.6) if near else sizes[0] + (sizes[1] - sizes[0]) * rng.random() ** 3) * S
        c = (int(x * S * 16), int(y * S * 16))
        cv2.circle(bokeh if near else layer, c, int(r * 16), float(rng.uniform(0.07, 0.2) if near else rng.uniform(0.12, 1) ** 1.6), -1, cv2.LINE_AA, 4)
    return np.clip(blur(layer, 0.3) + blur(bokeh, 0.5), 0, 1)


def haze(seed, low, wide=1.0):
    """Air that is thickest at the foot of the city and thins out upward and sideways."""
    body = warped(clouds(seed, 210, 6, 1.7), seed + 10, 60)
    band = np.exp(-((yy - low) / 62) ** 2) * np.exp(-((xx - CENTRE[0]) / (330 * wide)) ** 4)
    return band * smooth(0.28, 0.78, body)


grain = clouds(5, 3.2, 3) - 0.5
pits = smooth(0.79, 0.9, clouds(6, 7, 3))


# ------------------------------------------------------------ putting a version together
def compose(version):
    v = version
    image = art.copy()
    # The old painted dust and mist outside the emblem goes; each version brings its own air.
    base = np.array([0.058, 0.078, 0.083], np.float32) + np.array([0.02, 0.036, 0.034], np.float32) * np.exp(-((radius / 330) ** 2))[..., None]
    keep = np.maximum(in_disc * (~is_text), np.maximum(solid * (~is_text) * (radius < 245), letters))[..., None]
    image = base * (1 - keep) + image * keep
    # Fresh stone detail, because enlarging alone looks soft.
    body = np.maximum(wall, letters)
    image *= 1 + (grain * (0.3 * wall + 0.16 * letters))[..., None]
    image *= 1 - (pits * (0.3 * ring + 0.16 * letters))[..., None]
    # Less green in the ground, so that the air is what looks ill.
    grey = cv2.cvtColor(image, cv2.COLOR_RGB2GRAY)[..., None]
    calm = (plates * smooth(20, 70, to_light) * v.get('ashen', 0.35))[..., None]
    image = image * (1 - calm) + (grey * np.array([0.98, 1.0, 0.95], np.float32)) * calm
    image *= 1 - (city * v.get('dim', 0))[..., None]

    mark = np.zeros((H, W), np.float32)
    if 'rot' in v:
        rot = v['rot']() * np.maximum.reduce([ring, spikes, plates, city * smooth(0.33, 0.42, lum)])
        mark = np.maximum(mark, rot)
        edge = np.clip(rot - np.roll(rot, (-int(S), -int(S)), (0, 1)), 0, 1)
        image = image * (1 - 0.84 * rot[..., None]) + np.array([0.085, 0.105, 0.09], np.float32) * rot[..., None] * 0.55 + edge[..., None] * 0.16
    if 'threads' in v:
        t = v['threads']()
        mark = np.maximum(mark, t)
        shadow = blur(np.roll(t, (int(0.9 * S), int(0.5 * S)), (0, 1)), 0.7)
        warm = np.exp(-to_light / 48)[..., None]
        colour = np.array([0.47, 0.51, 0.475], np.float32) * (1 - warm) + np.array([0.9, 0.62, 0.36], np.float32) * warm
        lit = np.clip(t - np.roll(t, (int(max(1, 0.4 * S)),) * 2, (0, 1)), 0, 1)
        image *= 1 - (0.6 * shadow)[..., None]
        image = image * (1 - (t * v.get('thread_ink', 0.8))[..., None]) + colour * (t * v.get('thread_ink', 0.8))[..., None] * (0.72 + 0.7 * lit[..., None])

    # Hope: warm light on whatever stone is near it.
    reach = np.exp(-to_light / v.get('reach', 34)) * v.get('hope', 0.7)
    image += (reach * (0.25 + 0.75 * body))[..., None] * AMBER * 0.55
    air = v['air']()
    clear = 1 - v.get('pocket', 0) * np.exp(-((to_light / 62) ** 2))
    air = np.clip(air * clear, 0, 1)
    in_text = smooth(TEXT_TOP - 30, TEXT_TOP + 6, yy)
    air = air * (1 - 0.9 * in_text) * (1 - v.get('front', 0.45) * ring) * (1 - 0.55 * plates)
    tint = MIST * (0.72 + 0.28 * np.exp(-to_light / 120))[..., None] + AMBER * (0.5 * np.exp(-to_light / 42) * v.get('hope', 0.7))[..., None]
    image = image * (1 - (air * 0.74)[..., None]) + tint * (air * 0.74)[..., None]
    dust = v['dust']() * (1 - 0.8 * in_text) * (1 - 0.65 * np.maximum(city, plates))
    near = np.exp(-to_light / 70)[..., None]
    image += dust[..., None] * (np.array([0.5, 0.56, 0.5], np.float32) * (1 - near) + AMBER * near) * v.get('dust_light', 0.75)
    # The light itself, drawn last.
    core = np.exp(-((to_light / 3.1) ** 2)) + 0.5 * np.exp(-to_light / 7) + 0.13 * np.exp(-to_light / 30)
    image += core[..., None] * AMBER * v.get('hope', 0.7) + (np.exp(-((to_light / 2.1) ** 2)))[..., None] * 0.6
    vignette = 1 - 0.42 * smooth(330, 760, np.hypot((xx - 672) * 0.92, (yy - 350) * 1.3))
    finished = np.clip(image * vignette[..., None], 0, 1)

    outside = np.clip(air * 0.8 + dust, 0, 1)
    alpha = np.maximum.reduce([in_disc * (~is_text), solid * (~is_text) * (radius < 245), letters, outside * (1 - in_text), 0.6 * np.exp(-to_light / 30)])
    # One colour: solid stone, with cracks and the marks of the disease cut out of it.
    scar = np.clip(cv2.dilate(mark, np.ones((max(1, int(0.5 * S)),) * 2, np.uint8)) * v.get('cut', 1), 0, 1)
    one = flat_emblem * (1 - smooth(0.35, 0.65, scar))
    if v.get('flat_dust'):
        one = np.maximum(one, smooth(0.42, 0.6, spores(71, v['flat_dust'], drift * (1 - in_disc) * smooth(0.45, 0.7, clouds(72, 120)), (0.7, 1.7), 0)))
    # The light: a full disc with a clear ring around it, wider where hope is the subject.
    gap = 9.5 * v.get('hope', 0.75) ** 1.5 + 2.5
    one *= smooth(gap - 0.4, gap + 0.4, to_light)
    one = np.maximum.reduce([one, smooth(5.6, 4.8, to_light), letters])
    return finished, np.clip(alpha, 0, 1), np.clip(one, 0, 1)


def flatten():
    """The one-colour emblem, taken from the flat version of the concept and laid over this one."""
    flat = cv2.cvtColor(np.asarray(Image.open(ROOT / 'brand/source/monochrome-concept.png').convert('RGB')), cv2.COLOR_RGB2GRAY).astype(np.float32) / 255
    k = 99.0 / OUTER
    u, w = 336.0 + (xx - CENTRE[0]) * k, 138.3 + (yy - CENTRE[1]) * k
    big = cv2.remap(cv2.GaussianBlur(flat, (0, 0), 0.45), u, w, cv2.INTER_CUBIC)
    return smooth(0.37, 0.47, blur(big, 0.5)) * (yy < TEXT_TOP - 15)


flat_emblem = flatten()
below = smooth(-10, 60, yy - CENTRE[1])
roots = [(676, 352), (640, 372), (700, 372), (723, 326), (600, 390)]


def rooted(seed, targets, climb):
    allowed = np.clip(np.maximum.reduce([plates, ring * climb, city * climb, ground * 0.75]), 0, 1)
    where = (plates + ring * climb * 1.6 + city * climb * smooth(230, 300, yy)) * (0.25 + np.exp(-to_light / 150))
    return grow(seed, roots, allowed, (where, targets)) * np.maximum(allowed, 0.4)


drift = np.exp(-((radius - 205) / 75) ** 2) * (~is_text)
VERSIONS = {
    # The invisible threat: the air itself. The city is drowning in it.
    '1-airborne': dict(
        dim=0.12, hope=0.75, front=0.25, dust_light=0.75, flat_dust=260,
        air=lambda: np.clip(1.25 * haze(21, 276, 0.92) + 0.5 * haze(24, 318, 1.15), 0, 1),
        dust=lambda: spores(31, 1100, drift * (0.4 + 1.5 * smooth(0.45, 0.8, clouds(32, 130))) + 0.3 * in_window, (0.25, 1.0), 0.03)),
    # It lives below: pale threads climb out of the cracks onto the ring and the towers.
    '2-rooted': dict(
        hope=0.8, thread_ink=0.85, front=0.6,
        threads=lambda: rooted(41, 230, below * 0.95),
        air=lambda: 0.72 * haze(42, 292),
        dust=lambda: spores(43, 420, drift * below + 0.4 * in_window, (0.25, 0.9), 0.02)),
    # Everything is being eaten: colonies hollow out the stone and it leaves as dust.
    '3-consumed': dict(
        ashen=0.6, hope=0.75, front=0.7, flat_dust=170,
        rot=lambda: colonies(51, smooth(0.44, 0.8, clouds(52, 95, 3) + 0.17 * smooth(600, 860, xx)) * (1 - np.exp(-((to_light / 45) ** 2)))),
        air=lambda: 0.6 * haze(53, 288),
        dust=lambda: spores(54, 900, drift * smooth(640, 880, xx) * smooth(420, 160, yy) * 1.4 + 0.14 * drift, (0.3, 1.5), 0.03)),
    # One light still holds the air back.
    '4-last-light': dict(
        dim=0.3, ashen=0.75, hope=0.95, reach=42, pocket=0.95, front=0.35,
        threads=lambda: rooted(61, 150, below * 0.35), thread_ink=0.6,
        air=lambda: np.clip(1.05 * haze(62, 280, 0.95) + 0.35 * haze(64, 330, 1.1), 0, 1),
        dust=lambda: spores(63, 700, (drift * 0.7 + 0.8 * in_window) * (1 - np.exp(-((to_light / 50) ** 2))), (0.25, 1.0), 0.03)),
}


def picture(a):
    return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))


def cut(a, box):
    x0, y0, x1, y1 = (int(n * S) for n in box)
    return a[y0:y1, x0:x1]


def cut_out(image, alpha):
    """Transparent version. The air fades out before the border, so no straight edge shows."""
    h, w = alpha.shape
    y, x = np.mgrid[0:h, 0:w].astype(np.float32) / S
    border = np.minimum.reduce([x, y, w / S - x, h / S - y])
    alpha = np.where(alpha < 0.9, alpha * smooth(0, 70, border), alpha)
    a = alpha[..., None]
    return picture(np.concatenate([np.clip(image, 0, 1), a], 2))


IN_GAME = '4-last-light'
EMBLEM = (392, 30, 954, 497)
LOGO = (300, 40, 1044, 700)


def icon(image, one=False):
    """Square, closer, without fine dust, so it still reads when it is tiny."""
    x, y, half = CENTRE[0], CENTRE[1] - 1, 228
    part = picture(cut(image, (x - half, y - half, x + half, y + half))).resize((1024, 1024), Image.LANCZOS)
    mask = Image.new('L', (4096, 4096), 0)
    from PIL import ImageDraw
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, 4095, 4095), 4096 * 0.17, fill=255)
    part = part.convert('RGBA')
    part.putalpha(mask.resize((1024, 1024), Image.LANCZOS))
    return part


def for_the_game(image, alpha):
    """The files the game and the web page use."""
    public = ROOT / 'public'
    cut_out(cut(image, LOGO), cut(alpha, LOGO)).save(public / 'logo.webp', quality=88, method=6)
    square = icon(image)
    for size, name in ((64, 'icon-64.png'), (180, 'icon-180.png'), (512, 'icon-512.png')):
        square.resize((size, size), Image.LANCZOS).save(public / name, optimize=True)
    # 1200 x 630 is what chat apps show under a link.
    picture(cut(image, (72, 40, 1272, 670))).resize((1200, 630), Image.LANCZOS).save(public / 'share.jpg', quality=88)


if __name__ == '__main__':
    only = sys.argv[3:]
    for name, version in VERSIONS.items():
        if only and name not in only:
            continue
        folder = OUT / name
        folder.mkdir(parents=True, exist_ok=True)
        image, alpha, one = compose(version)
        picture(image).save(folder / 'full.png', optimize=True)
        cut_out(cut(image, LOGO), cut(alpha, LOGO)).save(folder / 'full-transparent.png', optimize=True)
        cut_out(cut(image, EMBLEM), cut(alpha, EMBLEM)).save(folder / 'emblem.png', optimize=True)
        icon(image).save(folder / 'icon.png', optimize=True)
        flat = np.concatenate([np.full((H, W, 3), 0.86, np.float32), one[..., None]], 2)
        picture(cut(flat, LOGO)).save(folder / 'monochrome.png', optimize=True)
        if name == IN_GAME and OUT == ROOT / 'brand':
            for_the_game(image, alpha)
        print(name)
