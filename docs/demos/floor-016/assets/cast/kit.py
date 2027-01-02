"""居民共用工具：取身體、取頭、體型、上色規則、鬍子、帽子、小物。"""
from bake import *; import head, gear; from gear import *
SW = [NAMES.index(b[:-1] + {'L': 'R', 'R': 'L'}[b[-1]]) if b[-1] in 'LR' else i for i, b in enumerate(NAMES)]
plane = lambda q, f, b: np.interp(q.z, [-.05, .06], [b, f]) # 前後高度不同的切面
CUT = dict(kob=(1.432, 1.466), v4=(1.428, 1.462), guard=(1.432, 1.466), knight=(1.440, 1.468), merchant=(1.446, 1.47), smithm=(1.420, 1.452), bob=(1.452, 1.462), smithf=(1.440, 1.462), fencer=(1.430, 1.452), elf=(1.438, 1.456))
RED = dict(guard=lambda q: ~(~(((q.h > 318) | (q.h < 12)) & (q.s > .3)) & ((q.x > .064) & (q.y > np.maximum(1.612, 1.690 - .62 * q.x)) | (q.x > .102) & (q.y > 1.598))), fencer=lambda q: ~(((q.h < 9) | (q.h > 345)) & (q.s > .55) & (q.y < 1.52)))
def head_of(n, extra=None, nose=.55):
    """取頭（含頭髮）；extra(q) 額外保留的面，例如垂到背後的長髮"""
    f, b = CUT[n]; m = take(n, lambda q: ((q.head > .45) & (q.y > plane(q, f, b)) | (extra(q) if extra else False)) & (RED[n](q) if n in RED else True), 1); return head.shape(m, n, nose)
def body_of(n, top=1.385, sel=None, r=.2):
    """取身體：拿掉頭與帽兜"""
    return take(n, lambda q: ~((q.y > top) & (np.hypot(q.x, q.z) < r)) & ~((q.head > .3) & (q.y > top - .02)) & (sel(q) if sel else True))
def joints_w(w, legs=None):
    """體寬 w 的標準骨架"""
    S = {k: np.array(v, float) if not np.isscalar(v) else v for k, v in SK.items()}; return S
def build_rest(w=1.):
    """各骨靜止位置（依體寬移動肩、髖與膝踝）。回傳 {骨: (頭, 尾)}"""
    o = {}; sh = T0['ArmL'][0][0]; kx = lambda b, p: p.copy()
    for b, (a, c) in T0.items():
        a, c = a.copy(), c.copy()
        if b[-1] in 'LR' and b not in ('Pelvis',):
            sd = 1 if b[-1] == 'L' else -1; k = b[:-1]
            if k == 'Clavicle': c[0] += sd * sh * (w - 1) * .92
            elif k in ('Arm', 'Forearm', 'Twist', 'Hand', 'Fingers', 'Tips', 'Thumb'): a[0] += sd * sh * (w - 1) * .92; c[0] += sd * sh * (w - 1) * .92
            elif k in ('Thigh', 'Calf', 'Foot', 'Toe'): d = sd * T0['ThighL'][0][0] * (w - 1) * .8; a[0] += d; c[0] += d
            else: a[0] *= 1 + (w - 1) * .8; c[0] *= 1 + (w - 1) * .8
        o[b] = (a, c)
    return o
def widen(m, w, belly=0., limb=None, headk=1.):
    """把標準體型撐成體寬 w；belly 為肚子往前鼓的量；limb 為四肢粗細"""
    R = build_rest(w); L = limb or 1 + (w - 1) * .75; P, N = np.zeros_like(m.P), np.zeros_like(m.N)
    for i, b in enumerate(NAMES):
        k = m.W[:, i] > 0
        if not k.any(): continue
        a, c = T0[b]; a1 = R[b][0]
        if b in ('Pelvis', 'Spine', 'Chest'): M = np.diag([w, 1, 1 + (w - 1) * .85]); a0, a1 = np.array([0, a[1], a[2]]), np.array([0, a[1], a[2]])
        elif b == 'Neck': M = np.diag([1 + (w - 1) * .6, 1, 1 + (w - 1) * .6]); a0 = a
        elif b == 'Head': M = np.eye(3) * headk; a0 = a
        elif b[:-2] in ('Front', 'Side', 'Back'): M = np.diag([1 + (w - 1) * .9, 1, 1 + (w - 1) * .85]); a0 = np.array([0, a[1], 0]); a1 = a0
        else: d = nrm(c - a); q = L if b[:-1] not in ('Hand', 'Fingers', 'Tips', 'Thumb', 'Foot', 'Toe') else 1 + (w - 1) * .4; M = np.eye(3) * q + np.outer(d, d) * (1 - q); a0 = a
        P[k] += m.W[k, i:i + 1] * ((m.P[k] - a0) @ M.T + a1); N[k] += m.W[k, i:i + 1] * (m.N[k] @ np.linalg.inv(M))
    if belly: t = m.W[:, [IX['Pelvis'], IX['Spine'], IX['Chest']] + [IX[f'Front{i}{s}'] for i in (1, 2) for s in 'LR']].sum(1); y = P[:, 1]; g = np.exp(-((y - 1.03) / .13) ** 2) * t * ss(P[:, 2], -.02, .10); P[:, 2] += belly * g; P[:, 0] *= 1 + belly * .8 * g
    m.P, m.N = P, nrm(N); return m
