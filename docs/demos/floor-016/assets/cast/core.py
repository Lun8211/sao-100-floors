"""組裝核心：從標準化底模挑面、加上自製配件，減面、展 UV、把高模顏色與法線轉印到低模。"""
import sys
import time; from lib import *; from rig import NAMES, joints, N as SK, BODY
from scipy.spatial import cKDTree
IX = {b: i for i, b in enumerate(NAMES)}; T0 = joints(SK); SRC = ['knight', 'kob', 'ranger', 'guard', 'guardm', 'merchant', 'smithf', 'bob', 'argo', 'smithm', 'elf', 'fencer', 'v4']; _c, _t = {}, {}
ss = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); nrm = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
def hsv(c):
    c = np.asarray(c, 'f8') / 255.; mx, mn = c.max(-1), c.min(-1); d = mx - mn + 1e-9; r, g, b = np.moveaxis(c, -1, 0); h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60; return h, d / (mx + 1e-9), mx
def canon(n):
    if n not in _c: _c[n] = dict(np.load(D + f'canon/{n}.npz'))
    return _c[n]
def maps(i):
    if i not in _t: s = SRC[i]; g = lambda k: np.asarray(Image.open(f'{D}src/{s}.{k}.webp').convert('RGB')) if os.path.exists(f'{D}src/{s}.{k}.webp') else None; _t[i] = {k: g(k) for k in ('base', 'nrm', 'mr')}
    return _t[i]
class Mesh:
    """P N UV W 每頂點；src 每頂點底模編號（−1 為配件，改看 col／rm）；F 面；tag 每面分區（0 身 1 頭 2 手 3 斗篷 4 臉）"""
    K = ('P', 'N', 'UV', 'W', 'src', 'col', 'rm', 'cape', 'dec')
    def __init__(s, **k): s.__dict__.update(k)
    def keep(s, m): s.F = s.F[m]; s.tag = s.tag[m]; return s.compact()
    def compact(s):
        u, i = np.unique(s.F, return_inverse=True); s.F = i.reshape(-1, 3)
        for k in s.K: setattr(s, k, getattr(s, k)[u])
        return s
    def move(s, f): s.P = f(s.P); return s
    def cen(s): return s.P[s.F].mean(1)
def join(ms):
    o = Mesh(**{k: np.concatenate([getattr(m, k) for m in ms]) for k in Mesh.K}); n = np.cumsum([0] + [len(m.P) for m in ms]); o.F = np.concatenate([m.F + a for m, a in zip(ms, n)]); o.tag = np.concatenate([m.tag for m in ms]); return o
class Q:
    """挑面用的面屬性"""
    def __init__(s, c):
        F = c['F']; s.x, s.y, s.z = c['P'][F].mean(1).T; s.h, s.s, s.v = hsv(c['C'][F].mean(1)); s.cape = c['cape'][F].mean(1) > .5; s.cloth = c['cloth'][F].mean(1) > .5; s.dl = c['dl'][F].mean(1); s.da = c['da'][F].mean(1); s.W = c['W'][F].mean(1); s.head = s.W[:, IX['Head']]; s.neck = s.W[:, IX['Neck']]; s.nz = nrm(np.cross(c['P'][F[:, 1]] - c['P'][F[:, 0]], c['P'][F[:, 2]] - c['P'][F[:, 0]]))[:, 2]
        s.hand = sum(s.W[:, IX[b + k]] for b in ('Hand', 'Fingers', 'Tips', 'Thumb') for k in 'LR'); s.arm = s.hand + sum(s.W[:, IX[b + k]] for b in ('Arm', 'Forearm', 'Twist') for k in 'LR'); s.leg = sum(s.W[:, IX[b + k]] for b in ('Thigh', 'Calf', 'Foot', 'Toe') for k in 'LR')
