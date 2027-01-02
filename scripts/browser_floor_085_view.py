"""圓廳首領戰的畫面檢查，以固定步長（每秒 60 步）播放：8 個站位 × 8 個起始鏡頭方向，站著與移動各量一次，三種畫面。
每格量兩件事，都只算沒被介面、柱子、水晶蓋住的像素：
  主角：和拿掉主角的同一幀比，差得出來的像素佔剪影的比例；
  出手的頭：沒出框、沒被介面與景物擋住的比例，以及頭上的提示字有沒有完整露出來。
另外檢查鏡頭不穿牆、每幀不跳、拖曳後鏡頭聽玩家的、整幀繪製量在上限內。
量測用的簡化：血量調到打不死，咬擊直接指定下一顆頭（預備時間照舊）。真的打一場見 --fight。
--night 改量夜晚的林道、迷樹、迴廊與石窟：三位主角各看四個方向，雨天與霧天再量一次露天的地方，另外檢查小怪被打過之後夜晚的亮邊還在。
--walls 改量背靠牆：流水迴廊、石窟入口、機關房與圓廳，從中間往八個方向走到底，在那裡各轉八個方向；主角的頭與面前 2.5 公尺的敵人都要入鏡，人不可太小或被柱子擋住。
python scripts/browser_floor_085_view.py [--screen laptop|landscape|portrait] [--shots 資料夾] [--report] [--fight | --night | --walls]
--report 只印數字、不檢查，用來和舊版比。"""
import argparse
import json
import math
from functools import partial
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

from browser_floor_085 import ROOT, Handler, Server, wait_ready
from browser_floor_085_roll import SETUP

