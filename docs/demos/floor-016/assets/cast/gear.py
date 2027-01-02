"""自製配件：護目鏡、圍巾、髮束等。尺寸單位為公尺，座標為標準骨架 N。"""
from core import *
rng = np.random.default_rng(7)
def shell(base, y, n=72, dy=.014, pad=0., low=None, c=(0, .0)):
    """某高度的頭部外輪廓：每個角度的最外半徑，已平滑"""
    m = (np.abs(base.P[:, 1] - y) < dy) & (base.W[:, IX['Head']] > .5); x, z = base.P[m, 0] - c[0], base.P[m, 2] - c[1]; a = np.arctan2(x, z) % (2 * np.pi); r = np.hypot(x, z); k = (a / (2 * np.pi) * n).astype(int) % n; R = np.array([r[k == i].max() if (k == i).any() else np.nan for i in range(n)]); i = np.arange(n); g = ~np.isnan(R); R = np.interp(i, i[g], R[g], period=n)
    for _ in range(3): R = np.maximum(R, .25 * np.roll(R, 1) + .5 * R + .25 * np.roll(R, -1))
    for _ in range(2): R = .25 * np.roll(R, 1) + .5 * R + .25 * np.roll(R, -1)
    if low: R = np.maximum(R, low)
    return np.arange(n) / n * 2 * np.pi, R + pad
def ring(base, y, back=0., n=72, pad=.004, c=(0, 0)):
    """繞頭一圈的路徑；back 為後腦的高度差"""
    a, _ = shell(base, y, n, c=c); q = np.linspace(0, 1, 5); Y = y + back * (1 - np.cos(a)) / 2; Rs = np.stack([shell(base, y + back * t, n, c=c)[1] for t in q]); t = (1 - np.cos(a)) / 2 * 4; i = np.clip(t.astype(int), 0, 3); f = t - i; R = Rs[i, np.arange(n)] * (1 - f) + Rs[i + 1, np.arange(n)] * f; return np.stack([np.sin(a) * (R + pad) + c[0], Y, np.cos(a) * (R + pad) + c[1]], 1), a
rect = lambda w, h, b=.0012: np.array([(-w / 2 + b, -h / 2), (w / 2 - b, -h / 2), (w / 2, -h / 2 + b), (w / 2, h / 2 - b), (w / 2 - b, h / 2), (-w / 2 + b, h / 2), (-w / 2, h / 2 - b), (-w / 2, -h / 2 + b)])
def goggles(base, y=1.622, brass=(196, 150, 62), lens=(34, 150, 152), leather=(74, 46, 30), silver=(208, 210, 214), cx=.0455, w=.0365, h=.0275, out=.012):
    """飛行護目鏡：依頭形貼在瀏海上，黃銅框、藍綠鏡片、皮帶一圈"""
    P, a = ring(base, y - .004, -.03, 56, .0035); o = []; zf = lambda x: np.interp(x, P[np.argsort(P[:, 0])][:, 0], np.where(P[np.argsort(P[:, 0])][:, 2] > 0, P[np.argsort(P[:, 0])][:, 2], -9)); front = P[P[:, 2] > 0]; front = front[np.argsort(front[:, 0])]; Z = lambda x: np.interp(np.abs(x), front[front[:, 0] >= 0][:, 0], front[front[:, 0] >= 0][:, 2]) * .5 + np.interp(-np.abs(x), front[:, 0], front[:, 2]) * .5
    n = 32; t = np.arange(n) / n * 2 * np.pi; top = Z(np.array([0.]))[0]
    for sd in (1, -1):
        ex = 2.6; u = np.sign(np.cos(t)) * np.abs(np.cos(t)) ** (2 / ex) * w; v = np.sign(np.sin(t)) * np.abs(np.sin(t)) ** (2 / ex) * h; v = v * (1 + .16 * u / w) - .0035 * (u / w) ; X = cx + u; r = .118; zc = top + out - (r - np.sqrt(np.maximum(r * r - (X * .93) ** 2, 1e-6))); pitch = -.30; Q = np.stack([sd * X, y + v, zc + v * pitch], 1); Q = Q if sd > 0 else Q[::-1]; c = Q.mean(0); nn = nrm(np.array([sd * .42, .26, 1.]))
        o.append(acc(*sweep(Q, rect(.0085, .0125, .0028), up=np.tile(nn, (n, 1)), closed=True), brass, .30, .92, 'Head', 1, dec=.12)) # 框
        inner = c + (Q - c) * .90 + nn * .0015; dome = [inner, c + (Q - c) * .62 + nn * .0052, c + (Q - c) * .30 + nn * .0068]; G = np.stack(dome); p, f = grid(G, False, True); p = np.concatenate([p, [c + nn * .0072]]); k = len(p) - 1; j = np.arange(n); f = np.concatenate([f, np.stack([2 * n + j, 2 * n + (j + 1) % n, np.full(n, k)], 1)]); col = np.array(lens) * (.55 + .75 * ss(p[:, 1], y - h, y + h))[:, None] + np.array([18, 26, 26]) * ss(-sd * (p[:, 0] - c[0]), -w, w)[:, None]; bad = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]) @ nn < 0; f = np.where(bad[:, None], f[:, ::-1], f); o.append(acc(p, f, col, .10, .35, 'Head', 1, dec=.12))
        back = Q * [1, 1, 1] - nn * .004; bk = c + (Q - c) * 1.03 - nn * .020; p, f = grid(np.stack([back, bk]), False, True); o.append(acc(p, f, np.array(brass) * .62, .42, .85, 'Head', 1, flip=sd > 0, dec=.2)) # 杯緣
        for th in (.32, 2.82, 3.9, 5.5): i = int(th / (2 * np.pi) * n) % n; p, f = lathe([(0, .0016), (.0017, .0010), (.0021, -.001)], 8, axis='z'); o.append(acc(p * [1, 1, -1] * 1. + Q[i] + nn * .0064, f, silver, .3, .9, 'Head', 1, dec=.12))
    C = np.stack([np.linspace(-.0125, .0125, 7), np.full(7, y + .004), top + out + .002 - np.linspace(-1, 1, 7) ** 2 * .0015], 1)
    for dy, hh in ((.0045, .0065), (-.0042, .0045)): o.append(acc(*sweep(C + [0, dy, -dy * .3], rect(.0052, hh, .0012), up=(0, 1, 0)), silver, .24, .95, 'Head', 1, dec=.12))
    b = np.nonzero(np.abs(np.sin(a / 2)) > .40)[0]; S = P[b]; o.append(acc(*sweep(S, rect(.0042, .019, .001), up=(0, 1, 0)), leather, .72, 0, 'Head', 1, dec=.12)); L = P[b[2]]
    for i in (3, -4): q = S[i]; d = nrm(S[i + 1] - S[i - 1]); up = np.array([0, 1., 0]); s = nrm(np.cross(up, d)); R = np.array([q + d * x + up * z + s * .0032 * np.sign((q @ s)) for x, z in ((-.007, -.012), (.007, -.012), (.007, .012), (-.007, .012))]); o.append(acc(*sweep(R, rect(.003, .003, .0008), up=np.tile(s, (4, 1)), closed=True), brass, .32, .9, 'Head', 1, dec=.12))
    return join(o)
