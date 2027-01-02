"""減面 → 展 UV → 轉印。輸出 out/<名稱>.npz（低模）與 out/<名稱>.{base,nrm,mr}.webp"""
from core import *
import xatlas
from scipy import ndimage
def unwrap(V, T, tag, k, face=None, pad=4, res=1000):
    """k：每分區的貼圖放大倍率；tag 4 用正面投影，先用一個方格佔位。回傳 vmap, F, UV, 面的原編號"""
    at = xatlas.Atlas(); g = []
    for t in sorted(k):
        i = np.nonzero(tag == t)[0]
        if len(i): u, f = np.unique(T[i], return_inverse=True); at.add_mesh((V[u] * k[t]).astype('f4'), f.reshape(-1, 3).astype('u4')); g.append((t, i, u))
    if face: x0, y0, x1, y1, s = face; at.add_mesh(np.array([[x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]], 'f4') * s, np.array([[0, 1, 2], [0, 2, 3]], 'u4'))
    co = xatlas.ChartOptions(); co.max_iterations = 2; co.normal_deviation_weight = 1.6; co.max_cost = 3.; po = xatlas.PackOptions(); po.resolution = res; po.padding = pad; at.generate(chart_options=co, pack_options=po); S = max(at.width, at.height); wh = np.array([at.width, at.height]) / S
    vm, F, UV, org, n = [], [], [], [], 0
    for m, (t, i, u) in enumerate(g):
        a, f, uv = at.get_mesh(m); f = f.reshape(-1, 3).astype('i8'); vm.append(u[a]); UV.append(uv * wh); F.append(f + n); n += len(a); org.append(i) if len(f) == len(i) else sys.exit('xatlas 面數不符')
    A = None
    if face:
        a, f, uv = at.get_mesh(len(g)); q = np.array([[x0, y0, 1], [x1, y0, 1], [x1, y1, 1], [x0, y1, 1.]])[a]; A = np.linalg.lstsq(q, uv * wh, rcond=None)[0]; i = np.nonzero(tag == 4)[0]; u, f = np.unique(T[i], return_inverse=True); vm.append(u); UV.append(np.c_[V[u][:, :2], np.ones(len(u))] @ A); F.append(f.reshape(-1, 3) + n); org.append(i)
    return np.concatenate(vm), np.concatenate(F), np.concatenate(UV), np.concatenate(org), A, (S, at.chart_count, at.utilization)
