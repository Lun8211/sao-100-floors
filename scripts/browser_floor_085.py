"""第 85 層試玩 Playwright 煙霧測試與截圖。
python scripts/browser_floor_085.py [--shots DIR]
檢查：零 console error、零 404、LINK START 可 SKIP、各區可傳送、地圖與觸控搖桿可用。"""
import argparse
import json
import re
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


# 共用小遊戲尚未合併時，可用 F085_MINIGAMES=<目錄> 疊在 /shared/minigames/ 下，並以 ?minigames=1 打開生活技能
MG_DIR = os.environ.get("F085_MINIGAMES")


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".mjs": "text/javascript"}  # Windows 的預設是 text/plain，瀏覽器不收

    def log_message(self, *a):
        pass

    def translate_path(self, path):
        p = path.split("?")[0]
        if MG_DIR and p.startswith("/shared/minigames/"):
            return os.path.join(MG_DIR, p[len("/shared/minigames/"):])
        return super().translate_path(path)


class Server(ThreadingHTTPServer):
    request_queue_size = 128


# name, JS 擺位（__f085 為 f）, camYaw 偏移, pitch, dist, night
FOE = "(() => {{ const o = f.foes.list.filter((q) => q.kind === '{0}')[{1}]; f.place(o.x, o.y - 9, 0); }})()"
SHOTS = [
    ("01-plaza", "f.travel('nidrat')", 0.0, 0.28, 22, False),
    ("02-town-street", "f.place(-24, 26, -0.74)", 0.0, 0.3, 16, False),
    ("03-shop", "f.place(-17, 14, -Math.PI / 2)", 0.4, 0.22, 10, False),
    ("04-inn", "f.place(18, 18, Math.PI / 2)", -0.4, 0.22, 12, False),
    ("05-shroud-treefolk", FOE.format("treefolk", 0), 0.3, 0.2, 9, False),
    ("06-bounty-mushroom", FOE.format("mushroom", 1), 0.3, 0.25, 8, False),
    ("07-maze-treefolk", FOE.format("treefolk", 6), 0.3, 0.25, 10, False),
    ("08-lake-crab", FOE.format("freshcrab", 0), 0.3, 0.3, 8, False),
    ("09-lake-night", "f.place(140, 790, 0.15)", 0.0, 0.1, 8, True),
    ("10-passage-bridges", "f.place(100, 1035, 0)", 0.0, 0.3, 12, False),
    ("11-passage-crab", FOE.format("crab", 1), 0.3, 0.35, 9, False),
    ("12-grotto-gate", "f.place(13, 1249, -0.59)", -0.25, 0.25, 11, False),
    ("12b-grotto-inside", "f.travel('grotto')", 0.0, 0.3, 12, False),
    ("13-sluice", "f.travel('sluice')", 0.0, 0.6, 26, False),
    ("14-hall-boss", "f.place(-160 + 22 * 0.486, 1440 - 22 * 0.874, -0.507)", 0.35, 0.18, 12, False),
]


def wait_ready(page, url=None, entrance=False):
    """entrance：首領的進場特寫照常播；預設當作看過，不擋住其他檢查。等遊戲設 __f085.ready；冷啟動給 90 秒，逾時重新載入再等一次。"""
    for attempt in (0, 1):
        try:
            page.wait_for_function("window.__f085 && window.__f085.ready", timeout=90000)
            if not entrance:
                page.evaluate("__f085.entrance.known()")
            return
        except Exception:
            if attempt:
                raise
            page.goto(url) if url else page.reload()

def wait_game(page, seconds, until="false"):
    """等遊戲時間走 seconds 秒，或 until 先成立；牆鐘上限只防卡死，不受機器快慢影響。"""
    t0 = page.evaluate("__f085.gameTime")
    page.wait_for_function(f"(end) => __f085.gameTime > end || ({until})", arg=t0 + seconds, timeout=120000)


