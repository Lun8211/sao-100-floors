"""把一層樓的居民合成一份：圖集（身體 3×3 格、表情 6×6 格）＋每人原始陣列，交給 gt/cast.mjs 輸出 GLB。python castpack.py 016 talia baru …"""
from bakeres import *; import kit, json
fl, ids = sys.argv[1], sys.argv[2:]
R = __import__('people33' if fl == '033' else 'people').R; O = D + f'pack{fl}/'; os.makedirs(O, exist_ok=True); A, C, S = 2048, 680, 192; base = np.full((A, A, 3), 128, 'f4'); H = A // 2; nr = np.zeros((A, A, 3), 'f4'); nr[..., 2] = .7; face = np.zeros((S * 6, S * 6, 3), 'f4'); meta = []
fold = lambda r, m: np.where(m > .5, r * .5, 1 - r * .5) # 粗糙度與金屬摺成一個通道：交界處兩邊都是最粗糙，內插不會冒出亮線
for i, n in enumerate(ids):
    o = np.load(D + f'out/{n}.npz'); c = np.load(D + f'out/{n}.cell.npz'); x, y = i % 3, i // 3; X, Y = int(round(x * A / 3)) + 1, int(round(y * A / 3)) + 1; pad = lambda a: np.pad(a, ((1, 1), (1, 1), (0, 0)), 'edge'); base[Y - 1:Y + C + 1, X - 1:X + C + 1] = pad(c['base']); v = fold(np.clip(c['mr'][..., 0], .06, 1), c['mr'][..., 1]); N3 = c['nrm']; N3 = N3 / (np.linalg.norm(N3, axis=2, keepdims=True) + 1e-9); nr[Y - 1:Y + C + 1, X - 1:X + C + 1] = pad(np.dstack([N3[..., 0] * .5 + .5, N3[..., 1] * .5 + .5, v]))
    for s in range(4): k = i * 4 + s; fx, fy = k % 6 * S, k // 6 * S; face[fy:fy + S, fx:fx + S] = c[f'face{s}']
    f = o['face'] > .5; uv = o['UV'].copy(); uv[~f] = (uv[~f] * C + [X, Y]) / A; W = o['W']; k = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, k, 1); w /= w.sum(1, keepdims=True); q = np.round(w * 255).astype(int); q[:, 0] += 255 - q.sum(1); d = O + n; o['P'].astype('f4').tofile(d + '.pos'); o['N'].astype('f4').tofile(d + '.nor'); uv.astype('f4').tofile(d + '.uv'); k.astype('u1').tofile(d + '.jnt'); q.astype('u1').tofile(d + '.wgt'); f.astype('u1').tofile(d + '.face'); o['F'].astype('u4').tofile(d + '.idx')
    wd = R[n].get('w', 1.); rest = kit.build_rest(wd); meta.append(dict(id=n, w=wd, rest=[np.round(rest[b][0], 4).tolist() for b in NAMES], tip=[np.round(rest[b][1], 4).tolist() for b in NAMES]))
# 正規化後縮成一半大小，法線細節夠用
nr2 = nr.reshape(H, 2, H, 2, 3).mean((1, 3)); sv = lambda im, f, q: (Image.fromarray(np.clip(im + .5, 0, 255).astype('u1')).save(O + f, quality=q, method=6, use_sharp_yuv=True), print(f, os.path.getsize(O + f) // 1024, 'KB')); sv(base, 'base.webp', 84); sv(nr2 * 255, 'pack.webp', 90); sv(face, 'face.webp', 90); json.dump(dict(bones=NAMES, people=meta), open(O + 'meta.json', 'w'))
