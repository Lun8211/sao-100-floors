"""三頭漩渦進場特寫的瀏覽器檢查，以固定步長（每秒 60 步）播放：真的走進圓廳、播一次、戰鬥與傷害停住、介面收起、整幀繪製量在上限內；
主要時刻三個頭與頭冠都在黑邊之間；名號出現時已吼完、三個頭低下來；手機補的光結束後還原；鏡頭四周 0.6 公尺內沒有東西；播放時不編譯著色器；
結束後按住的方向馬上走得動；走出再進不重播；被打倒重生後播短的；點一下跳過且不出招；中途開選單、換主角、切到別的分頁、被傳走都回得來。
python scripts/browser_floor_085_entrance.py [--hero kirito|asuna|yuuki] [--shots 資料夾]"""
import argparse
import io
from functools import partial
from pathlib import Path
from threading import Thread

from PIL import Image
from playwright.sync_api import sync_playwright

from browser_floor_085 import ROOT, Handler, Server, wait_ready
from browser_floor_085_roll import SETUP

VIEWS = {"laptop": (1440, 900, "calls", 110), "portrait": (390, 844, "triangles", 50000), "landscape": (844, 390, "triangles", 50000)}
STATE = """() => { const f = __f085, t = f.fight.tri; return { on: f.entrance.entering, engaged: t.engaged, hp: f.fight.pc.hp, sp: f.fight.pc.sp, cd: { ...f.fight.pc.cd }, tri: JSON.stringify(t),
  foes: f.foes.list.map((q) => [q.x, q.y, q.st]).join(), at: [f.state.x, f.state.y], swing: !!f.fight.swing, dash: !!f.fight.dash, early: f.fight.early.act }; }"""
# 特寫中的畫面：看得到的介面、按得到的按鈕、名號的位置
LOOK = """() => { const own = document.querySelector('#burst-cinema'), n = own.querySelector('.name').getBoundingClientRect();
  return { cls: own.className, name: own.querySelector('.name b').textContent, box: [n.left, n.right, n.top / innerHeight, n.bottom / innerHeight, innerWidth], skip: getComputedStyle(own.querySelector('.skip')).display,
    seen: [...document.body.children].filter((e) => !e.matches('#stage,script,style') && e.getClientRects().length && +getComputedStyle(e).opacity > .02).map((e) => e.id || e.className),
    live: [...document.querySelectorAll('button')].filter((e) => e.getClientRects().length && getComputedStyle(e).pointerEvents !== 'none').map((e) => e.id || e.className) }; }"""
# 站到圓廳外 34 公尺、面向首領，再按住前進走進去
OUTSIDE = """() => { const f = __f085, b = f.boss, a = b.facing; f.place(b.x + Math.sin(a) * 34, b.y + Math.cos(a) * 34, a + Math.PI); advance(30); return f.fight.tri.engaged; }"""
WALK_IN = "() => { let n = 0; for (; n < 400 && !__f085.fight.tri.engaged; n++) advance(1); return n; }"
# 三個頭（含下顎、頭冠、封印角）在畫面上的範圍；上下各 13% 是黑邊
HEADS = """() => { const f = __f085, V = new f.camera.position.constructor(), b = [9, -9, 9, -9]; let n = 0;
  f.boss.g.updateMatrixWorld(true); f.camera.updateMatrixWorld(true);
  f.boss.g.traverse((o) => { if (!/^(Head|Jaw|Crest|SealHorn)(Left|Mid|Right)Mesh$/.test(o.name)) return; n++; const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).project(f.camera); b[0] = Math.min(b[0], V.x); b[1] = Math.max(b[1], V.x); b[2] = Math.min(b[2], V.y); b[3] = Math.max(b[3], V.y); } });
  return { n, b }; }"""
