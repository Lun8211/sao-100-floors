"""每個底模：測地權重＋布料規則＋拉到標準骨架 N。輸出 canon/<名稱>.npz（P N UV F W[48] tag…）。"""
import sys, json
from lib import *; from rig import *
os.makedirs(D + 'canon', exist_ok=True)
ss = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def seg_d(P, a, b): e = P - a; d = b - a; t = np.clip(e @ d / (d @ d), 0, 1); return np.linalg.norm(e - np.outer(t, d), axis=1), t
def hsv(c):
    c = c / 255.; mx, mn = c.max(1), c.min(1); d = mx - mn + 1e-9; r, g, b = c.T; h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60; return h, d / (mx + 1e-9), mx
# 斗篷遮罩：輸入 x y z 色相 飽和 明度 到臂軸距離 到腿軸距離
CAPE = dict(
 knight=lambda x, y, z, h, s, v, da, dl: (z < np.interp(y, [.3, .9, 1.2, 1.32], [.012, .0, -.018, -.04])) & (y < 1.40) & (y > .3) & ((h > 200) & (h < 265) | (v < .2)) & (da > .05),
 kob=lambda x, y, z, h, s, v, da, dl: (z < np.interp(y, [.18, .5, .9, 1.25, 1.33], [.055, .02, -.012, -.045, -.06])) & (y < 1.37) & ((s < .32) & (v > .35) | (y < .55)) & (dl > .075),
 guard=lambda x, y, z, h, s, v, da, dl: (x > .07) & (y < 1.40) & (y > .6) & (((h > 325) | (h < 12)) & (s > .45) & (x > .165) | (da > .062) & (x > .175) | (z < -.075)) & (da > .05),
 merchant=lambda x, y, z, h, s, v, da, dl: (h > 160) & (h < 205) & (s > .3) & (y < 1.42) & ((y > .98) & (np.abs(x) > .06) | (z < -.045) | (np.abs(x) > .21)) | (z < np.interp(y, [.25, .7, 1.2], [.035, .0, -.05])) & (y < 1.38) & (y > .2) & (dl > .085),
 argo=lambda x, y, z, h, s, v, da, dl: (h > 18) & (h < 48) & (s > .25) & (s < .62) & (v > .2) & (y < 1.37) & (y > .37) & ((z < -.075) | (np.abs(x) > .2) & ((da > .04) | (y > 1.13)) | (y > 1.15) & (np.abs(x) > .09)) | (z < -.085) & (y < 1.3) & (y > .37) & (dl > .09),
 smithf=lambda x, y, z, h, s, v, da, dl: (y > 1.05) & (y < 1.44) & (h > 25) & (h < 52) & (s > .12) & (v < .75) & ((z < -.075) | (y > 1.22)),
 ranger=lambda x, y, z, h, s, v, da, dl: (y > 1.07) & (y < 1.42) & (h > 48) & (h < 85) & ((z < -.05) | (x < -.1) | (y > 1.33)),
)
# 腿的半徑（依高度）：離腿與胯更遠的就是下襬；lo 為下襬最低處
LEG = dict(knight=[(.3, .1), (.9, .112)], kob=[(.3, .1), (.62, .108), (.7, .095), (.9, .1)], ranger=None, guard=[(.70, 9), (.77, .11), (.95, .11)], merchant=[(.3, .092), (.9, .1)], smithf=[(.232, .066), (.27, .05), (.3, .0), (.95, .0)], bob=[(.3, .1), (.9, .11)], argo=None, smithm=[(.3, .112), (.9, .13)], elf=[(.3, .1), (.42, .1), (.5, .088), (.9, .098)], fencer=[(.38, .098), (.9, .1)], v4=[(.28, .1), (.9, .108)])
def skin(n, r, C):
    src = json.loads(str(r['src'])); S = joints(src); P = r['P'][r['keep']].astype(float); G = r['G']; x, y, z = P.T; h, s, v = hsv(C); adj.P = P; pel = S['Pelvis'][0]; tz = pel[2]
    sig = .012; W = np.exp(-(G - G.min(1, keepdims=True)) / sig); W[W < .02] = 0
    da = np.min([seg_d(P, S[b + k][0], S[b + k][1])[0] for k in 'LR' for b in ('Arm', 'Forearm', 'Hand', 'Fingers', 'Tips', 'Thumb')], 0); dh = np.min([seg_d(P, S[b + k][0], S[b + k][1])[0] for k in 'LR' for b in ('Forearm', 'Hand', 'Fingers', 'Tips', 'Thumb')], 0)
    dl = np.min([seg_d(P, S[b + k][0], S[b + k][1])[0] for k in 'LR' for b in ('Thigh', 'Calf', 'Foot')], 0); cape = major(CAPE[n](x, y, z, h, s, v, da, dl), r['FF']) if n in CAPE else np.zeros(len(P), bool)
    iarm = [i for i, b in enumerate(BODY) if b[:-1] in ('Arm', 'Forearm', 'Twist', 'Hand', 'Fingers', 'Tips', 'Thumb')]; hand = np.isin(np.argmin(G, 1), iarm) & (np.abs(x) > .2) & (da < dict(knight=.085, kob=.085, elf=.085, smithm=.062, merchant=.062).get(n, .072))
    hip = seg_d(P, S['ThighL'][0], S['ThighR'][0])[0]; inn = np.minimum(dl, hip); hang = np.zeros(len(P), bool)
    if LEG[n]: q = np.array(LEG[n]); hang = major((y < pel[1] + .03) & (y > q[0, 0]) & (inn > np.interp(y, q[:, 0], q[:, 1])) & ~hand, r['FF']) & ~hand
    cloth = cape & ~(hand & (dh < .052)) | hang
    # 布料：上段跟胸腰，下段依角度分給前、側、後三條骨鏈
    full = np.zeros((len(P), len(NAMES))); full[:, :len(BODY)] = W; ix = {b: i for i, b in enumerate(NAMES)}; c = np.zeros_like(full); up = 1 - ss(y, pel[1] - .10, pel[1] + .10)
    tc, tp = ss(y, 1.02, 1.2), 1 - ss(y, .9, 1.03); c[:, ix['Chest']] = tc; c[:, ix['Pelvis']] = tp * (1 - tc); c[:, ix['Spine']] = (1 - tc) * (1 - tp); c *= (1 - up)[:, None]
    th = np.degrees(np.arctan2(np.abs(x) * .72, z - tz)); wf = 1 - ss(th, 32, 72); wb = ss(th, 108, 148); wb = np.where(cape, np.maximum(wb, ss(-z, -.01, .05) * (1 - ss(np.abs(x), .22, .34))), wb); wf = np.where(cape, 0, wf); ws = np.clip(1 - wf - wb, 0, 1); lr = ss(x, -.07, .07); f = np.clip((S['Front1L'][0][1] - y) / LEN, 0, 2.999)
    seg = np.zeros((len(P), 3))
    for i in range(3): seg[:, i] = np.clip(1 - np.abs(f - (i + .5)), 0, 1)
    seg[:, 0] = np.where(f < .5, 1, seg[:, 0]); seg[:, 2] = np.where(f > 2.5, 1, seg[:, 2]); seg /= seg.sum(1, keepdims=True)
    for nm, q in (('Front', wf), ('Side', ws), ('Back', wb)):
        for i in range(3): c[:, ix[f'{nm}{i + 1}L']] = up * q * lr * seg[:, i]; c[:, ix[f'{nm}{i + 1}R']] = up * q * (1 - lr) * seg[:, i]
    for k, sg in (('L', 1), ('R', -1)): # 披肩靠近肩頭的部分跟著上臂抬一點
        ds = np.linalg.norm(P - S['Arm' + k][0], axis=1); a = np.where(cape, .55 * (1 - ss(ds, .06, .2)) * ss(y, 1.16, 1.3), 0); c *= (1 - a)[:, None]; c[:, ix['Arm' + k]] += a
    W = full / full.sum(1, keepdims=True); c /= np.maximum(c.sum(1, keepdims=True), 1e-9); W[cloth] = c[cloth]; F = r['FF']; L = np.linalg.norm(P[F] - P[F[:, [1, 2, 0]]], axis=2).max(1)
    armm = W[:, [ix[b] for b in BODY if b[:-1] in ('Arm', 'Forearm', 'Twist', 'Hand', 'Fingers', 'Tips', 'Thumb')]].sum(1); legm = W[:, [ix[b] for b in BODY if b[:-1] in ('Thigh', 'Calf', 'Foot', 'Toe')]].sum(1); clm = W[:, len(BODY):].sum(1)
    rng = lambda q: q[F].max(1) - q[F].min(1); mix = cloth[F].any(1) & ~cloth[F].all(1); ym = y[F].mean(1)
    cut = mix & (rng(armm) > .45) & (ym < 1.27) | (rng(legm) > .6) & (rng(clm) > .6) | (armm[F].max(1) > .6) & (clm[F].max(1) > .6) | (rng(armm) > .85) & (ym < 1.12)
    if n == 'smithf': cut |= (dl[F].max(1) < .075) & (ym > .27) & (ym < .9) | (dl[F].max(1) < .06) & (ym > .245) & (ym < .3) # 裙子裡看不見的腿
    keepF = F[~cut]
    # 頭髮與帽兜：頭部以上一律跟頭
    W = smooth_w(W, keepF, 4); top = np.sort(W, 1)[:, -5][:, None]; W[W < np.maximum(top, .015)] = 0; W /= W.sum(1, keepdims=True); return P, W, S, cape, cloth, dl, da, cut