def decw(c):
    """減面權重：越大減得越多。臉、手、甲片邊緣留得多，斗篷與後腦留得少"""
    W, P = c['W'], c['P']; h = W[:, IX['Head']]; hd = sum(W[:, IX[b + k]] for b in ('Hand', 'Fingers', 'Tips', 'Thumb') for k in 'LR'); f = ss(P[:, 2], .0, .07) * ss(P[:, 1], 1.40, 1.44); return np.clip(.55 * (1 - h) * (1 - hd) + h * (.8 - .45 * f) + .42 * hd + .42 * c['cape'], .05, 1)
def take(n, sel=None, tag=None):
    c = canon(n); q = Q(c); F = c['F']; t = np.where(q.cape | (q.cloth & (q.y < .8)), 3, np.where(q.hand > .5, 2, np.where(q.head > .5, 1, 0)))
    if tag is not None: t[:] = tag
    V = len(c['P']); m = Mesh(P=c['P'].astype('f8'), N=c['N'].astype('f8'), UV=c['UV'].astype('f8'), W=c['W'].astype('f8'), src=np.full(V, SRC.index(n)), col=np.zeros((V, 3)), rm=np.zeros((V, 2)), cape=c['cape'], dec=decw(c), F=F.astype('i8'), tag=t); return m.keep(sel(q)) if sel else m
# ---- 配件：回傳 Mesh；w 為骨名或 {骨: 權重}，None 代表稍後跟著身體走
def acc(P, F, col, rough=.7, metal=0., w=None, tag=0, flip=False, dec=.6):
    P = np.asarray(P, 'f8'); F = np.asarray(F, 'i8'); F = F[:, ::-1] if flip else F; fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); N = np.zeros_like(P)
    for i in range(3): np.add.at(N, F[:, i], fn)
    W = np.zeros((len(P), len(NAMES)))
    for k, a in ({w: 1.} if isinstance(w, str) else w or {}).items(): W[:, IX[k]] = a
    C = np.asarray(col, 'f8'); C = np.broadcast_to(C, (len(P), 3)).copy(); return Mesh(P=P, N=nrm(N), UV=np.zeros((len(P), 2)), W=W, src=np.full(len(P), -1), col=C, rm=np.tile([rough, metal], (len(P), 1)).astype('f8'), cape=np.zeros(len(P), bool), dec=np.full(len(P), dec), F=F, tag=np.full(len(F), tag))
def grid(P, cu=False, cv=False):
    """P[u, v, 3] 格面 → 面；cu／cv 為該方向是否封閉"""
    a, b = P.shape[:2]; i, j = np.meshgrid(np.arange(a if cu else a - 1), np.arange(b if cv else b - 1), indexing='ij'); i, j = i.ravel(), j.ravel(); k = lambda x, y: (x % a) * b + y % b
    return P.reshape(-1, 3), np.concatenate([np.stack([k(i, j), k(i + 1, j), k(i + 1, j + 1)], 1), np.stack([k(i, j), k(i + 1, j + 1), k(i, j + 1)], 1)])
def frames(C, up=(0, 1, 0), closed=False):
    t = nrm(np.roll(C, -1, 0) - np.roll(C, 1, 0)) if closed else nrm(np.gradient(C, axis=0)); u = np.asarray(up, 'f8') if np.ndim(up) == 2 else np.tile(np.asarray(up, 'f8'), (len(C), 1)); s = nrm(np.cross(u, t)); return t, s, np.cross(t, s)
