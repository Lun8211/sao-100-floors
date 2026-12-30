"""Paints the pictures of the floor 85 field props and sluice gear. Called by build_floor_085_field_props.py in the system Python
(needs numpy, Pillow and opencv): paint_floor_085_field_props.py <field|sluice> <work folder>.
Reads <work folder>/<set>.npz, .json and _ao.png and writes the JPEG pictures beside them. Colours come from the place in space
of every texel, so the paint runs on over the seams; no outside pictures are used.
"""

import json
import sys
from pathlib import Path
import cv2
from PIL import Image
import numpy as np

F = np.float32


def rgb(h):
    h = h.lstrip("#")
    return np.array([int(h[i : i + 2], 16) for i in (0, 2, 4)], F) / 255


def _h(i, j, k, s):
    n = (i * 374761393 + j * 668265263 + k * 2147483647 % 2**31 + k * 1274126177 + s * 982451653).astype(np.int64) & 4294967295
    n = (n ^ n >> 13) * 1274126177 & 4294967295
    return ((n ^ n >> 16) & 16777215).astype(F) / F(16777215)


_g = np.random.default_rng(7)
_pm = np.concatenate([_g.permutation(1024)] * 3).astype(np.int32)
_rv = _g.random(3072).astype(F)


def vn(p, s=0):
    p = np.asarray(p, F)
    fl = np.floor(p)
    f = p - fl
    i = fl.astype(np.int32) & 1023
    f = f * f * (3 - 2 * f)
    a, b, c = (i[..., 0], i[..., 1], i[..., 2])
    x, y, z = (f[..., 0], f[..., 1], f[..., 2])
    r = 0
    s = s * 131 & 1023
    for dx in (0, 1):
        A = _pm[(a + dx & 1023) + s]
        for dy in (0, 1):
            B = _pm[A + (b + dy & 1023)]
            q = B + c
            r = r + (_rv[q] * (1 - z) + _rv[(q - B + 1 & 1023) + B] * z) * (x if dx else 1 - x) * (y if dy else 1 - y)
    return r


def fbm(p, s=0, o=3):
    r = 0
    a = 0.5
    t = 0
    for k in range(o):
        r = r + a * vn(p * 2.03**k, s + k * 17)
        t += a
        a *= 0.5
    return r / t


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def nz(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-09)


def tones(c, jit=0.1, scale=9, amb=0.0):
    nl = c["nv"] @ c["light"]
    n = fbm(c["loc"] * scale, 31, 2) - 0.5
    return (nl, n)


def ramp(v, cols, cuts, w=0.05):
    """Colour in steps: `cuts` are the borders between the colours."""
    r = np.repeat(rgb(cols[0])[None], len(v), 0)
    for k, cu in zip(cols[1:], cuts):
        a = ss(cu - w, cu + w, v)[:, None]
        r = r * (1 - a) + rgb(k) * a
    return r.astype(F)


def mix(a, b, t):
    return a * (1 - t[:, None]) + (b if b.ndim > 1 else b[None]) * t[:, None]


def lightv(c, j=0.16, scale=9):
    nl, n = tones(c, scale=scale)
    v = nl * 0.5 + 0.5
    v = v - 0.34 * (1 - c["lit"]) * np.clip(nl * 2, 0, 1) - 0.42 * np.clip(c["ao"], 0, 1) + n * j
    return v


