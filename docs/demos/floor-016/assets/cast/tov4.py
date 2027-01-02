"""主角低模：標準骨架 N → 共用主角骨架 V4 的靜止姿勢，輸出給 togame.mjs"""
import sys, json, struct
from core import *; from canon import bone_map
G = DEMOS + '/floor-001/models/player-run.glb'
def rest():
    b = open(G, 'rb').read(); m = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + m]); par = {c: i for i, x in enumerate(j['nodes']) for c in x.get('children', [])}
    def M(x):
        if 'matrix' in x: return np.array(x['matrix'], float).reshape(4, 4).T
        t = np.array(x.get('translation', [0, 0, 0]), float); X, Y, Z, W = x.get('rotation', [0, 0, 0, 1]); s = np.array(x.get('scale', [1, 1, 1]), float); o = np.eye(4); o[:3, :3] = np.array([[1 - 2 * (Y * Y + Z * Z), 2 * (X * Y - Z * W), 2 * (X * Z + Y * W)], [2 * (X * Y + Z * W), 1 - 2 * (X * X + Z * Z), 2 * (Y * Z - X * W)], [2 * (X * Z - Y * W), 2 * (Y * Z + X * W), 1 - 2 * (X * X + Y * Y)]]) * s; o[:3, 3] = t; return o
    w = lambda i: (w(par[i]) if i in par else np.eye(4)) @ M(j['nodes'][i]); js = j['skins'][0]['joints']; return [j['nodes'][i]['name'] for i in js], np.array([w(i) for i in js]), j
if __name__ == '__main__':
    n = sys.argv[1] if len(sys.argv) > 1 else 'hero'; nm, Wd, j = rest(); ib = np.fromfile(D + 'src/v4.ibm.f32', 'f4').reshape(-1, 4, 4).transpose(0, 2, 1); Q = Wd @ ib; print('綁定一致誤差', np.abs(Q - Q[0]).max().round(5), '縮放', Q[0].round(3).tolist()[0]); print({a: w[:3, 3].round(3).tolist() for a, w in zip(nm, Wd) if a in ('Pelvis', 'Arm.L', 'Hand.L', 'Head', 'Foot.L')})
    o = np.load(D + f'out/{n}.npz'); S = T0; T = joints(json.loads(str(np.load(D + 'rig/v4.npz')['src']))); W = o['W'].astype('f8'); P, NN = np.zeros_like(o['P']), np.zeros_like(o['N'])
    for i, b in enumerate(NAMES):
        m = W[:, i] > 0
        if m.any(): M, t = bone_map(S, T, b); P[m] += W[m, i:i + 1] * (o['P'][m] @ M.T + t); NN[m] += W[m, i:i + 1] * (o['N'][m] @ np.linalg.inv(M))
    NN = nrm(NN); V = np.zeros((len(P), len(nm)))
    for i, b in enumerate(NAMES): k = 'Fingers' + b[-1] if b[:-1] == 'Tips' else b; k = k[:-1] + '.' + k[-1] if k[-1] in 'LR' and k not in ('Pelvis',) and k[:-1] in {x[:-2] for x in nm if x[-2:-1] == '.'} else k; V[:, nm.index(k)] += W[:, i]
    k = np.argsort(-V, 1)[:, :4]; w = np.take_along_axis(V, k, 1); w /= w.sum(1, keepdims=True); q = np.round(w * 255).astype(int); q[:, 0] += 255 - q.sum(1); d = D + f'out/{n}.v4'; print('盒', P.min(0).round(3), P.max(0).round(3), 'tris', len(o['F']))
    P.astype('f4').tofile(d + '.pos'); NN.astype('f4').tofile(d + '.nor'); o['UV'].astype('f4').tofile(d + '.uv'); k.astype('u1').tofile(d + '.jnt'); q.astype('u1').tofile(d + '.wgt'); o['F'].astype('u4').tofile(d + '.idx'); np.linalg.inv(Wd).transpose(0, 2, 1).astype('f4').tofile(d + '.ibm')