VIEWS = {"laptop": (1440, 900, "calls", 110), "landscape": (844, 390, "triangles", 50000), "portrait": (390, 844, "triangles", 50000)}
# 站位：離首領幾公尺（10 公尺是砍得到牠的距離）、從首領正面算起的角度（弧度，正值往牠的左手邊）
PLACES = [(22, 0), (29.5, 0.25), (10, 0.1), (20, 1.3), (10.5, -1.3), (19, 3.0), (27, 0.62), (32, -0.55)]
# 看得到的介面。圓的按鈕與小地圖只算圓內
METER = """async () => {
  const T = await import('/demos/floor-041/three.module.min.js'), f = __f085, b = f.boss, s = f.state, cv = f.renderer.domElement, gl = f.renderer.getContext();
  const UI = 'header.hf>*,nav.hf>*,aside.hf,output.hf,#minimap,#stick,#quick>*,#combo,#combat button,#inspect,.gp-button,#bossbar.on,#subtitle.on,#toast.on';
  const SIDE = { L: 'Left', M: 'Mid', R: 'Right' }, heads = { L: [], M: [], R: [] };
  b.g.traverse((o) => { const m = /^(Head|Jaw|Crest|SealHorn)(Left|Mid|Right)Mesh$/.exec(o.name); if (m) for (const k in SIDE) if (SIDE[k] === m[2]) heads[k].push(o); });
  const hero = f.hero.current.holder.parent, props = []; f.scene.traverse((o) => { if (/^hall-(crystal|colonnade|banners)/.test(o.name)) props.push(o); });
  const boxes = () => [...document.querySelectorAll(UI)].filter((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: false })).map((e) => { const r = e.getBoundingClientRect(); return { id: e.id || e.dataset.act || e.className, l: r.left, t: r.top, r: r.right, b: r.bottom, round: getComputedStyle(e).borderRadius === '50%' }; }).filter((r) => r.r > r.l && r.b > r.t);
  const under = (list, x, y) => list.some((r) => x >= r.l && x <= r.r && y >= r.t && y <= r.b && (!r.round || Math.hypot((x - (r.l + r.r) / 2) / (r.r - r.l), (y - (r.t + r.b) / 2) / (r.b - r.t)) <= .5));
  const W = () => gl.drawingBufferWidth, H = () => gl.drawingBufferHeight;
  const grab = () => { const p = new Uint8Array(W() * H() * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, W(), H(), gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
  let rt = null;
  // 只畫一組東西的剪影
  const outline = (list) => {
    rt ??= new T.WebGLRenderTarget(W(), H()); const cam = f.camera.clone(), bg = f.scene.background, all = new Set();
    for (const o of list) o.traverse((n) => { if (n.isMesh && n.visible) all.add(n); });
    for (const o of all) o.layers.enable(9); cam.layers.set(9); f.scene.background = null;
    const old = f.renderer.getClearAlpha(), shadow = f.renderer.shadowMap.autoUpdate; f.renderer.shadowMap.autoUpdate = false; f.renderer.setClearAlpha(0); f.renderer.setRenderTarget(rt); f.renderer.clear(); f.renderer.render(f.scene, cam);
    const p = new Uint8Array(W() * H() * 4); f.renderer.readRenderTargetPixels(rt, 0, 0, W(), H(), p); f.renderer.setRenderTarget(null); f.renderer.setClearAlpha(old); f.renderer.shadowMap.autoUpdate = shadow; f.scene.background = bg;
    for (const o of all) o.layers.disable(9); return p;
  };
  const inFrame = (list) => { const v = new T.Vector3(); let n = 0, ok = 0; for (const o of list) { const p = o.geometry.attributes.position, step = Math.max(1, Math.floor(p.count / 300)); for (let i = 0; i < p.count; i += step) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).project(f.camera); n++; if (Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1) ok++; } } return n ? ok / n : 0; };
  // 剪影裡，拿掉它前後差 least 以上、又不在介面底下的比例
  const seen = (list, base, ui, least) => {
    const mask = outline(list), was = list.map((o) => o.visible); list.forEach((o) => { o.visible = false; }); show(); const bare = grab(); list.forEach((o, i) => { o.visible = was[i]; });
    const w = W(), h = H(), k = innerWidth / w; let area = 0, good = 0, hid = 0, lum = 0, y0 = h, y1 = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (mask[i + 3] < 128) continue; area++; if (y < y0) y0 = y; if (y > y1) y1 = y;
      const d = Math.max(Math.abs(base[i] - bare[i]), Math.abs(base[i + 1] - bare[i + 1]), Math.abs(base[i + 2] - bare[i + 2])); lum += d;
      if (under(ui, x * k, (h - 1 - y) * k)) hid++; else if (d >= least) good++; }
    return { area, good, share: area ? good / area : 0, hud: area ? hid / area : 0, diff: area ? lum / area : 0, tall: Math.max(0, y1 - y0) * k };
  };
  window.meter = (head) => {
    f.scene.updateMatrixWorld(true); const perf = show(), base = grab(), ui = boxes(), H0 = seen([hero], base, ui, 14), list = heads[head].filter((o) => o.visible), A = seen(list, base, ui, 6), frame = inFrame(list);
    const tag = [...document.querySelectorAll('.htag')].find((e) => e.style.display === 'block' && e.textContent.startsWith('!')), q = tag?.getBoundingClientRect();
    const tagOk = !!q && q.left >= 0 && q.right <= innerWidth && q.top >= 0 && q.bottom <= innerHeight && !ui.some((r) => q.left < r.r && q.right > r.l && q.top < r.b && q.bottom > r.t);
    // 被自己的身體或別的頭擋住不算；把水晶、柱子、旗幟拿掉再量一次，少掉的才是景物擋的
    let cover = 1;
    if (A.share < .8) { const was = props.map((o) => o.visible); props.forEach((o) => { o.visible = false; }); show(); const B = seen(list, grab(), ui, 6); props.forEach((o, i) => { o.visible = was[i]; }); if (B.good > 40) cover = Math.min(1, A.good / B.good); }
    const others = Object.keys(heads).filter((k) => k !== head).map((k) => inFrame(heads[k]));
    show();
    return { hero: H0.share, tall: H0.tall, diff: H0.diff, head: frame * (1 - A.hud) * cover, cover, frame, headHud: A.hud, others: Math.min(...others), tag: tagOk, calls: perf.calls, triangles: perf.triangles };
  };
  const SOLID = new Set(['boss', 'cliff', 'grotto']);
  const key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
  window.bite = (head) => { const F = f.fight, t = F.tri; if (F.bite) { F.bite.act.paused = false; F.bite = null; } for (const k in t.exposed) t.exposed[k] = 0; for (const k in F.biteRings) F.biteRings[k].g.visible = false; t.act = null; t.seq = [head]; t.roundOpen = true; t.gap = 0; };
  window.stand = (r, a, turn) => { const w = b.facing + a, x = b.x + Math.sin(w) * r, y = b.y + Math.cos(w) * r, to = Math.atan2(b.x - x, b.y - y);
    f.place(b.x - Math.sin(w) * 20, b.y - Math.cos(w) * 20, 0); advance(1); // 先換到對面：同一個地方只改鏡頭方向會被當成玩家自己轉的
    f.place(x, y, to); s.camYaw = to + turn; s.pitch = .32; f.fight.pc.hp = 1e6; f.fight.pc.status = {}; f.fight.pc.busy = 0; };
  // 鏡頭每步最多移動多少、有沒有進到首領身體裡、有沒有鑽到地下。水晶、柱子與廢墟牆在這個鏡頭裡會變透，不算
  const watch = (n, out) => { let c = f.camera.position.clone(), q = f.camera.quaternion.clone(); for (let i = 0; i < n; i++) { advance(1); f.fight.pc.hp = 1e6; const p = f.camera.position; out.jump = Math.max(out.jump, p.distanceTo(c)); out.turn = Math.max(out.turn, f.camera.quaternion.angleTo(q)); if (f.collider.hit(p.x, -p.z, .15, SOLID)) out.solid++; if (Math.hypot(p.x - b.g.position.x, p.z - b.g.position.z) < 36 && p.y < f.ground(p.x, -p.z) + .25) out.low++; c.copy(p); q.copy(f.camera.quaternion); } };
  window.cell = (r, a, turn, head, move) => {
    const out = { jump: 0, turn: 0, solid: 0, low: 0 };
    stand(r, a, turn); advance(75); bite(head); const n = Math.round(f.fight.tri.cfg.tele[head] * 60 * .7);
    advance(n); out.still = meter(head); advance(20);
    key('keydown', move); watch(30, out); f.fight.pc.status = {}; bite(head); watch(n, out); out.moving = meter(head); key('keyup', move);
    return out;
  };
}"""


