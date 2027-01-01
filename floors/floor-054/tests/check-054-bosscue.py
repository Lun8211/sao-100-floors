# MIT · ai_assisted: true · human_reviewed: true
"""王房方位提示實驗（網址加 ?bosscue=1 才啟用，預設關閉）。Requires Playwright and Chromium, not used in production.

各欄分開，不可混為一談：
  注入  存檔：在同源空白頁用 journey.js 寫入「已簡報、選小雨、已過雙扉、進王房」的進度與隊伍人數，直接從王房入口開始。
        伺服器回傳 game.js 時只在記憶體多掛一行 window.__f054={camera,battle}，給測試自己的判定用（held 是遊戲自己的暫停條件，hurt 只給 wipe 用）。失焦是合成的 blur／focus 事件。
  實走  進王房後全用真實按鍵（S 退到南門、方向鍵轉身、R 回正、W 前進、F 退出）。walk 另從新檔照 check-demo.py 的 raid 走法打到通關。
  判定  遊戲每畫完一格記一列：時間、座標、yaw、王胸口在最終相機裡的位置（測試自己用相機矩陣算，不經產品模組）、
        畫面上的提示、對話、與其他 HUD 的重疊。不是戰鬥或平衡驗證。

    python check-054-bosscue.py --gpu --out <目錄>            # 2／6／36 人 × 寬窗、窄窗，再加未開旗標與倒下
    python check-054-bosscue.py --gpu --only walk --out <目錄>   # 從新檔打到通關，看全程有沒有殘留
    python check-054-bosscue.py --gpu --only walk --turn-away --out <目錄>   # 末段用滑鼠背對王，亮著提示打贏，再回舞廳
    python check-054-bosscue.py --gpu --only layout --out <目錄>   # 左、右、下各 17 種尺寸
    python check-054-bosscue.py --gpu --docs <原版 docs> --repro --out <目錄>   # 不啟用、不斷言，只記錄王離畫的時間
"""
import argparse
import importlib.util
import json
import math
import re
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

HERE = Path(__file__).resolve().parent
FLOOR = "/demos/floor-054/"
SOFT = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
HARD = ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"]
STATE = "JSON.parse(document.querySelector('#world')?.dataset.metrics||'{}')"
VIEWS = {"wide": (960, 540), "narrow": (480, 800), "hd": (1280, 720), "fhd": (1920, 1080)}
RECTS = """()=>Object.fromEntries(['#bossCue','#use','#boss','#formation','#player','#actions','#place','#toast','#recenter','#stick','#controls','#markers>*']
  .flatMap(s=>[...document.querySelectorAll(s)].filter(o=>!o.hidden&&!o.closest('[hidden]')&&getComputedStyle(o).display!=='none')
    .map((o,i)=>{const r=o.getBoundingClientRect();return [s+(i?i:''),[r.left,r.top,r.right,r.bottom].map(Math.round)]})))"""
ANCHOR = "  const v1=new T.Vector3(),v2=new T.Vector3();\n"
# 注入。與 check-054-transactions.py 的 REPLAY 同一種寫法，停在進王房那一筆。
SEED = """async size=>{
  const j=await (await import('/demos/floor-054/journey.js')).journey();
  if(j.practice)throw Error('expected the persistent slot');
  await j.record('brief',{invitation:true,phase:'evening',scene:'town',checkpoint:'north'});
  await j.record('dance',{firstDance:'rain'});
  await j.record('raid',{phase:'morning'});
  await j.record('sample',{scene:'field',checkpoint:'rail'});
  await j.record(null,{visit:'boss',raidSize:size,scene:'boss',checkpoint:'entry'});
  j.close();return true}"""