def sweep(C, sec, up=(0, 1, 0), closed=False, scale=1., cap=True):
    """沿曲線 C 掃出截面 sec（k×2，側向與上向）；scale 可為每點縮放"""
    C = np.asarray(C, 'f8'); t, s, u = frames(C, up, closed); k = np.broadcast_to(np.asarray(scale, 'f8').reshape(-1, 1, 1) if np.ndim(scale) == 1 else np.asarray(scale, 'f8'), (len(C), 1, 1)) if np.ndim(scale) < 2 else np.asarray(scale)[:, None, :]; sec = np.asarray(sec, 'f8')
    q = sec[None] * k; G = C[:, None] + s[:, None] * q[..., :1] + u[:, None] * q[..., 1:2]; P, F = grid(G, closed, True)
    if cap and not closed:
        n = len(sec); a = len(P); P = np.concatenate([P, C[:1], C[-1:]]); e = (len(C) - 1) * n; j = np.arange(n); F = np.concatenate([F, np.stack([np.full(n, a), j, (j + 1) % n], 1), np.stack([np.full(n, a + 1), e + (j + 1) % n, e + j], 1)])
    return P, F[:, ::-1]
circ = lambda n, a=1., b=None: np.stack([np.cos(np.arange(n) / n * 2 * np.pi) * a, np.sin(np.arange(n) / n * 2 * np.pi) * (a if b is None else b)], 1)
def lathe(prof, n=24, c=(0, 0, 0), axis='y'):
    """prof：[(半徑, 高)…]"""
    a = np.arange(n) / n * 2 * np.pi; p = np.asarray(prof, 'f8'); G = np.stack([p[:, 0:1] * np.cos(a), np.broadcast_to(p[:, 1:2], (len(p), n)), p[:, 0:1] * np.sin(a)], 2); P, F = grid(G, False, True); P = P if axis == 'y' else P[:, [0, 2, 1]] * [1, -1, 1] if axis == 'z' else P[:, [1, 0, 2]] * [1, -1, 1]; return P + np.asarray(c), F
def rot(P, ax, deg, o=(0, 0, 0)):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a); M = {'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[ax]; o = np.asarray(o, 'f8'); return (P - o) @ np.array(M).T + o
def follow(m, base, k=6, only=None):
    """配件跟著最近的身體表面動"""
    P, W = base.P, base.W
    if only is not None: P, W = P[only], W[only]
    d, i = cKDTree(P).query(m.P, k); a = 1 / (d + .002) ** 2; m.W = (W[i] * a[..., None]).sum(1); m.W /= m.W.sum(1, keepdims=True); return m
# ---- 減面、展 UV、轉印
def weld(P, F, tol=1e-5):
    q = np.round(P / tol).astype('i8'); _, i, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); f = inv[F]; ok = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2]); return i, inv, f[ok], ok
def decimate(P, F, target, imp=None, factor=1.):
    import bpy; bpy.ops.wm.read_factory_settings(use_empty=True); me = bpy.data.meshes.new('m'); me.from_pydata(P.tolist(), [], F.tolist()); ob = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob
    md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = min(1., target / len(F)); md.use_collapse_triangulate = True
    if imp is not None:
        g = ob.vertex_groups.new(name='k'); q = np.round(np.clip(imp, 0, 1) * 20).astype(int)
        for v in np.unique(q): g.add(np.nonzero(q == v)[0].tolist(), float(v / 20), 'REPLACE')
        md.vertex_group = 'k'; md.vertex_group_factor = factor
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = e.to_mesh(); m.calc_loop_triangles(); V = np.empty(len(m.vertices) * 3, 'f4'); m.vertices.foreach_get('co', V); T = np.empty(len(m.loop_triangles) * 3, 'i4'); m.loop_triangles.foreach_get('vertices', T); return V.reshape(-1, 3).astype('f8'), T.reshape(-1, 3).astype('i8')
def vox(v, p, h=.005):
    """三維小方格平均：去掉遮罩雜點"""
    out = np.zeros(len(v));
    for o in (0., .5):
        q = np.floor(p / h + o).astype('i8') + 4096; k = q[:, 0] * 8192 * 8192 + q[:, 1] * 8192 + q[:, 2]; _, i = np.unique(k, return_inverse=True); i = i.ravel(); out += (np.bincount(i, v) / np.bincount(i))[i] / 2
    return out