def cowl(col=(58, 74, 138), y=1.392, rin=.064, rout=(.118, .150, .112), drop=(.110, .078, .075), rise=(-.012, .006, .030), n=96, k=34, seed=3, folds=3., amp=.0105, cz=-.004, rough=.86, w=None, tag=0, body=None, off=.012, lim=(.17, .118, .14)):
    """披在肩頸的圍巾：一圈厚布，斜向垂褶。rout／drop／rise 依序為前、側、後"""
    r = np.random.default_rng(seed); a = np.arange(n) / n * 2 * np.pi; mixv = lambda v: v[0] * np.clip(np.cos(a), 0, 1) ** 1.3 + v[1] * np.sin(a) ** 2 + v[2] * np.clip(-np.cos(a), 0, 1) ** 1.3; nz = lambda q: v if (v := mixv(q)) is not None else 0; norm = np.clip(np.cos(a), 0, 1) ** 1.3 + np.sin(a) ** 2 + np.clip(-np.cos(a), 0, 1) ** 1.3; Ro, Dr, Ri = mixv(rout) / norm, mixv(drop) / norm, mixv(rise) / norm; t = np.linspace(0, 1, k); G = np.zeros((k, n, 3)); ph = r.uniform(0, 6.28, 6); sh = np.zeros((k, n))
    for i, u in enumerate(t):
        # 剖面：內側下緣 → 上緣翻出 → 外側垂下 → 收進底部
        if u < .22: s = u / .22; R = rin + (.004) * (1 - s); Y = y - .035 + (.035 + Ri) * s
        elif u < .36: s = (u - .22) / .14; R = rin + (Ro - rin) * .34 * np.sin(s * np.pi / 2); Y = y + Ri + .009 * np.sin(s * np.pi)
        elif u < .93: s = (u - .36) / .57; R = rin + (Ro - rin) * (.34 + .66 * np.sin(np.clip(s * 1.12, 0, 1) * np.pi / 2) ** .85); Y = y + Ri - (Dr + Ri) * s ** 1.12
        else: s = (u - .93) / .07; R = Ro - (.018) * s; Y = y - Dr + .006 * s
        s0 = np.clip((u - .24) / .69, 0, 1); f = folds * s0 * 1. + .50 * np.sin(a + ph[0]) + .22 * np.sin(2 * a + ph[1]) + .10 * np.sin(5 * a + ph[2]); rd = np.abs(np.sin(np.pi * f)) ** .62; env = np.sin(np.pi * np.clip(s0 * .94 + .04, 0, 1)) ** .5; d = amp * (rd - .55) * env + .0016 * np.sin(9 * a + 14 * s0 + ph[3]) * env; sh[i] = rd * env + (1 - env); R = np.broadcast_to(R, n); Y = np.broadcast_to(Y, n)
        if body is not None and u > .22: Rb = np.minimum(body(a, Y), lim[0] * np.clip(np.cos(a), 0, 1) ** 2 + lim[1] * np.sin(a) ** 2 + lim[2] * np.clip(-np.cos(a), 0, 1) ** 2); R = np.maximum(R, Rb + off * (1 if u < .93 else .2))
        G[i] = np.stack([np.sin(a) * (R + d), Y + d * .35, np.cos(a) * (R + d) * (1 if body is not None else .93) + cz], 1)
    P, F = grid(G, False, True); c = np.array(col, 'f8') * (.66 + .40 * sh.reshape(-1, 1)); return acc(P, F, c, rough, 0, w, tag)