def phase3(page, out):
    """第三階段：對話與跳過、擊倒魔物、破壞右頭封印捲浪、Boss 擊破結算、石脊阻擋。"""
    ev = page.evaluate
    ev("__f085.store.reset()")
    page.goto(page.url.split("?")[0] + "?nologin&all=1&debug&quality=laptop&dynres=0" + ("&minigames=1" if MG_DIR else ""))
    wait_ready(page)
    # 對話：禾青 → 下一句 → 跳過；木桶取圖寫旗標
    ev("__f085.place(5, 16.5, 0)")
    page.wait_for_timeout(300)
    assert page.locator("#prompt.on").count() == 1, "no talk prompt near heqing"
    page.keyboard.press("KeyE")
    assert page.locator("#dialog.on").count() == 1
    first = page.locator("#dtext").inner_text()
    page.locator("#dnext").click()
    assert page.locator("#dtext").inner_text() != first, "next did not advance"
    if out:
        page.screenshot(path=str(out / "20-dialog-heqing.png"))
    page.locator("#dskip").click()
    assert page.locator("#dialog.on").count() == 0, "skip did not close dialog"
    ev("__f085.place(-35, 47.5, 0)")
    page.wait_for_timeout(300)
    page.keyboard.press("KeyE")
    page.locator("#dskip").click()
    assert ev("__f085.quest.flag('flag_f085_route_taken')"), "route flag not set"
    assert "route_taken" in ev("(__f085.store.flush(), localStorage.getItem('floor-085:save'))")
    # 湖畔改圖：選錯可重選
    ev("__f085.quest.reachNode('lake'); for (const k of ['flowers','stone']) __f085.quest.interact(k)")
    ev("__f085.place(125, 875, 0)")
    page.wait_for_timeout(300)
    page.keyboard.press("KeyE")
    page.locator("#dskip").click()
    page.locator('#dchoices button[data-choice="0"]').click()
    page.locator("#dskip").click()
    assert page.locator('#dchoices button[data-choice="1"]').count() == 1, "no retry after wrong choice"
    if out:
        page.screenshot(path=str(out / "21-lake-choice.png"))
    page.locator('#dchoices button[data-choice="1"]').click()
    page.locator("#dskip").click()
    assert ev("__f085.quest.flag('flag_f085_lights_read')")
    # 石脊：未開時主槽擋路
    assert ev("(() => { const S = __f085.story; return __f085.blocked(S.blockFull.cx, S.blockFull.cy); })()"), "channel not blocking"
    # 擊倒一隻蕈菇
    ev("(() => { const f = __f085, o = f.foes.list.find((q) => q.kind === 'mushroom'); f.place(o.x, o.y - 2.5, 0); f.state.camYaw = 0; f.state.pitch = .3; f.state.dist = 8; })()")
    k0 = ev("__f085.fight.kills")
    # R26 打擊感：第一下命中後魔物白閃、hit-stop 並被擊退
    ev("window.__hm = __f085.foes.list.find((q) => q.kind === 'mushroom' && Math.hypot(q.x - __f085.state.x, q.y - __f085.state.y) < 6); window.__hp0 = [__hm.x, __hm.y]")
    # 魔物會遊走：按 J 前重新貼近並面向牠，確認在揮砍距離內
    ev("(() => { const f = __f085, o = window.__hm; f.place(o.x, o.y - 2.5, 0); f.state.camYaw = 0; })()")
    assert ev("Math.hypot(__hm.x - __f085.state.x, __hm.y - __f085.state.y) < 3"), "target drifted out of range"
    ev("window.__fl = 0; (function w() { if (window.__hm.flash > 0) window.__fl = 1; if (!window.__fl) requestAnimationFrame(w); })()")
    page.keyboard.press("KeyJ")
    wait_game(page, 1.5, "window.__fl === 1 && __hm.hp < __hm.max && !!(__hm.white && __hm.white.materials.length)")
    fb = ev("[!!(__hm.white && __hm.white.materials.length), window.__fl === 1, __hm.hp < __hm.max]")
    assert all(fb), f"no hit feedback {fb}"
    for _ in range(40):  # 一般魔物改為約十下倒（原本五、六下），每一下還會被打退一點：給足時間，離遠了就走回去
        ev("(() => { const f = __f085, o = window.__hm; if (Math.hypot(o.x - f.state.x, o.y - f.state.y) > 2.6) { f.place(o.x, o.y - 2.2, 0); f.state.camYaw = 0; } })()")
        page.keyboard.press("KeyJ"); wait_game(page, 0.25, f"__f085.fight.kills > {k0}")
        if ev("__f085.fight.kills") > k0:
            break
    assert ev("__f085.fight.kills") > k0, "could not kill a mushroom"
    if out:
        page.screenshot(path=str(out / "22-foe-kill.png"))
    # Boss：破右頭後無捲浪；擊破→碎片→結算→出口
    ev("(() => { const q = __f085.quest; ['flag_f085_flow_traced','flag_f085_ridge_open'].forEach((f) => q.set(f)); q.s.step = 5; __f085.story.syncSluice(true); __f085.story.paintTracker(); })()")
    ev("__f085.place(-160 + 14 * 0.486, 1440 - 14 * 0.874, -0.507); __f085.state.camYaw += 0.3; __f085.state.pitch = .25; __f085.state.dist = 14")
    page.wait_for_timeout(600)
    assert ev("__f085.fight.tri.engaged")
    ev("(() => { const t = __f085.fight.tri; t.hp = t.barSize * 3 - 1; __f085.fight.bossResult(t.damage(t.heads.R.hp, 'R')); __f085.fight.pc.hp = 1e9; })()")
    waves = ev("""new Promise((res) => { let n = 0; const t0 = performance.now(); const id = setInterval(() => { const t = __f085.fight.tri;
        if (t.act && t.act.type === 'wave') n++; if (performance.now() - t0 > 9000) { clearInterval(id); res(n); } }, 100); })""")
    assert waves == 0, "wave charged while right head broken"
    assert ev("__f085.fight.tri.sealed")
    if out:
        page.screenshot(path=str(out / "23-boss-sealed.png"))
    ev("(() => { const f = __f085.fight; f.bossResult(f.tri.damage(f.tri.hp, 'body')); })()")
    wait_game(page, 12, "!!document.querySelector('#result.on')")
    assert page.locator("#result.on").count() == 1, "no result after the boss fell"
    assert ev("__f085.quest.flag('flag_f085_trihead_defeated') && __f085.boss.g.userData.gone")
    if out:
        page.screenshot(path=str(out / "24-boss-result.png"))
    page.locator("#result-close").click()
    assert "exit" in ev("__f085.quest.available()")