def shade(mt, c):
    L = c["loc"]
    R = c["rest"]
    cur = c["cur"]
    nw = c["nw"]
    h = _h(c["part"].astype(np.int64), c["part"] * 0, c["part"] * 0, 5)
    wear = ss(0.12, 0.4, cur * (0.35 + 1.3 * ss(0.38, 0.62, fbm(R * 9, 3, 3))))
    conc = ss(0.12, 0.4, -cur)
    if mt.startswith("wood"):
        q = L * np.array([1.6, 16, 16], F) + h[:, None] * 37
        g = fbm(q, 11, 3)
        fine = fbm(L * np.array([3.5, 55, 55], F) + h[:, None] * 13, 12, 2)
        v = lightv(c, 0.1, 5) + (h - 0.5) * 0.12
        pal = {"wood": ("#2c1a14", "#52331f", "#7a4e2d", "#9c6a3e"), "woodlight": ("#4a2a18", "#7d4a26", "#ab6d38", "#cf9553")}[mt]
        col = ramp(v + (g - 0.5) * 0.34, pal, (0.36, 0.6, 0.86), 0.035)
        ln = np.abs(((L[:, 1] + L[:, 2] * 0.7) * 15 + g * 2.6 + h * 7) % 1 - 0.5)
        lw = 0.07 + 0.1 * fbm(L * np.array([2.2, 20, 20], F) + h[:, None] * 5, 14, 2)
        a = ss(lw, lw * 0.5, ln) * ss(0.42, 0.62, fbm(L * np.array([1.3, 9, 9], F) + h[:, None] * 21, 16, 2))
        col = mix(col, col * 0.55, a * 0.8)
        col = mix(col, col * 1.16 + 0.015, ss(0.6, 0.72, fine) * 0.55)
        col = mix(col, col * 0.72, ss(0.4, 0.3, fine) * 0.5)
        col = mix(col, rgb(pal[3]) * 1.12, wear * 0.65)
        col = mix(col, col * 0.5, conc * 0.6)
        return wet(c, col)
    if mt == "iron":
        b = fbm(R * 9 + h[:, None] * 3, 21, 3)
        v = lightv(c, 0.1, 10) + (b - 0.5) * 0.28
        col = ramp(v, ("#241f26", "#3d3a43", "#5b5862", "#85828c"), (0.34, 0.6, 0.9), 0.03)
        rm = 0.62 * fbm(R * np.array([13, 9, 13], F) + 4 + h[:, None] * 2, 22, 4) + 0.38 * fbm(R * 46, 26, 2) + 0.1 * np.clip(c["ao"], 0, 1)
        k = 0.592
        a = ss(k, k + 0.03, rm)
        rc = ramp(v, ("#472317", "#743a21", "#9c5630", "#bd7a47"), (0.34, 0.6, 0.9), 0.03)
        col = mix(col, rc, a * 0.92)
        a2 = ss(k - 0.05, k - 0.02, rm) * (1 - a)
        col = mix(col, col * 0.78, a2)
        col = mix(col, rgb("#a7a4ac"), wear * 0.75)
        col = mix(col, col * 0.5, conc * 0.6)
        return wet(c, col)
    if mt == "bronze":
        b = fbm(R * 11 + h[:, None] * 3, 23, 3)
        v = lightv(c, 0.1, 10) + (b - 0.5) * 0.24
        col = ramp(v, ("#3a2816", "#6d5026", "#9a7637", "#c39f58"), (0.34, 0.58, 0.9), 0.03)
        a = ss(0.6, 0.64, fbm(R * 13 + 7, 24, 3))
        col = mix(col, col * np.array([0.62, 0.6, 0.62], F), a * 0.8)
        vg = ss(
            0.6, 0.64, 0.6 * fbm(R * 17 + 17, 25, 3) + 0.4 * fbm(R * 55, 27, 2) + 0.18 * np.clip(c["ao"], 0, 1) + 0.05 * (nw[:, 1] < -0.3)
        )
        col = mix(col, ramp(v, ("#26392f", "#426152", "#66897a", "#8db0a0"), (0.34, 0.6, 0.9)), vg * 0.85)
        col = mix(col, rgb("#dcbd78"), wear * 0.75)
        col = mix(col, col * 0.5, conc * 0.6)
        return wet(c, col)
    if mt == "stone":
        b = fbm(R * 6 + h[:, None] * 9, 41, 3)
        v = lightv(c, 0.12, 7) + (b - 0.5) * 0.26 + (h - 0.5) * 0.1
        col = ramp(v, ("#3b3836", "#66625a", "#928c7f", "#b9b3a2"), (0.34, 0.6, 0.88), 0.03)
        a = ss(0.62, 0.65, fbm(R * 15 + 3, 42, 3))
        col = mix(col, col * 0.8, a)
        a = ss(0.66, 0.69, fbm(R * 13 + 13, 43, 3))
        col = mix(col, col * 1.14, a)
        col = mix(col, rgb("#d6d0bd"), wear * 0.75)
        col = mix(col, col * 0.5, conc * 0.6)
        return moss(c, col, 0.05)
    if mt == "rock":
        b = fbm(R * 2.6, 41, 3)
        v = lightv(c, 0.07, 3) + (b - 0.5) * 0.13 + 0.17 * ss(0.3, 0.62, nw[:, 1]) - 0.05 * ss(0.25, 0.0, np.abs(nw[:, 1]))
        fo = ss(0.3, 0.02, R[:, 1])
        col = ramp(v, ("#4b4a50", "#74726f", "#a19b8c", "#cfc8b2"), (0.4, 0.64, 0.86), 0.022)
        a = ss(0.6, 0.62, fbm(R * 5 + 3, 42, 3))
        col = mix(col, col * 0.87, a)
        a = ss(0.64, 0.66, fbm(R * 6 + 13, 43, 3))
        col = mix(col, col * 1.09, a)
        cr = np.abs(vn(R * np.array([2.6, 1.5, 2.6], F) + fbm(R * 4, 45, 2)[:, None] * 0.9, 44) - 0.5)
        ck = ss(0.01, 0.004, cr) * ss(0.5, 0.58, fbm(R * 1.7 + 8, 46, 2))
        col = mix(col, col * 0.52, ck * 0.9)
        col = mix(col, col * np.array([0.6, 0.62, 0.6], F), fo * 0.85)
        col = mix(col, rgb("#e8e2ce"), wear * 0.7 * (1 - fo * 0.6))
        col = mix(col, col * 0.55, conc * 0.6)
        return moss(c, col, 0.0, up=True)
    if mt == "dirt":
        v = lightv(c, 0.35, 12)
        return ramp(v, ("#3d2c1e", "#5a432c", "#785b3c", "#94754f"), (0.4, 0.6, 0.8), 0.04)
    if mt == "dark":
        return np.repeat(rgb("#120d0c")[None], len(L), 0)
    raise KeyError(mt)