# 判定。遊戲每畫完一格記一列；王的位置用遊戲最終的相機矩陣另算一次，門檻不含回差。
SAMPLER = """(()=>{
  const HUD=['#use','#boss','#formation','#player','#hud nav','#actions','#place','#toast','#recenter','#stick','#quest','#hint','#pastime','#sound','#lang','#menu','#markers>*'];
  window.__rows=[];window.__sent=0;
  const hit=(a,b)=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;
  function sample(){
    const w=document.querySelector('#world'),h=window.__f054;
    if(!w||!h||!w.dataset.metrics)return;
    const d=JSON.parse(w.dataset.metrics),el=document.querySelector('#bossCue');
    const cue=el&&!el.hidden?el.dataset.side:null,b=h.battle.alive()?h.battle.closest():null,alive=!!b;
    let raw=null,nx=null,ny=null,back=false;
    if(alive){
      const v=h.camera.matrixWorldInverse.elements,p=h.camera.projectionMatrix.elements;
      const x=b.x,y=2.1,z=b.z,vx=v[0]*x+v[4]*y+v[8]*z+v[12],vy=v[1]*x+v[5]*y+v[9]*z+v[13],vz=v[2]*x+v[6]*y+v[10]*z+v[14];
      if(vz>=0){back=true;nx=vx/Math.max(vz,1e-6);raw=Math.abs(nx)<.7?'down':vx<0?'left':'right'}
      else{nx=(p[0]*vx+p[8]*vz)/-vz;ny=(p[5]*vy+p[9]*vz)/-vz;raw=Math.abs(nx)>1?(nx<0?'left':'right'):Math.abs(ny)>1?(ny<0?'down':'up'):null}
    }
    let over=[];
    if(cue){
      const r=el.getBoundingClientRect();
      over=HUD.filter(s=>[...document.querySelectorAll(s)].some(o=>{
        if(o.hidden||o.closest('[hidden]')||getComputedStyle(o).visibility==='hidden'||getComputedStyle(o).display==='none')return false;
        const q=o.getBoundingClientRect();return q.width>0&&hit(r,q)}));
      if(r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight)over.push('viewport');
    }
    __rows.push({t:+performance.now().toFixed(1),frame:d.frame,zone:d.zone,x:+d.x.toFixed(2),z:+d.z.toFixed(2),yaw:+d.yaw.toFixed(3),alive,
      back,nx:nx===null?null:+nx.toFixed(3),ny:ny===null?null:+ny.toFixed(3),raw,cue,dialog:!!document.querySelector('dialog[open]'),held:!!h.held(),action:d.action??null,hp:d.hp,over});
    // walk 會重新載入頁面：每 30 列交給測試程式一次，重新載入前最後不到 30 列可能來不及送出。
    if(window.__keepRows&&__rows.length-__sent>=30){window.__keepRows(__rows.slice(__sent));__sent=__rows.length}
  }
  // 遊戲每個畫面最後才寫 data-metrics。跟在它後面取樣，記到的就是這一格要畫出來的狀態。
  const wait=setInterval(()=>{const w=document.querySelector('#world');if(!w)return;clearInterval(wait);
    new MutationObserver(sample).observe(w,{attributes:true,attributeFilter:['data-metrics']})},50);
})()"""


class Server(ThreadingHTTPServer):
    request_queue_size = 128
    daemon_threads = True


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        if self.path.split("?")[0] != FLOOR + "game.js":
            return super().do_GET()
        text = (Path(self.directory) / "demos/floor-054/game.js").read_text(encoding="utf-8")
        assert text.count(ANCHOR) == 1, "game.js 的插入點要重對"
        body = text.replace(ANCHOR, ANCHOR + "  window.__f054={camera,battle,held:()=>blocked(),hurt:n=>hurt(n)};\n").encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/javascript")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def expected(r):
    """王的位置夠明確時應顯示什麼；靠近邊線或穩定區交界回傳 '?'，不拿來比對。"""
    if not r["alive"] or r["dialog"] or r["held"]:
        return None
    if r["back"]:
        return "down" if abs(r["nx"]) < .5 else ("left" if r["nx"] < 0 else "right") if abs(r["nx"]) > 1 else "?"
    ax, ay = abs(r["nx"]), abs(r["ny"])
    if ax > 1.06:
        return "left" if r["nx"] < 0 else "right"
    if ax < .92:
        return ("down" if r["ny"] < 0 else "up") if ay > 1.06 else None if ay < .92 else "?"
    return "?"


