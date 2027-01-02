"""第 16 層的植物貼圖集 flora.webp（2048×1024，含透明）：葉叢兩種、羽葉、垂苔、睡蓮、芋葉、蘆葦、茅簷與漁網。
每片葉子都是真的彎曲曲面，擺好後用 Blender 正上方算圖，葉脈、摺痕與彼此的遮蔽自然會出來；沒有外部素材。
用法：python bake-flora.py（需要 bpy、numpy、scipy、Pillow）"""
import os, sys, math
import numpy as np, bpy
from PIL import Image
from scipy import ndimage as nd

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else HERE
TMP = os.path.join(OUT, '_flora.png'); q = np.random.default_rng(160)
lin = lambda *c: np.where(np.array(c) / 255 <= .04045, np.array(c) / 255 / 12.92, ((np.array(c) / 255 + .055) / 1.055) ** 2.4)
mix = lambda a, b, t: a + (b - a) * t
P, C, F = [], [], []; COUNT = 0


def grid(pos, col):
    """把 (m, n, 3) 的格點收成四邊面"""
    global COUNT
    m, n = pos.shape[:2]; i = np.arange(m * n).reshape(m, n) + COUNT; F.append(np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)); P.append(pos.reshape(-1, 3)); C.append(np.clip(col, 0, 1).reshape(-1, 3)); COUNT += m * n


def leaf(x, y, z, a, L, W, c0, c1, tilt=.0, droop=.3, fold=.35, power=.72, twist=0., heart=0., veins=8, rim=None, m=34, n=13, roll=0.):
    """一片葉子：a 為生長方向，沿中肋下垂，兩側往上摺；顏色含中肋、側脈與葉緣"""
    s = np.linspace(0, 1, m)[:, None]; v = np.linspace(-1, 1, n)[None, :]; w = W * np.sin(np.pi * np.clip(s, 0, 1) ** power) ** .8 + 1e-4; av = np.abs(v)
    if heart: w = W * np.where(s < .22, np.sqrt(np.clip(1 - ((s - .22) / .3) ** 2, 0, 1)), np.clip(1 - ((s - .22) / .78) ** 1.7, 0, 1) ** .8) + 1e-4
    X = s * L * (1 - droop * .22 * s) - (heart * L * av ** 1.4 * np.clip(.5 - s, 0, 1) if heart else 0); Y = v * w + twist * s * s * L; Z = -droop * s ** 2 * L * .55 + av * w * fold + np.sin(s * 9 + v * 2) * W * .035 + s * L * tilt + v * w * roll
    ca, sa = math.cos(a), math.sin(a); pos = np.stack([x + X * ca - Y * sa, y + X * sa + Y * ca, z + Z], -1); t = np.clip(.25 + .6 * s + .15 * av, 0, 1)[..., None] * np.ones((1, n, 1)); col = mix(c0, c1, t)
    sv = np.clip(np.cos((s * veins - av * 1.5) * 2 * np.pi) * 6 - 4.9, 0, 1) * (av < .93); mid = np.exp(-(v * n * .28) ** 2); k = np.clip(sv * .3 + mid * .55, 0, 1)[..., None]; col = mix(col, mix(c1, lin(214, 222, 150), .55), k); col = col * (1 - .3 * np.clip((av - .8) * 5, 0, 1) * (1 - k[..., 0]))[..., None]
    if rim is not None: col = mix(col, rim, (np.clip((av - .82) * 6, 0, 1) * .7)[..., None])
    grid(pos, col)