class Pad:
    """真的輸入：桌機按鍵盤，手機用多指觸控按畫面上的搖桿與按鈕。"""

    KEYS = {"attack": "KeyJ", "main": "KeyK", "burst": "KeyL", "guard": "KeyQ", "dodge": "Space"}

    def __init__(self, page, touch):
        self.page, self.touch, self.down, self.keys = page, touch, {}, set()
        self.cdp = page.context.new_cdp_session(page) if touch else None

    def _send(self, kind, only=None):
        self.cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i} for i, (x, y) in (only or self.down).items()]})

    def _lift(self, i):
        """touchEnd 送的是要抬起的那一根手指，不是還按著的"""
        if i in self.down:
            self._send("touchEnd", {i: self.down.pop(i)})

    def _spot(self, pick):
        return self.page.evaluate("(q) => { const r = document.querySelector(q)?.getBoundingClientRect(); return r && r.width ? [r.left + r.width / 2, r.top + r.height / 2, r.width / 2] : null; }", pick)

    def move(self, rel):
        """rel：相對鏡頭正前方的角度（弧度，右為正），None 是放開"""
        if self.touch:
            at = self._spot("#stick")
            if rel is None or not at:
                self._lift(0)
                return
            x, y, r = at
            if 0 not in self.down:
                self.down[0] = (x, y)
                self._send("touchStart")
            self.down[0] = (x + math.sin(rel) * r * .9, y - math.cos(rel) * r * .9)
            self._send("touchMove")
            return
        want = set()
        if rel is not None:
            fx, fy = math.sin(rel), math.cos(rel)
            want = {k for k, on in (("KeyW", fy > .38), ("KeyS", fy < -.38), ("KeyD", fx > .38), ("KeyA", fx < -.38)) if on}
        for k in self.keys - want:
            self.page.keyboard.up(k)
        for k in want - self.keys:
            self.page.keyboard.down(k)
        self.keys = want

    def press(self, act):
        if not self.touch:
            return self.page.keyboard.down(self.KEYS[act])
        at = self._spot(f"#combat [data-act={act}]")
        if at:
            self.down[1] = tuple(at[:2])
            self._send("touchStart")

    def release(self, act):
        if not self.touch:
            return self.page.keyboard.up(self.KEYS[act])
        self._lift(1)

    def drag(self, dx, dy, steps=8):
        """在畫面中間拖一段"""
        w, h = self.page.viewport_size["width"], self.page.viewport_size["height"]
        x, y = w * .5, h * .55
        if self.touch:
            self.down[2] = (x, y)
            self._send("touchStart")
        else:
            self.page.mouse.move(x, y)
            self.page.mouse.down()
        for i in range(1, steps + 1):
            if self.touch:
                self.down[2] = (x + dx * i / steps, y + dy * i / steps)
                self._send("touchMove")
            else:
                self.page.mouse.move(x + dx * i / steps, y + dy * i / steps)
            self.page.evaluate("advance(1)")

    def drop(self):
        if self.touch:
            self._lift(2)
        else:
            self.page.mouse.up()


