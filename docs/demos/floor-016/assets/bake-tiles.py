"""第 16 層的可拼接表面：濕泥、落葉、苔地、鹽殼、碼頭棧板、木紋、茅草、竹編、樹皮、長苔石牆。
全部由程式算出高度場，再推出法線、縫隙陰影與顏色；沒有外部素材。工具函式與第 33 層的 bake-tiles.py 相同。
每種表面輸出兩張：<名稱>.webp（顏色，已乘上縫隙陰影）與 <名稱>-n.webp（RG 法線、B 高度）。
用法：python bake-tiles.py [名稱…]（需要 numpy、scipy、Pillow）"""
import sys, os
import numpy as np
from multiprocessing import Pool
from PIL import Image
from scipy.spatial import cKDTree
from scipy import ndimage as nd

HERE = os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, t: a + (b - a) * t


def lin(*c):
    c = np.array(c, float) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def spec(N, lo, hi, seed, beta=1.0, ax=1.0, ay=1.0):
    """可拼接的帶限雜訊；ax、ay 越大，那個方向的變化越慢（用來拉出木紋與層理）"""
    f = np.fft.rfft2(rng(seed).standard_normal((N, N)))
    k = np.hypot(np.fft.rfftfreq(N)[None, :] * N * ax, np.fft.fftfreq(N)[:, None] * N * ay)
    with np.errstate(divide='ignore'):
        a = np.where(k > 0, k ** -beta, 0) * np.exp(-(k / hi) ** 2) * (1 - np.exp(-(k / lo) ** 2))
    h = np.fft.irfft2(f * a, s=(N, N))
    return (h - h.mean()) / h.std()


def grid(N):
    a = (np.arange(N) + .5) / N
    return np.meshgrid(a, a)  # u 向右、v 向下


def cells(u, v, pts, k=2):
    d, i = cKDTree(pts, boxsize=1.0).query(np.stack([u % 1, v % 1], -1).reshape(-1, 2), k=k, workers=1)
    return d.reshape(*u.shape, k), i.reshape(*u.shape, k)


def scatter(n, seed, relax=2):
    p = rng(seed).random((n, 2))
    for _ in range(relax):
        s = rng(seed + 9).random((n * 40, 2)); i = cKDTree(p, boxsize=1.0).query(s)[1]; d = (s - p[i] + .5) % 1 - .5
        c = np.stack([np.bincount(i, d[:, q], n) / np.maximum(1, np.bincount(i, minlength=n)) for q in (0, 1)], 1); p = (p + c) % 1
    return p


def slope(h, px):
    return (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * px), (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * px)


def occl(h, px, steps=(1, 2, 4, 8, 16, 32), dirs=12):
    """高度場的水平線遮蔽：縫隙、石縫與板縫會自己暗下來"""
    o = np.zeros_like(h)
    for a in np.arange(dirs) / dirs * 2 * np.pi:
        m = np.zeros_like(h)
        for s in steps:
            x, y = int(round(np.cos(a) * s)), int(round(np.sin(a) * s))
            if x or y: m = np.maximum(m, (np.roll(h, (y, x), (0, 1)) - h) / (np.hypot(x, y) * px))
        o += m / np.sqrt(1 + m * m)
    return 1 - o / dirs


def stones(N, L, n, r, seed, flat=.55, sharp=2.2):
    """散落的小石頭：回傳高度（公尺）、編號與遮罩"""
    q = rng(seed); h = np.zeros((N, N)); ids = np.full((N, N), -1)
    for i in range(n):
        R = r[0] + (r[1] - r[0]) * q.random() ** 2.4; px = R / L * N; k = int(px * 1.5) + 2; cx, cy = q.random(2) * N; a = q.random() * 3.14; e = .6 + q.random() * .4
        Y, X = np.mgrid[-k:k + 1, -k:k + 1].astype(float); X -= cx % 1; Y -= cy % 1; c, s = np.cos(a), np.sin(a); x, y = (X * c + Y * s) / px, (Y * c - X * s) / px / e; t = np.arctan2(y, x)
        rad = np.hypot(x, y) * (1 + .1 * np.sin(3 * t + i) + .07 * np.sin(5 * t + i * 2.3)); z = np.clip(1 - rad ** sharp, 0, 1) ** .6 * R * flat * (1 + .25 * x)
        iy, ix = (int(cy) + np.arange(-k, k + 1)) % N, (int(cx) + np.arange(-k, k + 1)) % N; g = np.ix_(iy, ix); m = z > h[g]; h[g] = np.where(m, z, h[g]); ids[g] = np.where(m, i, ids[g])
    return h, ids