class Dye:
    """上色：規則用遮罩挑區域，目標色對到該區亮度中位數，保留原本的皺褶明暗"""
    def __init__(d, px):
        d.px = px; d.c = px['base'].astype('f8'); d.mr = px['mr']; d.p = px['p']; d.x, d.y, d.z = d.p.T; d.h, d.s, d.v = hsv(d.c); W = px['W']; w = lambda *n: sum(W[:, IX[k]] for k in n); lr = lambda *n: w(*[k + s for k in n for s in 'LR'])
        d.arm, d.hand, d.head, d.neck, d.leg, d.foot, d.tip = lr('Arm', 'Forearm', 'Twist'), lr('Hand', 'Fingers', 'Tips', 'Thumb'), w('Head'), w('Neck'), lr('Thigh', 'Calf'), lr('Foot', 'Toe'), lr('Tips'); d.chain = sum(W[:, i] for i, k in enumerate(NAMES) if k[:4] in ('Back', 'Side', 'Fron')); d.W = W; d.acc = px['acc']; d.cape = px['cape'] & ~d.acc; d.src = px['src']; d.on = ~d.acc & (d.head < .5); d.metal = d.mr[:, 1] > .5; d.done = np.zeros(len(d.x), bool)
    def of(d, n): return d.src == SRC.index(n)
    def hue(d, a, b, s0=0., s1=1.01, v0=0., v1=1.01): return ((d.h >= a) & (d.h < b) if a < b else (d.h >= a) | (d.h < b)) & (d.s >= s0) & (d.s < s1) & (d.v >= v0) & (d.v < v1)
    def skinlike(d): return d.hue(4, 40, .14, .62, .55)
    def put(d, m, rgb, g=.8, lo=.4, hi=1.6, rough=None, metal=0., force=False, soft=0):
        m = m & d.on if not force else m
        if soft: m = (vox(m.astype(float), d.p, soft) > .5) & (d.on | force)
        m = m & ~d.done
        if m.sum() < 8: return d
        r = np.median(d.v[m]); d.c[m] = np.array(rgb, 'f8') * np.clip((d.v[m] / max(r, .02)) ** g, lo, hi)[:, None]; d.done |= m
        if rough is not None: d.mr[m] = [rough, metal]
        else: d.mr[m, 1] = metal
        return d
    def rest(d, sat=1., val=1., tint=None):
        """其餘部分整體調色"""
        m = d.on & ~d.done; g = d.c[m].mean(1, keepdims=True); q = g + (d.c[m] - g) * sat; q = q * val * (np.array(tint) / 255. if tint is not None else 1.); d.c[m] = q; return d
    def salt(d, m, a=.6, seed=0):
        """鹽漬：由下往上淡掉的白色斑"""
        n = np.sin(d.x * 71 + seed) * np.sin(d.z * 63 + 2 * seed) * .5 + np.sin(d.x * 23 + d.y * 41 + seed) * .5; k = np.clip(m * (.55 + .6 * n), 0, 1)[:, None] * a; k[d.acc] = 0; d.c = d.c * (1 - k) + np.array([226, 222, 212]) * k; return d
    def end(d): d.px['base'] = np.clip(d.c, 0, 255).astype('f4')