AIM = "[__f085.state.camYaw, __f085.state.pitch, Math.atan2(__f085.boss.x - __f085.state.x, __f085.boss.y - __f085.state.y)]"


def turned(page, name):
    """玩家拖曳鏡頭：手指按著與放開後 3 秒內完全照玩家的，之後才慢慢轉回首領。"""
    ev, pad = page.evaluate, Pad(page, name != "laptop")
    away = lambda a: abs(math.remainder(a[0] - a[2], math.tau))
    ev("(stand(20, .1, 0), advance(150))")
    was = ev(AIM)
    pad.drag(-180 if name == "portrait" else -260, 0)
    page.wait_for_timeout(100)  # 瀏覽器到下一幀才送出最後一次觸控移動，等它到了再記
    now = ev(AIM)
    assert abs(math.remainder(now[0] - was[0], math.tau)) > .8, (name, was, now)
    ev("advance(120)")  # 按著不放
    held = ev(AIM)
    pad.drop()
    ev("advance(180)")
    still = ev(AIM)
    assert max(abs(math.remainder(q[0] - now[0], math.tau)) for q in (held, still)) < .01, (name, now, held, still)
    ev("advance(210)")
    back = ev(AIM)
    assert away(back) < .4 < away(still), (name, still, back)
    print(f"  {name} 拖曳：轉 {away(still) * 57.3:.0f} 度，按著 2 秒加放開 3 秒都沒被轉回，之後回到首領 {away(back) * 57.3:.0f} 度內", flush=True)


FIGHT = """() => { const f = __f085, F = f.fight, t = F.tri, b = f.boss, s = f.state, v = f.camera.position.clone().set(s.x, f.ground(s.x, s.y) + 1, -s.y).project(f.camera), tag = [...document.querySelectorAll('.htag')].find((e) => e.style.display === 'block' && e.textContent.startsWith('!'));
  return { d: Math.hypot(s.x - b.x, s.y - b.y), to: Math.atan2(b.x - s.x, b.y - s.y), cam: s.camYaw, near: b.radius, act: t.act && { type: t.act.type, t: t.act.t }, busy: F.pc.busy, cd: F.pc.cd, sp: F.pc.sp, hp: F.pc.hp, dead: F.pc.dead, boss: t.hp, down: t.dead, engaged: t.engaged, entering: f.entrance.entering,
    result: document.getElementById('result').classList.contains('on'), chief: document.documentElement.classList.contains('chief-fight'), fov: f.camera.fov, weight: f.hallView.weight,
    hero: Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1, tag: tag ? (() => { const r = tag.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; })() : null, out: Math.hypot(s.x + 160, s.y - 1440) }; }"""


