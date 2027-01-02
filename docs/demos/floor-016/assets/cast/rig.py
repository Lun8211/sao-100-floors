"""把底模對齊到同一副標準骨架 N，並用體素測地距離算蒙皮權重。用法：python3 rig.py 名稱…  → rig/<名稱>.npz"""
import sys, os, json, time, numpy as np
from scipy import ndimage as nd
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra

from lib import load, D, DEMOS
os.makedirs(D + 'rig', exist_ok=True)
# 正面 (x, y) 由正交圖量得；z 為側面估計，再用肢體截面的中心修正。每列：肩 肘 腕 指根 指尖 拇指尖 髖 膝 踝；另有 [頸 y, 顱底 y, 頸 z]
J = dict(
 knight=dict(sh=(.175, 1.335, .06), el=(.315, 1.122, .07), wr=(.425, .955, .125), kn=(.468, .88, .13), tp=(.512, .80, .12), th=(.452, .85, .15), hp=(.098, .895, .09), kn2=(.147, .46, .09), an=(.162, .10, .045), to=(.18, .03, .18), nk=(1.385, 1.445, .06), tz=.09),
 kob=dict(sh=(.178, 1.33, .035), el=(.313, 1.13, .035), wr=(.402, .945, .07), kn=(.434, .875, .085), tp=(.458, .78, .08), th=(.395, .84, .11), hp=(.098, .895, .06), kn2=(.132, .49, .045), an=(.168, .10, .01), to=(.20, .03, .16), nk=(1.37, 1.43, .04), tz=.06),
 ranger=dict(sh=(.16, 1.34, .0), el=(.322, 1.15, -.01), wr=(.445, .975, .05), kn=(.478, .91, .075), tp=(.502, .82, .075), th=(.436, .875, .11), hp=(.095, .895, .01), kn2=(.15, .50, .0), an=(.178, .09, -.035), to=(.20, .03, .10), nk=(1.385, 1.445, .0), tz=.02),
 guard=dict(sh=(.168, 1.33, .02), el=(.318, 1.085, .04), wr=(.378, .885, .085), kn=(.402, .81, .10), tp=(.40, .725, .10), th=(.36, .79, .13), hp=(.095, .885, .05), kn2=(.146, .48, .02), an=(.165, .095, -.03), to=(.185, .03, .12), nk=(1.37, 1.43, .01), tz=.04),
 merchant=dict(sh=(.163, 1.33, .05), el=(.312, 1.12, .045), wr=(.385, .92, .08), kn=(.406, .84, .10), tp=(.415, .745, .10), th=(.364, .77, .14), hp=(.095, .885, .06), kn2=(.13, .47, .05), an=(.142, .095, .0), to=(.16, .03, .14), nk=(1.385, 1.445, .06), tz=.07),
 smithf=dict(sh=(.15, 1.32, -.01), el=(.302, 1.095, -.02), wr=(.405, .905, .03), kn=(.434, .85, .05), tp=(.452, .79, .055), th=(.403, .84, .08), hp=(.09, .90, -.01), kn2=(.10, .49, -.02), an=(.10, .10, -.055), to=(.11, .03, .09), nk=(1.41, 1.475, -.01), tz=.0),
 bob=dict(sh=(.148, 1.295, .0), el=(.268, 1.095, -.03), wr=(.365, .91, .005), kn=(.405, .845, .03), tp=(.44, .755, .035), th=(.383, .80, .06), hp=(.095, .87, .0), kn2=(.15, .44, .0), an=(.16, .10, -.04), to=(.18, .03, .11), nk=(1.36, 1.425, .0), tz=.0),
 argo=dict(sh=(.152, 1.315, -.02), el=(.312, 1.095, -.02), wr=(.415, .94, .02), kn=(.456, .88, .045), tp=(.496, .812, .05), th=(.432, .865, .075), hp=(.095, .885, -.01), kn2=(.12, .48, -.02), an=(.153, .10, -.07), to=(.18, .03, .06), nk=(1.355, 1.42, -.01), tz=.0),
 smithm=dict(sh=(.195, 1.335, -.05), el=(.305, 1.085, -.06), wr=(.352, .88, -.035), kn=(.362, .80, .025), tp=(.348, .695, .04), th=(.297, .75, .08), hp=(.11, .875, -.02), kn2=(.145, .45, -.055), an=(.175, .11, -.09), to=(.21, .03, .08), nk=(1.41, 1.475, -.05), tz=-.01),
 elf=dict(sh=(.155, 1.34, .01), el=(.272, 1.11, .03), wr=(.35, .905, .05), kn=(.376, .86, .06), tp=(.383, .80, .065), th=(.343, .86, .10), hp=(.09, .885, .04), kn2=(.137, .45, .035), an=(.16, .11, .01), to=(.18, .03, .13), nk=(1.41, 1.465, .02), tz=.04),
 fencer=dict(sh=(.152, 1.335, .04), el=(.342, 1.12, .035), wr=(.438, .985, .06), kn=(.485, .935, .06), tp=(.522, .875, .065), th=(.456, .93, .10), hp=(.088, .895, .05), kn2=(.11, .49, .02), an=(.12, .10, .0), to=(.13, .03, .13), nk=(1.39, 1.455, .04), tz=.05),
 v4=dict(sh=(.185, 1.32, .0), el=(.335, 1.10, -.015), wr=(.40, .90, .01), kn=(.43, .84, .03), tp=(.438, .755, .04), th=(.375, .80, .06), hp=(.095, .885, .04), kn2=(.15, .47, .02), an=(.165, .10, -.03), to=(.19, .03, .10), nk=(1.38, 1.445, -.01), tz=.01),
)
# 標準骨架 N：比例沿用鎮民姿勢求解器（髖 .898、膝 .478、踝 .09；上臂 .262、前臂 .235），A 字姿勢
N = dict(sh=(.168, 1.333, 0.), el=(.3165, 1.1172, 0.), wr=(.4075, .905, .046), kn=(.436, .838, .062), tp=(.452, .752, .064), th=(.401, .815, .10), hp=(.09, .895, 0.), kn2=(.135, .478, .008), an=(.155, .095, -.03), to=(.175, .03, .10), nk=(1.375, 1.445, -.004), tz=.0)
CLOTH = {'Front': (.1, .855, .085), 'Side': (.15, .855, -.004), 'Back': (.07, .855, -.09)}
LEN = .235
def joints(q):
    """展開成完整骨架：名稱 → (頭, 尾)"""
    a = {k: np.array(v, float) for k, v in q.items() if k not in ('nk', 'tz')}; ny, hy, nz = q['nk']; tz = q['tz']; hp = a['hp']; pel = np.array([0, hp[1] + .03, tz]); out = {}
    sp = np.array([0, pel[1] + .075, tz]); ch = np.array([0, pel[1] + .215, tz * .6 + nz * .4]); nk = np.array([0, ny, nz]); hd = np.array([0, hy, nz + .012])
    out['Pelvis'] = (pel, sp); out['Spine'] = (sp, ch); out['Chest'] = (ch, nk); out['Neck'] = (nk, hd); out['Head'] = (hd, hd + [0, .2, .02])
    for s, k in (('L', 1), ('R', -1)):
        m = np.array([k, 1, 1]); f = lambda n: a[n] * m; cl = np.array([k * .03, a['sh'][1] - .005, nz * .5 + a['sh'][2] * .5])
        out['Clavicle' + s] = (cl, f('sh')); out['Arm' + s] = (f('sh'), f('el')); out['Forearm' + s] = (f('el'), f('wr')); out['Twist' + s] = (f('el') * .45 + f('wr') * .55, f('wr')); out['Hand' + s] = (f('wr'), f('kn')); mid = f('kn') * .52 + f('tp') * .48
        out['Fingers' + s] = (f('kn'), mid); out['Tips' + s] = (mid, f('tp')); out['Thumb' + s] = (f('wr') * .45 + f('kn') * .25 + f('th') * .3, f('th')); out['Thigh' + s] = (f('hp'), f('kn2')); out['Calf' + s] = (f('kn2'), f('an')); out['Foot' + s] = (f('an'), f('to')); out['Toe' + s] = (f('to'), f('to') + [0, 0, .07])
        for c, (x, y, z) in CLOTH.items():
            b = np.array([k * x, pel[1] + (y - .925), tz + z])
            for i in range(3): out[f'{c}{i + 1}{s}'] = (b - [0, LEN * i, 0], b - [0, LEN * (i + 1), 0])
    return out