def lock(root, tip, bend, width, thick, col, n=10, k=8, tw=0., w='Head', dec=.45):
    """一束頭髮：根寬尖細、斷面扁圓"""
    root, tip, bend = (np.asarray(v, 'f8') for v in (root, tip, bend)); t = np.linspace(0, 1, n)[:, None]; C = (1 - t) ** 2 * root + 2 * t * (1 - t) * bend + t * t * tip; q = t[:, 0]; s = np.maximum((1 - q ** 1.5) ** .85 * (.80 + .20 * np.sin(np.pi * np.minimum(1, q * 1.7))), .015); out = nrm(bend - (root + tip) / 2 + 1e-6); P, F = sweep(C, circ(k, width / 2, thick / 2), up=np.tile(out, (n, 1)), scale=np.stack([s, s], 1), cap=True); g = np.r_[np.repeat(q, k), 0, 1]; ph = np.r_[np.tile(np.cos(np.arange(k) / k * 2 * np.pi * 2), n), 0, 0]; c = np.array(col, 'f8') * (.70 + .42 * g[:, None]) * (1 + .12 * ph[:, None]); return acc(P, F, c, .6, 0, w, 1, dec=dec)
def neck(col, y0=1.33, y1=1.475, rx=.0525, rz=.0475, z0=-.006, z1=.026):
    """衣領裡的脖子：上端伸進頭裡、下端伸進衣服"""
    t = np.linspace(0, 1, 8); y = y0 + (y1 - y0) * t; k = 1 + .20 * (1 - t) ** 2; a = np.arange(24) / 24 * 2 * np.pi; G = np.stack([np.sin(a) * rx * k[:, None], np.broadcast_to(y[:, None], (8, 24)), np.cos(a) * rz * k[:, None] + (z0 + (z1 - z0) * t)[:, None]], 2); P, F = grid(G, False, True); m = acc(P, F, np.array(col, 'f8') * (.78 + .16 * (1 - t.repeat(24)))[:, None], .62, 0, None, 0, dec=.3); w = ss(P[:, 1], 1.36, 1.45); m.W[:, IX['Neck']] = 1 - w; m.W[:, IX['Head']] = w; return m