def major(m, F, k=6):
    """遮罩在表面上取多數：去掉零星誤判的點"""
    v = m.astype(float); A, d = adj(F, len(v))
    for _ in range(k): q = .7 * adj.k; v = (1 - q) * v + q * (A @ v) / d
    return v > .5
def adj(F, n):
    """鄰接矩陣，權重為邊長倒數：底模平坦處的三角形很長，不能讓遠處的點互相影響"""
    from scipy.sparse import coo_matrix; P = adj.P; e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); w = 1 / (np.linalg.norm(P[e[:, 0]] - P[e[:, 1]], axis=1) + .002) ** 2; e = np.concatenate([e, e[:, ::-1]]); A = coo_matrix((np.r_[w, w], (e[:, 0], e[:, 1])), shape=(n, n)).tocsr()
    d = np.asarray(A.sum(1)).ravel() + 1e-9; k = np.clip(d / (1 / .008 ** 2) , 0, 1); adj.k = k; return A, d # 鄰點都很遠時少平均一些
def nd_smooth(v, F, k):
    A, d = adj(F, len(v))
    for _ in range(k): q = .5 * adj.k; v = (1 - q) * v + q * (A @ v) / d
    return v
def smooth_w(W, F, k):
    A, d = adj(F, len(W))
    for _ in range(k): q = (.5 * adj.k)[:, None]; W = (1 - q) * W + q * (A @ W) / d[:, None]
    return W