def fight(page, name, win, shots, unit, limit):
    """真的打一場：規則、血量（首領 5400、主角 1500）、時間與傷害都沒有動，只靠按鍵或觸控。win：會格擋、躲捲浪；否則站著挨打。"""
    ev, pad = page.evaluate, Pad(page, name != "laptop")
    ev("() => { const f = __f085, b = f.boss, a = b.facing; f.place(b.x + Math.sin(a) * 34, b.y + Math.cos(a) * 34, a + Math.PI); advance(30); }")
    held, steps, warned, lost, blind, worst, most, low = None, 0, 0, 0, 0, 0, 0, 1500
    first = ev(FIGHT)
    assert first["boss"] == 5400 and first["hp"] == 1500, first
    while steps < 60 * 300:
        s = ev(FIGHT)
        if s["result"] or s["dead"]:
            break
        foe, low = s["boss"], min(low, s["hp"])
        go, act = None, None
        if s["entering"] or s["down"]:
            pass
        elif not s["engaged"] or s["d"] > s["near"] + 2.2 and not (s["act"] and s["act"]["type"] == "wave" and win):
            go = math.remainder(s["to"] - s["cam"], math.tau)
        elif win and s["act"] and s["act"]["type"] == "wave":
            if s["out"] < 29:
                go = math.remainder(s["to"] + math.pi - s["cam"], math.tau)
        elif win and s["act"] and s["act"]["t"] < .3:
            act = "guard"
        elif win or steps < 900:
            act = "burst" if s["cd"]["leap"] <= 0 and s["sp"] > 40 else "main" if s["cd"]["arc"] <= 0 and s["sp"] > 30 else "attack"
            if win and s["act"] and s["act"]["t"] < .75:
                act = None  # 快咬下來了，留手格擋
        pad.move(go)
        if act != held:
            if held:
                pad.release(held)
            held = None
        if act and not held:
            pad.press(act)
            held = act
        n = 4
        worst = max(worst, ev("""(n) => { const c = __f085.camera, was = window.eyeAt; let most = 0; for (; n--;) { const p = c.position.clone(), cut = () => __f085.entrance.entering || __f085.burst?.cutting, k = cut(); advance(1); if (!k && !cut()) most = Math.max(most, p.distanceTo(c.position)); } return most; }""", n))
        steps += n
        if held and held != "guard":
            pad.release(held)
            held = None
        if s["engaged"] and not s["entering"] and s["weight"] == 1:
            blind += not s["hero"]
            if s["tag"] is not None:
                warned += 1
                lost += not s["tag"]
        if steps % 60 == 0:
            most = max(most, ev("show()")[unit])
        if shots and steps in (900, 1600):
            ev("show()")
            page.screenshot(path=str(shots / f"{name}-fight-{'win' if win else 'loss'}-{steps}.jpg"), type="jpeg", quality=85)
    pad.move(None)
    if held:
        pad.release(held)
    end = ev(FIGHT)
    assert (end["result"] and end["down"]) if win else end["dead"], (name, win, end)
    print(f"  {name} {'打贏' if win else '打輸'}：{steps / 60:.0f} 秒，首領剩 {foe}，主角血量最低 {0 if end['dead'] else low:.0f}；主角離開畫面 {blind} 次，提示字跑出畫面 {lost}/{warned} 次，鏡頭每步最多移動 {worst:.2f} m，最多 {most} {unit}", flush=True)
    assert most <= limit, most
    assert not blind and not lost and warned > 5, (blind, lost, warned)
    # 打完：介面、視角、鏡頭都還給平常的走動
    ev("advance(260)")
    if win:
        page.locator("#result-close").click()
    back = ev(FIGHT)
    assert not back["chief"] and back["fov"] == 60 and back["weight"] == 0 and not back["dead"], back


