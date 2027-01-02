"""體積雕塑：以距離場融合基本形，取等值面、減面、烘焙環境遮蔽，輸出量化 GLB。第 16、33 層共用。
座標單位為公尺，+Z 為正前方，+Y 向上。頂點色 RGB 為 sRGB 顏色（已含遮蔽），A 為粗糙度。"""
import json, struct, numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter
from skimage.measure import marching_cubes
import fast_simplification
f32 = np.float32
rgb = lambda h: np.array([(h >> 16 & 255), (h >> 8 & 255), h & 255], f32) / 255
def noise(shape, beta, seed):
    r = np.random.default_rng(seed); k = np.sqrt(sum(np.meshgrid(*[np.fft.fftfreq(n) ** 2 for n in shape], indexing='ij'))); k[(0,) * len(shape)] = 1; f = np.fft.ifftn(np.fft.fftn(r.normal(size=shape)) / k ** beta).real; return ((f - f.mean()) / f.std()).astype(f32)
def euler(rx, ry, rz):
    a, b, c = np.cos([rx, ry, rz]); d, e, f = np.sin([rx, ry, rz]); return np.array([[1, 0, 0], [0, a, -d], [0, d, a]]) @ np.array([[b, 0, e], [0, 1, 0], [-e, 0, b]]) @ np.array([[c, -f, 0], [f, c, 0], [0, 0, 1]])