def basis(a, b, hint):
    y = b - a; l = np.linalg.norm(y); y = y / l; z = hint - y * (hint @ y); z /= np.linalg.norm(z); return np.stack([np.cross(y, z), y, z], 1), l
def bone_map(S, T, b):
    """底模骨 → 標準骨：旋轉＋沿骨方向伸縮"""
    (a0, a1), (b0, b1) = S[b], T[b]
    if b[:-1] in [c + str(i) for c in ('Front', 'Side', 'Back') for i in (1, 2, 3)] or b in ('Pelvis', 'Spine', 'Chest', 'Neck', 'Head'):
        k = 1. if b in ('Head',) or b[:-2] in ('Front', 'Side', 'Back') else np.linalg.norm(b1 - b0) / np.linalg.norm(a1 - a0); M = np.diag([1, k, 1.]); return M, b0 - M @ a0
    hint = np.array([0, 0, 1.]) if not b.startswith(('Foot', 'Toe')) else np.array([0, 1., 0]); R0, l0 = basis(a0, a1, hint); R1, l1 = basis(b0, b1, hint); k = np.clip(l1 / l0, .85, 1.2); M = R1 @ np.diag([1, k, 1]) @ R0.T; return M, b0 - M @ a0
def tidy(F, inv, P, least=.0016):
    """丟掉面積太小的碎片（平方公尺）"""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    f = inv[F]; e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]]]); k, l = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(P),) * 2), directed=False); a = np.linalg.norm(np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]]), axis=1) / 2; area = np.bincount(l[f[:, 0]], a, minlength=k); return F[area[l[f[:, 0]]] > least]