def plate(axis, y0, y1, rad, span=118, point=(.018, -.026), ridge=.010, flare=.004, col=(188, 192, 200), trim=(186, 116, 80), w=None, nx=26, ny=9, thick=.0035, rough=.24, side=1, rivet=True, squash=1., dome=.0):
    """包住小腿前側的尖弧甲片，附銅邊與鉚釘。axis(y) 回傳腿軸心 (x, z)；rad(y) 為半徑"""
    a = np.radians(np.linspace(-span, span, nx)); c = 1 - np.abs(np.linspace(-1, 1, nx)); t = np.linspace(0, 1, ny); o = []; pk = c ** 1.6
    def pt(u, off=0.): yy = y0 + point[1] * pk + (y1 + point[0] * pk - y0 - point[1] * pk) * u; ax = np.array([axis(v) for v in yy]); r = np.array([rad(v) for v in yy]) + ridge * np.exp(-(np.degrees(a) / 20) ** 2) + flare * (2 * u - 1) ** 2 + dome * (1 - (2 * u - 1) ** 2) + off; return np.stack([ax[:, 0] + np.sin(a) * r, yy, ax[:, 1] + np.cos(a) * r * squash], 1)
    G = np.stack([pt(u) for u in t]); I = np.stack([pt(u, -thick) for u in t]); p, f = grid(G); q, g = grid(I); n = len(p); o.append(acc(np.concatenate([p, q]), np.concatenate([f, g[:, ::-1] + n]), col, rough, 1., w, 0, dec=.12))
    loop = np.concatenate([pt(0., .0008), pt(1., .0008)[::-1]]); up = np.concatenate([nrm(np.stack([np.sin(a), 0 * a, np.cos(a)], 1))] * 2); up[nx:] = up[nx:][::-1]; o.append(acc(*sweep(loop, rect(.0062, .0062, .0018), up=up, closed=True), trim, .40, .85, w, 0, dec=.12))
    if rivet:
        for i, u in ((3, .30), (3, .72), (nx - 4, .30), (nx - 4, .72)): q = pt(u, .002)[i]; nn = np.array([np.sin(a[i]), 0, np.cos(a[i])]); p, f = lathe([(0, .0042), (.0036, .0030), (.0050, 0)], 8, axis='z'); R = np.stack([np.cross([0, 1., 0], nn), [0, 1., 0], nn], 1); o.append(acc(p * [1, 1, 1] @ R.T + q, f, (214, 214, 218), .26, 1., w, 0, dec=.5))
    m = join(o); d = np.einsum('ij,ij->i', m.N, m.P - np.array([[*axis(v), 0] for v in m.P[:, 1]])[:, [0, 2, 1]] * [1, 0, 1] - np.stack([0 * m.P[:, 1], m.P[:, 1], 0 * m.P[:, 1]], 1)); return m
def strap(axis, y, rad, h=.022, col=(74, 46, 30), w=None, buckle=(196, 150, 62), n=28, th=.0035):
    a = np.arange(n) / n * 2 * np.pi; x, z = axis(y); C = np.stack([x + np.sin(a) * rad, np.full(n, y), z + np.cos(a) * rad], 1); up = np.tile([0, 1., 0], (n, 1)); return acc(*sweep(C, rect(th, h, .0009), up=up, closed=True), col, .7, 0, w, 0)

def blouse(axis, y0, y1, r0, rm, r1, col, w, n=40, k=12, seed=1, amp=.006):
    """褲管收口：往外鼓起再收進脛甲，帶直向皺褶"""
    g = np.random.default_rng(seed); ph = g.uniform(0, 6.28, 5); a = np.arange(n) / n * 2 * np.pi; t = np.linspace(0, 1, k); G = np.zeros((k, n, 3)); sh = np.zeros((k, n))
    for i, u in enumerate(t):
        y = y0 + (y1 - y0) * u; r = np.interp(u, [0, .12, .45, 1], [r0, r0 + (rm - r0) * .72, rm, r1]); f = np.abs(np.sin(3.5 * a + ph[0] + 1.1 * np.sin(a + ph[1]) + 1.6 * u)) ** .7; q = f * np.sin(np.pi * min(1, u * .9 + .1)) ** .6; sh[i] = f; x, z = axis(y); R = r + amp * (q - .4) + .003 * np.sin(2 * a + ph[2] + 5 * u); G[i] = np.stack([x + np.sin(a) * R, np.full(n, y) + .004 * np.sin(2 * a + ph[3]) * (1 - abs(2 * u - 1)), z + np.cos(a) * R], 1)
    P, F = grid(G, False, True); return acc(P, F, np.array(col, 'f8') * (.72 + .34 * sh.reshape(-1, 1)), .88, 0, w, 0, flip=y1 > y0)
def clump(base, az, el, l, wd, sweep_, lift, col, c=(0, 1.585, .002), n=9, k=7, th=.40):
    """貼著頭皮長出、順著方向掃出去的髮束"""
    A, E = np.radians(az), np.radians(el); d = np.array([np.sin(A) * np.cos(E), np.sin(E), np.cos(A) * np.cos(E)]); c = np.asarray(c, 'f8'); H = base.P[base.W[:, IX['Head']] > .6]; q = H - c; m = (q @ d) / (np.linalg.norm(q, axis=1) + 1e-9) > .985; R = np.percentile(q[m] @ d, 90) if m.any() else .1; r0 = c + d * (R - .010); up = np.array([0, 1., 0]); s = np.radians(sweep_); e1 = nrm(np.cross(up, d)); e2 = np.cross(d, e1); tg = e1 * np.sin(s) + e2 * np.cos(s); tip = r0 + tg * l + d * (lift + .010); mid = r0 + tg * l * .42 + d * (lift * .75 + .016); return lock(r0 - tg * .018 - d * .004, tip, mid, wd, wd * th, col, n, k)