class Clay:
    crisp = 3.
    def __init__(s, lo, hi, h):
        s.lo, s.h = np.array(lo, float), h; s.n = np.ceil((np.array(hi) - s.lo) / h).astype(int) + 1; s.D = np.full(s.n, 9., f32); s.C = np.zeros((*s.n, 4), f32); s.C[..., 3] = .6
    def box(s, lo, hi):
        a = np.clip(np.floor((np.array(lo) - s.lo) / s.h).astype(int), 0, s.n); b = np.clip(np.ceil((np.array(hi) - s.lo) / s.h).astype(int) + 1, 0, s.n); sl = tuple(slice(i, j) for i, j in zip(a, b)); return sl, np.meshgrid(*[(np.arange(i, j) * s.h + l).astype(f32) for i, j, l in zip(a, b, s.lo)], indexing='ij', sparse=True)
    def add(s, f, lo, hi, col, k=.02, rough=.6, cut=False):
        m = k + s.h * 2; sl, p = s.box(np.array(lo) - m, np.array(hi) + m)
        if 0 in s.D[sl].shape: return s
        d, D = np.broadcast_to(f(*p), s.D[sl].shape), s.D[sl]
        if cut: h = np.clip(.5 - .5 * (D + d) / k, 0, 1); s.D[sl] = D * (1 - h) - d * h + k * h * (1 - h)
        else: h = np.clip(.5 + .5 * (D - d) / k, 0, 1); s.D[sl] = D * (1 - h) + d * h - k * h * (1 - h)
        if col is not None: c = np.append(rgb(col), rough).astype(f32); s.C[sl] += (c - s.C[sl]) * np.clip((h - .5) * s.crisp + .5, 0, 1)[..., None] # 顏色交界比形體交界更利落
        return s
    def ell(s, c, r, col, k=.03, rot=None, **o):
        c, r = np.array(c, float), np.array(r, float); R = euler(*rot) if rot else np.eye(3); e = np.abs(R) @ r
        def f(x, y, z): q = [(R[0, i] * (x - c[0]) + R[1, i] * (y - c[1]) + R[2, i] * (z - c[2])) / r[i] for i in range(3)]; k0 = np.sqrt(q[0] ** 2 + q[1] ** 2 + q[2] ** 2); k1 = np.sqrt((q[0] / r[0]) ** 2 + (q[1] / r[1]) ** 2 + (q[2] / r[2]) ** 2) + 1e-6; return k0 * (k0 - 1) / k1
        return s.add(f, c - e, c + e, col, k, **o)
    def cap(s, a, b, ra, rb, col, k=.02, flat=None, **o):
        """圓錐膠囊；flat=(軸, 倍率) 可壓扁成刃狀"""
        a, b = np.array(a, float), np.array(b, float); q = np.ones(3);
        if flat: q[flat[0]] = flat[1]
        A, B = a * q, b * q; ba = B - A; l = ba @ ba + 1e-9; m = max(ra, rb); f_ = 1 / q.max()
        def f(x, y, z): px, py, pz = x * q[0] - A[0], y * q[1] - A[1], z * q[2] - A[2]; t = np.clip((px * ba[0] + py * ba[1] + pz * ba[2]) / l, 0, 1); return (np.sqrt((px - ba[0] * t) ** 2 + (py - ba[1] * t) ** 2 + (pz - ba[2] * t) ** 2) - (ra + (rb - ra) * t)) * f_
        return s.add(f, np.minimum(a, b) - m, np.maximum(a, b) + m, col, k, **o)
    def horn(s, pts, r0, r1, col, k=.015, n=7, **o):
        """沿曲線漸細的角、刺、牙、觸肢"""
        t = np.linspace(0, 1, n + 1)
        def bez(P, u):
            P = [np.array(v, float) for v in P]
            while len(P) > 1: P = [P[i] * (1 - u) + P[i + 1] * u for i in range(len(P) - 1)]
            return P[0]
        c = [bez(pts, u) for u in t]; rr = r0 + (r1 - r0) * t
        for i in range(n): s.cap(c[i], c[i + 1], rr[i], rr[i + 1], col, k if i == 0 else min(k, rr[i] * .6 + 1e-3), **o)
        return s
    def slab(s, c, r, col, k=.01, rnd=.01, rot=None, **o):
        c, r = np.array(c, float), np.array(r, float); R = euler(*rot) if rot else np.eye(3); e = np.abs(R) @ r
        def f(x, y, z): q = [np.abs(R[0, i] * (x - c[0]) + R[1, i] * (y - c[1]) + R[2, i] * (z - c[2])) - r[i] + rnd for i in range(3)]; return np.sqrt(sum(np.maximum(v, 0) ** 2 for v in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - rnd
        return s.add(f, c - e, c + e, col, k, **o)
    def ring(s, c, R_, r, col, k=.01, rot=None, sq=(1, 1), **o):
        """環，法線朝局部 +Y"""
        c = np.array(c, float); Q = euler(*rot) if rot else np.eye(3); e = np.full(3, R_ * max(sq) + r)
        def f(x, y, z): a, b, d = [Q[0, i] * (x - c[0]) + Q[1, i] * (y - c[1]) + Q[2, i] * (z - c[2]) for i in range(3)]; return np.sqrt((np.sqrt((a / sq[0]) ** 2 + (d / sq[1]) ** 2) - R_) ** 2 + b ** 2) - r
        return s.add(f, c - e, c + e, col, k, **o)
    def loft(s, rows, col, belly=None, k=.03, axis=2, power=2., split=.1, **o):
        """沿軸放樣。rows: [位置, 半寬, 上高, 下高, 中心高]；腹面可另外上色"""
        R = np.array(sorted(rows), float); z0, z1 = R[0, 0], R[-1, 0]; w = R[:, 1].max(); up = (R[:, 4] + R[:, 2]).max(); dn = (R[:, 4] - R[:, 3]).min(); zz = R[:, 0]
        from scipy.interpolate import PchipInterpolator as Pc
        F = [Pc(zz, R[:, i]) for i in range(1, 5)]
        def f(x, y, z):
            q = z.ravel() if axis == 2 else y.ravel(); u = np.clip(q, z0, z1); sh = (1, 1, -1) if axis == 2 else (1, -1, 1); W, U, V, Y = [np.asarray(g(u), f32).reshape(sh) for g in F]; e = np.abs(q - u).reshape(sh).astype(f32); v = (y if axis == 2 else z) - Y; H = np.where(v > 0, U, V); d = ((np.abs(x) / W) ** power + (np.abs(v) / H) ** power) ** (1 / power); return np.maximum((d - 1) * np.minimum(W, H) * .9, np.where(e > 0, e, -9))
        lo, hi = ([-w, dn, z0], [w, up, z1]) if axis == 2 else ([-w, z0, dn], [w, z1, up]); s.add(f, lo, hi, col, k, **o)
        if belly is not None:
            sl, (x, y, z) = s.box(lo, hi); q = z.ravel() if axis == 2 else y.ravel(); sh = (1, 1, -1) if axis == 2 else (1, -1, 1); Y = np.asarray(F[3](np.clip(q, z0, z1)), f32).reshape(sh); V = np.asarray(F[2](np.clip(q, z0, z1)), f32).reshape(sh); t = np.clip(((Y - split * V) - (y if axis == 2 else z)) / (V * .45), 0, 1); s.C[sl][..., :3] += (rgb(belly) - s.C[sl][..., :3]) * np.broadcast_to(t, s.D[sl].shape)[..., None]
        return s
    def warp(s, amp, beta=1.6, seed=1): s.D += noise(tuple(s.n), beta, seed) * amp; return s
    def paint(s, f): s._paint = getattr(s, '_paint', []) + [f]; return s
    def mesh(s, tris, ao=1.):
        D = s.D.copy(); D[[0, -1]] = 1; D[:, [0, -1]] = 1; D[:, :, [0, -1]] = 1; v, t, _, _ = marching_cubes(D, 0.);
        for g in (5, 7, 8, 9):
            if len(t) > tris * 1.05: v, t = fast_simplification.simplify(v.astype(f32), t.astype(np.int32), 1 - tris / len(t), agg=g)
        G = gaussian_filter(D, .7); at = lambda A, q: map_coordinates(A, q.T, order=1, mode='nearest'); e = .8
        N = np.stack([at(G, v + e * np.eye(3)[i]) - at(G, v - e * np.eye(3)[i]) for i in range(3)], 1); N /= np.linalg.norm(N, axis=1)[:, None] + 1e-9
        A = np.zeros(len(v)); w = 0
        for i, st in enumerate((2, 4, 8, 15)): k = .5 ** i; A += k * np.clip(1 - at(D, v + N * st) / (st * s.h), 0, 1); w += k
        occ = 1 - np.clip(A / w * 1.5 * ao, 0, .85); C = np.stack([at(s.C[..., i], v) for i in range(4)], 1); P = v * s.h + s.lo
        for f in getattr(s, '_paint', []): C = f(P, N, C, occ)
        C[:, :3] *= occ[:, None] ** np.array([.6, .8, .88], f32); fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]);
        if (fn * N[t[:, 0]]).sum() < 0: t = t[:, ::-1]
        return P.astype(f32), N.astype(f32), np.clip(C, 0, 1).astype(f32), t.astype(np.uint32)