WET = dict(h=0)


def wet(c, col):
    """Damp and a little moss up to WET["h"] metres."""
    if not WET["h"]:
        return col
    R = c["rest"]
    h = WET["h"]
    e = h + 0.05 * (fbm(R * np.array([5, 2, 5], F), 61, 3) - 0.5) * 2
    a = ss(e + 0.012, e - 0.012, R[:, 1])
    col = mix(col, col * np.array([0.6, 0.62, 0.68], F), a * 0.9)
    ln = ss(0.012, 0.004, np.abs(R[:, 1] - e))
    col = mix(col, col * 1.18 + 0.03, ln * 0.45)
    m = (
        0.6 * fbm(R * np.array([13, 19, 13], F), 62, 3)
        + 0.4 * fbm(R * 52, 63, 2)
        + 0.9 * (h * 0.42 - R[:, 1])
        + 0.07 * np.clip(c["ao"], 0, 1)
    )
    k = ss(0.585, 0.605, m) * ss(h * 1.05, h * 0.7, R[:, 1])
    v = lightv(c, 0.35, 24)
    return mix(col, ramp(v, ("#2b351d", "#454f27", "#657033", "#88924a"), (0.36, 0.58, 0.84), 0.03), k * 0.95)


def moss(c, col, bias=0, up=False):
    R = c["rest"]
    n = 0.72 * fbm(R * (3.2 if up else 9), 71, 4) + 0.28 * fbm(R * (22 if up else 46), 73, 2)
    ny = c["nw"][:, 1]
    if up:
        m = n + 0.2 * ss(0.2, 0.9, ny) + 0.1 * ss(0.25, 0.0, R[:, 1]) + 0.1 * np.clip(c["ao"], 0, 1) - 0.018 - 0.09 * ss(-0.1, 0.5, R[:, 0])
        k = ss(0.685, 0.7, m)
    else:
        m = n + bias * ss(0.3, 0.0, R[:, 1]) + 0.08 * np.clip(c["ao"], 0, 1)
        k = ss(0.628, 0.645, m)
    v = lightv(c, 0.45, 18)
    return mix(col, ramp(v, ("#2f3d20", "#495a2a", "#6b7a35", "#93a04c"), (0.38, 0.58, 0.84), 0.03), k)


def save(a, name, q):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    im.save(name, quality=q, optimize=True, subsampling=2)


def pad(img, mask, n=10):
    img = img.copy()
    m = mask.copy()
    k = np.ones((3, 3), np.float32)
    for _ in range(n):
        w = cv2.filter2D(m.astype(np.float32), -1, k, borderType=cv2.BORDER_CONSTANT)
        s = cv2.filter2D(img * m[..., None], -1, k, borderType=cv2.BORDER_CONSTANT)
        g = ~m & (w > 0.5)
        if img.ndim == 3 and s.ndim == 2:
            s = s[..., None]
        img[g] = (s[g].T / w[g]).T
        m |= g
    img[~m] = np.median(img[mask], 0)
    return img