def beard(m, src, col, style='full', length=1., seed=2, stache=1.):
    """一束束的動畫風鬍子：沿下顎兩排毛束＋八字鬍；底色由 head.paint 的同一個遮罩畫在臉上"""
    s = head.SPOT[src]; mx, my = s['mouth']; ch = s['chin']; g = np.random.default_rng(seed); k = (m.src == SRC.index(src)) & (m.W[:, IX['Head']] > .4) & (m.P[:, 2] > -.02) & (m.P[:, 1] < my + .09); P = m.P[k] - [mx, 0, 0]; A = np.degrees(np.arctan2(P[:, 0], P[:, 2])); rr = np.hypot(P[:, 0], P[:, 2]); o = []
    def at(th, y):
        for w in (1., 1.8, 3.2, 6.): q = (np.abs(A - th) < 7 * w) & (np.abs(P[:, 1] - y) < .007 * w);
        for w in (1., 1.8, 3.2, 6.):
            q = (np.abs(A - th) < 7 * w) & (np.abs(P[:, 1] - y) < .007 * w)
            if q.sum() > 4: break
        r = np.percentile(rr[q], 80); t = np.radians(th); return np.array([mx + np.sin(t) * r, y, np.cos(t) * r]), np.array([np.sin(t), 0, np.cos(t)])
    def put(th, y, l, wd, out=.010, pull=.25, th2=.42): p, n = at(th, y); d = nrm(np.array([-np.sin(np.radians(th)) * pull, -1., .10 - .25 * abs(np.sin(np.radians(th)))])); tip = p + d * l * g.uniform(.9, 1.1) + n * out * .35; o.append(lock(p + [0, .010, 0] - n * .007, tip, (p + tip) / 2 + n * out, wd, wd * th2, np.array(col) * g.uniform(.88, 1.08), 8, 7, dec=.22))
    if style == 'full': # 一整片鬍鬚：上緣沿鬍線貼臉，下緣垂過下巴，表面是直向毛流
        n, kk = 53, 15; TH = np.linspace(-77, 77, n); t = np.radians(TH); G = np.zeros((kk, n, 3)); sh = np.zeros((kk, n)); ph = g.uniform(0, 6.28, 4); ext = (.030 + .040 * length) * np.cos(t * .95) ** 1.6 + .010; ext = ext * (.80 + .20 * np.abs(np.sin(4.5 * t + ph[0])) ** .5)
        top = []
        for th in TH:
            y = my
            for _ in range(4): p, _n = at(th, y); y = head.beardline(abs(p[0] - mx), my)
            top.append((y, np.hypot(p[0] - mx, p[2])))
        top = np.array(top); top[:, 1] = np.convolve(np.pad(top[:, 1], 3, 'edge'), np.ones(7) / 7, 'valid'); jaw = np.array([[np.hypot(q[0] - mx, q[2]) for q in [at(th, y)[0] for th in TH]] for y in (ch + .030, ch + .012)]); jaw = np.stack([np.convolve(np.pad(j, 3, 'edge'), np.ones(7) / 7, 'valid') for j in jaw])
        for i, v in enumerate(np.linspace(0, 1, kk)):
            yb = ch + .012 - ext + .030 * np.abs(np.sin(t)) ** 2; Y = top[:, 0] + (yb - top[:, 0]) * v; f = np.abs(np.sin(11 * t + 1.3 * np.sin(3 * t + ph[1]) + 1.1 * v * np.sin(5 * t + ph[2]))) ** .7; sh[i] = f; hh = np.clip((top[:, 0] - Y) / np.maximum(top[:, 0] - ch - .012, .01), 0, 1); base = np.where(hh < .5, top[:, 1] + (jaw[0] - top[:, 1]) * hh * 2, jaw[0] + (jaw[1] - jaw[0]) * (hh * 2 - 1)); dn = np.clip((ch + .012 - Y) / np.maximum(ext, .01), 0, 1); th_ = (.0135 * np.sin(np.pi * np.clip(v * .72 + .02, 0, 1)) ** .7 + .0025 * np.sin(np.pi * min(1, v * 1.4)) ** .5) * (.10 + .90 * np.cos(t * .98) ** 1.3) ; R_ = base * (1 - .34 * dn ** 1.5) + th_ + .0042 * (f - .45) * np.sin(np.pi * np.clip(v * .93 + .05, 0, 1)) ** .5 * (.25 + .75 * np.cos(t)) + (.0006 if i else -.0035); G[i] = np.stack([mx + np.sin(t) * R_, Y, np.cos(t) * R_], 1)
        und = G[-1] * [.62, 1, .62] + [mx * .38, .016, 0]; G = np.concatenate([G, und[None]]); P_, F_ = grid(G); C = np.array(col, 'f8') * (.62 + .46 * np.concatenate([sh, sh[-1:] * 0])).reshape(-1, 1); o.append(acc(P_, F_[:, ::-1], C, .74, 0, 'Head', 1, dec=.10)); q = o[-1]; o[-1] = acc(P_, F_, C, .74, 0, 'Head', 1, dec=.10) if np.median(np.einsum('ij,ij->i', q.N, P_ - [mx, my, 0])) < 0 else q
    elif style == 'goatee':
        for th in (-13, 13, 0): put(th, ch + .013, .026 * length * (1.2 if th == 0 else 1), .017, .006, .5)
    for sd in (1, -1):
        for x0, y0, x1, y1, wd in ((.002, .0118, .036, -.0035, .0125), (.004, .0098, .027, .0005, .0090)): b, n = at(sd * 2.5, my + y0); t, n2 = at(sd * np.degrees(np.arctan2(x1, .080)), my + y1); o.append(lock(b + n * .001, t + n2 * .0035, (b + t) / 2 + (n + n2) * .0045 + [0, .0045, 0], wd * stache, .0070, np.array(col) * g.uniform(.94, 1.06), 8, 6, dec=.2))
    return join(o)
def fit(m, y, R, H, c=(0, 0)):
    """戴帽子的頭：把帽緣以上的頭髮壓進帽子裡。R 為內徑、H 為內高"""
    h = (m.W[:, IX['Head']] > .4) & (m.P[:, 1] > y - .012) & (m.src >= 0); p = m.P[h]; x, z = p[:, 0] - c[0], p[:, 2] - c[1]; r = np.hypot(x, z); t = ss(p[:, 1], y - .012, y + .004); u = np.clip((p[:, 1] - y) / max(p[:, 1].max() - y, 1e-3), 0, 1); lim = R * np.sqrt(np.clip(1 - (u * .92) ** 2.4, .02, 1)); k = np.minimum(1, lim / np.maximum(r, 1e-6)); k = 1 + (k - 1) * t; p[:, 0], p[:, 2] = c[0] + x * k, c[1] + z * k; p[:, 1] = np.where(p[:, 1] > y, y + np.minimum(p[:, 1] - y, u * H), p[:, 1]); m.P[h] = p; return m
