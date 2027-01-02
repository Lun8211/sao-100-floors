"""把標準化底模寫成檢視頁讀的二進位：pos nor uv skinIndex(4) skinWeight(4) idx"""
import sys, json
from lib import *; from rig import *
os.makedirs(D + 'pose', exist_ok=True); T = joints(N)
PAR = {'Spine': 'Pelvis', 'Chest': 'Spine', 'Neck': 'Chest', 'Head': 'Neck'}
for s in 'LR': PAR |= {'Clavicle' + s: 'Chest', 'Arm' + s: 'Clavicle' + s, 'Forearm' + s: 'Arm' + s, 'Twist' + s: 'Forearm' + s, 'Hand' + s: 'Forearm' + s, 'Fingers' + s: 'Hand' + s, 'Tips' + s: 'Fingers' + s, 'Thumb' + s: 'Hand' + s, 'Thigh' + s: 'Pelvis', 'Calf' + s: 'Thigh' + s, 'Foot' + s: 'Calf' + s, 'Toe' + s: 'Foot' + s}; PAR |= {f'{c}{i}{s}': 'Pelvis' if i == 1 else f'{c}{i - 1}{s}' for c in ('Front', 'Side', 'Back') for i in (1, 2, 3)}
json.dump([[b, NAMES.index(PAR[b]) if b in PAR else -1, T[b][0].tolist(), T[b][1].tolist()] for b in NAMES], open(D + 'pose/bones.json', 'w'))
def dump(name, P, Nn, UV, F, W):
    k = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, k, 1); w /= w.sum(1, keepdims=True); json.dump(dict(v=len(P), f=len(F)), open(D + f'pose/{name}.json', 'w'))
    with open(D + f'pose/{name}.bin', 'wb') as o: [o.write(np.ascontiguousarray(a).tobytes()) for a in (P.astype('f4'), Nn.astype('f4'), UV.astype('f4'), k.astype('f4'), w.astype('f4'), F.astype('u4'))]
if __name__ == '__main__':
    for n in sys.argv[1:]: c = np.load(D + f'canon/{n}.npz'); dump(n, c['P'], c['N'], c['UV'], c['F'], c['W'])
