"""Pictures of docs/shared/boss-fx: the splashes, the foam and what lies on the ground. Grey values only; the module colours them.
Usage: python scripts/build_shared_boss_fx.py <folder with the painted splashes 24_tall0.png ...>
Needs Pillow and numpy. The same input gives the same files."""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parents[1] / "docs/shared/boss-fx/art"
SIZE, PAD = 1024, 6
# Rows of the splash sheet from the top: kind, height. Three pictures side by side. Repeated in boss-fx-core.js (CELLS).
ROWS = [("tall", 384), ("fall", 272), ("wide", 208), ("low", 160)]
rng = np.random.default_rng(24)


def dense(alpha, share):
    """The box that holds the body of a splash without the last stray drops."""
    box = []
    for axis in (0, 1):
        run = np.cumsum(alpha.sum(axis=axis)) / alpha.sum()
        box.append((int(np.searchsorted(run, share)), int(np.searchsorted(run, 1 - share))))
    (x0, x1), (y0, y1) = box
    m = 14
    return max(0, x0 - m), max(0, y0 - m), min(alpha.shape[1], x1 + m), min(alpha.shape[0], y1 + m)


def splashes(source):
    sheet, top, third = Image.new("RGBA", (SIZE, SIZE)), 0, SIZE // 3
    for kind, high in ROWS:
        for i in range(3):
            im = Image.open(source / f"24_{kind}{i}.png").convert("RGBA")
            im = im.crop(dense(np.asarray(im)[..., 3] / 255, .004))
            p = np.asarray(im.resize((third - 2 * PAD, high - 2 * PAD), Image.LANCZOS)).astype(float) / 255
            light = p[..., :3] @ [.3, .59, .11]
            grey = np.clip((light - .1) / .82, 0, 1)
            # Nothing may end in a straight line at the rim of its picture: towards it only drops are left.
            y, x = np.mgrid[0:p.shape[0], 0:p.shape[1]].astype(float)
            rim = np.minimum(np.minimum(x, p.shape[1] - 1 - x) / p.shape[1], np.minimum(y, (p.shape[0] - 1 - y) * 3) / p.shape[0])
            p[..., 3] *= np.clip(rim / .13 + 1.6 * many(512, 24, 2)[:p.shape[0], :p.shape[1]] - .8, 0, 1) > .5
            # Under the outline of a cut-out the colour runs on, so that a small picture keeps no dark rim.
            cell = np.dstack([grey] * 3 + [p[..., 3]])
            sheet.paste(Image.fromarray((cell * 255).round().astype("uint8"), "RGBA"), (i * third + PAD, top + PAD))
        top += high
    save(sheet, "splash.webp", 82)


def save(image, name, quality):
    OUT.mkdir(parents=True, exist_ok=True)
    image.save(OUT / name, "WEBP", quality=quality, method=6, exact=False)
    print(name, image.size, (OUT / name).stat().st_size)


def smooth(size, cells):
    """Noise that repeats at the edges."""
    grid = rng.random((cells, cells))
    at = np.arange(size) * cells / size
    i, f = at.astype(int), at % 1
    f = f * f * (3 - 2 * f)
    a, b = grid[i % cells], grid[(i + 1) % cells]
    row = lambda g: g[:, i % cells] * (1 - f) + g[:, (i + 1) % cells] * f
    return row(a) * (1 - f)[:, None] + row(b) * f[:, None]


def many(size, cells, steps=4):
    return sum(smooth(size, cells * 2 ** k) / 2 ** k for k in range(steps)) / sum(1 / 2 ** k for k in range(steps))


def foam(size=512, cells=7):
    """A net of foam as a height: 1 on the thickest threads, 0 in the open water. A threshold draws it thin or full."""
    y, x = np.mgrid[0:size, 0:size] / size
    x = x + .07 * (many(size, 4) - .5) * 2
    y = y + .07 * (many(size, 4) - .5) * 2
    points = (np.stack(np.mgrid[0:cells, 0:cells], -1).reshape(-1, 2) + rng.random((cells * cells, 2)) * .95) / cells
    first, second = np.full((size, size), 9.), np.full((size, size), 9.)
    for px, py in points:
        dx, dy = (np.abs((x - px + .5) % 1 - .5), np.abs((y - py + .5) % 1 - .5))
        d = np.hypot(dx * .75, dy * 1.25)
        second = np.where(d < first, first, np.minimum(second, d))
        first = np.minimum(first, d)
    thread = np.clip(1 - (second - first) * cells * 1.5, 0, 1)
    patch = many(size, 5)
    value = np.clip(thread * (.35 + 1.1 * patch) + .5 * np.clip(patch - .58, 0, 1) / .42, 0, 1)
    # The second picture, in blue: strokes of running water, long the one way and thin the other.
    y, x = np.mgrid[0:size, 0:size] / size
    bend = .05 * (many(size, 3) - .5)
    long = np.zeros((size, size))
    for k, (across, along) in enumerate(((14, 2), (26, 4), (44, 7))):
        grid = rng.random((across, along))
        u, v = (x * along) % along, ((y + bend) % 1) * across
        i, j, f, g = v.astype(int), u.astype(int), v % 1, u % 1
        f, g = f * f * (3 - 2 * f), g * g * (3 - 2 * g)
        at = lambda a, b: grid[a % across, b % along]
        row = (at(i, j) * (1 - g) + at(i, j + 1) * g) * (1 - f) + (at(i + 1, j) * (1 - g) + at(i + 1, j + 1) * g) * f
        long += row / 2 ** k
    long = np.clip((long / 1.75 - .5) * 1.7 + .5, 0, 1)
    p = (np.dstack([value, value, long]) * 255).astype("uint8")
    save(Image.fromarray(p), "foam.webp", 84)


