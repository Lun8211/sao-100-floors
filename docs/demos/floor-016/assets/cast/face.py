"""動畫風五官：以公尺座標畫在臉部正面投影格上。回傳 RGBA 圖層（未含皮膚）。"""
import numpy as np
from PIL import Image, ImageDraw
CALM, BLINK, TALK, JOY = range(4)
def rgb(c): return np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], 'f8') if isinstance(c, str) else np.asarray(c, 'f8')
class Pad:
    """box=(x0, y0, x1, y1) 公尺；px 為輸出寬度；內部 6 倍取樣"""
    def __init__(s, box, px, q=6): s.b, s.q = box, q; s.W = px; s.H = int(round(px * (box[3] - box[1]) / (box[2] - box[0]))); s.k = px * q / (box[2] - box[0]); s.im = np.zeros((s.H, s.W, 4), 'f8'); y, x = np.mgrid[0:s.H, 0:s.W]; s.X = box[0] + (x + .5) * q / s.k; s.Y = box[3] - (y + .5) * q / s.k
    def mask(s, pts, soft=0.):
        m = Image.new('L', (s.W * s.q, s.H * s.q)); ImageDraw.Draw(m).polygon([((x - s.b[0]) * s.k, (s.b[3] - y) * s.k) for x, y in pts], fill=255); m = np.asarray(m.reduce(s.q), 'f8') / 255
        if soft: from scipy.ndimage import gaussian_filter; m = gaussian_filter(m, soft * s.k / s.q)
        return m
    def put(s, m, c, a=1.):
        c = c if np.ndim(c) == 3 else np.broadcast_to(rgb(c), (s.H, s.W, 3)); m = np.clip(m * a, 0, 1)[..., None]; A = s.im[..., 3:]; o = m + A * (1 - m); s.im[..., :3] = np.where(o > 1e-6, (c * m + s.im[..., :3] * A * (1 - m)) / np.maximum(o, 1e-6), 0); s.im[..., 3:] = o
def bez(p, n=24):
    """二次／三次貝茲"""
    p = np.asarray(p, 'f8'); t = np.linspace(0, 1, n)[:, None]
    return (1 - t) ** 2 * p[0] + 2 * t * (1 - t) * p[1] + t * t * p[2] if len(p) == 3 else (1 - t) ** 3 * p[0] + 3 * t * (1 - t) ** 2 * p[1] + 3 * t * t * (1 - t) * p[2] + t ** 3 * p[3]