def leafy(c, cvx, bnd):
    L = c["loc"]
    t, s, k = (L[:, 0], L[:, 1], np.round(L[:, 2]))
    n = fbm(np.stack([t * 2.2 + k * 3.7, s * 1.6, k * 0 + 5], 1), 7, 3)
    v = 0.5 + 0.2 * t + 0.42 * (n - 0.5) - 0.1 * (s < 0)
    col = ramp(v, ("#2f5a24", "#4a7d2c", "#76a637", "#b6cf4e"), (0.36, 0.5, 0.68), 0.03)
    col = mix(col, rgb("#a9c65a"), ss(0.07, 0.03, np.abs(s)) * ss(1.02, 0.8, t) * 0.55 * (k < 2.5))
    a = np.abs((t * 7 - np.abs(s) * 0.8) % 1 - 0.5)
    col = mix(col, col * 0.84, ss(0.07, 0.03, a) * 0.6 * (k < 2.5))
    col = mix(col, col * 0.62, ss(0.18, 0, t) * 0.6 * (k < 2.5))
    return (mix(col, col * 0.62, ss(0.8, 0.97, np.abs(s)) * 0.7), np.zeros_like(col))


def stem(c, cvx, bnd):
    n = fbm(c["rest"] * np.array([30, 5, 30], F), 9, 2)
    v = 0.45 + 0.35 * c["rest"][:, 1] / 1.05 + 0.25 * (n - 0.5) + 0.12 * c["nw"][:, 1]
    col = ramp(v, ("#3a6326", "#5c8b2f", "#86ad3c", "#b4cb5a"), (0.42, 0.6, 0.78), 0.04)
    return (col, np.zeros_like(col))


# What the bells give at night is worked out backwards: the colour wanted on the screen, through the tone curve of the floor
# (three.js ACES, exposure 1.15), to the light needed. NIGHT is the emissiveIntensity that goes with the picture.
NIGHT = 2.4


def light_for(hexs):
    """The light whose colour on the screen comes nearest to each wanted colour (squares of linear-ish Lab differences), found by search."""
    I = np.array([[0.59719, 0.35458, 0.04823], [0.076, 0.90834, 0.01566], [0.0284, 0.13383, 0.83777]])
    O = np.array([[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]])

    def lab(c):
        t = np.cbrt(np.maximum(c @ np.array([[0.4122, 0.2119, 0.0883], [0.5363, 0.6807, 0.2817], [0.0514, 0.107, 0.63]]), 0))
        return t @ np.array([[0.2105, 1.978, 0.0259], [0.7936, -2.4286, 0.7828], [-0.0041, 0.4506, -0.8087]])

    screen = lambda r: np.clip(
        (lambda x: (x * (x + 0.0245786) - 9.0537e-05) / (x * (0.983729 * x + 0.432951) + 0.238081))(r * 1.15 / 0.6 @ I.T) @ O.T, 0, 1
    )
    o = []
    # what the night sky adds on a pale bell (measured)
    base = np.array([0.025, 0.1, 0.22])
    for h in hexs:
        t = lab(rgb(h).astype(np.float64) ** 2.2)
        c = np.array([0.5, 0.5, 0.5])
        w = 0.55
        for k in range(26):
            g = np.linspace(-w, w, 9)
            G = np.stack(np.meshgrid(g, g, g, indexing="ij"), -1).reshape(-1, 3)
            q = np.clip(np.sqrt(c) + G, 0, np.sqrt(NIGHT)) ** 2
            d = ((lab(screen(q + base)) - t) ** 2 * np.array([0.35, 1.6, 1.6])).sum(1)
            c = q[d.argmin()]
            w *= 0.72
        o.append(c / NIGHT)
    return np.array(o)


def enc(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-09) ** (1 / 2.4) - 0.055).astype(F)