def tube(pts, r0, r1, c, n=6):
    pts = np.array(pts, float); m = len(pts); d = np.gradient(pts, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9; up = np.array([0, 0, 1.]); s = np.cross(d, up); s /= np.linalg.norm(s, axis=1, keepdims=True) + 1e-9; b = np.cross(s, d); a = np.linspace(0, 2 * np.pi, n + 1); r = np.linspace(r0, r1, m)
    grid(pts[:, None] + r[:, None, None] * (np.cos(a)[None, :, None] * s[:, None] + np.sin(a)[None, :, None] * b[:, None]), np.ones((m, n + 1, 1)) * c)


def cell(i): return (i % 4) * 2 + 1, 1 - (i // 4) * 2  # 每格 2×2，中心座標
def tone(a, b, k=None): return mix(a, b, q.random() if k is None else k)


def spray(i, twigs, per, L, W, dark, light, fold=.3, R=.9):
    """葉叢：枝條向四周伸出，葉子互生，外圈較亮、內側較暗"""
    cx, cy = cell(i)
    for t in range(twigs):
        a = t / twigs * 6.283 + q.random() * .5; l = R * (.3 + .54 * ((t * .618) % 1)); z = -.5 + 1.0 * q.random(); bend = (q.random() - .5) * .9; s = np.linspace(0, 1, 9); ax = a + bend * s; px = cx + np.cumsum(np.cos(ax)) / 9 * l; py = cy + np.cumsum(np.sin(ax)) / 9 * l; pz = z + .22 * s - .3 * s ** 2; tube(np.stack([px, py, pz], 1), .012, .004, lin(92, 78, 50))
        for j in range(per):
            u = (j + .6) / per; k = min(8, int(u * 8)); side = 1 if j % 2 else -1; aa = ax[k] + side * (1.0 - .55 * u) + (q.random() - .5) * .5; ll = L * (.72 + .5 * q.random()) * (1 - .25 * u); hx, hy = px[k], py[k]; room = R + .06 - math.hypot(hx + math.cos(aa) * ll - cx, hy + math.sin(aa) * ll - cy)
            if room < 0: ll = max(L * .4, ll + room)
            b = np.clip(.15 + .5 * (z + .5) + .35 * u + (q.random() - .5) * .4, 0, 1); c1 = mix(dark, light, b); c0 = c1 * .62; leaf(hx, hy, pz[k] + .02 * side, aa, ll, W * ll / L, c0, c1, tilt=.1 + q.random() * .25, droop=.35 + q.random() * .4, fold=fold, roll=(q.random() - .5) * .9, m=26, n=11)
        aa = ax[-1]; leaf(px[-1], py[-1], pz[-1], aa, min(L, R + .07 - math.hypot(px[-1] - cx, py[-1] - cy)), W * .9, light * .6, light, droop=.5, fold=fold, m=26, n=11)

    for j in range(max(7, per)): a = j * 2.4; c1 = mix(dark, light, .3 + .5 * q.random()); leaf(cx + .06 * math.cos(a), cy + .06 * math.sin(a), .1 + .03 * (j % 4), a, L * (.7 + .3 * q.random()), W, c1 * .62, c1, tilt=.1, droop=.5, fold=fold, m=26, n=11)


spray(0, 15, 6, .4, .115, lin(38, 62, 22), lin(116, 146, 52)); spray(1, 26, 9, .25, .068, lin(52, 74, 26), lin(150, 170, 70), fold=.4)

# 羽葉：葉軸微彎，羽片越往尖端越短
cx, cy = cell(2); s = np.linspace(0, 1, 40); rx, ry = cx + .1 * np.sin(s * 2.4), cy - .97 + 1.9 * s; tube(np.stack([rx, ry, .16 * np.sin(s * 3)], 1), .018, .004, lin(128, 124, 62))
for j in range(2, 39):
    u = j / 39; ll = .8 * math.sin(math.pi * min(1, u * .82 + .16)) ** .9 * (1 if u < .94 else .7)
    for k in (-1, 1): b = np.clip(.3 + .5 * u + (q.random() - .5) * .3, 0, 1); c1 = mix(lin(44, 70, 24), lin(128, 156, 58), b); leaf(rx[j], ry[j], .16 * math.sin(u * 3), math.pi / 2 - k * (1.12 - .5 * u) + (q.random() - .5) * .06, ll, .036, c1 * .7, c1, tilt=.05, droop=.4, fold=.5, power=.5, roll=k * .3, veins=0, m=18, n=7)

# 垂苔與藤：由上緣垂下，長短不一
cx, cy = cell(3)
for t in range(30):
    x0 = cx - .88 + 1.76 * (t + q.random() * .8) / 30; l = 1.9 * (.35 + .62 * abs(math.sin(t * 1.7 + 1)) ** .6 * q.random() ** .25); s = np.linspace(0, 1, 26); sway = np.cumsum(q.standard_normal(26)) * .006; px, py, pz = x0 + sway, cy + .99 - l * s, (q.random() - .5) * .3 + .03 * np.sin(s * 11 + t); mossy = t % 3 != 0; c = tone(lin(98, 112, 66), lin(150, 156, 98)) if mossy else lin(96, 92, 52); tube(np.stack([px, py, pz], 1), .009, .004, c * .8, 5)
    for j in range(1, 26):
        for k in range(3 if mossy else 2):
            if mossy: a = -1.57 + (q.random() - .5) * 1.7; leaf(px[j], py[j], pz[j], a, .07 + q.random() * .09, .0075, c * .75, c * (1 + q.random() * .3), droop=.2, veins=0, m=6, n=3)
            else: a = -1.57 + (1 if k else -1) * (.7 + q.random() * .5); c1 = tone(lin(66, 96, 34), lin(138, 160, 66)); leaf(px[j], py[j], pz[j], a, .1 + q.random() * .05, .03, c1 * .7, c1, droop=.4, m=12, n=7)

# 睡蓮：三片大小不同的浮葉與一朵花
cx, cy = cell(4)
def pad(x, y, z, R, a, c0, c1, red):
    r = np.linspace(.0, 1, 26)[:, None] ** .8; t = np.linspace(.11, 2 * np.pi - .11, 120)[None, :]; wob = 1 + .02 * np.sin(t * 7 + a * 5) + .012 * np.sin(t * 13); rr = r * R * wob; z1 = z + np.clip(r - .93, 0, 1) * R * .55 + .004 * np.sin(t * 9) * r + np.sin(t * 2 + a) * .012 * r; pos = np.stack([x + rr * np.cos(t + a), y + rr * np.sin(t + a), z1 * np.ones_like(rr)], -1); rays = np.clip(np.cos(t * 9.5) * 10 - 9 + .4 * (1 - r), 0, 1) * np.clip((r - .03) * 12, 0, 1); col = mix(c0, c1, (.35 + .5 * r + .15 * np.sin(t * 3 + a * 9) * r)[..., None]); col = mix(col, lin(176, 192, 108), (rays * .42)[..., None]); col = mix(col, red, (np.clip((r - .9) * 9, 0, 1) * np.ones_like(t) * .75)[..., None]); grid(pos, col)
for x, y, R, a in ((-.38, .36, .56, .4), (.47, -.3, .47, 2.2), (-.42, -.56, .37, 4.), (.52, .5, .38, 5.2)): pad(cx + x, cy + y, q.random() * .06, R, a, lin(48, 78, 30), tone(lin(92, 124, 48), lin(120, 146, 58)), lin(138, 74, 52))
for ring, (n, l, tl) in enumerate(((9, .27, .1), (8, .23, .55), (6, .16, 1.1))):
    for j in range(n): a = j / n * 6.283 + ring * .35; leaf(cx + .04 + .03 * math.cos(a), cy + .02 + .03 * math.sin(a), .16 + ring * .03, a, l, .07, lin(244, 214, 220), lin(250, 170, 192), tilt=tl, droop=-.5, fold=.7, veins=0, m=16, n=9)
for j in range(14): a = j * .45; leaf(cx + .04, cy + .02, .26, a, .07, .012, lin(222, 160, 40), lin(250, 206, 74), tilt=1.2, droop=0, veins=0, m=5, n=3)

# 芋葉：心形大葉與葉柄
cx, cy = cell(5)
for x0, x1, y1, a, L, W, z in ((0, -.42, .02, 2.5, .72, .34, 0), (.04, .44, -.08, .55, .7, .33, .1), (.02, .08, .28, 1.5, .74, .37, .25), (0, -.5, -.52, 3.0, .46, .2, -.1), (.05, .52, -.58, .1, .44, .2, -.05)):
    s = np.linspace(0, 1, 16); px = cx + x0 + (x1 - x0) * s ** 1.6; py = cy - .98 + (y1 + .98) * s ** .8; tube(np.stack([px, py, z * s], 1), .026, .013, lin(104, 112, 58)); c1 = tone(lin(74, 112, 44), lin(118, 150, 62)); leaf(cx + x1, cy + y1, z, a, L, W, c1 * .62, c1, droop=.35, fold=.24, heart=.34, veins=6, m=60, n=31, rim=lin(150, 150, 74))

# 蘆葦與香蒲
cx, cy = cell(6)
for j in range(44):
    x0 = cx + (q.random() - .5) * .7; l = 1.05 + q.random() * .85; tx = (x0 - cx) * (1.1 + q.random()) + (q.random() - .5) * .35; s = np.linspace(0, 1, 26)[:, None]; v = np.linspace(-1, 1, 5)[None, :]; w = .021 * (1 - s ** 2.2) ** .8 + .001; c1 = tone(lin(74, 92, 36), lin(172, 170, 86)); fold = 1.0 if j % 4 else .4; bx = x0 + tx * s ** 1.9 * 1.0; by = cy - .99 + l * (s - .12 * s ** 3 * (j % 3)); pos = np.stack([bx + v * w, by * np.ones_like(v), (q.random() - .5) * .5 + np.abs(v) * w * fold], -1); grid(np.clip(pos, [cx - .97, cy - 1, -9], [cx + .97, cy + .97, 9]), mix(c1 * .5, c1, np.clip(s * 1.4, 0, 1)[..., None] * np.ones((1, 5, 1))) * (1 - .25 * (np.abs(v) < .3)[..., None]))
for x, l in ((-.24, 1.72), (.12, 1.9), (.3, 1.56), (-.05, 1.6)): s = np.linspace(0, 1, 12); px, py = cx + x * (.5 + .7 * s ** 1.5), cy - .99 + l * s; tube(np.stack([px, py, .3 + 0 * s], 1), .009, .006, lin(128, 124, 66)); k = np.linspace(-1, 1, 14); y0 = py[-1] - .27; g = np.stack([np.full(14, px[-1] - .008), y0 + k * .125, np.full(14, .31)], 1); a = np.linspace(0, 6.283, 11); r = .034 * np.clip(1 - np.abs(k) ** 7, .05, 1); grid(g[:, None] + np.stack([np.cos(a)[None] * r[:, None], np.zeros((14, 11)), np.sin(a)[None] * r[:, None]], -1), np.ones((14, 11, 1)) * lin(104, 62, 34) * (.8 + .3 * q.random((14, 11, 1))))

# 茅簷：左半格，由上緣垂下的草束；漁網：右半格
cx, cy = cell(7)
for j in range(420): x0 = cx - .985 + .95 * q.random(); l = (1.15 + q.random() * .75) * (.75 + .25 * math.sin(x0 * 31)); a = -1.57 + (q.random() - .5) * .16; c1 = tone(lin(122, 98, 58), lin(214, 188, 128)) * (.65 + .5 * q.random()); leaf(x0, cy + 1, (q.random() - .5) * .5, a, l, .009 + q.random() * .008, c1 * .7, c1, droop=.05, veins=0, power=.3, m=9, n=3)
step = .118; c = lin(196, 172, 122)
for j in range(-22, 23):
    for k in (-1, 1):
        t = np.linspace(-1, 1, 90); x = cx + .5 + j * step + t * k; y = cy + t; m = (x > cx + .03) & (x < cx + .97)
        if m.sum() > 3: tube(np.stack([x[m], y[m], .02 * k * np.cos(t[m] / step * np.pi)], 1), .0075, .0075, c * (.8 + .3 * q.random()), 5)
for x in np.arange(cx + .5 - 4 * step, cx + .97, step):
    for y in np.arange(cy - 1 + step / 2, cy + 1, step):
        if x > cx + .05: a = np.linspace(0, 6.283, 9); r = np.linspace(0, 1, 3)[:, None] * .017; grid(np.stack([x + r * np.cos(a), y + r * np.sin(a), np.full((3, 9), .05) - r], -1), np.ones((3, 9, 1)) * c * .9)

bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; pos, col, fac = np.concatenate(P), np.concatenate(C), np.concatenate(F)
me = bpy.data.meshes.new('flora'); me.vertices.add(len(pos)); me.vertices.foreach_set('co', pos.astype('f').ravel()); me.loops.add(fac.size); me.loops.foreach_set('vertex_index', fac.ravel().astype('i')); me.polygons.add(len(fac)); me.polygons.foreach_set('loop_start', np.arange(0, fac.size, 4).astype('i')); me.polygons.foreach_set('use_smooth', np.ones(len(fac), bool)); me.update(); me.validate()
at = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.concatenate([col, np.ones((len(col), 1))], 1).astype('f').ravel()); ob = bpy.data.objects.new('flora', me); S.collection.objects.link(ob)
mt = bpy.data.materials.new('m'); mt.use_nodes = True; nt = mt.node_tree; nt.nodes.clear(); o = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfDiffuse'); v = nt.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'Col'; nt.links.new(v.outputs[0], b.inputs[0]); nt.links.new(b.outputs[0], o.inputs[0]); me.materials.append(mt)
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .85
sun = bpy.data.lights.new('s', 'SUN'); sun.energy = 1.5; sun.angle = .3; so = bpy.data.objects.new('s', sun); so.rotation_euler = (-.55, .3, 0); S.collection.objects.link(so)
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 8; co = bpy.data.objects.new('c', cam); co.location = (4, 0, 6); S.collection.objects.link(co); S.camera = co
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = 40; S.cycles.use_denoising = False; S.cycles.max_bounces = 3; S.render.film_transparent = True; S.render.resolution_x, S.render.resolution_y = 2048, 1024; S.view_settings.view_transform = 'Standard'; S.render.image_settings.color_mode = 'RGBA'; S.render.filepath = TMP
print('面', len(fac)); bpy.ops.render.render(write_still=True)
im = np.asarray(Image.open(TMP)).astype(float) / 255; rgb, a = im[..., :3], im[..., 3]; i = nd.distance_transform_edt(a < .6, return_distances=False, return_indices=True); rgb = rgb[i[0], i[1]]  # 透明處補上鄰近葉色，縮圖時邊緣才不會發黑
Image.fromarray((np.dstack([rgb, a]) * 255 + .5).astype(np.uint8)).save(f'{OUT}/flora.webp', quality=88, method=6, exact=True, alpha_quality=92); os.remove(TMP); print('flora.webp', os.path.getsize(f'{OUT}/flora.webp') // 1024, 'KB')