def write_glb(path, parts):
    buf, views, acc, meshes, nodes = b'', [], [], [], []
    def put(a, target):
        nonlocal buf
        buf += b'\0' * (-len(buf) % 4); views.append(dict(buffer=0, byteOffset=len(buf), byteLength=a.nbytes, target=target)); buf += a.tobytes(); return len(views) - 1
    def stride(a, s, t): v = put(a, t); views[v]['byteStride'] = s; return v
    for name, (P, N, C, T) in parts.items():
        lo, hi = P.min(0), P.max(0); c, s = (lo + hi) / 2, float((hi - lo).max() / 2); q = np.zeros((len(P), 4), np.int16); q[:, :3] = np.round((P - c) / s * 32767); nn = np.zeros((len(P), 4), np.int8); nn[:, :3] = np.round(N * 127); cc = np.round(C * 255).astype(np.uint8); ix = T.ravel().astype(np.uint16 if len(P) < 65535 else np.uint32); a = len(acc); n = len(P)
        acc += [dict(bufferView=stride(q, 8, 34962), componentType=5122, normalized=True, count=n, type='VEC3', min=[int(v) for v in q[:, :3].min(0)], max=[int(v) for v in q[:, :3].max(0)]), dict(bufferView=stride(nn, 4, 34962), componentType=5120, normalized=True, count=n, type='VEC3'), dict(bufferView=stride(cc, 4, 34962), componentType=5121, normalized=True, count=n, type='VEC4'), dict(bufferView=put(ix, 34963), componentType=5123 if ix.dtype == np.uint16 else 5125, count=len(ix), type='SCALAR')]
        meshes.append(dict(name=name, primitives=[dict(attributes=dict(POSITION=a, NORMAL=a + 1, COLOR_0=a + 2), indices=a + 3)])); nodes.append(dict(name=name, mesh=len(meshes) - 1, translation=[float(v) for v in c], scale=[s] * 3))
    buf += b'\0' * (-len(buf) % 4); j = json.dumps(dict(asset=dict(version='2.0', generator='sculpt.py'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(buf))]), separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(buf)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(buf), 0x004E4942) + buf)
def bake(path, jobs, low=()):
    """jobs: {名稱: (函式, 參數…)}，各部位平行處理；low 列出的部位另存約四分之一面數的 _lo 版，供遠處使用"""
    import time
    from concurrent.futures import ProcessPoolExecutor
    t = time.time(); tris = lambda j: next(i for i, v in enumerate(j) if type(v) is int); jobs = {**jobs, **{n + '_lo': tuple(max(260, v // 4) if i == tris(jobs[n]) else v for i, v in enumerate(jobs[n])) for n in low}}
    with ProcessPoolExecutor(4) as ex: fs = {n: ex.submit(*j) for n, j in jobs.items()}; parts = {n: f.result() for n, f in fs.items()}
    write_glb(path, parts); print({n: len(p[3]) for n, p in parts.items()}, 'tris', sum(len(p[3]) for p in parts.values()), f'{time.time() - t:.0f}s')