def bell(pal, glow):

    def f(c, cvx, bnd):
        L = c["loc"]
        j, h, ins = (L[:, 0], L[:, 1], L[:, 2] > 0.5)
        d = np.abs((j + 0.5) % 1 - 0.5)
        n = fbm(np.stack([j * 5, h * 1.2, h * 0 + 3], 1), 13, 2)
        v = 0.25 + 0.62 * h + 0.16 * (n - 0.5) + 0.1 * ss(0.0, 0.5, d)
        col = ramp(v, pal, (0.4, 0.62, 0.86), 0.05)
        rib = np.abs(j % 1 * 4 % 1 - 0.5)
        col = mix(col, col * 0.9, ss(0.1, 0.04, np.abs(rib - 0.0)) * ss(1.05, 0.5, h) * 0.6)
        col = mix(col, rgb(pal[0]) * 0.82, ss(0.055, 0.02, d) * ss(1.02, 0.85, h) * 0.75)
        col = mix(col, rgb("#f4fdff"), ss(0.98, 1.14, h) * 0.45)
        col = np.where(ins[:, None], rgb(pal[1]) * 0.8 + (rgb(pal[3]) - rgb(pal[1])) * (1 - np.clip(h, 0, 1))[:, None] * 0.75, col)
        key = light_for(("#1787c6", "#2FC4FF", "#b4f0ff", "#dcf9ff") if glow == "#2FC4FF" else ("#6a42cc", "#9060FF", "#d9c8ff", "#efe4ff"))
        blend = lambda a, b, t: a * (1 - t[:, None]) + b * t[:, None]
        e = blend(np.repeat(key[:1], len(h), 0), key[1], ss(0.02, 0.3, h))
        e = blend(e, key[2], ss(0.74, 1.14, h) * 0.9)
        e = blend(e, e * 0.62, ss(0.06, 0.02, d) * ss(1.05, 0.6, h) * 0.8)
        e = np.where(ins[:, None], blend(np.repeat(key[2:3], len(h), 0), key[3], np.clip(1.2 - h, 0, 1)), e)
        return (col.astype(F), enc(e))

    return f


def stamen(c, cvx, bnd):
    t = c["loc"][:, 0]
    col = mix(np.repeat(rgb("#e9d27a")[None], len(t), 0), rgb("#ffe05a"), ss(0.72, 0.85, t))
    k = light_for(("#f7cf7c", "#fff3c4"))
    q = ss(0.6, 0.85, t)[:, None]
    return (col, enc(k[0] * (1 - q) + k[1] * q))


FLOWER = dict(
    leaf=leafy,
    stem=stem,
    bellA=bell(("#3f9fc8", "#5cc3e2", "#8fe0ee", "#d6f7f3"), "#2FC4FF"),
    bellB=bell(("#8a6cc6", "#a98fe0", "#c9b4f0", "#efe4fb"), "#9060FF"),
    stamen=stamen,
)


