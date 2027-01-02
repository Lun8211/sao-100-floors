"""居民烘焙：身體進一格貼圖，臉部正面另成一格並畫四種表情。out/<名稱>.npz ＋ .cell.npz（未壓縮），另存預覽圖。"""
from bake import *
import head
def shade(hi, S, TB, p, n):
    """低模表面點 → 高模屬性"""
    f, w = S.at(p, n); Tt, Bb = TB; tr = hi.F[f]; src = hi.src[tr[:, 0]]; hn = nrm((hi.N[tr] * w[..., None]).sum(1)); nm = hn.copy(); uv = (hi.UV[tr] * w[..., None]).sum(1); base, mr = np.zeros((len(p), 3), 'f4'), np.zeros((len(p), 2), 'f4')
    for s in np.unique(src):
        m = src == s
        if s < 0: base[m] = (hi.col[tr[m]] * w[m][..., None]).sum(1); mr[m] = (hi.rm[tr[m]] * w[m][..., None]).sum(1); continue
        q = maps(s); base[m] = tex(q['base'], uv[m]); mr[m] = tex(q['mr'], uv[m])[:, 1:3] / 255 if q['mr'] is not None else [.8, 0]
        if q['nrm'] is not None: d = tex(q['nrm'], uv[m]) / 127.5 - 1; nm[m] = nrm(Tt[f[m]] * d[:, :1] - Bb[f[m]] * d[:, 1:2] + hn[m] * np.maximum(d[:, 2:3], .2))
    return dict(hp=(hi.P[tr] * w[..., None]).sum(1), src=src, base=base, mr=mr, nm=nm, cape=hi.cape[tr[:, 0]], acc=src < 0)