def rays(base, y0, y1, c=(0, 0), na=64, dy=.01, only=None):
    """身體外輪廓表：R[高度, 角度]"""
    m = (base.P[:, 1] > y0 - dy) & (base.P[:, 1] < y1 + dy) & (np.ones(len(base.P), bool) if only is None else only); P = base.P[m]; x, y, z = P[:, 0] - c[0], P[:, 1], P[:, 2] - c[1]; n = int(round((y1 - y0) / dy)) + 1; a = (np.arctan2(x, z) % (2 * np.pi)) / (2 * np.pi) * na; r = np.hypot(x, z); R = np.zeros((n, na))
    for i in (-1, 0, 1):
        for j in (-1, 0, 1): u = np.clip(np.round((y - y0) / dy).astype(int) + i, 0, n - 1); v = (np.floor(a).astype(int) + j) % na; np.maximum.at(R, (u, v), r)
    from scipy.ndimage import gaussian_filter1d; R = gaussian_filter1d(R, 1.2, axis=1, mode='wrap'); return lambda A, Y: _bil(R, (A % (2 * np.pi)) / (2 * np.pi) * na - .5, (Y - y0) / dy)
def _bil(R, u, v):
    n, m = R.shape; v = np.clip(v, 0, n - 1.001); i, j = np.floor(u).astype(int), np.floor(v).astype(int); a, b = u - i, v - j; return (R[j, i % m] * (1 - a) + R[j, (i + 1) % m] * a) * (1 - b) + (R[j + 1, i % m] * (1 - a) + R[j + 1, (i + 1) % m] * a) * b
class Surf:
    """高模表面取樣樹：位置＋法線六維最近點，薄布正反面不會混"""
    def __init__(s, P, N, F, step=.0016, kn=.012):
        s.P, s.N, s.F, s.kn = P, N, F, kn; A, B, C = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]; ar = np.linalg.norm(np.cross(B - A, C - A), axis=1) / 2; n = np.maximum(1, np.ceil(ar / step ** 2)).astype(int); s.f = np.repeat(np.arange(len(F)), n); i = np.arange(len(s.f)); u = (i * .7548776662466927) % 1; v = (i * .5698402909980532) % 1; m = u + v > 1; u, v = np.where(m, 1 - u, u), np.where(m, 1 - v, v)
        w = np.stack([1 - u - v, u, v], 1); p = (P[F[s.f]] * w[..., None]).sum(1); q = nrm((N[F[s.f]] * w[..., None]).sum(1)); s.t = cKDTree(np.concatenate([p, q * kn], 1), balanced_tree=False, compact_nodes=False)
    def at(s, p, n):
        """回傳面編號與重心座標"""
        _, i = s.t.query(np.concatenate([p, n * s.kn], 1), 1, workers=4); f = s.f[i]; a, b, c = (s.P[s.F[f, k]] for k in range(3)); e0, e1, r = b - a, c - a, p - a; d00, d01, d11, d20, d21 = [(x * y).sum(1) for x, y in ((e0, e0), (e0, e1), (e1, e1), (r, e0), (r, e1))]; q = d00 * d11 - d01 * d01 + 1e-18; v = (d11 * d20 - d01 * d21) / q; w = (d00 * d21 - d01 * d20) / q; W = np.clip(np.stack([1 - v - w, v, w], 1), 0, None); return f, W / W.sum(1, keepdims=True)
def vnorm(P, F):
    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); N = np.zeros_like(P)
    for i in range(3): np.add.at(N, F[:, i], fn)
    return nrm(N)
def tangents(P, UV, F):
    e1, e2 = P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]; d1, d2 = UV[F[:, 1]] - UV[F[:, 0]], UV[F[:, 2]] - UV[F[:, 0]]; r = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; r = np.where(np.abs(r) < 1e-14, 1e-14, r)[:, None]; return nrm((e1 * d2[:, 1:2] - e2 * d1[:, 1:2]) / r), nrm((e2 * d1[:, 0:1] - e1 * d2[:, 0:1]) / r)