def judge(rows, enabled):
    """回傳問題清單。enabled=False（原版或沒開旗標）時只要求整段都沒有提示。"""
    bad = []
    shown = [r for r in rows if r["cue"]]
    if not enabled:
        return ["沒有啟用卻出現提示"] if shown else []
    stale = [r for r in shown if not r["alive"] or r["dialog"] or r["held"] or r["zone"] != "boss"]
    if stale:
        bad.append(f"殘留：王不在戰鬥、對話中、暫停或不在王房時仍顯示，共 {len(stale)} 列，第一列 {stale[0]}")
    over = [r for r in shown if r["over"]]
    if over:
        bad.append(f"重疊：{sorted({o for r in over for o in r['over']})}，共 {len(over)} 列，第一列 {over[0]}")
    # 位置明確且持續 400 ms 以上時，前 300 ms 之後的每一列都要一致
    start = 0
    for i in range(1, len(rows) + 1):
        if i == len(rows) or expected(rows[i]) != expected(rows[start]) or rows[i]["frame"] < rows[i - 1]["frame"]:
            want = expected(rows[start])
            if want != "?" and rows[i - 1]["t"] - rows[start]["t"] >= 400:
                wrong = [r for r in rows[start:i] if r["t"] - rows[start]["t"] > 300 and r["cue"] != want]
                if wrong:
                    bad.append(f"方位：應為 {want}，有 {len(wrong)} 列不是，第一列 {wrong[0]}")
            start = i
    # 兩次變化至少隔 80 ms（規格是 100 ms，留一個畫面的量化誤差）
    last = None
    for a, b in zip(rows, rows[1:]):
        if a["cue"] != b["cue"] and b["frame"] > a["frame"]:
            if last is not None and b["t"] - last < 80 and a["alive"] and b["alive"] and not (a["dialog"] or b["dialog"] or a["held"] or b["held"]):
                bad.append(f"閃爍：{b['t'] - last:.0f} ms 內變化兩次，在 {b}")
            last = b["t"]
    return bad


class Room:
    def __init__(self, browser, origin, out, name, size, view, lang="zh", reduced=False, flag="1", video=False):
        self.name, self.out, self.flag = name, out, flag == "1"
        w, h = VIEWS[view]
        extra = {"record_video_dir": str(out / "video"), "record_video_size": {"width": w, "height": h}} if video and out else {}
        self.ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=1,
                                       reduced_motion="reduce" if reduced else "no-preference", **extra)
        self.page = page = self.ctx.new_page()
        self.errors, self.screen = [], {}
        page.on("pageerror", lambda e: self.errors.append(str(e)))
        page.set_default_timeout(90000)
        page.goto(origin + FLOOR + "style.css")          # 同源、不跑遊戲碼
        assert page.evaluate(SEED, size)
        self.ctx.add_init_script(SAMPLER)
        page.goto(origin + FLOOR + "?diagnostics=1&quality=low" + ("&lang=en" if lang == "en" else "") + ("&bosscue=" + flag if flag is not None else ""))
        self.wait("d.frame>=20 && d.zone==='boss' && d.boss")
        d = self.state()
        assert d["boss"]["raid"]["size"] == size and not d["practice"], d

    def state(self):
        return self.page.evaluate(STATE)

    def wait(self, cond, timeout=90000):
        self.page.wait_for_function("()=>{const d=" + STATE + ";return " + cond + "}", timeout=timeout)

    def hold(self, key, cond):
        self.page.keyboard.down(key)
        try:
            self.wait(cond)
        finally:
            self.page.keyboard.up(key)

    def cue(self):
        return self.page.evaluate("()=>{const e=document.querySelector('#bossCue');return e&&!e.hidden?e.dataset.side:null}")

    def mark(self, step, settle=700):
        """停一下讓判定穩定，拍一張帶 HUD 的圖，回傳當下的座標與提示。"""
        self.page.wait_for_timeout(settle)
        r = self.page.evaluate("()=>window.__rows.at(-1)")
        row = {"run": self.name, "step": step, "x": r["x"], "z": r["z"], "yaw": r["yaw"], "nx": r["nx"], "ny": r["ny"], "back": r["back"],
               "raw": r["raw"], "cue": r["cue"], "action": r["action"]}
        print("mark", json.dumps(row, ensure_ascii=False), flush=True)
        if self.out:
            self.page.screenshot(path=self.out / f"{self.name}-{step}.jpg", quality=90)
            self.screen[step] = self.page.evaluate(RECTS)      # 螢幕座標 [左, 上, 右, 下]
        return row

    def rows(self):
        return self.page.evaluate("()=>window.__rows")

    def close(self):
        rows = self.rows()
        video = self.page.video
        self.ctx.close()
        if self.out:
            (self.out / f"{self.name}-rows.json").write_text(json.dumps(rows), encoding="utf-8", newline="\n")
            (self.out / f"{self.name}-screen.json").write_text(json.dumps(self.screen, indent=1), encoding="utf-8", newline="\n")
            if video:
                Path(video.path()).replace(self.out / "video" / f"{self.name}.webm")
        assert not self.errors, self.errors
        return rows