def group_photo(page, perf, key, where, out=None, shot=None, press=True):
    """合照（S37）：按 P（或呼叫 open）拍一張，量擺姿勢時的繪製次數與面數，關閉後回到原狀。"""
    page.evaluate(f"(() => {{ const f = __f085; {where}; }})()")
    page.wait_for_timeout(1500)
    page.evaluate("delete window.__groupPhoto")
    if press:
        page.keyboard.press("KeyP")
    else:
        page.evaluate("__f085.photo.open()")
    page.wait_for_function("__f085.photo.phase === 'pose' || __f085.photo.phase === 'hold'", timeout=20000)
    page.wait_for_timeout(500)
    perf[key] = page.evaluate("__f085.perf()")
    page.wait_for_function("!!window.__groupPhoto && __f085.photo.phase === 'preview'", timeout=20000)
    g = page.evaluate("({solo: __groupPhoto.solo, w: __groupPhoto.width, pose: __groupPhoto.pose, cast: __f085.scene.children.filter((o) => !o.isLight && o.name.startsWith('GroupPhoto ')).length})")
    assert g["w"] > 0 and g["pose"] == "cross", f"group photo failed {g}"
    if out and shot:
        page.screenshot(path=str(out / shot))
    page.evaluate("__f085.photo.close()")
    page.wait_for_function("__f085.photo.phase === 'idle'", timeout=15000)
    assert page.evaluate("__f085.scene.children.filter((o) => !o.isLight && o.name.startsWith('GroupPhoto ')).length") == 0, "companions left behind"
    return g


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--shots")
    ap.add_argument("--hero", default="kirito", help="開場主角：kirito／asuna／yuuki")
    args = ap.parse_args()
    srv = Server(("127.0.0.1", 0), partial(Handler, directory=str(ROOT / "docs")))
    Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}/demos/floor-085/"
    pick = "" if args.hero == "kirito" else f"hero={args.hero}&"
    errors, perf = [], {}
    out = Path(args.shots) if args.shots else None
    if out:
        out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="msedge", args=["--use-angle=d3d11", "--enable-gpu"])
        page = b.new_page(viewport={"width": 1280, "height": 720})
        page.on("console", lambda m: m.type == "error" and errors.append(m.text))
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("response", lambda r: r.status >= 400 and errors.append(f"{r.status} {r.url}"))
        mg_requests = []
        page.on("request", lambda r: "/shared/minigames/" in r.url and mg_requests.append(r.url))
        # LINK START + SKIP
        page.goto(base)
        # 一出現就在頁面內按下：機器忙時登入動畫可能先自己播完，外部點擊會來不及
        page.wait_for_function("() => { const b = document.querySelector('.sao-ls-skip'); b?.click(); return !!b; }", timeout=15000)
        wait_ready(page)
        page.keyboard.down("KeyW"); wait_game(page, 0.8); page.keyboard.up("KeyW")
        moved = page.evaluate("Math.hypot(__f085.state.x, __f085.state.y - 14)")
        assert moved > 2, f"W did not move player ({moved})"
        page.goto(base + "?" + pick + "nologin&all=1&debug&quality=laptop&dynres=0" + ("&minigames=1" if MG_DIR else ""))
        wait_ready(page)
        # 每幀看一次，記下開場字幕真的顯示在畫面上時的內容，與它離進入戰鬥多久（遊戲時間）
        page.evaluate("""(() => { const el = document.getElementById('subtitle'), w = window.__opening = { engaged: null, text: '', after: null }; (function look() {
          const f = __f085; if (w.engaged === null && f.fight.tri.engaged) w.engaged = f.gameTime;
          if (w.engaged !== null && el.classList.contains('on') && f.bossLines.cur && f.bossLines.cur.group === 'opening') { w.text = el.textContent; w.after = f.gameTime - w.engaged; return; }
          requestAnimationFrame(look); })(); })()""")
        for name, node, yaw, pitch, dist, night in SHOTS:
            page.evaluate(f"""(() => {{ const f = __f085; {node}; f.setNight({str(night).lower()});
              f.state.camYaw += {yaw}; f.state.pitch = {pitch}; f.state.dist = {dist}; }})()""")
            page.wait_for_timeout(1600)
            perf[name] = page.evaluate("__f085.perf()")
            if out:
                page.screenshot(path=str(out / f"{name}.png"))
        # Boss：接近時咆哮、H 鍵破壞右頭（交戰中）→ 封印捲浪
        assert page.evaluate("__f085.boss.roars") >= 1, "boss did not roar on approach"
        page.wait_for_function("__opening.text || (__opening.engaged !== null && __f085.gameTime - __opening.engaged > 2)", timeout=120000)
        opening = page.evaluate("__opening")
        assert opening["text"] and opening["after"] <= 2, f"boss opening subtitle missing {opening}"
        if out:
            page.screenshot(path=str(out / "14b-boss-subtitle.png"))
        assert page.evaluate("__f085.fight.tri.engaged"), "boss not engaged in hall"
        page.keyboard.press("KeyH")
        page.wait_for_timeout(500)
        assert page.evaluate("__f085.boss.hidden.R && __f085.fight.tri.sealed"), "right head not broken/sealed"
        if out:
            page.screenshot(path=str(out / "15-hall-boss-righthead-off.png"))
        # 斷過的頭長回來要看得見（三顆都量骨頭的大小，時間用遊戲自己的步進）
        sizes = page.evaluate("""() => { const b = __f085.boss, off = Object.keys(b.hidden).filter((k) => b.hidden[k]), out = {};
          for (const k of ['L', 'M', 'R']) { b.setHead(k, false); b.update(1 / 60, b.x, b.y - 20, __f085.camera.position); b.setHead(k, true); }
          for (let i = 0; i < 300; i++) b.update(1 / 60, b.x, b.y - 20, __f085.camera.position);
          for (const k of ['L', 'M', 'R']) out[k] = b.head[k].scale.x;
          for (const k of off) b.setHead(k, false); return out; }""")
        assert all(abs(v - 1) < 0.01 for v in sizes.values()), f"regrown heads are not shown {sizes}"
        page.evaluate("__f085.travel('nidrat')")
        page.wait_for_timeout(600)
        assert not page.evaluate("__f085.fight.tri.engaged || __f085.boss.hidden.R"), "boss not reset after leaving"
        phase3(page, out)
        # 碰撞：建築牆與柱擋住玩家，門口與主線不擋
        page.evaluate("__f085.place(2.4, 12, Math.PI)")
        page.keyboard.down("KeyW"); page.wait_for_timeout(2500); page.keyboard.up("KeyW")
        gy = page.evaluate("__f085.state.y")
        assert gy > 0.8, f"walked through the gate pillar (y={gy})"
        tags = page.evaluate("(() => { const s = new Set(); for (const l of __f085.collider.grid.values()) for (const o of l) s.add(o.tag); return [...s]; })()")
        for t in ("gate", "shop", "inn", "house-a", "grotto", "bridge", "tree", "pillar", "boss"):
            assert t in tags, f"no colliders tagged {t}"
        anims = page.evaluate("__f085.foes.list.filter((q) => q.cur && q.cur.isRunning()).length")
        assert anims >= 3, f"foe animations not running ({anims})"
        # 鏡頭：魔物站在鏡頭與玩家之間時，鏡頭距離應縮短（共用 follow-camera 膠囊）
        cam = page.evaluate("""(async () => {
          const f = __f085, s = f.state, raf = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          f.travel('passage'); await raf(); s.pitch = 0.15; s.dist = 9; s.camYaw = 0; s.yaw = 0;
          const d0 = () => f.camera.position.distanceTo({ x: s.x, y: f.camera.position.y, z: -s.y });
          await raf(); const free = d0();
          const foe = f.foes.list.find((q) => q.kind === 'treefolk') || f.foes.list[0];
          const saved = { x: foe.x, y: foe.y, vis: foe.g.visible };
          let blocked = 0;
          for (let i = 0; i < 4; i++) { foe.x = s.x; foe.y = s.y - 4.5; foe.g.visible = true; await raf(); blocked = d0(); }
          foe.x = saved.x; foe.y = saved.y; foe.g.visible = saved.vis;
          return { free, blocked, kind: foe.kind };
        })()""")
        assert cam["blocked"] < cam["free"] - 1.5, f"camera did not pull in for foe {cam}"
        # 掉落：擊倒魔物後地上出現掉落物，走近自動拾取、播拾取音效，日誌背包列出並有圖示
        lt = page.evaluate("""(async () => { const f = __f085, raf = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          const foe = f.foes.list.find((q) => q.st !== 'dead'); const orig = Math.random; Math.random = () => 0.01;
          const before = f.sfx.count; f.place(foe.x + 6, foe.y, 0); await raf(); f.fight.killFoe(foe); Math.random = orig;
          const onGround = f.loot.items.length; await raf(); const vis = f.loot.mesh.visible; while (f.loot.items.some((it) => it.t <= 0.5)) await raf(); // 等遊戲時間，慢的機器也一樣
          for (const it of [...f.loot.items]) { f.place(it.x, it.y, 0); await raf(); }
          return { onGround, vis, left: f.loot.items.length, bag: f.bag.list().length, sfx: f.sfx.count - before, kind: foe.kind }; })()""")
        assert lt["onGround"] >= 3 and lt["vis"] and lt["left"] == 0 and lt["bag"] >= 3 and lt["sfx"] >= 3, f"loot {lt}"
        # 任務日誌：O 開啟，列出主線與已接支線
        page.keyboard.press("KeyO"); page.wait_for_timeout(200)
        assert page.locator("#journal.on").count() == 1, "journal did not open"
        assert page.locator('#journal section[data-quest="main"]').count() == 1, "main quest missing from journal"
        assert page.locator('#journal ul.bag li img').count() >= 3, "bag icons missing from journal"
        page.wait_for_function("[...document.querySelectorAll('#journal ul.bag img')].every((i) => i.complete)", timeout=5000)
        assert page.evaluate("[...document.querySelectorAll('#journal ul.bag img')].every((i) => i.naturalWidth === 128)"), "bag icon images failed to load"
        if out:
            page.screenshot(path=str(out / "25-journal.png"))
        page.locator('#journal .jtabs button[data-tab="codex"]').click(); page.wait_for_timeout(150)
        assert page.locator("#journal ul.codex li").first.get_attribute("data-codex"), "codex must open on a discovered entry"
        cx = page.evaluate("""[...document.querySelectorAll('#journal .cxchips button')].map((b) => b.dataset.jump).map((k) => { document.querySelector(`#journal [data-jump=${k}]`).click(); return [document.querySelectorAll('#journal ul.codex li').length, document.querySelectorAll('#journal ul.codex li:not(.locked)').length]; })""")
        assert len(cx) == 8 and sum(c[1] for c in cx) >= 3 and all(c[0] - c[1] <= 1 for c in cx), f"codex entries {cx}"
        jump = page.evaluate("(() => { const b = document.querySelector('#journal .cxchips button[data-jump=\"goods\"]'); b.click(); const h = document.getElementById('cx-goods').getBoundingClientRect(), l = document.getElementById('journal').getBoundingClientRect(); return [h.top - l.top, l.bottom - h.bottom]; })()")
        assert jump[0] >= 0 and jump[1] >= 0, f"codex chip did not bring heading into view {jump}"
        if out:
            page.screenshot(path=str(out / "26-codex.png"))
        page.locator('#journal .jtabs button[data-tab="quests"]').click()
        page.keyboard.press("KeyO"); page.wait_for_timeout(100)
        assert page.locator("#journal.on").count() == 0, "journal did not close"
        assert page.evaluate("__f085.sfx.play('click') !== undefined"), "sfx missing"
        npc = page.evaluate("""(() => { const s = __f085.story; const n = s.npcs.heqing;
          return { pose: n.pose, morphs: n.morphs.length, folk: Object.fromEntries(s.folk.map((f) => [f.def.id, f.pose])), src: Object.values(s.npcs).every((q) => q.acts.Talk) }; })()""")
        assert npc["pose"] == "Idle" and npc["morphs"] > 0 and npc["src"], f"npc model not wired {npc}"
        assert npc["folk"] == {"vendor": "Idle", "fisher": "Idle", "child": "Walk"}, f"townsfolk poses {npc}"
        # 街坊：三人都能搭話，說話時播 Talk，結束後回到原本動作
        for fid in ("vendor", "fisher", "child"):
            r = page.evaluate(f"""(async () => {{ const s = __f085.story, f = s.folk.find((q) => q.def.id === '{fid}');
              const raf = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
              const x = f.g.position.x, y = -f.g.position.z; __f085.place(x + 1.5, y, 0); await raf(); await raf();
              const near = s.near; s.interact(); await raf();
              const pe = document.getElementById('dportrait'); const out = {{ near, open: s.open, pose: f.pose, who: document.getElementById('dwho').textContent, pic: pe.classList.contains('on') && pe.complete && pe.naturalWidth === 256 ? pe.src : (pe.classList.contains('on') ? pe.src : '') }};
              s.skip(); await raf(); out.after = f.pose; return out; }})()""")
            assert r["near"] == fid and r["open"] and r["pose"] == "Talk" and r["who"], f"local {fid} not talkable {r}"
            assert r["pic"] and f"/portraits/{fid}_" in r["pic"], f"portrait missing for {fid} {r}"
            assert r["after"] == "Idle", f"local {fid} pose after talk {r}"
        # 商販：聊完開店；點購買扣 Col、進背包、換台詞；關店後收到告別句
        r = page.evaluate("""(() => { const f = __f085, u = f.shopUI, open = u.open, c0 = f.wallet.col(), n0 = f.bag.count('f085_vendor_salt');
          document.querySelector('#shoplist li[data-buy="f085_vendor_salt"] button').click();
          const out = { open, paid: c0 - f.wallet.col(), got: f.bag.count('f085_vendor_salt') - n0, line: document.getElementById('shopline').textContent,
            pic: document.getElementById('shopportrait').src, rows: document.querySelectorAll('#shoplist li[data-buy]').length };
          u.toggle(false); out.closed = !u.open; return out; })()""")
        assert r["open"] and r["paid"] == 60 and r["got"] == 1 and r["rows"] == 10 and "vendor_smile" in r["pic"] and r["closed"] and r["line"], f"vendor shop {r}"
        # 生活技能：有共用小遊戲才放採集點；釣、採、礦、煉金各試一處（自動完成）並確認進背包
        page.wait_for_function("__f085.life.ready !== undefined", timeout=20000)
        has_mg = page.evaluate("__f085.life.ready")
        flag_on = bool(MG_DIR) or "minigames: true" in (ROOT / "docs/demos/floor-085/data.js").read_text(encoding="utf8")
        assert bool(has_mg) == flag_on, f"life skills flag {has_mg} vs expected {flag_on}"
        if not flag_on:
            assert not mg_requests, f"minigames requested while off: {mg_requests[:3]}"
            assert page.evaluate("__f085.life.spots.length") == 0, "life spots shown while off"
        if has_mg:
            for kind in ("fishing", "herbs", "mining", "alchemy"):
                r = page.evaluate(f"""(async () => {{ const f = __f085, s = f.life.spots.find((q) => q.kind === '{kind}'); f.quest.set('flag_f085_ridge_open');
                  if (s.kind === 'alchemy') for (const id of f.LIFE_DATA.alchemy[0].order) f.bag.add(id, 1);
                  if (s.kind === 'mining' && !f.tools.usable('pick')) {{ f.bag.add('f085_vendor_pick', 1); f.tools.gained('pick'); }}
                  f.place(s.x + 1.2, s.y, 0); const raf = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); await raf(); await raf();
                  await new Promise((r) => setTimeout(r, 700)); const before = JSON.stringify(f.bag.inv.toJSON()), st = f.life.start(); if (st.ok) {{ st.game.autoComplete('good'); await raf(); if (f.life.game) f.life.finish(st.game.result()); }}
                  return {{ near: f.life.near === s, ok: st.ok, changed: before !== JSON.stringify(f.bag.inv.toJSON()), open: f.life.open }}; }})()""")
                assert r["near"] and r["ok"] and r["changed"] and not r["open"], f"life {kind} {r}"
        # 藥水：按 1 扣一瓶並進冷卻，回復持續；冷卻中按 2 不扣
        page.keyboard.press("Escape")
        r = page.evaluate("""(async () => { const f = __f085; f.bag.add('f085_vendor_dew', 1); f.bag.add('f085_vendor_amber', 1); f.fight.pc.hp = 1000;
          const n0 = f.bag.count('f085_vendor_dew'), a0 = f.bag.count('f085_vendor_amber');
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit1' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Digit1' }));
          await new Promise((r) => setTimeout(r, 1500));
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit2' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Digit2' }));
          return { used: n0 - f.bag.count('f085_vendor_dew'), amber: a0 - f.bag.count('f085_vendor_amber'), cd: f.potions.cooldown, hp: f.fight.pc.hp }; })()""")
        assert r["used"] == 1 and r["amber"] == 0 and r["cd"] > 25 and r["hp"] > 1000, f"potion {r}"
        shoes = "(() => { const v = {}; __f085.story.npcs.cenzhou.g.traverse((o) => { if (o.name === 'Shoe_R_Light' || o.name === 'Boot_R') v[o.name] = o.visible; }); return v; })()"
        assert page.evaluate(shoes) == {"Shoe_R_Light": True, "Boot_R": False}, f"default shoes {page.evaluate(shoes)}"
        page.evaluate("""(async () => { const q = __f085.quest, s = __f085.story; q.set('flag_f085_lights_read');
          if (q.side('two-left-shoes') === 'unknown') await q.log.accept(85, 'two-left-shoes');
          for (const st of ['prints', 'shoe', 'deliver']) if (q.sideNext('two-left-shoes')?.id === st) q.sideStep('two-left-shoes', st);
          await q.claimed; s.syncShoes(); })()""")
        assert page.evaluate(shoes) == {"Shoe_R_Light": False, "Boot_R": True}, f"shoes not swapped {page.evaluate(shoes)}"
        url = page.url
        page.reload(); wait_ready(page)
        assert page.evaluate(shoes) == {"Shoe_R_Light": False, "Boot_R": True}, "shoes not swapped after reload"
        page.evaluate("__f085.setNight(false); __f085.travel('maze')")
        page.wait_for_timeout(400)
        if out:
            page.screenshot(path=str(out / "16-minimap-hud.png"))
        page.keyboard.press("KeyM")
        page.wait_for_timeout(300)
        assert page.locator("#mapview.on").count() == 1
        if out:
            page.screenshot(path=str(out / "17-fullmap.png"))
        page.locator('#travel button[data-node="passage"]').click()
        page.wait_for_timeout(300)
        near = page.evaluate("Math.hypot(__f085.state.x-100, __f085.state.y-1120)")
        assert near < 20, f"fast travel failed {near}"
        # R22 QA：傳送到流水迴廊不可落在碰撞框裡（橋面曾整片擋住而卡死）
        assert not page.evaluate("__f085.blocked(__f085.state.x, __f085.state.y)"), "passage travel point is inside a collider"
        # R24：絞盤擋人；旅店櫃台：受傷後住一晚扣 Col、HP 回滿、復活點回主城
        assert page.evaluate("(() => { const o = []; __f085.scene.traverse((q) => { if (q.name === 'p2-winch' && !o.length) { const e = q.instanceMatrix.array; for (let i = 0; i < q.count; i++) o.push(__f085.blocked(e[i*16+12], -e[i*16+14])); } }); return o.length > 0 && o.every(Boolean); })()"), "sluice winch has no collider"
        inn = page.evaluate("""(() => { const f = __f085, S = f.story; f.fight.pc.hp = 300; f.state.lastNode = 'lake'; const c0 = f.wallet.col();
          f.place(25.5 + 1, 18, 0); return c0; })()""")
        page.wait_for_timeout(400)
        assert page.locator("#prompt.on").count() == 1, "no inn prompt at the counter"
        page.keyboard.press("KeyE"); page.wait_for_timeout(150)
        for _ in range(6):
            if page.locator('#dchoices button[data-choice="0"]').count(): break
            page.locator("#dnext").click() if page.locator("#dnext").is_visible() else None; page.wait_for_timeout(100)
        page.locator('#dchoices button[data-choice="0"]').click(); page.wait_for_timeout(150)
        after = page.evaluate("[__f085.wallet.col(), __f085.fight.pc.hp, __f085.state.lastNode, __f085.store.flush()]")
        assert after[0] < inn and after[1] >= 1500 and after[2] == "nidrat" and after[3], f"inn rest failed {inn} -> {after}"
        for _ in range(6):
            if page.locator("#dialog.on").count() == 0: break
            page.locator("#dskip").click(); page.wait_for_timeout(100)
        assert page.locator("#dialog.on").count() == 0, "inn dialog did not close"

        # 合照：廣場三人合照（P 鍵、頂列相機鈕）；15 公尺內有魔物時不能拍
        assert page.locator("nav.hf .gp-desk").count() == 1, "camera button missing"
        g = group_photo(page, perf, "photo-plaza", "f.travel('nidrat')", out, "20-photo-plaza.png")
        assert not g["solo"] and g["cast"] == 2, f"plaza photo not a group {g}"
        page.evaluate("(() => { const f = __f085, o = f.foes.list.find((q) => q.st !== 'dead'); f.place(o.x, o.y - 8, 0); })()")
        foe_near = "(() => { const near = (q) => q.st !== 'dead' && q.g.visible && Math.hypot(q.x - __f085.state.x, q.y - __f085.state.y) < 15; return __f085.foes.list.some(near); })()"
        wait_game(page, 5, foe_near)
        assert page.evaluate(foe_near), "no visible foe within 15 m to test against"
        assert page.evaluate("__f085.photo.open()") is False or page.evaluate("__f085.photo.phase") == "idle", "photo allowed near a foe"
        page.evaluate("__f085.travel('nidrat')")

        # 手機：觸控搖桿
        ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
        m = ctx.new_page()
        m.on("pageerror", lambda e: errors.append("mobile " + str(e)))
        m.on("console", lambda x: x.type == "error" and errors.append("mobile " + x.text))
        # 手機預設是和第 24 層同一套共用外框（圓形鈕列、角色名框、搖桿、圓形技能鍵）；?hud=shared 才是 aincrad-hud
        m.goto(base + "?" + pick + "nologin&quality=phone&dynres=0")
        wait_ready(m)
        assert m.evaluate("document.documentElement.dataset.hud") is None, "aincrad-hud should be off by default"
        assert m.evaluate("document.documentElement.dataset.hudFrame") == "85F", "shared frame not built"
        for sel in ("#hero", "#stick", "nav.hf #night", "nav.hf #openJournal", "nav.hf #atlas", "nav.hf #switch", "#minimap canvas", "aside.hf #summary"):
            assert m.locator(sel).count() == 1, f"frame part missing: {sel}"
        # R25：觸控按鈕至少 44px
        small = m.evaluate("[...document.querySelectorAll('nav.hf .round, #combat button, #hero')].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect()).filter((r) => r.height < 44 || r.width < 44).length")
        assert small == 0, f"{small} touch buttons under 44px"
        # 切換主角：第 24 層同款的切換鈕；點下一位後位置、朝向、血量不變
        m.evaluate("(() => { const f = __f085; f.place(3, 20, 1.2); f.fight.pc.hp = 900; })()")
        m.wait_for_timeout(300)
        before = m.evaluate("[__f085.hero.id, __f085.state.x, __f085.state.y, __f085.state.yaw, __f085.fight.pc.hp]")
        box = m.locator("#switch").bounding_box(); m.touchscreen.tap(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        m.wait_for_function(f"__f085.hero.id !== '{before[0]}'", timeout=20000)
        after = m.evaluate("[__f085.hero.id, __f085.state.x, __f085.state.y, __f085.state.yaw, __f085.fight.pc.hp]")
        assert after[1:] == before[1:], f"hero switch moved player {before} -> {after}"
        m.wait_for_function("document.getElementById('hero').textContent === __f085.hero.name", timeout=5000)
        # 對話時收起搖桿與動作鍵
        m.evaluate("document.getElementById('dialog').classList.add('on')")
        assert m.evaluate("getComputedStyle(document.getElementById('stick')).visibility") == "hidden", "joystick visible under dialog"
        m.evaluate("document.getElementById('dialog').classList.remove('on')")
        box = m.locator("#stick").bounding_box()
        cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        m.mouse.move(cx, cy); m.mouse.down(); m.mouse.move(cx, cy - 50); m.wait_for_timeout(900); m.mouse.up()
        mv = m.evaluate("Math.hypot(__f085.state.x - 3, __f085.state.y - 20)")
        assert mv > 2, f"joystick did not move ({mv})"
        perf["mobile-plaza"] = m.evaluate("__f085.perf()")
        # ?hud=shared：aincrad-hud 的隊伍頭像三位，外框的搖桿與技能鍵讓出來
        m.goto(base + "?" + pick + "nologin&quality=phone&dynres=0&hud=shared")
        wait_ready(m)
        assert m.evaluate("document.documentElement.dataset.hud") == "shared", "shared touch HUD not loaded"
        assert m.locator(".th-pm").count() == 3, "party buttons missing"
        assert not m.locator("#stick").is_visible(), "frame stick shown under aincrad-hud"
        m.goto(base + "?" + pick + "nologin&quality=phone&dynres=0")
        wait_ready(m)
        if out:
            m.screenshot(path=str(out / "18-mobile-plaza.png"))
        for nd in ("shroud", "bounty", "maze", "lake", "passage", "grotto", "sluice", "hall"):
            m.evaluate(f"__f085.travel('{nd}')")
            m.wait_for_timeout(700)
            perf[f"mobile-{nd}"] = m.evaluate("__f085.perf()")
            if out and nd in ("shroud", "lake", "hall"):
                m.screenshot(path=str(out / f"19-mobile-{nd}.png"))
        # 希爾文：開石脊後走近石脊 → 首次俯衝 → 停棲；兩個旗標之一與圖鑑解鎖、可互動
        m.evaluate("(() => { const f = __f085; f.quest.set('flag_f085_ridge_open'); f.quest.save(); f.story.syncSluice(true); f.travel('sluice'); })()")
        m.wait_for_function("!!__f085.sylvern.g", timeout=20000)
        t0 = m.evaluate("(() => { const f = __f085, S = f.sylvern; f.place(S.P.c.x + 2, -S.P.c.z - 5, 0); return f.gameTime; })()")
        # 以遊戲時間計：回聲 1 秒加飛行 6.4 秒，10 秒內要停好；牆鐘上限只防卡死，不受機器快慢影響
        m.wait_for_function("(t0) => __f085.sylvern.mode === 'perch' || __f085.gameTime - t0 > 10", arg=t0, timeout=180000)
        mode, took = m.evaluate("(t0) => [__f085.sylvern.mode, __f085.gameTime - t0]", t0)
        assert mode == "perch", f"sylvern not perched after {took:.1f}s of game time (mode {mode})"
        sy = m.evaluate("[__f085.quest.flag('flag_f085_sylvern_seen'), __f085.quest.unlocked('monsters', 'sylvern'), __f085.quest.available().includes('sylvernPerch')]")
        assert sy == [True, True, True], f"sylvern swoop: {sy}"
        perf["mobile-sluice-sylvern"] = m.evaluate("__f085.perf()")
        # 合照（手機）：湖畔、廣場、流水迴廊都是三人（鎮民離場、成批小物件只留鏡頭內的），面數由下方 50k 檢查把關
        g = group_photo(m, perf, "mobile-photo-lake", "f.travel('lake')", out, "21-mobile-photo-lake.png", press=False)
        assert not g["solo"], "phone lake photo should be a group"
        g = group_photo(m, perf, "mobile-photo-plaza", "f.travel('nidrat')", out, "22-mobile-photo-plaza.png", press=False)
        assert not g["solo"], "phone plaza photo should be a group"
        g = group_photo(m, perf, "mobile-photo-passage", "f.place(100, 1035, 0)", out, "23-mobile-photo-passage.png", press=False)
        assert not g["solo"], "phone passage photo should be a group"
        # perf() 是整幀的數字：陰影、場景與後製都算（post.js 每幀歸零一次）
        assert page.evaluate("__f085.renderer.info.autoReset") is False, "perf() would miss the shadow pass"
        over = {k: v["triangles"] for k, v in perf.items() if k.startswith("mobile") and v["triangles"] > 50000}
        busy = {k: v["calls"] for k, v in perf.items() if not k.startswith("mobile") and v["calls"] > 110}
        assert not busy, f"desktop views over 110 draw calls (whole frame): {busy}"
        assert not over, f"phone views over 50k triangles (whole frame): {over}"
        b.close()
    srv.shutdown()
    print(json.dumps(perf, ensure_ascii=False, indent=1))
    if errors:
        print("ERRORS:", *errors, sep="\n  ")
        raise SystemExit(1)
    print("browser_floor_085: OK")


if __name__ == "__main__":
    main()