def rows(N, count, seed, wmin, wmax, L):
    """分排的木板或石塊：回傳排號、塊號、到左右緣與上下緣的距離（公尺）"""
    u, v = grid(N); q = rng(seed); r = np.floor(v * count).astype(int) % count; fv = v * count % 1; pid = np.zeros((N, N), int); du = np.zeros((N, N)); base = 0
    for j in range(count):
        x, cuts = q.random() * wmin / L, []
        while x < 1.02: cuts.append(x); x += (wmin + (wmax - wmin) * q.random()) / L
        cuts = np.array(sorted(c for c in cuts if c < 1)) if len(cuts) > 1 else np.array([q.random()])
        if len(cuts) > 1 and (cuts[0] + 1 - cuts[-1]) < wmin / L * .7: cuts = cuts[:-1] if len(cuts) > 2 else cuts
        m = r == j; uu = u[m]; k = np.searchsorted(cuts, uu) - 1; lo = np.where(k < 0, cuts[-1] - 1, cuts[k]); hi = np.where(k + 1 >= len(cuts), cuts[0] + 1, cuts[(k + 1) % len(cuts)]); du[m] = np.minimum(uu - lo, hi - uu) * L; pid[m] = base + k % len(cuts); base += len(cuts)
    return r, pid, du, np.minimum(fv, 1 - fv) * L / count, fv


def per(pid, seed, lo=0., hi=1.):
    return (lo + (hi - lo) * rng(seed).random(pid.max() + 2))[pid]


def grainy(N, seed, stretch=26):
    """木紋：細纖維＋年輪波紋＋裂紋，沿 u 方向"""
    fib = spec(N, 30, 420, seed, .35, stretch, 1); ring = spec(N, 3, 40, seed + 1, .9, stretch * .6, 1); crack = spec(N, 10, 160, seed + 2, .5, stretch * 1.4, 1)
    wave = np.sin(ring * 3.1 + fib * .35); return fib, wave, sm(1.75, 2.7, crack)