def matrix(room, repro):
    """實走：入口（畫內）→ 退到南門 → 向右、向左各轉一整圈，每 90° 停一次 → 回正 → 前進回到畫內 → 回南門按 F 退出。"""
    page, K, marks = room.page, room.page.keyboard, []
    marks.append(room.mark("entry"))
    room.hold("s", "d.z>=17.99")
    marks.append(room.mark("gate-north"))
    for step, cond in (("gate-east", "Math.sin(d.yaw)<-.96"), ("gate-south", "Math.cos(d.yaw)<-.99"),
                       ("gate-west", "Math.sin(d.yaw)>.96"), ("gate-north-again", "Math.cos(d.yaw)>.99")):
        room.hold("ArrowRight", cond)
        marks.append(room.mark(step))
    if not repro and room.flag:
        seen = {m["cue"] for m in marks}
        assert {"left", "right", "down"} <= seen, ("轉一圈應看過左、右、下", [(m["step"], m["cue"]) for m in marks])
    # At +74° the wide camera can still see the chest (nx≈0.86). Pass due
    # west by 6° so that this stop actually exercises a right off-screen cue.
    for step, cond in (("reverse-west", "Math.sin(d.yaw)>.96 && Math.cos(d.yaw)<-.10"), ("reverse-south", "Math.cos(d.yaw)<-.99"),
                       ("reverse-east", "Math.sin(d.yaw)<-.96"), ("reverse-north", "Math.cos(d.yaw)>.99")):
        room.hold("ArrowLeft", cond)
        marks.append(room.mark(step))
    if not repro and room.flag:
        reverse = marks[-4:]
        assert [m["cue"] for m in reverse[:3]] == ["right", "down", "left"], ("向左轉一圈，王應先右、再後、再左", reverse)
        # 找一個有提示的朝向，驗不攔點擊、不搶焦點、失焦即收
        room.hold("ArrowRight", "Math.cos(d.yaw)<-.99")
        page.wait_for_timeout(400)
        assert room.cue() == "down", room.cue()
        info = page.evaluate("""()=>{const e=document.querySelector('#bossCue'),r=e.getBoundingClientRect(),s=getComputedStyle(e);
          const top=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
          return {top:top?.id,pointer:s.pointerEvents,tab:e.tabIndex,hiddenToAT:e.getAttribute('aria-hidden'),w:r.width,h:r.height,
            focusable:[...document.querySelectorAll('#bossCue,#bossCue *')].some(n=>n.tabIndex>=0),animation:s.animationName,transition:s.transitionDuration}}""")
        print("cue element", json.dumps(info), flush=True)
        assert info["top"] == "world" and info["pointer"] == "none" and info["tab"] == -1 and not info["focusable"] and info["hiddenToAT"] == "true", info
        assert info["animation"] == "none" and info["transition"] in ("0s", ""), info
        for _ in range(12):
            K.press("Tab")
            assert page.evaluate("document.activeElement?.id") != "bossCue"
        page.evaluate("()=>document.querySelector('#world').focus()")
        if room.state().get("lock"):
            K.press("c")                                   # Tab 是鎖定鍵，按回原狀
        page.mouse.click(*page.evaluate("()=>{const r=document.querySelector('#menu').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}"))
        page.wait_for_selector("dialog[open]")              # 實走：開選單
        page.wait_for_timeout(250)
        assert room.cue() is None, "選單開著時提示還在"
        K.press("Escape")
        page.wait_for_function("()=>!document.querySelector('dialog[open]')")
        shut = room.mark("gate-menu-closed", 500)           # Tab 鎖定可能已把角色轉向王：以當下的判定為準
        assert shut["cue"] and shut["cue"] == shut["raw"], ("關掉選單後應重新出現", shut)
        marks.append(shut)
        # 合成事件。切頁後下一格可能不會執行，必須在失焦事件當下清掉舊的方位。
        cleared = page.evaluate("""()=>{window.dispatchEvent(new Event('blur'));
          return document.querySelector('#bossCue').hidden}""")
        assert cleared, "失焦後未等到下一格，舊提示仍在"
        page.wait_for_timeout(250)
        assert room.cue() is None, "失焦後提示還在"
        page.wait_for_timeout(600)
        assert room.cue() is None
        page.evaluate("()=>{window.dispatchEvent(new Event('focus'))}")
        page.wait_for_timeout(500)
        back = room.mark("gate-south-focus", 0)           # 失焦會放開鎖定與按鍵，鏡頭可能已回正：以當下的判定為準
        assert back["cue"] and back["cue"] == back["raw"], ("回到視窗後應重新出現", back)
        marks.append(back)
        room.hold("ArrowRight", "Math.cos(d.yaw)>.99")
    K.press("r")
    room.wait("Math.abs(d.yaw)<.001")
    room.hold("w", "d.z<9")
    marks.append(room.mark("inside"))
    if not repro and room.flag:
        assert marks[-1]["raw"] is None and marks[-1]["cue"] is None, ("王回到畫內應收起提示", marks[-1])
    room.hold("s", "d.z>=17.99")
    room.wait("d.action==='exit'")
    marks.append(room.mark("gate-exit"))
    use = page.evaluate("()=>{const u=document.querySelector('#use');return !u.hidden&&u.getBoundingClientRect().width>0}")
    assert use, "南門應看得到退出的 F 提示"
    K.press("f")
    page.wait_for_function("()=>document.querySelector('dialog[open]') || " + STATE + ".zone!=='boss'")
    if page.evaluate("!!document.querySelector('dialog[open]')"):
        marks.append(room.mark("exit-dialog", 300))
        K.press("f")
    room.wait("d.zone!=='boss'")
    marks.append(room.mark("left", 500))
    assert room.cue() is None, "退出王房後提示還在"
    return marks