def crack(size):
    """Stone burst from the middle: alpha is the crack, grey is dark in it and light on its broken edge."""
    big = size * 2
    im = Image.new("L", (big, big))
    draw, mid = ImageDraw.Draw(im), big / 2

    def stroke(a, b, wide, thin):
        a, b = np.array(a), np.array(b)
        way = (b - a) / max(1e-6, np.hypot(*(b - a)))
        side = np.array([-way[1], way[0]])
        draw.polygon([tuple(p) for p in (a + side * wide / 2, b + side * thin / 2, b - side * thin / 2, a - side * wide / 2)], fill=255)

    # Straight pieces that keep running outwards, and here and there a piece across from one arm to the next.
    arms, rings = 11, []
    for i in range(arms):
        out, wide, long = (i + rng.uniform(-.3, .3)) * 2 * np.pi / arms, rng.uniform(.016, .034) * big, rng.uniform(.55, .96)
        points, r = [(mid, mid)], 0
        while r < long:
            r = min(long, r + rng.uniform(.1, .2))
            way = out + rng.normal(0, .13)
            points.append((mid + np.cos(way) * r * mid, mid + np.sin(way) * r * mid))
        for k, (a, b) in enumerate(zip(points, points[1:])):
            stroke(a, b, wide * (1 - k / len(points)), wide * (1 - (k + 1) / len(points)) + 1)
            if k and rng.random() < .55:
                way = out + rng.choice([-1, 1]) * rng.uniform(.5, 1.)
                far = rng.uniform(.08, .2) * mid
                stroke(b, (b[0] + np.cos(way) * far, b[1] + np.sin(way) * far), wide * .4, 1)
        rings.append(points)
    for i, points in enumerate(rings):
        other = rings[(i + 1) % arms]
        for k in (1, 2, 3):
            if k < len(points) and k < len(other) and rng.random() < .5 / k ** .5:
                stroke(points[k], other[k], .012 * big / k ** .5, .006 * big)
    # The slab is crushed in the middle.
    hub = [(mid + np.cos(a) * r, mid + np.sin(a) * r) for a, r in zip(np.linspace(0, 2 * np.pi, 13)[:-1], rng.uniform(.03, .075, 12) * big)]
    draw.polygon(hub, fill=255)
    mask = np.asarray(im.resize((size, size), Image.LANCZOS)) / 255
    wide = np.asarray(im.filter(ImageFilter.MaxFilter(9)).resize((size, size), Image.LANCZOS)) / 255
    rim = np.clip(wide - np.roll(mask, (-2, -2), (0, 1)), 0, 1) * np.clip(np.roll(wide, (3, 3), (0, 1)), 0, 1)
    return np.dstack([np.clip(rim, 0, 1) * .8 * (1 - mask), np.clip(mask + .55 * rim, 0, 1)])


def patch(size):
    """A wet spot as a height that falls to its ragged rim."""
    y, x = np.mgrid[0:size, 0:size] / size * 2 - 1
    value = np.clip(1.12 - np.hypot(x, y) + (many(size, 5) - .5) * .62, 0, 1)
    value *= np.clip((1 - np.maximum(abs(x), abs(y))) * 12, 0, 1)
    return np.dstack([value, value])


def puff(size, k):
    """A cloud of steam in three flat tones, its rim soft; the later pictures are more torn."""
    y, x = np.mgrid[0:size, 0:size] / size * 2 - 1
    field = np.zeros((size, size))
    light = np.zeros((size, size))
    for _ in range(13 + 3 * k):
        a, r = rng.uniform(0, 2 * np.pi), rng.uniform(0, .58 + .04 * k)
        cx, cy, s = np.cos(a) * r, np.sin(a) * r * .85, rng.uniform(.3, .5) - .03 * k
        d = np.hypot(x - cx, y - cy) / s
        ball = np.clip(1 - d, 0, 1)
        light += ball ** .5 * ((-(x - cx) * .4 - (y - cy)) / s)
        field = np.maximum(field, ball)
    torn = field - k * .07 - (many(size, 6) - .4) * .22
    alpha = (field > .02) * np.clip(torn * 7, 0, 1) * np.clip((1 - np.maximum(abs(x), abs(y))) * 10, 0, 1)
    tone = np.select([light > .12, light > -.3], [.95, .74], .52)
    tone = np.asarray(Image.fromarray((tone * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(1.2))) / 255
    return np.dstack([tone, alpha])


def ground():
    half, sheet = SIZE // 2, np.zeros((SIZE, SIZE, 2))
    sheet[:half, :half] = crack(half)
    sheet[:half, half:] = crack(half)
    sheet[half:, :half] = patch(half)
    small = half // 2
    for k in range(4):
        y, x = half + small * (k // 2), half + small * (k % 2)
        sheet[y:y + small, x:x + small] = puff(small, k)
    p = (np.clip(sheet, 0, 1) * 255).astype("uint8")
    save(Image.fromarray(np.dstack([p[..., 0]] * 3 + [p[..., 1]]), "RGBA"), "ground.webp", 80)


if __name__ == "__main__":
    splashes(Path(sys.argv[1]))
    foam()
    ground()