def save(name, col, h, L, b=None, N=None, dark=.75, bump=1.0, q=(84, 88)):
    px = L / h.shape[0]; ao = occl(h * bump, px); dx, dy = slope(h * bump, px); l = np.sqrt(1 + dx * dx + dy * dy); c = np.clip(col * (1 - dark + dark * ao[..., None] ** 1.5), 0, 1)
    rgb = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055); hh = (h - h.min()) / max(1e-9, h.max() - h.min()) if b is None else np.clip(b, 0, 1); nn = np.stack([-dx / l * .5 + .5, dy / l * .5 + .5, hh], -1)
    for suffix, a, k in (('', rgb, q[0]), ('-n', nn, q[1])):
        im = Image.fromarray((a * 255 + .5).astype(np.uint8)); im = im.resize((N, N), Image.LANCZOS) if N and N != h.shape[0] else im; f = f'{HERE}/{name}{suffix}.webp'; im.save(f, quality=k, method=6); print(name + suffix, im.size, os.path.getsize(f) // 1024, 'KB')


# ── 各種表面 ──
def stamp(N, px, k, q, shape):
    """在隨機位置取一塊會繞回的小格，交給 shape 決定形狀"""
    cx, cy = q.random(2) * N; Y, X = np.mgrid[-k:k + 1, -k:k + 1].astype(float); a = q.random() * 6.283; c, s = np.cos(a), np.sin(a); x, y = (X * c + Y * s) / px, (Y * c - X * s) / px
    return np.ix_((int(cy) + np.arange(-k, k + 1)) % N, (int(cx) + np.arange(-k, k + 1)) % N), x, y


PAL = np.stack([lin(112, 66, 38), lin(152, 104, 52), lin(94, 92, 46), lin(72, 50, 34), lin(136, 128, 60), lin(126, 82, 46), lin(86, 60, 40), lin(104, 110, 56)])
def leaves(h, col, n, r, seed, L, lift=.0016, dark=1.):
    """一片片疊上去的落葉：長橢圓、尖端、中肋與側脈，壓在前面的葉子上"""
    N = h.shape[0]; q = rng(seed)
    for i in range(n):
        R = r[0] + (r[1] - r[0]) * q.random(); px = R / L * N; w = .3 + q.random() * .26; g, x, y = stamp(N, px, int(px * 1.15) + 2, q, None); t = np.clip((x + 1) / 2, 0, 1); hw = w * np.sin(np.pi * t ** (.62 + q.random() * .3)) ** .85; m = (np.abs(x) < 1) & (np.abs(y) < hw)
        if not m.any(): continue
        e = np.abs(y) / np.maximum(hw, 1e-3); rib = np.exp(-(y * 26) ** 2) + .35 * np.exp(-((((x * 5 + np.abs(y) * 4) % 1) - .5) * 9) ** 2) * (e < .9); z = h[g][m].mean() * .75 + h[g] * .25 + lift * (1 + .8 * e ** 2 * (q.random() - .2) + .5 * x * (q.random() - .5)) + rib * .0003
        h[g] = np.where(m, z, h[g]); c = PAL[int(q.random() * len(PAL))] * (.7 + q.random() * .65) * dark; spot = 1 - .4 * (q.random() > .5) * np.exp(-((x - q.random() + .5) ** 2 + (y * 2) ** 2) * 14); cc = c * (1 + rib[..., None] * .4) * (1 - .25 * e[..., None] ** 4) * spot[..., None]; col[g] = np.where(m[..., None], cc, col[g])
    return h, col


def strands(N, n, seed, l, w=1, curve=.02):
    """細長的枝條與鬚根"""
    q = rng(seed); s = np.zeros((N, N))
    for i in range(n):
        x0, y0, a, ln = q.random() * N, q.random() * N, q.random() * 6.28, l[0] + q.random() * (l[1] - l[0]); t = np.linspace(0, ln, int(ln * 2)); b = (q.random() - .5) * curve; ang = a + np.cumsum(np.full(len(t), b * .5)); xs, ys = x0 + np.cumsum(np.cos(ang)) * .5, y0 + np.cumsum(np.sin(ang)) * .5
        for d in range(w): s[(ys + d).astype(int) % N, xs.astype(int) % N] = 1
    return nd.gaussian_filter(s, .6, mode='wrap')


def mud(N=1024, L=3.0):
    base = spec(N, 2, 9, 11, 1.5) * .013 + spec(N, 10, 90, 12, 1.1) * .0026; f = spec(N, 70, 480, 13, .2); h = base + f * .0004; col = mix(lin(62, 47, 34), lin(116, 92, 66), np.clip(.5 + base * 20 + f * .06 + spec(N, 2, 20, 14, 1.2) * .1, 0, 1)[..., None])
    q = rng(15)
    for i in range(18):  # 有蹼的腳印
        px = (.075 + q.random() * .05) / L * N; g, x, y = stamp(N, px, int(px * 1.7), q, None); t = np.arctan2(y, x); d = np.hypot(x, y); toe = (.62 + .55 * np.maximum(0, np.cos(t * 1.0)) * (.55 + .45 * np.abs(np.cos(t * 3.2)))); z = -(1 - sm(toe - .16, toe + .06, d)) + .35 * np.exp(-((d - toe - .16) / .1) ** 2); h[g] += z * .008; col[g] *= (1 + np.minimum(z, 0) * .2)[..., None]
    tw = strands(N, 70, 16, (30, 130), 2); h += tw * .003; col = mix(col, lin(92, 70, 48), np.clip(tw * 1.3, 0, 1)[..., None]); st, ids = stones(N, L, 160, (.006, .026), 17); m = st > .004; h = np.maximum(h, h + st - .004); col = np.where(m[..., None], mix(lin(70, 66, 56), lin(126, 118, 98), per(np.maximum(ids, 0), 18)[..., None]), col)
    h, col = leaves(h, col, 46, (.05, .095), 19, L); lvl = np.quantile(nd.gaussian_filter(h, 6, mode='wrap'), .2); wet = sm(lvl + .003, lvl - .001, h); h = np.maximum(h, lvl - .001); col = mix(col, lin(40, 36, 28), wet[..., None] * .85); save('mud', col, h, L, dark=.7)


def leaf(N=1024, L=2.2):
    h = spec(N, 2, 10, 21, 1.4) * .006; col = np.ones((N, N, 3)) * lin(58, 42, 30); h, col = leaves(h, col, 520, (.05, .1), 22, L, .0012, .62); tw = strands(N, 60, 23, (40, 170), 3); h += tw * .004; col = mix(col, lin(98, 78, 56), np.clip(tw * 1.4, 0, 1)[..., None]); h, col = leaves(h, col, 640, (.045, .1), 24, L, .0017); save('leaf', col, h, L, dark=.9)


def moss(N=1024, L=2.2):
    u, v = grid(N); H = np.zeros((N, N)); I = np.zeros((N, N), int); b = 0
    for n, s, k in ((260, 31, 1.), (1100, 32, .5)):
        d, i = cells(u + spec(N, 6, 40, s + 5, 1) * .004, v + spec(N, 6, 40, s + 6, 1) * .004, scatter(n, s, 1)); r = d[..., 0] / (d[..., 1] + 1e-6); z = (1 - r ** 2) * .016 * k * per(i[..., 0], s + 8, .45, 1.); m = z > H; H = np.where(m, z, H); I = np.where(m, i[..., 0] + b, I); b += n
    f = spec(N, 90, 500, 33, .0); f2 = spec(N, 30, 200, 34, .4); h = H + f * .0009 + f2 * .0011 + spec(N, 2, 8, 35, 1.4) * .006; t = np.clip(.42 + (H - H.mean()) * 26 + f * .1 + f2 * .07 + (per(I, 36) - .5) * .3, 0, 1)[..., None]; col = mix(lin(38, 48, 20), lin(122, 138, 58), t); col = mix(col, lin(150, 128, 62), (sm(1.1, 2., spec(N, 3, 30, 37, 1.1)) * .6)[..., None]); bl = strands(N, 500, 38, (14, 40), 1, .08); h += bl * .004; col = mix(col, lin(146, 160, 76), np.clip(bl * 1.2, 0, 1)[..., None] * .7); h, col = leaves(h, col, 26, (.04, .08), 39, L); save('moss', col, h, L, N=768, dark=.92)


def salt(N=1024, L=4.0):
    u, v = grid(N); d, i = cells(u + spec(N, 4, 40, 41, 1.1) * .005, v + spec(N, 4, 40, 42, 1.1) * .005, scatter(34, 43, 2)); e = (d[..., 1] - d[..., 0]) * L; ridge = np.exp(-(e / .035) ** 2) * (.5 + .5 * sm(-1, 1, spec(N, 3, 20, 44, 1))); crack = 1 - sm(0, .008, e); d2, i2 = cells(u, v, scatter(1500, 45, 1)); gr = (1 - (d2[..., 0] / (d2[..., 1] + 1e-6)) ** 2)
    f = spec(N, 60, 480, 46, .2); h = ridge * .024 - crack * .02 + gr * .004 * per(i2[..., 0], 47) + f * .0006 + spec(N, 2, 10, 48, 1.4) * .005; t = np.clip(.45 + ridge * .5 + f * .05 + spec(N, 1, 9, 49, 1.2) * .16 + (per(i[..., 0], 50) - .5) * .2, 0, 1)[..., None]; col = mix(lin(176, 158, 132), lin(240, 236, 224), t) * (1 - crack[..., None] * .45); save('salt', col, h, L, N=768, dark=.7)


def deck(N=1024, L=2.0):
    r, pid, du, dv, fv = rows(N, 11, 101, .9, 1.9, L); fib, wave, crack = grainy(N, 102, 24); step = L / 11; cup = (1 - (2 * fv - 1) ** 2) * .002; gap = sm(.003, .01, np.minimum(dv, du) + fib * .0006); u, v = grid(N); nail = np.zeros((N, N))
    for k in range(4):
        for o in (.24, .76): nail = np.maximum(nail, 1 - sm(.0042, .006, np.hypot(((u * L - (k + .5) * L / 4) + L / 2) % L - L / 2, (fv - o) * step)))
    worn = sm(.3, 1.8, spec(N, 2, 18, 106, 1.2, 3, 1)); h = gap * (.02 + (per(pid, 104) - .5) * .006) + gap * (cup + wave * .0005 + fib * .00036 - crack * .0036 - nail * .0014); t = np.clip(.46 + wave * .13 + fib * .1 + (per(pid, 105) - .5) * .5 + worn * .1, 0, 1)[..., None]; col = mix(lin(78, 66, 50), lin(164, 146, 114), t) * (1 - crack[..., None] * .55); col = mix(col, lin(64, 50, 42), nail[..., None] * .8)
    e = np.minimum(dv, du); ms = np.clip(sm(.034, .004, e + spec(N, 14, 160, 107, .8) * .006) * sm(-.1, 1.1, spec(N, 2, 16, 108, 1.3)), 0, 1); g = spec(N, 90, 500, 109, .1); h += ms * (.005 + g * .001) * gap + (1 - gap) * ms * .013; col = mix(col, mix(lin(52, 66, 26), lin(112, 126, 54), np.clip(.5 + g * .2, 0, 1)[..., None]), ms[..., None] * .92); save('deck', col, h, L, dark=.92)


def thatch(N=1024, L=1.8):
    u, v = grid(N); n = 3; st = np.zeros((N, N)); tone = np.zeros((N, N)); q = rng(51); w1 = spec(N, 20, 260, 52, .4, 1, 26); w2 = spec(N, 60, 500, 53, .1, 1, 40); rag = spec(N, 12, 160, 54, .5, 1, 1000)[0][None, :] * .05 + spec(N, 60, 400, 55, .2, 1, 1000)[0][None, :] * .03
    c = v * n + rag; r = np.floor(c).astype(int) % n; fv = c % 1; h = fv ** 1.2 * .03 + w1 * .0018 + w2 * .0012; shift = (r * 311) % N; ix = (np.arange(N)[None, :] + shift) % N; ys = np.arange(N)[:, None]; w1b, w2b = w1[ys, ix], w2[ys, ix]; h = fv ** 1.2 * .03 + w1b * .0024 + w2b * .0016; t = np.clip(.46 + w1b * .15 + w2b * .12 + spec(N, 2, 14, 56, 1.2) * .1 + fv * .1, 0, 1)[..., None]; col = mix(lin(84, 70, 46), lin(196, 172, 118), t); col = mix(col, lin(120, 112, 96), (sm(.2, 1.8, spec(N, 2, 16, 57, 1.2)) * .5)[..., None]); butt = sm(.9, 1., fv)[..., None]; col = mix(col, lin(150, 122, 74), butt * .5)
    ms = sm(.95, 1.9, spec(N, 2, 24, 58, 1.1) + w2b * .12); col = mix(col, mix(lin(56, 66, 28), lin(118, 126, 56), np.clip(.5 + w2b * .22, 0, 1)[..., None]), ms[..., None] * .85); h += ms * .004; save('thatch', col, h, L, dark=.95)


def weave(N=768, L=1.2):
    u, v = grid(N); n = 28; iu, iv = np.floor(u * n).astype(int), np.floor(v * n).astype(int); fu, fv = u * n % 1, v * n % 1; over = ((iu + iv) % 4) < 2; g1 = spec(N, 40, 384, 61, .2, 1, 30); g2 = spec(N, 40, 384, 62, .2, 30, 1); q = rng(63); a, b = q.random(n), q.random(n)
    pos = np.where(over, ((iv + iu) % 4 + fv) / 2, ((iu + iv - 2) % 4 + fu) / 2); cross = np.where(over, fu, fv); prof = np.clip(1 - np.abs(2 * cross - 1) ** 5, 0, 1); lift = np.sin(np.pi * np.clip(pos, 0, 1)) ** .6; h = prof * (.0028 + lift * .0052) + np.where(over, g1, g2) * .0002; tone = np.where(over, a[iu], b[iv]); t = np.clip(.34 + tone * .4 + np.where(over, g1, g2) * .09 + lift * .16, 0, 1)[..., None]; col = mix(lin(104, 80, 48), lin(202, 170, 114), t); gapm = sm(.5, .02, prof)[..., None]; col = mix(col, lin(38, 28, 18), gapm); col *= (1 - .3 * sm(.4, 1.9, spec(N, 1, 8, 64, 1.2)))[..., None]; save('weave', col, h, L, dark=.8)


def bark(N=1024, L=2.0):
    u, v = grid(N); w = spec(N, 2, 14, 71, 1.4, 1, 1) * .012; p = scatter(210, 72, 1); p2 = np.stack([p[:, 0], p[:, 1]], 1); s = 4  # 直向拉長的裂片
    q = np.concatenate([np.stack([p2[:, 0], (p2[:, 1] + k) / s], 1) for k in range(s)]); d, i = cells(u + w, v + spec(N, 3, 20, 73, 1.2) * .01, scatter(150, 74, 0)); fu = 1 - np.abs(np.sin((u * 9 + spec(N, 2, 24, 75, 1.2, 1, 5) * .42) * np.pi)) ** .55; fine = spec(N, 18, 260, 76, .5, 1, 9); cross = sm(1.0, 2.2, spec(N, 10, 90, 77, .8, 5, 1)); plate = 1 - fu; h = plate ** .7 * .036 + fine * .0022 - cross * .008 * plate + spec(N, 3, 20, 78, 1.3) * .004; t = np.clip(.2 + plate * .52 + fine * .1 + spec(N, 2, 14, 79, 1.2) * .08, 0, 1)[..., None]; col = mix(lin(46, 36, 28), lin(142, 122, 98), t)
    lic = sm(1.05, 1.5, spec(N, 5, 60, 80, .9)) * sm(.2, .6, plate); col = mix(col, lin(150, 158, 128), lic[..., None] * .7); g = spec(N, 80, 500, 81, .1); ms = sm(.55, 1.4, spec(N, 2, 18, 82, 1.2) + (1 - plate) * .7 + g * .1); col = mix(col, mix(lin(46, 58, 22), lin(108, 122, 50), np.clip(.5 + g * .2, 0, 1)[..., None]), ms[..., None] * .8); h += ms * (.004 + g * .001); save('bark', col, h, L, dark=.9)


def stone(N=1024, L=3.2):
    r, pid, du, dv, fv = rows(N, 7, 61, .52, 1.15, L); w = spec(N, 5, 50, 62, 1.2); e = np.minimum(du, dv) + w * .006 - sm(.9, 2.2, spec(N, 4, 22, 63, 1.3)) * .03; block = sm(.004, .028, e); pits = sm(1.2, 2.5, spec(N, 22, 150, 64, .7)); crack = 1 - sm(.0, .05, np.abs(spec(N, 2, 12, 66, 1.2))); crack *= sm(.5, 1.4, spec(N, 1, 5, 67, 1.3)); h = block * (.028 + (per(pid, 68) - .5) * .016) + block * (spec(N, 6, 60, 69, 1.3) * .0026 - pits * .005 - crack * .004); g = spec(N, 80, 480, 70, .2)
    t = np.clip(.5 + (per(pid, 71) - .5) * .5 + spec(N, 2, 12, 72, 1.2) * .1 + g * .04, 0, 1)[..., None]; col = mix(lin(92, 94, 84), lin(176, 174, 156), t); col = mix(col, col * np.array([1.06, .96, .82]), (per(pid, 73) > .7)[..., None] * .7); col *= 1 - (pits[..., None] * .28 + crack[..., None] * .3); stain = sm(.2, 1.7, spec(N, 3, 40, 74, 1., 1, 7)); col = mix(col, col * np.array([.6, .72, .55]), stain[..., None] * .8); ms = np.clip(sm(.07, .0, e + spec(N, 10, 120, 75, .9) * .016) * sm(-.6, .7, spec(N, 2, 14, 76, 1.2)) + sm(1.25, 1.9, spec(N, 2, 30, 77, 1.1)), 0, 1); col = mix(col, mix(lin(44, 56, 22), lin(112, 126, 54), np.clip(.5 + g * .22, 0, 1)[..., None]), ms[..., None] * .9); h += ms * (.008 + g * .0012); save('stone', col, h, L, dark=.8)


def grain(N=1024, L=1.2):
    fib, wave, crack = grainy(N, 121, 18); u, v = grid(N); knots = np.zeros((N, N)); q = rng(123)
    for _ in range(5): cx, cy, R = q.random(), q.random(), .012 + q.random() * .014; d = np.hypot(((u - cx + .5) % 1 - .5) * L / 1.8, ((v - cy + .5) % 1 - .5) * L) / R; knots = np.maximum(knots, np.clip(1.2 - d, 0, 1)); wave = wave + np.exp(-d * d * .14) * np.sin(d * 5) * .9
    h = wave * .0005 + fib * .0004 - crack * .0034; t = np.clip(.52 + wave * .15 + fib * .13 + spec(N, 1, 6, 124, 1.2) * .08, 0, 1)[..., None]; col = mix(lin(118, 108, 98), lin(204, 194, 180), t); col = mix(col, lin(76, 62, 52), np.clip(knots, 0, 1)[..., None] * .7) * (1 - crack[..., None] * .55); save('grain', col, h, L, N=512, dark=.8)


ALL = dict(mud=mud, leaf=leaf, moss=moss, salt=salt, deck=deck, grain=grain, thatch=thatch, weave=weave, bark=bark, stone=stone)
def run(n): ALL[n]()


if __name__ == '__main__':
    want = sys.argv[1:] or list(ALL)
    with Pool(min(4, len(want))) as p: p.map(run, want, 1)