BODY = ['Pelvis', 'Spine', 'Chest', 'Neck', 'Head'] + [b + s for s in 'LR' for b in ('Clavicle', 'Arm', 'Forearm', 'Twist', 'Hand', 'Fingers', 'Tips', 'Thumb', 'Thigh', 'Calf', 'Foot', 'Toe')]
CL = [f'{c}{i}{s}' for s in 'LR' for c in ('Front', 'Side', 'Back') for i in (1, 2, 3)]
NAMES = BODY + CL
def refine(P, q):
    """肢體截面中心：在關節附近取垂直於肢段的薄片，把估計的 z（與少量 x、y）拉到截面中央"""
    q = dict(q)
    for a, b, rad in (('sh', 'el', .075), ('el', 'wr', .07), ('wr', 'kn', .06), ('hp', 'kn2', .1), ('kn2', 'an', .09), ('an', 'to', .08)):
        A, B = np.array(q[a]), np.array(q[b]); d = B - A; d /= np.linalg.norm(d)
        if a == 'an': d = np.array([0, 1., 0])
        zs = []
        for k in (1, -1):
            r = P * [k, 1, 1] - A; t = r @ d; m = (np.abs(t) < .012) & (np.linalg.norm(r - np.outer(t, d), axis=1) < rad); m &= np.abs(r[:, 0]) < rad * .8
            if m.sum() > 30: zs.append((np.percentile(r[m, 2], 3) + np.percentile(r[m, 2], 97)) / 2)
        if zs and a not in ('sh', 'hp'): dz = float(np.mean(zs)); q[a] = (A[0], A[1], A[2] + np.clip(dz, -.03, .03) * .7)
    return q