def layout(room):
    """用真實按鍵轉身。每次改尺寸後等鏡頭穩定，再檢查座標與當格的介面遮擋。"""
    sizes = [(960, 540), (865, 495), (780, 460), (740, 410), (720, 400), (667, 375),
             (610, 800), (610, 375), (609, 375), (568, 320), (480, 800), (480, 600),
             (390, 844), (390, 568), (360, 640), (320, 568), (1280, 720)]
    room.hold("s", "d.z>=17.99")
    room.wait("d.action==='exit'")
    for side in ("down", "right", "left"):
        if side == "right":
            room.page.keyboard.press("r")
        else:
            room.hold("ArrowRight", "Math.cos(d.yaw)<-.99" if side == "down" else "Math.sin(d.yaw)<-.96")
        room.page.wait_for_timeout(450)
        for w, h in sizes:
            room.page.set_viewport_size({"width": w, "height": h})
            if side == "down":
                room.page.keyboard.press("h")  # 滿血會顯示 Health full，亦不得蓋住箭頭
                room.page.wait_for_function("()=>!document.querySelector('#toast').hidden", timeout=1500)
            mark = room.mark(f"{side}-{w}x{h}", 340)
            row = room.page.evaluate("()=>window.__rows.at(-1)")
            assert row["cue"] == side and not row["over"], (mark, row)