def paint(which, tmp):
    d = np.load(f"{tmp}/{which}.npz")
    J = json.loads(Path(f"{tmp}/{which}.json").read_text("utf8"))
    S = J["size"]
    TP, TN, TU, TL, TF, TI = (d[k] for k in ("P", "N", "U", "L", "face", "part"))
    X = np.zeros((S, S, 3), np.float64)
    N = X.copy()
    L = X.copy()
    FI = np.full((S, S), -1, int)
    PI = FI.copy()
    U = TU * S
    U = np.stack([U[..., 0], S - U[..., 1]], -1)
    for t in range(len(U)):
        a, b, c = U[t]
        lo = np.floor(U[t].min(0) - 1).astype(int).clip(0, S - 1)
        hi = np.ceil(U[t].max(0) + 1).astype(int).clip(0, S)
        x, y = np.meshgrid(np.arange(lo[0], hi[0]) + 0.5, np.arange(lo[1], hi[1]) + 0.5)
        D = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(D) < 1e-09:
            continue
        w1 = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / D
        w2 = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / D
        w0 = 1 - w1 - w2
        e = -0.75 * max(np.linalg.norm(b - a), np.linalg.norm(c - a), np.linalg.norm(c - b)) / abs(D)
        m = np.minimum(np.minimum(w0, w1), w2) >= e
        sl = (slice(lo[1], hi[1]), slice(lo[0], hi[0]))
        inn = np.minimum(np.minimum(w0, w1), w2) >= -1e-06
        m &= (FI[sl] < 0) | inn
        W = np.stack([w0, w1, w2], -1)[m]
        for A, T in ((X, TP), (N, TN), (L, TL)):
            A[sl][m] = W @ T[t]
        FI[sl][m] = TF[t]
        PI[sl][m] = TI[t]
    M = FI >= 0
    ao = np.asarray(Image.open(f"{tmp}/{which}_ao.png").convert("L")).astype(np.float32) / 255
    w = cv2.GaussianBlur(M.astype(np.float32), (0, 0), 1.2)
    ao = cv2.GaussianBlur(ao * M, (0, 0), 1.2) / np.maximum(w, 0.001)
    pts, nn, ll, fi, pi, oc = (X[M], nz(N[M]).astype(F), L[M], FI[M], PI[M], np.clip(1 - ao[M], 0, 1))
    # distance of every texel to the edges of its own face
    cvx = np.full(len(pts), 9.0)
    ccv = cvx.copy()
    bnd = cvx.copy()
    order = np.argsort(fi, kind="stable")
    cut = np.searchsorted(fi[order], np.arange(len(J["edges"]) + 1))
    for f, E in enumerate(J["edges"]):
        ix = order[cut[f] : cut[f + 1]]
        if not len(ix):
            continue
        p = pts[ix]
        for a, b, k in E:
            a, b = (np.array(a), np.array(b))
            h = b - a
            t = np.clip((p - a) @ h / (h @ h), 0, 1)
            q = np.linalg.norm(p - a - t[:, None] * h, axis=1)
            A = (ccv, bnd, cvx)[k + 1]
            A[ix] = np.minimum(A[ix], q)
    texel = J["texel"]
    wid = max(0.009, 1.6 * texel)
    cur = 0.55 * ss(wid, wid * 0.25, cvx) - 0.45 * ss(wid * 1.2, wid * 0.2, ccv)
    img = np.zeros((S, S, 3), np.float32)
    em = np.zeros((S, S, 3), np.float32)
    C = np.zeros((len(pts), 3), np.float32)
    E_ = C.copy()
    for key in sorted({(p["mat"], p["wet"] or "") for p in J["parts"]}):
        ids = [i for i, p in enumerate(J["parts"]) if (p["mat"], p["wet"] or "") == key]
        s = np.isin(pi, ids)
        mt = key[0]
        if not s.any():
            continue
        WET["h"] = 0.5 if key[1] else 0
        fl = 0.55 + 0.3 * nn[s][:, 1] + 0.06 * nn[s][:, 2] if mt != "rock" else 0.24 + 0.74 * nn[s][:, 1] + 0.14 * nn[s][:, 0]
        o = oc[s] * (1.25 if mt != "rock" else 0.9)
        nv = np.zeros((s.sum(), 3), F)
        nv[:, 0] = fl
        c = dict(
            nv=nv,
            light=np.array([1, 0, 0], F),
            lit=np.ones(s.sum(), F),
            nw=nn[s],
            ao=(o * 0.55).astype(F),
            loc=ll[s].astype(F),
            rest=pts[s].astype(F),
            cur=cur[s].astype(F),
            part=pi[s].astype(np.int64),
        )
        if mt in FLOWER:
            col, e = FLOWER[mt](c, cvx[s], bnd[s])
            E_[s] = e
        else:
            col = shade(mt, c)
        sm = np.array([p["seam"] for p in J["parts"]])[pi[s]]
        if sm.any():
            # joints between boards: dark line, then a worn light edge
            k = ss(0.0062, 0.003, bnd[s]) * sm
            k2 = ss(0.013, 0.0085, bnd[s]) * sm * (1 - k)
            col = mix(col, col * 1.17 + 0.012, k2 * 0.7)
            col = mix(col, col * 0.3, k * 0.92)
        if mt != "rock":
            col = mix(col, col * 0.38, ss(0.45, 1.0, o) * 0.75)
        # rivets are worn bright
        pale = np.array([p["tag"] == "pale" for p in J["parts"]])[pi[s]]
        if pale.any():
            col = np.where(pale[:, None], col * 1.45 + 0.06, col)
        C[s] = col
    img[M] = C
    em[M] = E_
    img = pad(img, M)
    save(img, f"{tmp}/{J['image']}", J["quality"])
    if J.get("glow"):
        g = np.zeros_like(M)
        g[M] = E_.max(1) > 0
        k = pad(em, g, 9)
        near = cv2.dilate(g.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=8) > 0
        dark = M & ~g
        k[~near] = 0
        k[dark] = 0
        e = cv2.resize(k, (512, 512), interpolation=cv2.INTER_AREA)
        save(e, f"{tmp}/{J['glow']}", J["quality"])
    print("atlas", which, "filled %.0f%%" % (M.mean() * 100), "texel mm %.1f" % (texel * 1000))


if __name__ == "__main__":
    paint(*sys.argv[1:3])