def hat(prof, col, band=None, y=1.60, c=(0, .0), rx=1., rz=1.12, tilt=-6, curl=.0, dent=.0, rough=.85, n=40, noise=.0015, weave=0, seed=1, thick=.0065, rows=13, shell_=False):
    """帽子：prof 為外輪廓 [(半徑, 高)…]（由頂到帽緣）；curl 讓兩側帽緣上翹，dent 為頂部摺痕"""
    g = np.random.default_rng(seed); p = np.asarray(prof, 'f8'); s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; t = np.linspace(0, s[-1], rows); p = np.stack([np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])], 1); a = np.arange(n) / n * 2 * np.pi; ph = g.uniform(0, 6.28, 4)
    dq = np.gradient(p, axis=0); qn = np.stack([-dq[:, 1], dq[:, 0]], 1); qn /= np.linalg.norm(qn, axis=1, keepdims=True) + 1e-9; qn = np.where(shell_, qn, np.array([[.4, 1.]])); qn[0] = [0, 1]
    def sh(off): r = np.maximum(p[:, 0:1] + off * qn[:, 0:1], 0); Y = p[:, 1:2] + off * qn[:, 1:2]; X = r * np.sin(a) * rx; Z = r * np.cos(a) * rz; rm = p[:, 0].max(); br = ss(p[:, 0:1], rm * .62, rm); Y = Y + curl * br * (np.sin(a) ** 2 - .35 * np.cos(a) ** 2) + noise * br * (np.sin(3 * a + ph[0]) + np.sin(5 * a + ph[1])) - dent * np.exp(-(X / .022) ** 2) * ss(p[:, 1:2], p[:, 1].max() - .05, p[:, 1].max() - .01) * ss(Z, -.09, .02); return np.stack([X, np.broadcast_to(Y, X.shape), Z], 2)
    G, I = sh(0.), sh(-thick); P, F = grid(G, False, True); P2, F2 = grid(I, False, True); k = len(P); e = (len(p) - 1) * n; j = np.arange(n); rim = np.concatenate([np.stack([e + (j + 1) % n, e + j, k + e + j], 1), np.stack([k + e + (j + 1) % n, e + (j + 1) % n, k + e + j], 1)]); Q = np.concatenate([P, P2]); C = np.tile(np.array(col, 'f8'), (len(Q), 1)); A = np.tile(np.tile(a, len(p)), 2); T = np.tile(np.repeat(t, n), 2); C *= (.92 + .10 * np.sin(A * 7 + ph[2]) * np.sin(T * 90 + ph[3]))[:, None]
    if weave: C *= (.86 + .20 * (np.sin(T * weave) > 0) + .06 * np.sin(A * 48))[:, None]
    o = [acc(Q, np.concatenate([F, F2[:, ::-1] + k, rim]), C, rough, 0, 'Head', 1, dec=.10)]
    if band: bc, by, bh, br = band; o.append(acc(*sweep(np.stack([np.sin(a) * br * rx, np.full(n, by), np.cos(a) * br * rz], 1), rect(.004, bh, .001), up=np.tile([0, 1., 0], (n, 1)), closed=True), bc, .7, 0, 'Head', 1, dec=.3))
    m = join(o); m.P = rot(m.P, 'x', tilt) + [c[0], y, c[1]]; m.N = rot(m.N, 'x', tilt); return m
def box(c, sz, col, w, rx=0, ry=0, rz=0, b=.004, rough=.7, metal=0., tag=0, dec=.3):
    """小方塊：切角"""
    h = np.array(sz) / 2; v = [];
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz_ in (-1, 1):
                for i in range(3): q = h * [sx, sy, sz_]; q[i] -= b * np.sign(q[i]); v.append(q)
    from scipy.spatial import ConvexHull; v = np.array(v); H = ConvexHull(v); f = H.simplices.copy(); nn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); fl = (nn * H.equations[:, :3]).sum(1) < 0; f[fl] = f[fl][:, ::-1]; P = v[f].reshape(-1, 3); F = np.arange(len(P)).reshape(-1, 3)
    for ax, d in (('x', rx), ('y', ry), ('z', rz)): P = rot(P, ax, d)
    return acc(P + np.array(c), F, col, rough, metal, w, tag, dec=dec)
def disc(c, r, th, col, w, n=20, tilt=(0, 0), rough=.35, metal=.9, tag=0):
    P, F = lathe([(0, th / 2), (r * .82, th / 2), (r * .86, th * .8), (r, th * .7), (r, -th / 2), (0, -th / 2)], n, axis='z'); P = rot(rot(P * [1, 1, -1], 'x', tilt[0]), 'y', tilt[1]); return acc(P + np.array(c), F[:, ::-1], col, rough, metal, w, tag, dec=.25)
def tube(pts, r, col, w, n=8, rough=.6, metal=0., closed=False, tag=0, dec=.3, taper=None):
    C = np.asarray(pts, 'f8'); return acc(*sweep(C, circ(n, 1.), up=np.tile([.13, .97, .21], (len(C), 1)), closed=closed, scale=np.full(len(C), r) if taper is None else r * np.asarray(taper)), col, rough, metal, w, tag, dec=dec)
def curve(pts, n=24, closed=False):
    """通過控制點的平滑曲線"""
    from scipy.interpolate import splprep, splev; p = np.asarray(pts, 'f8'); tck, _ = splprep((np.concatenate([p, p[:1]]) if closed else p).T, s=0, per=closed, k=min(3, len(p) - 1)); u = np.linspace(0, 1, n, endpoint=not closed); return np.stack(splev(u, tck), 1)
# ---- 第二批：辮子、頭巾、赤腳、葉子、垂掛小物
def torso_only(m): return (m.W[:, [IX[k + s] for k in ('Arm', 'Forearm', 'Twist', 'Hand', 'Fingers', 'Tips', 'Thumb') for s in 'LR']].sum(1) < .4) & (m.W[:, IX['Head']] < .5) & ~(np.hypot(m.P[:, 0], m.P[:, 2]) < .06)
def braid(pts, r, col, turns=7, n=70, k=12, w=None, tag=1, end=(120, 90, 60)):
    """三股辮：兩側交錯鼓起；尾端綁帶與散開的髮尾"""
    C = curve(pts, n); t = np.linspace(0, 1, n); a = np.arange(k) / k * 2 * np.pi; T, S, U = frames(C, np.tile([.1, .2, .97], (n, 1))); ph = t * turns * 2 * np.pi; tp = np.interp(t, [0, .08, .7, .88, .9, .93, 1], [.8, 1, .82, .62, .42, .7, .10]); G = np.zeros((n, k, 3)); sh = np.zeros((n, k))
    for i in range(n):
        s = np.cos(a); d = np.sin(a); q = np.where(s > 0, np.abs(np.sin(ph[i] / 2 + .9 * d)), np.abs(np.cos(ph[i] / 2 + .9 * d))) if t[i] < .88 else np.ones(k) * .8; R = r * tp[i] * (.72 + .42 * q); sh[i] = q; G[i] = C[i] + S[i] * (s * R * 1.12)[:, None] + U[i] * (d * R * .86)[:, None]
    P, F = grid(G, False, True); c = np.array(col, 'f8') * (.55 + .55 * sh.reshape(-1, 1)); tt = np.repeat(t, k); m = (tt > .872) & (tt < .912); c[m] = end; o = acc(P, F, c, .6, 0, w, tag, dec=.3); v = np.einsum('ij,ij->i', o.N, o.P - np.repeat(C, k, 0)); return acc(P, F[:, ::-1], c, .6, 0, w, tag, dec=.3) if np.median(v) < 0 else o