def weld(P): _, i, inv = np.unique(np.round(P / 2e-5).astype('i8'), axis=0, return_index=True, return_inverse=True); return i, inv.ravel()
def seeds(S, bw=1.):
    out = []
    for b in BODY:
        a, c = S[b]; q = [(a, c)]; k = 1 if b.endswith('L') else -1
        if b.startswith('Arm'): q = [(a * .76 + c * .24, c)]
        if b.startswith('Clavicle'): q = [(a * .8 + c * .2 + [0, .012, 0], a * .1 + c * .9 + [0, .022, 0])]
        if b == 'Chest': q += [(np.array([x, a[1] + .02, a[2]]), np.array([x * 1.12, c[1] - .09, c[2] * .5 + a[2] * .5])) for x in (-.095 * bw, -.05 * bw, .05 * bw, .095 * bw)]
        if b == 'Spine': q += [(np.array([x, a[1] + .02, a[2]]), np.array([x, c[1] - .02, c[2]])) for x in (-.08 * bw, .08 * bw)]
        if b == 'Pelvis': q += [(a + [x, -.012, 0], c + [x, 0, 0]) for x in (-.085 * bw, .085 * bw)]
        if b.startswith('Thigh'): q = [(a * .86 + c * .14, c)]
        out.append(q)
    return out