def stroke(c, w0, w1=None, prof=None):
    """沿曲線的粗細帶：prof(t) 給半寬"""
    c = np.asarray(c, 'f8'); t = np.linspace(0, 1, len(c)); d = np.gradient(c, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-12; n = np.stack([-d[:, 1], d[:, 0]], 1); h = (prof(t) if prof else w0 + (w1 - w0) * t if w1 is not None else np.full(len(t), w0))[:, None] / 2; return np.concatenate([c + n * h, (c - n * h)[::-1]])
def face(box, px, L, st=CALM):
    """L：eyes=((右眼 x, y), (左眼 x, y))，mouth=(x, y)，其餘為個人差異"""
    p = Pad(box, px); g = lambda k, d: L.get(k, d); S = g('size', 1.); fem = g('fem', 0); old = g('age', 0); ew = .0385 * S * g('wide', 1.) / 2; eh = .0200 * S * (1.14 if fem else 1.) * g('squint', 1.); iris, lash, brow = rgb(g('iris', '#8a4f33')), rgb(g('lash', '#1d1311')), rgb(g('brow', '#3a2721')); skin = rgb(g('skin', '#f2cdb0')); sh = skin * [.86, .70, .64]
    for sd, (ex, ey) in zip((-1, 1), g('eyes', ((-.0415, 1.5465), (.0415, 1.5465)))):
        q = lambda x, y: (ex + sd * x, ey + y) # x 正向為外眼角
        tl = g('tilt', .0) + (.0018 if fem else .001); top = np.array([q(-ew, -.0022 * S), q(-ew * .55, eh * .62), q(ew * .45, eh * .74 + tl), q(ew, .0006 * S + tl)]); bot = np.array([q(ew, .0006 * S + tl), q(ew * .5, -eh * .52), q(-ew * .5, -eh * .56), q(-ew, -.0022 * S)])
        if st in (BLINK, JOY):
            up = st == JOY; m = bez([q(-ew, -.003 * S if up else 0), q(-ew * .35, eh * .42 if up else -eh * .46), q(ew * .45, eh * .46 if up else -eh * .44), q(ew * 1.02, -.001 * S)], 40); p.put(p.mask(stroke(m, 0, prof=lambda t: (.0011 + .0020 * np.sin(np.pi * np.clip(t * .92 + .08, 0, 1)) ** .7) * S)), lash)
            if not up: p.put(p.mask(stroke(bez([q(-ew * .8, eh * .30), q(0, eh * .56), q(ew * .85, eh * .34)], 30), .0008 * S)), sh, .7)
        else:
            C = np.concatenate([bez(top, 40), bez(bot, 40)]); eye = p.mask(C); p.put(p.mask(C * [1, 1], .0016), sh, .55); d = np.clip((ey + eh * .55 - p.Y) / (eh * .9), 0, 1)[..., None]; p.put(eye, np.array([196, 186, 190]) * (1 - d) + np.array([250, 247, 244]) * d)
            r = .0096 * S * g('irisr', 1.); cx, cy = ex - sd * .0012 * S + g('gaze', 0), ey + .0005 * S; R = np.hypot((p.X - cx) / .94, p.Y - cy); im = np.clip((r - R) / .0006 + .5, 0, 1) * eye; v = np.clip((cy + r - p.Y) / (2 * r), 0, 1)[..., None]; col = iris * (.34 + .95 * v ** 1.2) + np.array([42, 30, 18]) * v ** 3; ring = np.clip((R - r * .78) / (r * .22), 0, 1)[..., None]; col = col * (1 - .62 * ring); p.put(im, np.clip(col, 0, 255)); p.put(np.clip((r * .44 - R) / .0006 + .5, 0, 1) * eye, iris * .13)
            p.put(np.clip((r * .30 - np.hypot(p.X - cx + r * .34, p.Y - cy - r * .42)) / .0005 + .5, 0, 1) * eye, '#ffffff', .96); p.put(np.clip((r * .15 - np.hypot(p.X - cx - r * .36, p.Y - cy + r * .46)) / .0005 + .5, 0, 1) * eye, '#ffffff', .7)
            p.put(eye * np.clip((p.Y - (ey + eh * .20)) / (eh * .34), 0, 1), lash, .42) # 上眼瞼的影子
            p.put(p.mask(stroke(bez(top + np.array([[-sd * .0008, 0], [0, .0004], [0, .0006], [sd * .0022, .0010]]) * S, 40), 0, prof=lambda t: (.0010 + .0030 * t ** .8 * (1 - .55 * np.clip((t - .82) / .18, 0, 1))) * S * (1.12 if fem else 1.))), lash) # 上睫毛
            p.put(p.mask(stroke(bez(bot, 40)[4:30], 0, prof=lambda t: .0010 * S * (1 - t * .7))), lash * .6 + sh * .4, .75); p.put(p.mask(stroke(bez(top + np.array([0, .0042 * S]), 40)[5:36], 0, prof=lambda t: .0010 * S * np.sin(np.pi * t))), sh * .8, .85)
            if fem: # 外眼角兩根睫毛
                for a, b in ((.78, .0042), (.96, .0040)): c0 = bez(top, 40)[int(a * 39)]; p.put(p.mask(stroke([c0, c0 + [sd * b * .8, b * .55]], .0014 * S, .0002)), lash)
        by = eh * .5 + g('browy', .0125) * S + (.0030 * S if st == JOY else 0); bt = g('browt', .1); bw = g('browh', 1.) * (.0026 if fem else .0042) * S; b = np.array([q(-ew * .92, by - bt * .020), q(-ew * .1, by + .0036 * S), q(ew * .7, by + .0050 * S + bt * .010), q(ew * 1.22, by - .0022 * S)]); p.put(p.mask(stroke(bez(b, 40), 0, prof=lambda t: bw * (.55 + .75 * np.sin(np.pi * np.clip(t * .8 + .12, 0, 1))) * (1 - .8 * np.clip((t - .7) / .3, 0, 1)))), brow, .95)
        if old: # 眼下與眼尾紋
            p.put(p.mask(stroke(bez([q(-ew * .7, -eh * .78), q(0, -eh * 1.06), q(ew * .8, -eh * .72)], 30), 0, prof=lambda t: .0011 * np.sin(np.pi * t)), .0004), sh * .86, .7 * old)
            for a in (.0, -.35): p.put(p.mask(stroke([q(ew * 1.18, a * .012), q(ew * 1.5, a * .012 + (.2 + a) * .012)], .0009, .0002)), sh * .8, .6 * old)
        if g('blush', 0): p.put(np.exp(-(((p.X - ex - sd * .006) / .017) ** 2 + ((p.Y - ey + .024) / .010) ** 2)), '#e8745f', .30 * g('blush', 0) * (1.5 if st == JOY else 1))
    mx, my = g('mouth', (0, 1.483)); mw = .0235 * S * g('mouthw', 1.); lip = rgb(g('lip', None)) if g('lip', None) else sh * .82; ny = g('nose', my + .0205); nx = g('nosex', mx)
    p.put(np.exp(-(((p.X - nx) / .0062) ** 2 + ((p.Y - ny) / .0022) ** 2) ** 1.3), sh, .75) # 鼻底影
    p.put(np.exp(-(((p.X - nx + .001) / .0030) ** 2 + ((p.Y - ny - .0085) / .0055) ** 2)), '#fff3e6', .34)
    sm = g('smile', .0014)
    if st == TALK or st == JOY and g('grin', 1): # 開口
        w, h = (mw * .62, .0125 * S) if st == TALK else (mw * .92, .0135 * S); up = bez([(mx - w, my + .0012 + (.0022 if st == JOY else 0)), (mx, my - .0006), (mx + w, my + .0012 + (.0022 if st == JOY else 0))], 24); lo = bez([(mx + w, up[-1][1]), (mx + w * .62, my - h * 1.16), (mx - w * .62, my - h * 1.16), (mx - w, up[0][1])], 30); C = np.concatenate([up, lo]); m = p.mask(C); p.put(m, '#5a211e'); p.put(m * np.clip((up[12][1] - .0032 - p.Y) / -.0008, 0, 1) if 0 else m * (p.Y > my - .0030 * S), '#f6f0ea', .95); p.put(m * np.exp(-(((p.X - mx) / (w * .62)) ** 2 + ((p.Y - my + h * .86) / (h * .36)) ** 2) ** 2), '#c96a5e', .9); p.put(p.mask(stroke(np.concatenate([up, lo]), .0011)), sh * .52, .95)
    else:
        c = bez([(mx - mw, my + sm), (mx - mw * .4, my - sm * .5), (mx + mw * .4, my - sm * .5), (mx + mw, my + sm)], 40); p.put(p.mask(stroke(c, 0, prof=lambda t: .0006 + .0013 * np.sin(np.pi * t) ** .6)), lip * .62)
        if fem or g('lip', None): p.put(p.mask(np.concatenate([c[4:-4], bez([(mx + mw * .62, my), (mx, my - .0068 * S), (mx - mw * .62, my)], 24)])), lip, .42); p.put(p.mask(np.concatenate([c[5:-5], bez([(mx + mw * .6, my + .001), (mx, my + .0052 * S), (mx - mw * .6, my + .001)], 24)])), lip, .28)
        p.put(np.exp(-(((p.X - mx) / .010) ** 2 + ((p.Y - my + .0098) / .0020) ** 2)), sh, .42)
    if old: # 法令紋
        for sd in (-1, 1): p.put(p.mask(stroke(bez([(mx + sd * .0125, ny + .004), (mx + sd * .021, my + .010), (mx + sd * .0265, my - .001)], 24), 0, prof=lambda t: .0013 * np.sin(np.pi * t)), .0004), sh * .84, .62 * old)
    for fx, fy in g('freckles', ()): p.put(np.clip((.0011 - np.hypot(p.X - fx, p.Y - fy)) / .0006 + .5, 0, 1), sh * .9, .55)
    if g('scar', None): p.put(p.mask(stroke(g('scar', None), .0016, .0005), .0002), '#c98a78', .9)
    return p.im
if __name__ == '__main__':
    B = (-.085, 1.435, .085, 1.605); rows = [dict(), dict(fem=1, iris='#3f7f9c', lip='#c06a5c', blush=1, browt=.0), dict(age=1, squint=.84, iris='#7a5a34', brow='#7d7871', browh=1.2)]; o = Image.new('RGB', (4 * 420, 3 * 420))
    for r, L in enumerate(rows):
        for c in range(4): a = face(B, 420, L, c); bg = rgb('#f4d2b6'); o.paste(Image.fromarray(np.clip(bg * (1 - a[..., 3:]) + a[..., :3] * a[..., 3:], 0, 255).astype('u1')), (c * 420, r * 420))
    o.save('faces.png')