def cap(base, col, front=24, back=-14, pad=.006, c=(0, 1.578, .004), n=44, k=14, knot=None, band=None, folds=.0022, seed=4, rough=.88, smooth=2, src=None):
    """包頭巾：依頭髮外形長出一層布。front／back 為前後緣的仰角；回傳（頭巾, 壓髮函式）"""
    from scipy.ndimage import gaussian_filter; H = base.P[(base.W[:, IX['Head']] > .5) & (base.src >= 0)]; q = H - np.array(c); r = np.linalg.norm(q, axis=1); d = q / r[:, None]; g = np.random.default_rng(seed); ph = g.uniform(0, 6.28, 5); az = np.arange(n) / n * 2 * np.pi; e0 = np.radians(back + (front - back) * (.5 + .5 * np.cos(az)) ** 1.2); t = np.linspace(0, 1, k); tr = cKDTree(d); R = np.zeros((k, n)); D3 = np.zeros((k, n, 3))
    for i, u in enumerate(t):
        el = e0 + (np.pi / 2 - e0) * u; D3[i] = np.stack([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)], 1)
        for j in range(n): idx = tr.query_ball_point(D3[i, j], .22); R[i, j] = np.percentile(r[idx], 88) if len(idx) > 3 else np.nan
    R = np.where(np.isnan(R), np.nanmedian(R), R); R[-1] = R[-1].mean(); R = gaussian_filter(R, (smooth * .6, smooth), mode=('nearest', 'wrap')); L = R + pad; f = folds * (np.sin(3 * az[None] + 5 * t[:, None] + ph[0]) + np.sin(7 * az[None] - 9 * t[:, None] + ph[1])) * np.sin(np.pi * np.clip(t[:, None] * .9 + .1, 0, 1)); L = L + f; G = D3 * L[..., None] + np.array(c); lip = G[0] * 1.; inn = D3[0] * (R[0] - .004)[:, None] + np.array(c); lo = D3[0] * (L[0] + .0022)[:, None] + np.array(c); lo[:, 1] -= .004; G = np.concatenate([inn[None], lo[None], G]); P, F = grid(G, False, True); C = np.array(col, 'f8') * (.86 + 45 * np.r_[np.zeros((2, n)), f])[..., None].reshape(-1, 1); o = [acc(P, F, C, rough, 0, 'Head', 1, dec=.22)]; v = np.einsum('ij,ij->i', o[0].N, P - np.array(c)); o = [acc(P, F[:, ::-1], C, rough, 0, 'Head', 1, dec=.22)] if np.median(v) < 0 else o
    if band: bc, bh = band; Pm = D3[0] * (L[0] + .004)[:, None] + np.array(c); Pm[:, 1] += bh * .42; o.append(acc(*sweep(Pm, rect(.007, bh, .002), up=np.tile([0, 1., 0], (n, 1)), closed=True), bc, .8, 0, 'Head', 1, dec=.25))
    if knot: # 後腦打結，兩條布尾
        b = np.array(c) + D3[0, n // 2] * (L[0, n // 2] + .006); o.append(acc(*lathe([(0, .013), (.012, .008), (.015, 0), (.012, -.008), (0, -.013)], 10, b), np.array(knot) * .95, rough, 0, 'Head', 1, dec=.3))
        for sd, ln in ((1, .085), (-1, .070)): tip = b + [sd * .040, -ln, -.018]; o.append(lock(b, tip, (b + tip) / 2 + [sd * .012, .012, -.022], .034, .007, np.array(knot) * .95, 8, 6))
    def press(m, k0=.004):
        h = (m.W[:, IX['Head']] > .4) & (m.src >= 0); p = m.P[h] - np.array(c); rr = np.linalg.norm(p, axis=1); dd = p / rr[:, None]; A = np.arctan2(dd[:, 0], dd[:, 2]) % (2 * np.pi); E = np.arcsin(np.clip(dd[:, 1], -1, 1)); E0 = np.radians(back + (front - back) * (.5 + .5 * np.cos(A)) ** 1.2); u = np.clip((E - E0) / (np.pi / 2 - E0), 0, 1) * (k - 1); i = np.clip(u.astype(int), 0, k - 2); fu = u - i; j = A / (2 * np.pi) * n; j0 = np.floor(j).astype(int); fj = j - j0; g_ = lambda a, b_: L[a, b_ % n]; lim = (g_(i, j0) * (1 - fj) + g_(i, j0 + 1) * fj) * (1 - fu) + (g_(i + 1, j0) * (1 - fj) + g_(i + 1, j0 + 1) * fj) * fu - k0; w = ss(E - E0, -.06, .02); s = np.where(rr > lim, 1 + (lim / rr - 1) * w, 1); m.P[h] = np.array(c) + p * s[:, None]; return m
    def drop(m, a=.16): q = m.cen() - np.array(c); E = np.arcsin(np.clip(q[:, 1] / np.linalg.norm(q, axis=1), -1, 1)); A = np.arctan2(q[:, 0], q[:, 2]); h = (m.W[m.F][..., IX['Head']].mean(1) > .4) & (m.src[m.F[:, 0]] >= 0); return m.keep(~(h & (E > np.radians(back + (front - back) * (.5 + .5 * np.cos(A)) ** 1.2) + a)))
    press.drop = drop; return join(o), press
def hide(m, y=None, press=None):
    """拿掉帽子或頭巾蓋住、看不到的頭髮"""
    c = m.cen(); h = (m.W[m.F][..., IX['Head']].mean(1) > .4) & (m.src[m.F[:, 0]] >= 0); return m.keep(~(h & (c[:, 1] > y)))
def barefoot(side, skin, wrap=(150, 138, 108), wraps=True):
    """赤腳：腳掌、五趾、踝部布帶。side 1 為左腳"""
    k = 'L' if side > 0 else 'R'; A, B = T0['Foot' + k]; T = T0['Toe' + k][0]; ax = np.array([A[0], 0, 0]); d = nrm(np.array([T[0] - A[0], 0, T[2] - A[2]])); o = []; Z = np.array([-.045, -.034, -.012, .015, .045, .080, .110, .128]); wd = np.array([.020, .031, .035, .034, .036, .043, .046, .040]); hh = np.array([.030, .058, .082, .088, .066, .046, .034, .024]); n = 18; a = np.arange(n) / n * 2 * np.pi; s = np.array([side, 0, 0]); up = np.array([0, 1., 0]); G = []
    rt = np.cross(up, d); base = np.array([A[0], 0, A[2] - .006])
    for z, w, h in zip(Z, wd, hh): c = np.cos(a); q = np.sin(a); arch = .010 * np.exp(-((z - .035) / .035) ** 2); y = np.where(q > 0, .012 + (h - .012) * np.abs(q) ** .8, .012 - .012 * np.abs(q) ** .6) + arch * (q < 0) * np.clip(-side * c, 0, 1); x = np.sign(c) * np.abs(c) ** .85 * w * (1 + .10 * side * c * (z > .06)); G.append(base + rt * x[:, None] + up * y[:, None] + d * z)
    P, F = grid(np.stack(G), False, True); m = len(P); P = np.concatenate([P, [base + d * -.055 + up * .018, base + d * .134 + up * .012]]); j = np.arange(n); e = (len(Z) - 1) * n; F = np.concatenate([F, np.stack([np.full(n, m), (j + 1) % n, j], 1), np.stack([np.full(n, m + 1), e + j, e + (j + 1) % n], 1)]); c = np.array(skin, 'f8') * (.80 + .22 * ss(P[:, 1], .0, .035))[:, None]; f = acc(P, F, c, .62, 0, {'Foot' + k: 1.}, 0, dec=.3); v = np.einsum('ij,ij->i', f.N, P - P.mean(0)); f = acc(P, F[:, ::-1], c, .62, 0, {'Foot' + k: 1.}, 0, dec=.3) if np.median(v) < 0 else f; w = ss(f.P[:, 2] - A[2], .085, .125); f.W[:, IX['Foot' + k]] = 1 - w; f.W[:, IX['Toe' + k]] = w; o.append(f)
    for i, (x, r, l) in enumerate(((-.031, .0125, .036), (-.010, .0088, .034), (.007, .0082, .030), (.022, .0076, .025), (.035, .0072, .019))): b = base + rt * (x * side) + d * .118 + up * (r + .001); tip = b + d * l - up * .003; C = np.linspace(b - d * .012, tip, 6); s_ = np.array([.85, 1, .94, 1.03, .92, .35]); p, g = sweep(C, circ(8, r, r * .86), up=np.tile(up, (6, 1)), scale=np.stack([s_, s_], 1)); q = np.array(skin, 'f8') * (.84 + .16 * ss(p[:, 1], .004, r * 1.8))[:, None]; nail = (p[:, 1] > r * 1.45) & ((p - tip) @ d > -.012); q[nail] = np.array(skin) * [1.0, .92, .90] + 6; o.append(acc(p, g, q, .58, 0, 'Toe' + k, 0, dec=.3))
    if wraps:
        for i, y in enumerate((.090, .104, .119, .133)): a2 = np.arange(22) / 22 * 2 * np.pi; r = .043 + .0015 * (i % 2); C = np.stack([A[0] + np.sin(a2) * r, y + .006 * np.sin(a2 + i * 1.7), A[2] + .002 + np.cos(a2) * r * 1.08], 1); o.append(acc(*sweep(C, rect(.006, .017, .002), up=np.tile(up, (22, 1)), closed=True), np.array(wrap) * (.86 + .1 * (i % 2)), .9, 0, 'Foot' + k if y < .11 else 'Calf' + k, 0, dec=.3))
    return join(o)
def leaf(root, tip, wd, col, w='Head', curl=.12, n=9, tag=1):
    """一片葉子：中脈凹下，兩側微翹"""
    root, tip = np.asarray(root, 'f8'), np.asarray(tip, 'f8'); L = np.linalg.norm(tip - root); d = (tip - root) / L; s = nrm(np.cross(d, [0, 1., .3])); u = np.cross(s, d); t = np.linspace(0, 1, n); hw = wd / 2 * np.sin(np.pi * np.clip(t, .02, .99) ** .8); e = np.array([-1, -.5, 0, .5, 1]); G = np.stack([root + d * (L * t[i]) + s * (e * hw[i])[:, None] + u * (np.abs(e) * hw[i] * .45 + curl * L * np.sin(np.pi * t[i]))[:, None] for i in range(n)]); P, F = grid(G); c = np.array(col, 'f8') * (.82 + .22 * np.tile(np.abs(e), n) + .10 * np.repeat(t, 5))[:, None]; k = len(P); return acc(np.concatenate([P, P - u * .0012]), np.concatenate([F, F[:, ::-1] + k]), np.tile(c, (2, 1)), .72, 0, w, tag, dec=.2)
def hang(m, at, w=None): m.P = m.P + np.asarray(at); return m
def plates(at, n=3, col=(176, 112, 74), w='Pelvis', sz=(.026, .050, .003), fan=9, ry=0):
    """一串量水銅牌：上端穿環，牌面有刻線"""
    o = [];
    for i in range(n):
        q = box((0, -sz[1] / 2 - .006, .0036 * i), sz, np.array(col) * (.9 + .1 * i), w, b=.0022, rough=.36, metal=.92); m = [q]; m += [box((0, -.014 - .008 * j, .0036 * i + sz[2] / 2 + .0002), (sz[0] * (.62 if j % 2 else .42), .0014, .0010), (70, 40, 28), w, b=.0003, rough=.6, metal=.4) for j in range(5)]; q = join(m); q.P = rot(q.P, 'z', (i - (n - 1) / 2) * fan); q.N = rot(q.N, 'z', (i - (n - 1) / 2) * fan); o.append(q)
    a = np.arange(14) / 14 * 2 * np.pi; o.append(acc(*sweep(np.stack([np.cos(a) * .0085, np.sin(a) * .0085 - .004, np.full(14, .004)], 1), circ(6, .0014), up=np.tile([0, 0, 1.], (14, 1)), closed=True), (196, 150, 62), .3, .95, w, 0, dec=.2)); m = join(o); m.P = rot(m.P, 'y', ry) + np.asarray(at); m.N = rot(m.N, 'y', ry); return m
def key(at, col=(188, 124, 70), w='Pelvis', L=.075, ry=0, rz=0, s=1.):
    """水位鑰匙：環柄、長桿、齒"""
    a = np.arange(16) / 16 * 2 * np.pi; o = [acc(*sweep(np.stack([np.cos(a) * .013, np.sin(a) * .013, 0 * a], 1), circ(6, .0026), up=np.tile([0, 0, 1.], (16, 1)), closed=True), col, .34, .92, w, 0, dec=.2), tube([(0, -.012, 0), (0, -L, 0)], .0032, col, w, 8, .34, .92), box((.008, -L + .006, 0), (.016, .006, .004), col, w, b=.001, rough=.34, metal=.92), box((.006, -L + .018, 0), (.012, .005, .004), col, w, b=.001, rough=.34, metal=.92)]; m = join(o); m.P = rot(rot(m.P * s, 'z', rz), 'y', ry) + np.asarray(at); m.N = rot(rot(m.N, 'z', rz), 'y', ry); return m
def surf(base, x, y, sd=1, only=None):
    """身體在 (x, y) 處的最前（sd=1）或最後（−1）表面 z"""
    m = (np.abs(base.P[:, 0] - x) < .012) & (np.abs(base.P[:, 1] - y) < .012) & (torso_only(base) if only is None else only); z = base.P[m, 2]; return float((np.percentile(z, 96) if sd > 0 else np.percentile(z, 4))) if m.any() else .1 * sd
def ears(m, src, k=.35, x0=.080):
    """把尖耳收成人耳"""
    h = (m.src == SRC.index(src)) & (m.W[:, IX['Head']] > .5) & (np.abs(m.P[:, 0]) > x0) & (m.P[:, 1] > 1.50) & (m.P[:, 1] < 1.64) & (m.P[:, 2] < .05) & (m.P[:, 2] > -.10); p = m.P[h]; sg = np.sign(p[:, 0]); e = np.abs(p[:, 0]) - x0; p[:, 0] = sg * (x0 + np.minimum(e * k, .014)); p[:, 1] = 1.548 + (p[:, 1] - 1.548) * np.where(e > .01, .62, 1); m.P[h] = p; return m
def _raise(P, W, deg=112):
    """把雙手舉高的試擺姿勢：用來找出黏在身上的袖子與工具"""
    out = P.copy(); D = np.zeros_like(P)
    for s, sd in (('L', 1), ('R', -1)):
        for bs, piv, a in ((('Clavicle',), T0['Clavicle' + s][0], 18), (('Arm', 'Forearm', 'Twist', 'Hand', 'Fingers', 'Tips', 'Thumb'), T0['Arm' + s][0], deg)):
            w = sum(W[:, IX[b + s]] for b in bs)[:, None]; t = np.radians(a) * sd; c, n = np.cos(t), np.sin(t); q = P - piv; r = np.c_[q[:, 0] * c - q[:, 1] * n, q[:, 0] * n + q[:, 1] * c, q[:, 2]] + piv; D += (r - P) * w
    return out + D
def detach(m, y=1.215, ratio=1.9, small=320):
    """舉手時會被拉長的面（手臂與腰側工具、斗篷黏在一起的地方）拿掉，再清掉落單的碎片"""
    import scipy.sparse as sp, scipy.sparse.csgraph as cg
    R = _raise(m.P, m.W); F = m.F; e = [(0, 1), (1, 2), (2, 0)]; L0 = np.stack([np.linalg.norm(m.P[F[:, a]] - m.P[F[:, b]], axis=1) for a, b in e], 1) + 1e-6; L1 = np.stack([np.linalg.norm(R[F[:, a]] - R[F[:, b]], axis=1) for a, b in e], 1); c = m.P[F].mean(1); hd = sum(m.W[:, IX[b + s]] for b in ('Hand', 'Fingers', 'Tips', 'Thumb') for s in 'LR')[F].mean(1)
    bad = ((L1 / L0).max(1) > ratio) & (L1.max(1) > .009) & (c[:, 1] < y) & (hd < .6); n0 = len(F); rim = m.P[np.unique(F[bad])]; m.keep(~bad); k = np.round(m.P / 1e-4).astype(np.int64); _, inv = np.unique(k, axis=0, return_inverse=True); f = inv.ravel()[m.F]; n = f.max() + 1; g = sp.coo_matrix((np.ones(len(f) * 3), (np.r_[f[:, 0], f[:, 1], f[:, 2]], np.r_[f[:, 1], f[:, 2], f[:, 0]])), shape=(n, n)); _, l = cg.connected_components(g, directed=False); lf = l[f[:, 0]]; ct = np.bincount(lf); m.keep(ct[lf] >= small); print('detach', n0, 'cut', int(bad.sum()), 'crumbs', int((ct[lf] < small).sum())); return mend(m, rim) if len(rim) else m
def mend(m, rim=None, most=.42, where=None):
    """切掉黏連處後在身上留下的破洞補平：沿洞緣往中心收兩圈，顏色取洞緣的中間值"""
    k = np.round(m.P / 1e-4).astype(np.int64); u, i0, inv = np.unique(k, axis=0, return_index=True, return_inverse=True); f = inv.ravel()[m.F]; new = np.zeros(len(u), bool) if rim is not None else (where(m.P[i0]) if where else np.ones(len(u), bool)); new[(cKDTree(rim).query(m.P[i0])[0] < 2e-4) if rim is not None else []] = True
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); n = len(u); h = e[:, 0] * n + e[:, 1]; e = e[~np.isin(h, e[:, 1] * n + e[:, 0])]; nx = {}
    for a, b in e.tolist(): nx.setdefault(a, []).append(b)
    vert = np.full(n, -1); vert[inv.ravel()] = np.arange(len(m.P)); used, loops = set(), []
    for s in list(nx):
        if s in used or not new[s]: continue
        path, seen, a = [s], {s: 0}, s
        while True:
            b = next((x for x in nx.get(a, []) if x not in used), None)
            if b is None: path = None; break
            if b in seen: path = path[seen[b]:]; break
            seen[b] = len(path); path.append(b); a = b
        used.update(seen)
        if path and len(path) > 5: loops.append(np.array(path))
    P, N, UV, W, src, F, tag, out, t0 = [], [], [], [], [], [], [], [], len(m.P); ft = np.zeros(len(m.P), int); ft[m.F.ravel()] = np.repeat(m.tag, 3)
    for q in loops:
        v = vert[q]; p = m.P[v]; ext = np.ptp(p, axis=0).max(); c = p.mean(0)
        if new[q].mean() < .6 or ext > most or ext < .012 or m.src[v[0]] < 0: continue
        r = np.linalg.norm(p - c, axis=1).mean(); g = nrm(np.cross(p - c, np.roll(p, -1, 0) - c).sum(0)[None])[0] * -1; out.append((np.round(c, 2).tolist(), round(float(ext), 3), len(q))); s = int(m.src[v[0]]); t = maps(s); w = v[m.src[v] == s]; col = tex(t['base'], m.UV[w]).mean(1); w0 = w[np.argsort(col)[len(w) // 2]]; j = len(q); base = t0 + sum(len(x) for x in P)
        for z, lift in ((1., 0.), (.62, .10), (.28, .16)): P.append(c + (p - c) * z + g * r * lift); W.append(m.W[v] * z + m.W[v].mean(0) * (1 - z))
        P.append(c[None] + g * r * .18); W.append(m.W[v].mean(0)[None]); j3 = 3 * j; a = np.arange(j); b = (a + 1) % j
        for o in (0, j): F += [np.stack([base + o + b, base + o + a, base + o + j + a], 1), np.stack([base + o + b, base + o + j + a, base + o + j + b], 1)]
        F.append(np.stack([base + 2 * j + b, base + 2 * j + a, np.full(j, base + j3)], 1)); m_ = j3 + 1; UV.append(np.tile(m.UV[w0], (m_, 1))); src.append(np.full(m_, s)); tag.append(np.full(5 * j, ft[v[0]]))
    if not P: return m
    P = np.concatenate(P); F = np.concatenate(F); k = len(P); fn = np.cross(P[F[:, 1] - t0] - P[F[:, 0] - t0], P[F[:, 2] - t0] - P[F[:, 0] - t0]); N = np.zeros_like(P)
    for i in range(3): np.add.at(N, F[:, i] - t0, fn)
    W = np.concatenate(W); W /= W.sum(1, keepdims=True); m.P = np.concatenate([m.P, P]); m.N = np.concatenate([m.N, nrm(N)]); m.UV = np.concatenate([m.UV, *UV]); m.W = np.concatenate([m.W, W]); m.src = np.concatenate([m.src, *src]); m.col = np.concatenate([m.col, np.zeros((k, 3))]); m.rm = np.concatenate([m.rm, np.zeros((k, 2))]); m.cape = np.concatenate([m.cape, np.zeros(k, bool)]); m.dec = np.concatenate([m.dec, np.full(k, .5)]); m.F = np.concatenate([m.F, F]); m.tag = np.concatenate([m.tag, *tag]); print('mend', out); return m
def stick(m, sel, bone='Pelvis'):
    """選到的頂點改成只跟著一根骨頭走（腰包、水壺）"""
    k = sel(m.P, sum(m.W[:, IX[b + s]] for b in ('Arm', 'Forearm', 'Twist', 'Hand', 'Fingers', 'Tips', 'Thumb') for s in 'LR')); m.W[k] = 0; m.W[k, IX[bone]] = 1; return m