def geodesic(P, F, seg, h=.0085):
    """體素化（表面＋內部）後，從每根骨頭沿實心體素走的最短距離"""
    lo = P.min(0) - 3 * h; n = np.ceil((P.max(0) + 3 * h - lo) / h).astype(int); S = np.zeros(n, bool); A, B, C = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]
    L = np.maximum(np.maximum(np.linalg.norm(B - A, axis=1), np.linalg.norm(C - B, axis=1)), np.linalg.norm(A - C, axis=1)); k = np.clip(np.ceil(L / (h * .6)).astype(int), 1, 40)
    for s in np.unique(k):
        q = k == s; g = [(i / s, j / s) for i in range(s + 1) for j in range(s + 1 - i)]
        for u, v in g: p = A[q] * (1 - u - v) + B[q] * u + C[q] * v; i = ((p - lo) / h).astype(int); S[i[:, 0], i[:, 1], i[:, 2]] = True
    solid = nd.binary_fill_holes(nd.binary_closing(S, iterations=1) | S)
    for ax in range(3): # 逐片補洞：袖口與下襬開口會讓三維填充漏掉
        for i in range(n[ax]): sl = [slice(None)] * 3; sl[ax] = i; solid[tuple(sl)] |= nd.binary_fill_holes(S[tuple(sl)]) if ax == 1 else False
    idx = -np.ones(n, 'i8'); co = np.argwhere(solid); idx[solid] = np.arange(len(co)); R, Cc, W = [], [], []
    for dx in (0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                if (dx, dy, dz) <= (0, 0, 0): continue
                q = co + [dx, dy, dz]; j = idx[q[:, 0], q[:, 1], q[:, 2]]; m = j >= 0; R.append(np.nonzero(m)[0]); Cc.append(j[m]); W.append(np.full(m.sum(), h * np.sqrt(dx * dx + dy * dy + dz * dz), 'f4'))
    g = coo_matrix((np.concatenate(W), (np.concatenate(R), np.concatenate(Cc))), shape=(len(co),) * 2).tocsr(); vi = ((P - lo) / h).astype(int); vv = idx[vi[:, 0], vi[:, 1], vi[:, 2]]; D_ = np.zeros((len(P), len(seg)), 'f4'); ctr = lo + (co + .5) * h
    for b, parts in enumerate(seg):
        pts = np.concatenate([p0 + np.outer(np.linspace(0, 1, max(3, int(np.linalg.norm(p1 - p0) / (h * .7)))), p1 - p0) for p0, p1 in parts]); i = ((pts - lo) / h).astype(int); j = idx[i[:, 0].clip(0, n[0] - 1), i[:, 1].clip(0, n[1] - 1), i[:, 2].clip(0, n[2] - 1)]; j = np.unique(j[j >= 0])
        if not len(j): # 骨頭在體外：取最近的實心體素
            d2 = ((ctr[:, None] - pts[::4][None]) ** 2).sum(-1).min(1) if len(co) < 2e5 else ((ctr - pts.mean(0)) ** 2).sum(1); j = np.array([d2.argmin()])
        d = dijkstra(g, directed=False, indices=j, min_only=True, limit=.75); dv = d[vv]; eu = np.min([np.linalg.norm((P - p0) - np.outer(np.clip(((P - p0) @ (p1 - p0)) / ((p1 - p0) @ (p1 - p0)), 0, 1), p1 - p0), axis=1) for p0, p1 in parts], 0); D_[:, b] = np.where(np.isfinite(dv), np.maximum(dv, eu), 9)
    return D_
def main(n):
    t0 = time.time(); s = load(n); P, F = s['P'], s['F']
    if n == 'v4': P = dequant(P)
    src = refine(P, J[n]); S0, T0 = joints(src), joints(N); keep, inv = weld(P); U = P[keep]; FF = inv[F]; FF = FF[(FF[:, 0] != FF[:, 1]) & (FF[:, 1] != FF[:, 2]) & (FF[:, 0] != FF[:, 2])]
    G = geodesic(U, FF, seeds(S0, dict(smithm=1.6, merchant=1.15, bob=1.15).get(n, 1.))); np.savez(D + f'rig/{n}.npz', P=P.astype('f4'), inv=inv, keep=keep, FF=FF, G=G, src=json.dumps({k: list(map(float, v)) if k != 'tz' else v for k, v in src.items()})); print(n, 'verts', len(U), 'sec', round(time.time() - t0, 1), {k: tuple(np.round(v, 3)) for k, v in src.items() if k in ('el', 'wr', 'kn2', 'an')}, flush=True)
def dequant(P):
    import struct; b = open(DEMOS + '/floor-001/models/player-run.glb', 'rb').read(); m = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + m]); par = {c: i for i, x in enumerate(j['nodes']) for c in x.get('children', [])}
    def M(x):
        t = np.array(x.get('translation', [0, 0, 0]), float); X, Y, Z, W = x.get('rotation', [0, 0, 0, 1]); sc = np.array(x.get('scale', [1, 1, 1]), float); R = np.array([[1 - 2 * (Y * Y + Z * Z), 2 * (X * Y - Z * W), 2 * (X * Z + Y * W)], [2 * (X * Y + Z * W), 1 - 2 * (X * X + Z * Z), 2 * (Y * Z - X * W)], [2 * (X * Z - Y * W), 2 * (Y * Z + X * W), 1 - 2 * (X * X + Y * Y)]]); q = np.eye(4); q[:3, :3] = R * sc; q[:3, 3] = t; return q
    def w(i): return (w(par[i]) if i in par else np.eye(4)) @ M(j['nodes'][i])
    ib = np.fromfile(D + 'src/v4.ibm.f32', 'f4').reshape(-1, 4, 4).transpose(0, 2, 1); q = w(j['skins'][0]['joints'][0]) @ ib[0]; return (np.c_[P, np.ones(len(P))] @ q.T)[:, :3]
if __name__ == '__main__':
    for n in sys.argv[1:]: main(n)