NIGHT = """([id, turn]) => { const f = __f085; f.travel(id); advance(90); f.state.camYaw += turn; f.state.yaw += turn; advance(40); const m = meter('L'); return { hero: m.hero, calls: m.calls, triangles: m.triangles }; }"""
# 同一幀：打中前、白閃時、白閃退掉後
HIT = """(kind) => { const f = __f085, F = f.fight, foe = F.foes.list.find((q) => q.kind === kind), cv = f.renderer.domElement, gl = f.renderer.getContext();
  f.place(foe.x, foe.y - 7, 0); advance(30);
  const grab = () => { show(); const p = new Uint8Array(cv.width * cv.height * 4); gl.readPixels(0, 0, cv.width, cv.height, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
  const off = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 2) n++; return n; };
  const was = grab(); F.feedback(foe, f.state.x, f.state.y, 0); foe.white.set(.6); const lit = off(was, grab()); foe.white.set(0); foe.flash = 0; return { lit, left: off(was, grab()) }; }"""


def night(page, name, unit, limit, weather):
    """天氣照真正的時鐘換，測試裡固定：晴天量全部，雨與霧只量露天的地方與最暗的桐人。"""
    ev, dry = page.evaluate, weather == "clear"
    ev("() => { if (!__f085.state.night) document.getElementById('nightbtn').click(); }")
    for kind in ("mushroom", "crab", "treefolk"):
        r = ev(HIT, kind)
        print(f"  {name} 夜晚打 {kind}：白閃 {r['lit']} 個像素，退掉後剩 {r['left']} 個不同", flush=True)
        assert r["lit"] > 40 and not r["left"], (name, kind, r)
    for slot, hero in enumerate(("kirito", "asuna", "yuuki") if dry else ("kirito",), 1):
        ev("(n) => { __f085.switchHero(n); }", slot)
        for _ in range(100):
            ev("advance(2)")
            if ev("__f085.hero.id") == hero:
                break
            page.wait_for_timeout(100)
        assert ev("__f085.hero.id") == hero, hero
        for place in ("passage", "grotto", "sluice", "bounty", "maze") if dry else ("passage", "bounty", "maze"):
            rows = [ev(NIGHT, [place, k * math.pi / 2]) for k in range(4)]
            print(f"  {name} 夜晚 {weather} {place} {hero}：主角看得清 {' '.join(format(r['hero'], '.0%') for r in rows)}，最多 {max(r[unit] for r in rows)} {unit}", flush=True)
            assert min(r["hero"] for r in rows) >= .8, (name, place, hero)
            assert max(r[unit] for r in rows) <= limit, (name, place, hero)



# 從區域中間往一個方向按著 W 走，走不動或走滿 7 秒為止
WALK = """([id, k]) => { const f = __f085, s = f.state, w = k * Math.PI / 4, key = (type) => dispatchEvent(new KeyboardEvent(type, { code: 'KeyW', bubbles: true }));
  f.travel(id); advance(60); f.place(s.x, s.y, w); advance(2); key('keydown'); let x = s.x, y = s.y, still = 0;
  for (let i = 0; i < 420 && still < 20; i++) { s.camYaw = w; f.fight.pc.hp = 1e6; f.fight.pc.status = {}; advance(1); still = Math.hypot(s.x - x, s.y - y) < .02 ? still + 1 : 0; x = s.x; y = s.y; }
  key('keyup'); advance(5); return [s.x, s.y, w + Math.PI]; }"""