def wipe(room):
    """注入傷害：實走退到南門、看到提示後，直接呼叫遊戲自己的 hurt() 一次扣到 0（王打不出這個數字）。
    只看倒下的對話與重來之後提示有沒有殘留，不是戰鬥或平衡驗證。"""
    page = room.page
    room.hold("s", "d.z>=17.99")
    gate = room.mark("gate")
    assert gate["cue"] and gate["cue"] == gate["raw"], gate
    page.evaluate("()=>{window.__f054.hurt(99999)}")
    page.wait_for_function("()=>/倒下了|Defeated/.test(document.querySelector('#dialog[open]')?.textContent||'')")
    down = room.mark("down", 300)
    assert room.cue() is None and room.state()["hp"] == 0, "倒下的對話中提示還在"
    box = page.evaluate("()=>{const r=document.querySelector('#dialog[open] #answers button').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}")
    page.mouse.click(*box)                               # 從入口再戰
    room.wait("d.zone==='boss' && d.hp>0 && d.boss && d.z<12")
    again = room.mark("retry")
    assert again["raw"] is None and again["cue"] is None, ("回到入口時王在畫面內，不該有提示", again)
    room.hold("s", "d.z>=17.99")
    back = room.mark("gate-again")
    assert back["cue"] and back["cue"] == back["raw"], back
    return [gate, down, again, back]