def mirror(a='guard', b='guardm'):
    """取右半身鏡射成左半身：去掉守衛的半披風。頭保持原樣"""
    c = dict(np.load(D + f'canon/{a}.npz')); P, F, W = c['P'], c['F'], c['W']; ih = NAMES.index('Head'); hd = W[F, ih].mean(1) > .5; cen = P[F, 0].mean(1); half = F[~hd & (cen < 0) & ~c['cape'][F].any(1)]; used = np.unique(half); rem = np.unique(F[~hd & (cen >= 0)]); edge = used[np.isin(np.round(P[used] / 1e-4).astype('i8') @ [1, 1000003, 1000000007], np.round(P[rem] / 1e-4).astype('i8') @ [1, 1000003, 1000000007])]; P = P.copy(); m = edge[np.abs(P[edge, 0]) < .03]; P[m, 0] = 0
    n = len(P); sw = [NAMES.index(q[:-1] + {'L': 'R', 'R': 'L'}[q[-1]]) if q[-1] in 'LR' and q not in NAMES[:5] else i for i, q in enumerate(NAMES)]; M = np.array([-1, 1, 1]); FF = np.concatenate([F[hd], half, half[:, ::-1] + n]); out = {k: np.concatenate([v, v]) for k, v in c.items() if k != 'F'}; out['P'] = np.concatenate([P, P * M]).astype('f4'); out['N'] = np.concatenate([c['N'], c['N'] * M]).astype('f4'); out['W'] = np.concatenate([W, W[:, sw]]); np.savez(D + f'canon/{b}.npz', F=FF, **out); print(b, len(FF))
def main(n):
    s = load(n); r = np.load(D + f'rig/{n}.npz'); C0 = tex(s['base'], s['UV']); inv = r['inv']; cnt = np.bincount(inv); C = np.stack([np.bincount(inv, C0[:, i]) / cnt for i in range(3)], 1); P, W, S, cape, cloth, dl, da, cut = skin(n, r, C); T = joints(N); Q = np.zeros_like(P); Rn = np.zeros((len(P), 3, 3))
    for i, b in enumerate(NAMES):
        m = W[:, i] > 0
        if not m.any(): continue
        M, t = bone_map(S, T, b); Q[m] += W[m, i:i + 1] * (P[m] @ M.T + t); Rn[m] += W[m, i][:, None, None] * np.linalg.inv(M).T
    P1 = Q[inv]; NN = np.einsum('nij,nj->ni', Rn[inv], s['N']); NN /= np.linalg.norm(NN, axis=1, keepdims=True) + 1e-9
    ff = inv[s['F']]; good = (ff[:, 0] != ff[:, 1]) & (ff[:, 1] != ff[:, 2]) & (ff[:, 0] != ff[:, 2]); idx = np.nonzero(good)[0]; dead = np.zeros(len(s['F']), bool); dead[idx[cut]] = True; F = s['F'][~dead]
    F = tidy(F, inv, P); np.savez(D + f'canon/{n}.npz', P=P1.astype('f4'), N=NN.astype('f4'), UV=s['UV'].astype('f4'), F=F.astype('i4'), W=W[inv].astype('f4'), cape=cape[inv], cloth=cloth[inv], C=C[inv].astype('f4'), dl=dl[inv].astype('f4'), da=da[inv].astype('f4'), P0=r['P']); print(n, 'cut', int(cut.sum()), 'cape', cape.mean().round(3), 'cloth', cloth.mean().round(3), 'box', P1.min(0).round(3), P1.max(0).round(3), flush=True)
if __name__ == '__main__':
    for n in sys.argv[1:]: mirror() if n == 'guardm' else main(n)
