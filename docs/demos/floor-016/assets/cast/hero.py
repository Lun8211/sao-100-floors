from bake import *; import head, gear; from gear import *
def cut_half(c, F, snap=.0015):
    """沿 x=0 切開，只留 x<=0 那半：跨過中線的三角形真的切斷，不留重疊的薄片"""
    c = dict(c); P = c['P'].astype('f8').copy(); used = np.unique(F); m = used[np.abs(P[used, 0]) < snap]; P[m, 0] = 0; x = P[:, 0]; n = len(P); s = np.sign(x[F]).astype(int); keep = (s <= 0).all(1) & (s < 0).any(1); cross = (s < 0).any(1) & (s > 0).any(1); A, B, out = [], [], [F[keep]]
    def at(a, b): A.append(a); B.append(b); return n + len(A) - 1 # a 在左、b 在右，兩邊算出來的切點才會一樣
    T = []
    for f, g in zip(F[cross], s[cross]):
        poly = []
        for k in range(3):
            a, b, u, v = f[k], f[(k + 1) % 3], g[k], g[(k + 1) % 3]
            if u <= 0: poly.append(a)
            if u * v < 0: poly.append(at(a, b) if u < 0 else at(b, a))
        T += [(poly[0], poly[k], poly[k + 1]) for k in range(1, len(poly) - 1)]
    a, b = np.array(A), np.array(B); t = x[a] / (x[a] - x[b]); c['P'] = P
    for k, v in c.items():
        if k != 'F': e = np.where(t < .5, a, b); q = t.reshape((-1,) + (1,) * (v.ndim - 1)); c[k] = np.concatenate([v, v[e] if v.dtype == bool or v.dtype.kind in 'iu' else (v[a] * (1 - q) + v[b] * q).astype(v.dtype)])
    c['P'][n:, 0] = 0; return c, np.concatenate(out + [np.array(T, F.dtype)])
def mirror_low(c, y0):
    """腰以下取右半身鏡射：去掉融在一起的佩劍"""
    q = Q(c); body = (q.y < y0) & (q.arm < .5) & ~q.cape | q.cape; rest = c['F'][~body]; c, half = cut_half(c, c['F'][body]); n = len(c['P']); sw = [NAMES.index(b[:-1] + {'L': 'R', 'R': 'L'}[b[-1]]) if b[-1] in 'LR' else i for i, b in enumerate(NAMES)]; M = np.array([-1, 1, 1])
    mid = np.unique(half); mid = mid[c['P'][mid, 0] == 0]; c['W'] = c['W'].copy(); c['W'][mid] = (c['W'][mid] + c['W'][mid][:, sw]) / 2; c['N'] = c['N'].copy(); c['N'][mid, 0] *= .15; c['N'] /= np.linalg.norm(c['N'], axis=1, keepdims=True) + 1e-9 # 中線的權重與法線左右一致，接縫才不會裂開
    o = {k: np.concatenate([v, v]) for k, v in c.items() if k != 'F'}; o['P'] = np.concatenate([c['P'], c['P'] * M]).astype('f4'); o['N'] = np.concatenate([c['N'], c['N'] * M]).astype('f4'); o['W'] = np.concatenate([c['W'], c['W'][:, sw]]); o['F'] = np.concatenate([rest, half, half[:, ::-1] + n]); return o
SKIN, HAIR = (243, 200, 168), (104, 80, 72)
LOOK = dict(skin='#f3c8a8', iris='#8a4a30', brow='#3a2822', lash='#1b1210', browh=1.15, browt=.35, browy=.0105, size=1.04, smile=.0012, hair=HAIR, hairsel=lambda h, s, v, p: (v < .72) & (p[:, 1] > 1.40))
def recolor(px):
    p, W, b, mr = px['p'], px['W'], px['base'], px['mr']; x, y, z = p.T; h, s, v = hsv(b); a = px['acc']; w = lambda *n: sum(W[:, IX[k]] for k in n); arm = w(*[k + s for k in ('Arm', 'Forearm', 'Twist') for s in 'LR']); hand = w(*[k + s for k in ('Hand', 'Fingers', 'Tips', 'Thumb') for s in 'LR']); hd = w('Head'); leg = w(*[k + s for k in ('Thigh', 'Calf', 'Foot', 'Toe') for s in 'LR']); metal = vox(mr[:, 1], p, .004) > .5; body = (hd < .3) & ~a
    navy = body & (h > 195) & (h < 270) & (s > .18) & ~metal; dark = body & ~metal & (v < .26) & ~navy; tr = (h > 8) & (h < 60) & (s > .07) & (s < .52) & (v > .28); trim = body & (vox(tr.astype(float), p, .006) > .55) & (h > 0) & (h < 70); leather = body & (h > 8) & (h < 40) & (s >= .45) & (v > .12) & ~trim; c = b.astype('f8')
    def put(m, t, ref, g=.75, lo=.35, hi=1.5): c[m] = np.array(t) * np.clip((v[m] / ref) ** g, lo, hi)[:, None]
    put(navy, (50, 60, 108), .30); put(navy & (arm > .5), (58, 58, 64), .30); put(dark & (leg > .4), (46, 50, 74), .12, .5); put(dark & (leg <= .4), (46, 56, 98), .14, .5); chain = sum(W[:, i] for i, k in enumerate(NAMES) if k[:4] in ('Back', 'Side', 'Fron')) > .5; cape = (px['cape'] | body & ~metal & chain & (s < .24) & (v < .42)) & ~a; put(cape, (50, 59, 98), .16, .5, .5, 1.5)
    put(trim & ~cape & (hand < .5), (172, 106, 74), .55, .8); mr[trim & ~cape] = [.42, .75]; put(leather, (104, 62, 42), .5, .8); mr[leather] = [.62, 0]
    st = metal & body & ~trim; put(st, (182, 186, 195), .72, 1.1, .25, 1.35); mr[st] = np.c_[np.clip(mr[st, 0] * .8, .16, .5), np.ones(st.sum())]
    gl = body & (hand > .5); tip = w('TipsL', 'TipsR') > .5; put(gl, (52, 45, 43), .5, .5); mr[gl] = [.7, 0]; c[gl & tip] = np.array(SKIN) * np.clip(.8 + .3 * v[gl & tip], .7, 1.05)[:, None]; mr[gl & tip] = [.6, 0]
    sole = body & (y < .024); c[sole] = (142, 86, 58); mr[sole] = [.55, .3]; px['base'] = c.astype('f4')