# 鏡頭 26 個方向 0.6 公尺內有沒有不透明的東西（岩壁、柱子、水面、首領），以及鏡頭離地
ROOM = """async () => { const T = await import('/demos/floor-041/three.module.min.js'), f = __f085, ray = new T.Raycaster(), c = f.camera.position, near = new Set(); ray.camera = f.camera; ray.far = 0.6;
  const list = []; f.scene.traverseVisible((o) => { if (o.isMesh && !/^(sky|hall-shafts|god-rays)/.test(o.name)) list.push(o); });
  for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) if (x || y || z) { ray.set(c, new T.Vector3(x, y, z).normalize()); for (const o of list) { if (o.geometry.boundingSphere === null) o.geometry.computeBoundingSphere(); for (const h of ray.intersectObject(o, false)) near.add((o.name || o.parent.name || o.type) + ' ' + h.distance.toFixed(2)); } }
  return { near: [...near], up: c.y - f.ground(c.x, -c.z), solid: !!f.collider.hit(c.x, -c.z, 0.3) || !!f.collider.over?.hit(c.x, -c.z, 0.3) }; }"""
FINISH = "() => { let n = 0; for (; n < 400 && __f085.entrance.entering; n++) advance(1); return n; }"


SHEET = {}


def contact(shots, hero):
    """一張總覽：每種螢幕一列，依序是開頭、三個頭、名號、回到戰鬥。"""
    rows = []
    for pics in SHEET.values():
        w = 480 if pics[0].width > pics[0].height else 300
        rows.append([p.resize((w, round(p.height * w / p.width))) for p in pics])
    sheet = Image.new("RGB", (4 * 480, sum(r[0].height for r in rows)))
    y = 0
    for r in rows:
        for k, p in enumerate(r):
            sheet.paste(p, (k * 480 + (480 - p.width) // 2, y))
        y += r[0].height
    sheet.save(shots / f"entrance-{hero}.jpg", quality=88)


def check(page, name, unit, limit, shots, hero):
    ev, touch = page.evaluate, name != "laptop"
    assert not ev(OUTSIDE)
    ev("() => { window.lightsNow = () => { const out = []; __f085.scene.traverse((o) => { if (o.isLight) out.push(o.color.getHexString(), o.groundColor?.getHexString() ?? '', +o.intensity.toFixed(3)); }); return out.join(); }; advance(1); window.usualLights = lightsNow(); }")
    page.keyboard.down("KeyW")
    assert ev("() => { let n = 0; show(); for (; n < 400 && !__f085.fight.tri.engaged; n++) { if (n % 10 === 0) show(); advance(1); } return n; }") < 400, "走不進圓廳"  # 走近時照常畫，同玩家看到的
    first, most, cells = ev(STATE), 0, []
    assert first["on"] and first["engaged"], first
    lights = ev("window.usualLights")
    programs = ev("__f085.renderer.info.programs.length")
    ev("advance(4)")
    page.wait_for_timeout(400)  # 介面以 CSS 淡出，走真正的時鐘
    for i in range(24):  # 每 6 步畫一次：第 4、10 … 142 步
        most = max(most, ev("show()")[unit])
        room = ev(ROOM)
        assert not room["near"] and not room["solid"] and room["up"] > .5, (i, room)
        if shots and i in (0, 10, 19):  # 開頭、三個頭吼叫、低頭與名號
            cells.append(page.screenshot(type="jpeg", quality=90))
        if 9 <= i <= 22:  # 三個頭都入鏡的主要時刻（約 1–2.3 秒）
            heads = ev(HEADS)
            left, right, low, high = heads["b"]
            assert heads["n"] == 10 and left > -.97 and right < .97 and low > -.74 and high < .74, (i, heads)
        if i == 10:
            assert ev("[__f085.boss.cur.getClip().name, +document.querySelector('#burst-cinema .name').style.opacity]") == ["Roar", 0]
        if i == 19:
            low = ev("[__f085.boss.cur.getClip().name, __f085.boss.cur.getEffectiveWeight(), +document.querySelector('#burst-cinema .name').style.opacity]")
            assert low == ["Idle", 1, 1], f"名號出現時還在吼叫 {low}"
            middle = ev(STATE)
            assert middle == first, "特寫中戰鬥沒有停住"
            look = ev(LOOK)
            left, right, top, bottom, width = look["box"]
            assert look["cls"].startswith("cut") and "chief" in look["cls"] and look["name"] == "三頭漩渦" and look["skip"] == "block", look
            assert not look["seen"] and not look["live"], look
            assert left >= 0 and right <= width and top >= .75 and bottom <= 1, look
        ev(f"advance({6 if i < 23 else 2})")
    assert ev("__f085.renderer.info.programs.length") == programs, "特寫中編譯了新的著色器"
    held = ev(STATE)
    same = [k for k in first if held[k] != first[k] and k != "on"]
    # 第 144 步結束並交還戰鬥；最後那一步戰鬥已經往前走
    assert not held["on"], held
    fresh = ev("(() => { const t = __f085.fight.tri; return [t.act, t.cfg.opening - t.gap, t.hp, t.cfg.hpMax]; })()")
    assert fresh[0] is None and fresh[1] < .05 and fresh[2:] == [5400, 5400], f"第一次攻擊的等待沒有從特寫結束後算起 {fresh}"
    assert set(same) <= {"tri", "foes", "at", "cd", "sp"}, same
    moved = ev("() => { const f = __f085, a = [f.state.x, f.state.y]; advance(10); return Math.hypot(f.state.x - a[0], f.state.y - a[1]); }")
    assert moved > .2, f"特寫後按住前進沒有馬上走 {moved}"
    page.keyboard.up("KeyW")
    page.wait_for_timeout(450)
    ev("advance(2)")
    after = ev("show()")
    if shots:
        cells.append(page.screenshot(type="jpeg", quality=90))
        SHEET[name] = [Image.open(io.BytesIO(c)) for c in cells]
    assert "on" in ev("document.getElementById('bossbar').className"), "特寫後沒有血條"
    assert not ev("document.documentElement.classList.contains('burst-cinema-shown')")
    assert ev("lightsNow()") == lights, "特寫後燈光沒有還原"
    print(f"  {name} {hero}: 特寫中最多 {most} {unit}（上限 {limit}），結束後 {after[unit]}", flush=True)

    # 走出去再進來：重新接戰，不重播
    assert ev("() => { const f = __f085, b = f.boss; f.place(b.x + Math.sin(b.facing) * 64, b.y + Math.cos(b.facing) * 64, 0); advance(5); return f.fight.tri.engaged; }") is False
    ev(OUTSIDE)
    page.keyboard.down("KeyW")
    ev(WALK_IN)
    page.keyboard.up("KeyW")
    assert ev("[__f085.fight.tri.engaged, __f085.entrance.entering]") == [True, False]

    # 被打倒、重生後再進來：短的
    ev("(() => { const p = __f085.fight.pc; p.hp = 0; p.dead = true; advance(200); })()")
    assert ev("[__f085.fight.pc.dead, __f085.fight.tri.engaged]") == [False, False]
    ev(OUTSIDE)
    page.keyboard.down("KeyW")
    ev(WALK_IN)
    assert ev("__f085.entrance.entering") and ev("__f085.entrance.view().brief")
    n = ev(FINISH)
    page.keyboard.up("KeyW")
    assert 34 <= n <= 37, n

    # 早按的動作作廢；特寫中按攻擊只會跳過，放開後才是攻擊
    ev("(() => { const p = __f085.fight.pc; p.hp = 0; p.dead = true; advance(200); })()")
    ev(OUTSIDE)
    page.keyboard.down("KeyW")
    page.keyboard.down("KeyQ")
    ev("(() => { const f = __f085; f.place(f.boss.x + Math.sin(f.boss.facing) * 30.05, f.boss.y + Math.cos(f.boss.facing) * 30.05, f.boss.facing + Math.PI); f.fight.pc.cd.dodge = .25; f.fight.dodge(0); window.kept = f.fight.early.act; })()")
    ev(WALK_IN)
    page.keyboard.up("KeyQ")
    was = ev("[kept, __f085.fight.early.act, __f085.entrance.entering, __f085.fight.pc.guarding]")
    assert was == ["dodge", None, True, False], was
    page.keyboard.up("KeyW")
    ev("advance(5)")
    if touch:
        page.touchscreen.tap(page.viewport_size["width"] / 2, page.viewport_size["height"] / 2)
    else:
        page.keyboard.down("KeyJ")
    ev("advance(2)")
    assert ev("[__f085.entrance.entering, !!__f085.fight.swing, __f085.fight.dash]") == [False, False, None]
    if not touch:
        page.keyboard.up("KeyJ")
    ev("advance(8)")
    assert not ev("!!__f085.fight.swing")
    page.keyboard.press("KeyJ")
    ev("advance(1)")
    assert ev("!!__f085.fight.swing"), "跳過後按攻擊沒有出招"

    # 特寫播到一半：開選單、換主角、切分頁（按住的鍵收不到放開）、被傳走，都不留下停住的鏡頭、介面或戰鬥
    def again():
        ev("(() => { const p = __f085.fight.pc; p.hp = 0; p.dead = true; advance(200); })()")
        ev(OUTSIDE)
        page.keyboard.down("KeyW")
        ev(WALK_IN)
        page.keyboard.up("KeyW")
        ev("advance(5)")
        assert ev("__f085.entrance.entering")

    clean = "(() => { const f = __f085; advance(2); const c = f.camera.position, s = f.state; return [f.entrance.entering, document.documentElement.classList.contains('burst-cinema-shown'), getComputedStyle(document.querySelector('#burst-cinema')).display, Math.hypot(c.x - s.x, -c.z - s.y) < s.dist + 1]; })()"
    back = [False, False, "none", True]
    again()
    ev("(() => { __f085.hud.toggleMap(true); advance(60); })()")
    assert ev("[__f085.hud.open, document.documentElement.classList.contains('burst-cinema-shown'), __f085.fight.tri.act]") == [True, False, None]
    ev("(() => { __f085.hud.toggleMap(false); advance(1); })()")
    assert 28 <= ev(FINISH) <= 36 and ev(clean) == back
    again()
    was = ev("__f085.hero.id")
    ev("__f085.switchHero(0)")
    ev(FINISH)
    assert ev("__f085.hero.id") != was and ev(clean) == back
    again()
    page.keyboard.down("KeyJ")
    ev("(() => { document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); advance(12); __f085.fight.attack(); })()")
    assert ev("!!__f085.fight.swing"), "切走分頁後攻擊一直沒有反應"
    page.keyboard.up("KeyJ")
    assert ev(clean) == back
    again()
    ev("(() => { const f = __f085; f.travel('nidrat'); advance(4); })()")
    assert ev(clean) == back and ev("__f085.fight.tri.engaged") is False
    ev("(() => { const a = [__f085.state.x, __f085.state.y]; window.from = a; })()")
    page.keyboard.down("KeyW")
    ev("advance(20)")
    page.keyboard.up("KeyW")
    assert ev("Math.hypot(__f085.state.x - from[0], __f085.state.y - from[1])") > .5
    assert most <= limit and after[unit] <= limit, f"{name} {hero}: {most} > {limit} {unit}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--hero", default="kirito", choices=["kirito", "asuna", "yuuki"])
    ap.add_argument("--shots", type=Path)
    args = ap.parse_args()
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)
    with Server(("127.0.0.1", 0), partial(Handler, directory=str(ROOT / "docs"))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(channel="msedge", args=["--use-angle=d3d11", "--enable-gpu"])
        for name, (width, height, unit, limit) in VIEWS.items():
            phone = name != "laptop"
            page = browser.new_context(viewport=dict(width=width, height=height), has_touch=phone, is_mobile=phone).new_page()
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(f"http://127.0.0.1:{server.server_port}/demos/floor-085/?nologin&all=1&dynres=0&quality={'phone' if phone else 'laptop'}&hero={args.hero}")
            wait_ready(page, entrance=True)
            page.evaluate(SETUP)
            check(page, name, unit, limit, args.shots, args.hero)
            assert not errors, errors
            page.context.close()
        browser.close()
        if args.shots:
            contact(args.shots, args.hero)
        server.shutdown()
    print("PASS floor 085 entrance")


if __name__ == "__main__":
    main()