def resident(name, hi, hsrc, look, dye, near=11000, size=680, fsize=192, k={0: 1., 1: 1.25, 2: 1.15, 3: .72}, ss2=2, log=print, states=4, retouch=None):
    t0 = time.time(); S = Surf(hi.P, hi.N, hi.F); wi, inv, wf, _ = weld(hi.P, hi.F); P = hi.P[wi]; V, T = decimate(P, wf, near, hi.dec[wi], 3.); N = vnorm(V, T); f, w = S.at(V, N); tri = hi.F[f]; NV = nrm((hi.N[tri] * w[..., None]).sum(1)); NV = np.where((NV * N).sum(1, keepdims=True) > .2, NV, N); WV = (hi.W[tri] * w[..., None]).sum(1); TB = tangents(hi.P, hi.UV, hi.F)
    c = V[T].mean(1); fn = nrm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])); f, w = S.at(c, fn); tag = hi.tag[f]; s = head.SPOT[hsrc]; box = (-.085, s['chin'] - .012, .085, s['chin'] + .158); x0, y0, x1, y1 = box; q = V[T]
    ins = ((q[..., 0] > x0) & (q[..., 0] < x1) & (q[..., 1] > y0) & (q[..., 1] < y1)).all(1) & (WV[T][..., IX['Head']].mean(1) > .5) & (fn[:, 2] > .3) & (c[:, 2] > .02) & (hi.src[hi.F[f, 0]] == SRC.index(hsrc)); ins = front_only(V, T, ins, box); tag = np.where(ins, 4, tag)
    body = np.nonzero(tag != 4)[0]; vm, F, UV, org, _, info = unwrap(V, T, tag, {a: b for a, b in k.items()}, None, pad=3, res=size); t1 = time.time()
    def px_of(vmap, uvs, faces, Z, tags):
        y, x, fi, w = texels(uvs, faces, Z); tri = faces[fi]; p = (V[vmap][tri] * w[..., None]).sum(1); n = nrm((NV[vmap][tri] * w[..., None]).sum(1)); return y, x, fi, dict(shade(hi, S, TB, p, n), p=p, n=n, tag=tags[fi], W=WV[vmap][tri[:, 0]])
    def img(y, x, v, Z, out):
        mk = np.zeros((Z, Z), bool); mk[y, x] = True; im = np.zeros((Z, Z, 3), 'f4'); im[y, x] = v; im = bleed(im, mk); q = Z // out; return im.reshape(out, q, out, q, 3).mean((1, 3))
    Z = size * ss2; y, x, fi, px = px_of(vm, UV, F, Z, tag[org]); px['base0'] = px['base'].copy(); dye(px); head.paint(px, hsrc, look, box, 0)
    if retouch: retouch(px)
    LT, LB = tangents(V[vm], UV, F); n = px['n']; tt = nrm(LT[fi] - n * (LT[fi] * n).sum(1, keepdims=True)); bb = nrm(LB[fi] - n * (LB[fi] * n).sum(1, keepdims=True)); ts = nrm(np.stack([(px['nm'] * tt).sum(1), (px['nm'] * bb).sum(1), np.maximum((px['nm'] * n).sum(1), .15)], 1)); cell = dict(base=img(y, x, px['base'], Z, size), nrm=img(y, x, ts, Z, size), mr=img(y, x, np.c_[px['mr'], 0 * px['mr'][:, :1]], Z, size))
    fT = T[tag == 4]; u, g = np.unique(fT, return_inverse=True); g = g.reshape(-1, 3); uvf = np.stack([(V[u, 0] - x0) / (x1 - x0), (y1 - V[u, 1]) / (y1 - y0)], 1); Zf = fsize * 2
    for st in range(states): yy, xx, _, qx = px_of(u, uvf, g, Zf, np.full(len(g), 4)); qx['base0'] = qx['base'].copy(); dye(qx); head.paint(qx, hsrc, look, box, st); (retouch(qx) if retouch else 0); cell[f'face{st}'] = img(yy, xx, qx['base'], Zf, fsize); cell['fmr'] = img(yy, xx, np.c_[qx['mr'], 0 * qx['mr'][:, :1]], Zf, fsize) if st == 0 else cell['fmr']
    a = len(vm); al = np.concatenate([vm, u]); o = dict(P=V[al], N=NV[al], UV=np.concatenate([UV, uvf]), F=np.concatenate([F, g + a]), W=WV[al], face=np.r_[np.zeros(a), np.ones(len(u))], tag=np.concatenate([tag[org], np.full(len(g), 4)])); np.savez(D + f'out/{name}.npz', **o); np.savez(D + f'out/{name}.cell.npz', **{a: b.astype('f4') for a, b in cell.items()}); preview(name, o, cell, size, fsize)
    log(name, 'tri', len(o['F']), 'verts', len(al), 'tags', np.bincount(o['tag'], minlength=5).tolist(), 'atlas', info[0], 'charts', info[1], 'use', round(info[2], 2), 'sec', round(t1 - t0, 1), round(time.time() - t1, 1))
def preview(name, o, cell, size, fsize, st=0):
    """單張圖給檢視頁用：左邊身體格、右邊臉"""
    W = size + fsize + 8; H = size; g = lambda a, b, d: (lambda im: (im.__setitem__((slice(0, size), slice(0, size)), a), im.__setitem__((slice(0, fsize), slice(size + 8, size + 8 + fsize)), b), im)[2])(np.full((H, W, 3), d, 'f4')); b = g(cell['base'], cell[f'face{st}'], 128); n = g(cell['nrm'] * 127.5 + 127.5, np.array([127.5, 127.5, 255]), 128); m = lambda c: np.dstack([np.full(c.shape[:2], 255), c[..., 0] * 255, c[..., 1] * 255]); r = g(m(cell['mr']), m(cell['fmr']), 128)
    for k, im in (('base', b), ('nrm', n), ('mr', r)): Image.fromarray(np.clip(im + .5, 0, 255).astype('u1')).save(D + f'out/{name}.{k}.webp', quality=92, method=2)
    fc = o['face'] > .5; uv = o['UV'].copy(); uv[~fc, 0] *= size / W; uv[fc, 0] = (uv[fc, 0] * fsize + size + 8) / W; uv[fc, 1] *= fsize / H; import topose; topose.dump(name, o['P'], o['N'], uv, o['F'], o['W'])