def hair(hi):
    g = np.random.default_rng(5); o = [] # 方位角（0 為正前）、仰角、長、寬、掃向（0 往上、90 往畫面右）、翹起
    for az, el, l, wd, sw, lf in ((2, 60, .074, .056, 22, .026), (-30, 58, .078, .056, -30, .026), (36, 54, .080, .054, 56, .022), (-60, 48, .078, .052, -66, .018), (70, 42, .078, .052, 82, .016), (-92, 38, .070, .050, -104, .010), (100, 36, .070, .050, 108, .010), (10, 78, .070, .058, 36, .034), (-56, 74, .070, .056, -40, .028), (112, 66, .070, .054, 70, .020), (-124, 62, .070, .054, -72, .018), (172, 58, .068, .056, 172, .014), (142, 40, .064, .050, 146, .008), (-152, 40, .064, .050, -146, .008)):
        o.append(gear.clump(hi, az, el, l, wd, sw, lf, np.array(HAIR) * g.uniform(.94, 1.10), th=.44))
    return join(o)
def build():
    import core; c = mirror_low(canon('knight'), 1.0); core._c['knight'] = c
    a = take('knight', lambda q: ~(q.cloth & ~q.cape & (q.y > .47) & (q.y < .86) & (np.abs(q.x) < .185) & (q.z > -.135) & (q.z < np.interp(q.y, [.3, .86], [.035, -.02]))) & ~((q.y < .492) & (q.leg > .5) & ~q.cape & (q.dl < .125) & ~q.cloth) & ~((q.x > .10) & (q.y > 1.0) & (q.y < 1.12) & (q.x < .2) & (q.z > .0) & (q.arm < .5) & (q.s < .2)) & ~((q.y > 1.352) & (q.y < np.where(q.z > .02, 1.4385, 1.466)) & (np.hypot(q.x, q.z + .005) < .112)))
    b = take('kob', lambda q: (q.y < .415) & (q.leg > .55) & ~q.cape & ~q.cloth & (q.dl < .100) & ~((q.h > 335) & (q.s > .5)) & (q.x < 0)); n = len(b.P); R = join([b]); R.P = R.P * [-1, 1, 1]; R.N = R.N * [-1, 1, 1]; R.F = R.F[:, ::-1]; sw = [NAMES.index(k[:-1] + {'L': 'R', 'R': 'L'}[k[-1]]) if k[-1] in 'LR' else i for i, k in enumerate(NAMES)]; R.W = R.W[:, sw]; head.shape(a, 'knight'); hi = join([a, b, R]); o = [hi]
    for s, k in ((1, 'L'), (-1, 'R')):
        A, B = T0['Calf' + k]; ax = lambda y, A=A, B=B: (np.interp(y, [B[1], A[1]], [B[0], A[0]]), np.interp(y, [B[1], A[1]], [B[2], A[2]]) - .004); w = {'Calf' + k: .72, 'Thigh' + k: .28}
        o += [gear.plate(ax, .352, .432, lambda y: .0600 + .06 * max(0, y - .35), 104, (.008, -.026), .012, .002, w={'Calf' + k: 1.}, dome=.004), gear.plate(ax, .415, .498, lambda y: .0745, 104, (.028, -.030), .016, .003, w=w, dome=.010), gear.strap(ax, .452, .0705, w=w), gear.blouse(ax, .470, .612, .060, .0850, .0745, (46, 50, 74), {'Thigh' + k: .8, 'Calf' + k: .2}, seed=3 + s)]
    tor = (hi.W[:, [IX[k + s] for k in ('Arm', 'Forearm', 'Twist', 'Hand', 'Fingers', 'Tips', 'Thumb') for s in 'LR']].sum(1) < .4) & (hi.W[:, IX['Head']] < .5) & ~((np.hypot(hi.P[:, 0], hi.P[:, 2]) < .07)); body = rays(hi, 1.24, 1.46, (0, -.004), only=tor)
    s = follow(cowl((66, 75, 122), y=1.402, rin=.064, rout=(.112, .118, .112), drop=(.118, .050, .062), rise=(.002, .016, .032), body=body, folds=2.6, amp=.013, lim=(.166, .112, .128)), hi, only=(hi.W[:, IX['Chest']] + hi.W[:, IX['Neck']] + hi.W[:, IX['ClavicleL']] + hi.W[:, IX['ClavicleR']]) > .6); return join(o + [goggles(hi), s, neck(SKIN), hair(hi)])
if __name__ == '__main__':
    q = int(sys.argv[1]) if len(sys.argv) > 1 else 1; hi = build(); B = (-.085, 1.432, .085, 1.602)
    bake('hero', hi, 22000, 1024, face=(*B, 3.0, .02), recolor=recolor, paint=lambda px: head.paint(px, 'knight', LOOK, B), ss2=q)