BACK = """([x, y, yaw]) => { const f = __f085, s = f.state; f.fight.pc.hp = 1e6; f.place(x, y, yaw); s.pitch = .32; advance(60); f.scene.updateMatrixWorld(true);
  const see = (dx, dy, h) => { const v = f.camera.position.clone().set(s.x + dx, f.ground(s.x, s.y) + h, -(s.y + dy)).project(f.camera); return Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1; }, m = meter('L');
  return { head: see(0, 0, 1.75) && see(0, 0, 1.5), front: see(Math.sin(s.camYaw) * 2.5, Math.cos(s.camYaw) * 2.5, 1.2), hero: m.hero, tall: m.tall, calls: m.calls, triangles: m.triangles }; }"""


def walls(page, name, unit, limit, report):
    ev = page.evaluate
    least = ev("innerHeight") * .08
    for place in ("passage", "grotto", "sluice", "hall"):
        rows = []
        for k in range(8):
            x, y, yaw = ev(WALK, [place, k])
            rows += [ev(BACK, [x, y, yaw + j * math.pi / 4]) for j in range(8)]
        n, small, clear = len(rows), sum(r["tall"] < least for r in rows), sum(r["hero"] >= .6 for r in rows)
        print(f"  {name} 背靠牆 {place}：頭入鏡 {sum(r['head'] for r in rows)}/{n}，面前的敵人入鏡 {sum(r['front'] for r in rows)}/{n}，主角看得清 {clear}/{n}（最低 {min(r['hero'] for r in rows):.0%}），"
              f"太小 {small}，最矮 {min(r['tall'] for r in rows):.0f} px，最多 {max(r[unit] for r in rows)} {unit}", flush=True)
        if not report:
            assert all(r["head"] and r["front"] for r in rows) and not small and clear >= n * (.8 if place == "hall" else .95), (name, place)  # 圓廳邊的地方暗，靠輪廓光看得見，另見站位量測
            assert max(r[unit] for r in rows) <= limit, (name, place)


def summary(name, cells):
    out = {}
    for how in ("still", "moving"):
        rows = [c[how] for c in cells]
        n = len(rows)
        out[how] = dict(
            hero_mean=sum(r["hero"] for r in rows) / n, hero_low=min(r["hero"] for r in rows), hero_ok=sum(r["hero"] >= .6 for r in rows), tall=min(r["tall"] for r in rows),
            head_mean=sum(r["head"] for r in rows) / n, head_low=min(r["head"] for r in rows), head_ok=sum(r["head"] >= .6 for r in rows), all_in=sum(min(r["frame"], r["others"]) > .9 for r in rows),
            tag=sum(r["tag"] for r in rows), calls=max(r["calls"] for r in rows), triangles=max(r["triangles"] for r in rows), n=n)
        o = out[how]
        print(f"  {name} {'站著' if how == 'still' else '移動'}：主角看得清 {o['hero_ok']}/{n}（平均 {o['hero_mean']:.0%}，最低 {o['hero_low']:.0%}，最矮 {o['tall']:.0f} px）；"
              f"出手的頭露出來 {o['head_ok']}/{n}（平均 {o['head_mean']:.0%}，最低 {o['head_low']:.0%}）；三個頭都在框內 {o['all_in']}/{n}；提示字 {o['tag']}/{n}；最多 {o['calls']} draws、{o['triangles']} 面", flush=True)
    print(f"    鏡頭：每步最多移動 {max(c['jump'] for c in cells):.2f} m、轉 {max(c['turn'] for c in cells) * 57.3:.1f} 度，進到首領或岩壁 {sum(c['solid'] for c in cells)} 步，貼地 {sum(c['low'] for c in cells)} 步", flush=True)
    return out


