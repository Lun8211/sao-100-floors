"""角色管線共用函式：讀解壓後的底模、貼圖取樣、正交點渲染檢查圖。"""
import numpy as np, os
from PIL import Image
D = os.path.join(os.environ.get('CAST_WORK', os.path.join(os.getcwd(), 'cast-work')), '') # 中間檔約 1 GB，放在 repo 外面
DEMOS = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../..')) # docs/demos
def load(n):
    f = lambda e, t, k: np.fromfile(f'{D}src/{n}.{e}', dtype=t).reshape(-1, k)
    s = dict(name=n, P=f('pos.f32', 'f4', 3).astype('f8'), N=f('nor.f32', 'f4', 3).astype('f8'), UV=f('uv.f32', 'f4', 2).astype('f8'), F=f('idx.u32', 'u4', 3).astype('i8'))
    for k in ('base', 'nrm', 'mr'):
        p = f'{D}src/{n}.{k}.webp'
        if os.path.exists(p): s[k] = np.asarray(Image.open(p).convert('RGB'))
    return s
def tex(img, uv):
    """雙線性取樣；GLB 的 v 向下"""
    h, w = img.shape[:2]; u = (uv[:, 0] % 1) * w - .5; v = (uv[:, 1] % 1) * h - .5; i, j = np.floor(u).astype(int), np.floor(v).astype(int); a, b = (u - i)[:, None], (v - j)[:, None]; im = img.reshape(h, w, -1).astype('f4')
    g = lambda x, y: im[y % h, x % w]
    return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b
def raster(P2, Z, F, W, H):
    """正交光柵化：回傳每像素的面編號與重心座標（−1 為空）。P2 為像素座標"""
    zb = np.full((H, W), -1e9); fid = np.full((H, W), -1, 'i8'); A, B, C = P2[F[:, 0]], P2[F[:, 1]], P2[F[:, 2]]; d = (B[:, 0] - A[:, 0]) * (C[:, 1] - A[:, 1]) - (B[:, 1] - A[:, 1]) * (C[:, 0] - A[:, 0])
    ok = np.abs(d) > 1e-12; lo = np.floor(np.minimum(np.minimum(A, B), C)).astype(int); hi = np.ceil(np.maximum(np.maximum(A, B), C)).astype(int); sz = np.maximum(hi - lo + 1, 1); big = sz.max(1); order = np.arange(len(F))[ok]
    for s in np.unique(np.minimum(big[order], 64)):
        q = order[np.minimum(big[order], 64) == s]; n = int(big[q].max()) if s == 64 else int(s)
        gx, gy = np.meshgrid(np.arange(n), np.arange(n)); gx, gy = gx.ravel(), gy.ravel()
        for k in range(0, len(q), max(1, 4000000 // (n * n))):
            t = q[k:k + max(1, 4000000 // (n * n))]; X = lo[t, 0][:, None] + gx; Y = lo[t, 1][:, None] + gy; px, py = X + .5, Y + .5; a, b, c = A[t], B[t], C[t]; dd = d[t][:, None]
            w1 = ((px - a[:, 0:1]) * (c[:, 1:2] - a[:, 1:2]) - (py - a[:, 1:2]) * (c[:, 0:1] - a[:, 0:1])) / dd; w2 = ((b[:, 0:1] - a[:, 0:1]) * (py - a[:, 1:2]) - (b[:, 1:2] - a[:, 1:2]) * (px - a[:, 0:1])) / dd; w0 = 1 - w1 - w2
            m = (w0 >= -1e-6) & (w1 >= -1e-6) & (w2 >= -1e-6) & (X >= 0) & (X < W) & (Y >= 0) & (Y < H); r, cc = np.nonzero(m)
            if not len(r): continue
            f = t[r]; x, y = X[r, cc], Y[r, cc]; z = w0[r, cc] * Z[F[f, 0]] + w1[r, cc] * Z[F[f, 1]] + w2[r, cc] * Z[F[f, 2]]; o = np.argsort(z); x, y, z, f = x[o], y[o], z[o], f[o]; up = z > zb[y, x]; x, y, z, f = x[up], y[up], z[up], f[up]; zb[y, x] = z; fid[y, x] = f
    return fid, zb
def ortho(P, F, col, view='f', box=(-.56, 0, .56, 1.76), ppm=500, bg=(74, 79, 85), N=None, light=False):
    """col：每頂點 RGB(0–255) 或函式 (面編號, 重心) → RGB"""
    u0, v0, u1, v1 = box; W, H = int(round((u1 - u0) * ppm)), int(round((v1 - v0) * ppm))
    x, z = {'f': (P[:, 0], P[:, 2]), 'b': (-P[:, 0], -P[:, 2]), 'l': (-P[:, 2], P[:, 0]), 'r': (P[:, 2], -P[:, 0]), 't': (P[:, 0], P[:, 1])}[view]; y = P[:, 1] if view != 't' else -P[:, 2]
    P2 = np.stack([(x - u0) * ppm, (v1 - y) * ppm], 1); fid, zb = raster(P2, z, F, W, H); im = np.zeros((H, W, 3), 'f4') + np.array(bg, 'f4'); yy, xx = np.nonzero(fid >= 0); f = fid[yy, xx]; a, b, c = P2[F[f, 0]], P2[F[f, 1]], P2[F[f, 2]]; px, py = xx + .5, yy + .5
    d = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0]); w1 = ((px - a[:, 0]) * (c[:, 1] - a[:, 1]) - (py - a[:, 1]) * (c[:, 0] - a[:, 0])) / d; w2 = ((b[:, 0] - a[:, 0]) * (py - a[:, 1]) - (b[:, 1] - a[:, 1]) * (px - a[:, 0])) / d; w = np.stack([1 - w1 - w2, w1, w2], 1)
    v = col(f, w) if callable(col) else (col[F[f]] * w[..., None]).sum(1)
    if light and N is not None:
        n = (N[F[f]] * w[..., None]).sum(1); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9; L = {'f': (0, 0, 1), 'b': (0, 0, -1), 'l': (1, 0, 0), 'r': (-1, 0, 0), 't': (0, 1, 0)}[view]; L = np.array(L) + np.array([.25, .55, 0]); L = L / np.linalg.norm(L); v = v * (.35 + .75 * np.clip((n * L).sum(1), 0, 1))[:, None]
    im[yy, xx] = v; return Image.fromarray(np.clip(im, 0, 255).astype('u1'))
def textured(s): return lambda f, w: tex(s['base'], (s['UV'][s['F'][f]] * w[..., None]).sum(1))