def walk(pw, args, origin, out):
    """實走：新檔照 check-demo.py 的 raid 走法（真實按鍵）打到通關並走完後續，網址補上旗標，全程記錄。"""
    spec = importlib.util.spec_from_file_location("check_demo", HERE / "check-demo.py")
    demo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(demo)
    options = argparse.Namespace(**dict.fromkeys("shops_only parade lake_only cross relay stairs encore bait vista compact".split(), False))
    browser = pw.chromium.launch(args=(HARD if args.gpu else SOFT) + ["--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1"])
    extra = {"record_video_dir": str(out / "video"), "record_video_size": {"width": 865, "height": 495}} if args.video and out else {}
    ctx = browser.new_context(viewport={"width": 865, "height": 495}, **extra)
    kept = []
    ctx.expose_function("__keepRows", lambda rows: kept.extend(rows))
    ctx.add_init_script(SAMPLER)
    page = ctx.new_page()

    restore_heading = False
    if args.turn_away:
        def turn_away():
            nonlocal restore_heading
            # The knight stands at x=0, z=-4. Rotate the camera with a drag.
            # Damage, boss position, player inputs and the game clock stay live.
            d = page.evaluate(STATE)
            yaw = math.atan2(-d["x"], -4 - d["z"])
            dx = -math.remainder(yaw - d["yaw"], 2 * math.pi) / .005
            x = 90 if dx > 0 else 775
            page.mouse.move(x, 220)
            page.mouse.down()
            page.mouse.move(x + dx, 220, steps=4)
            page.mouse.up()
            page.wait_for_function("()=>!!window.__rows.at(-1)?.cue", timeout=2000)
            restore_heading = True
            print("before final strike", page.evaluate("()=>window.__rows.at(-1)"), flush=True)
        options.before_final_strike = turn_away
        options.encore = True  # A second hall visit also must be free of combat HUD.

    class RaidKeys:
        def __getattr__(self, name):
            return getattr(page.keyboard, name)

        def press(self, key, **kwargs):
            nonlocal restore_heading
            page.keyboard.press(key, **kwargs)
            if restore_heading and key == "Enter":
                # check-demo selects the stairway after winning, then walks
                # north relative to the camera. Undo only our own test drag.
                page.wait_for_function("()=>!document.querySelector('dialog[open]') && document.activeElement?.id==='world'")
                page.keyboard.press("r")
                page.wait_for_function("()=>Math.abs(" + STATE + ".yaw)<.001")
                restore_heading = False
                print("recentered after victory", flush=True)

    class Flagged:
        keyboard = RaidKeys() if args.turn_away else page.keyboard

        def __getattr__(self, name):
            return getattr(page, name)

        def goto(self, url, **k):
            return page.goto(url + ("" if args.repro else "&bosscue=1"), **k)

    try:
        demo.play(Flagged(), origin, "none", out, "raid", False, None, "after", options)
        kept.extend(page.evaluate("()=>window.__rows.slice(window.__sent)"))
        if args.turn_away:
            assert not restore_heading, "未在勝利對話後重設鏡頭"
            ends = [(a, b) for a, b in zip(kept, kept[1:]) if a["alive"] and not b["alive"]]
            assert any(a["cue"] and not b["cue"] and a["frame"] + 1 == b["frame"] and b["hp"] > 0
                       for a, b in ends), ("勝利前後要有連續兩格，提示必須當格消失", ends)
            print("winner transition", ends, flush=True)
        gl = page.evaluate("()=>{const g=document.createElement('canvas').getContext('webgl2');const e=g&&g.getExtension('WEBGL_debug_renderer_info');return g?g.getParameter(e?e.UNMASKED_RENDERER_WEBGL:g.RENDERER):'no webgl'}")
        print("WebGL Renderer =", gl, flush=True)
        if args.gpu and re.search(r"swiftshader|llvmpipe|basic render|software|no webgl", gl, re.I):
            sys.exit("FAIL --gpu 要求顯卡，實際是 " + gl)
    finally:
        video = page.video
        ctx.close()
        browser.close()
        if out:
            (out / "walk-rows.json").write_text(json.dumps(kept), encoding="utf-8", newline="\n")
            if video:
                Path(video.path()).replace(out / "video" / "walk.webm")
    return kept


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--gpu", action="store_true", help="ANGLE D3D11 instead of SwiftShader；實際是軟體算圖就立刻停")
    parser.add_argument("--docs", type=Path, default=HERE.parents[2] / "docs")
    parser.add_argument("--out", type=Path)
    parser.add_argument("--only", nargs="+", choices=["matrix", "off", "wipe", "walk", "layout"], default=["matrix", "off", "wipe"])
    parser.add_argument("--turn-away", action="store_true")
    parser.add_argument("--sizes", nargs="+", type=int, choices=[2, 6, 36], default=[2, 6, 36])
    parser.add_argument("--views", nargs="+", choices=list(VIEWS), default=["wide", "narrow"])
    parser.add_argument("--video", action="store_true")
    parser.add_argument("--repro", action="store_true", help="不開旗標、不斷言，只記錄王離畫的比例（給原版重現用）")
    args = parser.parse_args()
    if args.turn_away and ("walk" not in args.only or args.repro):
        parser.error("--turn-away 需要啟用提示的 walk 路線")
    out = args.out and args.out.resolve()
    if out:
        (out / "video").mkdir(parents=True, exist_ok=True)
    from playwright.sync_api import sync_playwright
    problems, summary = [], []
    with Server(("127.0.0.1", 0), partial(Handler, directory=str(args.docs.resolve()))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        origin = f"http://127.0.0.1:{server.server_port}"
        browser = pw.chromium.launch(args=(HARD if args.gpu else SOFT) + ["--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1"])
        print("renderer", "d3d11" if args.gpu else "swiftshader", "chromium", browser.version, flush=True)
        told = False

        def room(name, size, view, **k):
            nonlocal told
            r = Room(browser, origin, out, name, size, view, video=args.video, **k)
            if not told:
                told = True
                gl = r.page.evaluate("()=>{const g=document.createElement('canvas').getContext('webgl2');const e=g&&g.getExtension('WEBGL_debug_renderer_info');return g?g.getParameter(e?e.UNMASKED_RENDERER_WEBGL:g.RENDERER):'no webgl'}")
                print("WebGL Renderer =", gl, flush=True)
                if args.gpu and re.search(r"swiftshader|llvmpipe|basic render|software|no webgl", gl, re.I):
                    sys.exit("FAIL --gpu 要求顯卡，實際是 " + gl)
            return r

        def finish(r, enabled):
            rows = r.close()
            alive = [x for x in rows if x["alive"] and not x["dialog"]]
            off = [x for x in alive if x["raw"]]
            line = {"run": r.name, "rows": len(rows), "fighting": len(alive), "boss_off_screen": len(off), "cue_rows": sum(1 for x in rows if x["cue"]),
                    "sides_seen": sorted({x["cue"] for x in rows if x["cue"]}), "off_screen_sides": sorted({x["raw"] for x in off})}
            bad = [] if args.repro else judge(rows, enabled)
            line["problems"] = bad
            summary.append(line)
            problems.extend(f"{r.name}: {b}" for b in bad)
            print("summary", json.dumps(line, ensure_ascii=False)[:1500], flush=True)

        try:
            if "layout" in args.only:
                r = room("layout", 6, "wide", lang="en")
                layout(r)
                finish(r, True)
            if "matrix" in args.only:
                plan = [(size, view, "en" if (i + j) % 2 else "zh", (i + j) % 3 == 2)
                        for i, size in enumerate(args.sizes) for j, view in enumerate(args.views)]
                for size, view, lang, reduced in plan:
                    name = f"p{size}-{view}-{lang}" + ("-still" if reduced else "")
                    r = room(name, size, view, lang=lang, reduced=reduced, flag=None if args.repro else "1")
                    matrix(r, args.repro)
                    finish(r, not args.repro)
            if "off" in args.only and not args.repro:
                r = room("off-p6-wide", 6, "wide", flag=None)       # 沒有旗標：整段不出現、沒有元素
                matrix(r, True)
                assert r.page.evaluate("!document.querySelector('#bossCue')"), "沒有旗標時不該建立元素"
                finish(r, False)
                r = room("off-zero-p6-wide", 6, "wide", flag="0")
                r.hold("s", "d.z>=17.99")
                gate = r.mark("gate")
                assert gate["raw"] and r.page.evaluate("!document.querySelector('#bossCue')"), ("明確關閉時不該建立元素", gate)
                finish(r, False)
            if "wipe" in args.only and not args.repro:
                r = room("wipe-p2-wide", 2, "wide")
                wipe(r)
                finish(r, True)
        finally:
            browser.close()
        if "walk" in args.only:
            rows = walk(pw, args, origin, out)
            line = {"run": "walk", "rows": len(rows), "zones": sorted({x["zone"] for x in rows}), "fighting": sum(1 for x in rows if x["alive"]),
                    "boss_off_screen": sum(1 for x in rows if x["raw"]), "cue_rows": sum(1 for x in rows if x["cue"]),
                    "sides_seen": sorted({x["cue"] for x in rows if x["cue"]}), "problems": [] if args.repro else judge(rows, True)}
            if line["fighting"] < 600 or len(line["zones"]) < 3:
                line["problems"].append(f"紀錄不完整：戰鬥中只有 {line['fighting']} 列、區域 {line['zones']}，不能當作通過")
            summary.append(line)
            problems.extend("walk: " + b for b in line["problems"])
            print("summary", json.dumps(line, ensure_ascii=False)[:1500], flush=True)
        server.shutdown()
    if out:
        (out / "summary.json").write_text(json.dumps(summary, indent=1, ensure_ascii=False), encoding="utf-8", newline="\n")
    if problems:
        sys.exit("FAIL bosscue：\n" + "\n".join(problems))
    print("REPRO 只記錄，沒有斷言" if args.repro else "PASS bosscue " + " ".join(args.only), flush=True)


if __name__ == "__main__":
    main()