def judge(name, unit, limit, total, cells):
    """站著、移動都要：主角看得清、出手的頭在空的地方、提示字露出來、三個頭幾乎都在框內；鏡頭不跳、不進首領身體。"""
    for how, o in total.items():
        where = [(c["at"], how, round(c[how]["hero"], 2), round(c[how]["head"], 2), c[how]["tag"]) for c in cells if c[how]["hero"] < .5 or c[how]["head"] < .85 or not c[how]["tag"]]
        assert o["hero_low"] >= .4 and o["hero_ok"] >= 60 and o["head_low"] >= .85 and o["tag"] >= 63 and o["all_in"] >= 60, (name, where)
        assert o[unit] <= limit, (name, how, o[unit])
    assert max(c["jump"] for c in cells) < .6 and not any(c["solid"] or c["low"] for c in cells), (name, [(c["at"], c["jump"], c["solid"], c["low"]) for c in cells if c["jump"] >= .6 or c["solid"] or c["low"]])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--screen", choices=list(VIEWS))
    ap.add_argument("--shots", type=Path)
    ap.add_argument("--report", action="store_true")
    ap.add_argument("--root", type=Path, default=ROOT, help="量另一份原始碼（和舊版比）")
    ap.add_argument("--fight", action="store_true", help="改成真的打：每種畫面輸一場、贏一場")
    ap.add_argument("--night", action="store_true", help="改量夜晚的林道、迷樹、迴廊與石窟")
    ap.add_argument("--walls", action="store_true", help="改量背靠牆時主角與面前的敵人有沒有入鏡")
    ap.add_argument("--hero", default="kirito", choices=["kirito", "asuna", "yuuki"])
    args = ap.parse_args()
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)
    with Server(("127.0.0.1", 0), partial(Handler, directory=str(args.root / "docs"))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(channel="msedge", args=["--use-angle=d3d11", "--enable-gpu"])
        for name, weather in [(n, w) for n in VIEWS for w in (("clear", "rain", "fog") if args.night else ("",))]:
            if args.screen and name != args.screen:
                continue
            width, height, unit, limit = VIEWS[name]
            phone = name != "laptop"
            page = browser.new_context(viewport=dict(width=width, height=height), has_touch=phone, is_mobile=phone).new_page()
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(f"http://127.0.0.1:{server.server_port}/demos/floor-085/?nologin&all=1&dynres=0&quality={'phone' if phone else 'laptop'}&hero={args.hero}{'&weather=' + weather if weather else ''}")
            wait_ready(page, entrance=args.fight)
            page.evaluate(SETUP)
            page.evaluate(METER)
            if args.fight:
                fight(page, name, False, args.shots, unit, limit)
                fight(page, name, True, args.shots, unit, limit)
                assert not errors, errors
                page.context.close()
                continue
            if args.walls:
                walls(page, name, unit, limit, args.report)
                assert not errors, errors
                page.context.close()
                continue
            if args.night:
                night(page, name, unit, limit, weather)
                assert not errors, errors
                page.context.close()
                continue
            page.evaluate("(stand(22, 0, 0), advance(150))")
            page.wait_for_timeout(2700)  # 開場訊息以真正的時鐘收起
            cells = []
            for i, (r, a) in enumerate(PLACES):
                for k in range(8):
                    cells.append(page.evaluate("([r, a, turn, head, move]) => cell(r, a, turn, head, move)", [r, a, k * 0.785398, "LMR"[(i + k) % 3], ["KeyA", "KeyD", "KeyW"][(i + 2 * k) % 3]]))
                    cells[-1]["at"] = [i, k]
                    if args.shots and k in (0, 3):
                        page.screenshot(path=str(args.shots / f"{name}-{i}{k}.jpg"), type="jpeg", quality=85)
            total = summary(name, cells)
            if not args.report:
                turned(page, name)
                judge(name, unit, limit, total, cells)
            if args.shots:
                (args.shots / f"{name}.json").write_text(json.dumps(cells), encoding="utf-8")
            assert not errors, errors
            page.context.close()
        browser.close()
        server.shutdown()
    print("PASS floor 085 view")


if __name__ == "__main__":
    main()