def texels(UV, F, size):
    fid, _ = raster(UV * size, np.zeros(len(UV)), F, size, size); y, x = np.nonzero(fid >= 0); f = fid[y, x]; p = np.stack([x + .5, y + .5], 1) / size; a, b, c = (UV[F[f, i]] for i in range(3)); d = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0]); d = np.where(np.abs(d) < 1e-14, 1e-14, d)
    w1 = ((p[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (p[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])) / d; w2 = ((b[:, 0] - a[:, 0]) * (p[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (p[:, 0] - a[:, 0])) / d; return y, x, f, np.stack([1 - w1 - w2, w1, w2], 1)
def bleed(im, m):
    """空白處補最近的顏色，縮小層級才不會滲出底色"""
    i = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True); return im[tuple(i)]
def bake(name, hi, near=14000, size=1024, k={0: 1., 1: 1.5, 2: 1.25, 3: .62}, face=None, recolor=None, paint=None, blur=0, ss2=2, save=True, log=print):
    t0 = time.time(); S = Surf(hi.P, hi.N, hi.F); wi, inv, wf, _ = weld(hi.P, hi.F); P = hi.P[wi]; W = hi.W[wi]
    red = hi.dec[wi]
    V, T = decimate(P, wf, near, red, 3.); N = vnorm(V, T); f, w = S.at(V, N); tri = hi.F[f]; NV = nrm((hi.N[tri] * w[..., None]).sum(1)); NV = np.where((NV * N).sum(1, keepdims=True) > .2, NV, N); WV = (hi.W[tri] * w[..., None]).sum(1)
    c = V[T].mean(1); fn = nrm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])); f, w = S.at(c, fn); tag = hi.tag[f]
    if face: # 臉的正面改用投影：同一塊方格，之後才能換表情
        x0, y0, x1, y1 = face[:4]; q = V[T]; ins = ((q[..., 0] > x0) & (q[..., 0] < x1) & (q[..., 1] > y0) & (q[..., 1] < y1)).all(1) & (WV[T][..., IX['Head']].mean(1) > .5) & (fn[:, 2] > .3) & (c[:, 2] > face[5]) & (hi.src[hi.F[f, 0]] >= 0); ins = front_only(V, T, ins, face[:4]); tag = np.where(ins, 4, tag)
    vm, F, UV, org, A, info = unwrap(V, T, tag, k, face[:5] if face else None); t1 = time.time(); Z = size * ss2; y, x, fi, w = texels(UV, F, Z); tri = F[fi]; Vp, Vn = V[vm], NV[vm]; p = (Vp[tri] * w[..., None]).sum(1); n = nrm((Vn[tri] * w[..., None]).sum(1)); tg = tag[org][fi]
    f, w = S.at(p, n); base, nm, mr = np.zeros((len(p), 3), 'f4'), np.zeros((len(p), 3)), np.zeros((len(p), 2), 'f4'); tr = hi.F[f]; src = hi.src[tr[:, 0]]; hn = nrm((hi.N[tr] * w[..., None]).sum(1)); nm[:] = hn; uv = (hi.UV[tr] * w[..., None]).sum(1); Tt, Bb = tangents(hi.P, hi.UV, hi.F)
    for s in np.unique(src):
        m = src == s
        if s < 0: base[m] = (hi.col[tr[m]] * w[m][..., None]).sum(1); mr[m] = (hi.rm[tr[m]] * w[m][..., None]).sum(1); continue
        q = maps(s); base[m] = tex(q['base'], uv[m]); mr[m] = tex(q['mr'], uv[m])[:, 1:3] / 255 if q['mr'] is not None else [.8, 0]
        if q['nrm'] is not None: d = tex(q['nrm'], uv[m]) / 127.5 - 1; nm[m] = nrm(Tt[f[m]] * d[:, :1] - Bb[f[m]] * d[:, 1:2] + hn[m] * np.maximum(d[:, 2:3], .2))
    hp = (hi.P[tr] * w[..., None]).sum(1); px = dict(p=p, hp=hp, n=n, src=src, tag=tg, W=(WV[vm][tri[:, 0]]), base=base, mr=mr, nm=nm, cape=hi.cape[tr[:, 0]], acc=src < 0)
    if recolor: recolor(px)
    if paint: paint(px)
    LT, LB = tangents(Vp, UV, F); tt = LT[fi]; bb = LB[fi]; tt = nrm(tt - n * (tt * n).sum(1, keepdims=True)); bb = nrm(bb - n * (bb * n).sum(1, keepdims=True)); ts = np.stack([(px['nm'] * tt).sum(1), (px['nm'] * bb).sum(1), np.maximum((px['nm'] * n).sum(1), .15)], 1); ts[px['tag'] == 4] = [0, 0, 1]; ts = nrm(ts); img = {}
    mk = np.zeros((Z, Z), bool); mk[y, x] = True
    for key, v, bg in (('base', px['base'], 128), ('nrm', ts * 127.5 + 127.5, 128), ('mr', np.c_[np.full(len(ts), 255), px['mr'] * 255], 128)):
        im = np.full((Z, Z, 3), bg, 'f4'); im[y, x] = v; im = bleed(im, mk); im = im.reshape(size, ss2, size, ss2, 3).mean((1, 3)); img[key] = np.clip(im + .5, 0, 255).astype('u1')
    low = dict(P=Vp, N=Vn, UV=UV, F=F, W=WV[vm], tag=tag[org], A=A if A is not None else 0)
    if save:
        np.savez(D + f'out/{name}.npz', **low)
        for key, im in img.items(): Image.fromarray(im).save(D + f'out/{name}.{key}.webp', quality=88, method=4)
        import topose; topose.dump(name, Vp, Vn, UV, F, WV[vm])
    log(name, 'tri', len(F), 'verts', len(vm), 'tags', np.bincount(tag, minlength=5).tolist(), 'atlas', info[0], 'charts', info[1], 'use', round(info[2], 2), 'sec', round(t1 - t0, 1), round(time.time() - t1, 1)); return low, img
def front_only(V, T, m, box, res=320):
    """只留從正面看得到的面"""
    i = np.nonzero(m)[0]
    if not len(i): return m
    x0, y0, x1, y1 = box; k = res / (x1 - x0); fid, _ = raster((V[:, :2] - [x0, y0]) * k, V[:, 2], T[i], res, int(res * (y1 - y0) / (x1 - x0))); cnt = np.bincount(fid[fid >= 0], minlength=len(i)); a, b, c = (V[T[i, j], :2] * k for j in range(3)); area = np.abs((b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])) / 2; o = np.zeros(len(T), bool); o[i[cnt > area * .55]] = True; return o
