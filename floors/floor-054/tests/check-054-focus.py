# MIT · ai_assisted: true · human_reviewed: true
"""F054 桌面鍵盤、焦點與中英文提示（工作包 I2）。需 Playwright 與 Chromium，僅供本機驗收。

每個情境用一個全新的瀏覽器資料夾。遊戲內的動作都是真實鍵盤或滑鼠事件，
只讀 ?diagnostics=1 公布的 data-metrics、document.activeElement 與畫面文字。
下列幾件事不是正常實走，輸出的 mode 欄會標出來，報告要分欄：
  合成 blur / focus / visibilitychange（無頭瀏覽器沒有真正的切頁）
  ?diagnostics=1 把釣台亂數固定為 54
  Playwright 的 reduced_motion='reduce'（只是偏好設定，不是作業系統實測）

    python -B floors/floor-054/tests/check-054-focus.py --out ../results/I2
    python -B floors/floor-054/tests/check-054-focus.py --only i3 --lang zh          # --only 給小項（i1 … i6）或單一情境（i2b）
    python -B floors/floor-054/tests/check-054-focus.py --only i1 --docs ../results/_base/docs
    python -B floors/floor-054/tests/check-054-focus.py --gpu --only i5      # ANGLE D3D11，本機驗收用；預設是 SwiftShader

情境　i1a i1b　Tab、Shift+Tab、Esc、Enter（街上、花車、旅店、北門／釣台）
　　　i2a　　1280×720 與 1920×1080 的中英文版面與按鍵提示
　　　i2b　　首勝 1,200 Col 的討伐對話與通關後的介面（借 check-demo.py 的 play 走到王，約四分鐘）
　　　i3　　　F、G、B、V 的實際受理者
　　　i4　　　拖曳、中鍵、短按左鍵、對話內滾動
　　　i5　　　按住移動或防禦時失焦、切頁、開選單
　　　i6a i6b i6c　靜音加減少動態：南窗、釣台、花冠門換手
　　　i6d　　靜音加減少動態：王房的換手提示（借 check-demo.py 的 play，約兩分鐘，只有中文）
"""
import argparse
import importlib.util
import json
import re
import shutil
import tempfile
import time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

GPU = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
SIZES = {"hd": (1280, 720), "fhd": (1920, 1080)}
REAL, SIM, SEED = "實走", "模擬", "實走·亂數固定"
WEST, CLEAR, BENCH = -3.6, -23.2, (-7.3, -31.6)   # see check-sheet-route.py
DOOR, SILL = (4.4, 7.4), (3.3, 4.4)
# The window inside is at (3.2, 5.8) and answers within 2.2 m. The door leaves you at (2.25, 3.8), 2.21 m away.
LISTEN = (2.8, 4.5)
# Known faults of the game, see results/I2/REPORT.md. Their checks are not relaxed.
ALBUM_TAB, PIER_TAB = "D4-相簿Tab", "L2-釣台Tab"
KEYS = "WASD Tab Shift Enter Esc Space Arrows F E B G V M P R C J L K Q H".split()

# A passive recorder. It counts sword swings, lists every change of the open
# dialogs and their page, and keeps the south window captions and the toasts.
RECORD = """window.__i2={attacks:0,ui:[],beats:[],toasts:[]};
addEventListener('DOMContentLoaded',()=>{
  const w=document.querySelector('#world');let prev=0,last='',beat='null',toast='';
  new MutationObserver(()=>{let d;try{d=JSON.parse(w.dataset.metrics)}catch{return}
    const a=d.attack||0;if(a>0&&(prev===0||a<prev))__i2.attacks++;prev=a;
    if(__i2.pier){
      const {frame,t,x,z,sp}=d;
      __i2.pier.push({frame,t,x,z,sp});
    }
  }).observe(w,{attributes:true,attributeFilter:['data-metrics']});
  new MutationObserver(()=>{
    const open=[...document.querySelectorAll('dialog[open]')].map(d=>d.id||d.className.split(' ')[0]);
    const say=document.querySelector('#dialog[open]')?document.querySelector('#speaker').textContent+'|'+
      document.querySelector('#text').textContent.slice(0,20)+'|'+document.querySelector('#answers').children.length:'';
    const sig=open.join(',')+'§'+say;
    if(sig!==last){last=sig;__i2.ui.push(sig)}
    const s=document.querySelector('#south-reply'),row=s?[+s.dataset.beat,s.textContent.trim()]:null;
    if(JSON.stringify(row)!==beat){beat=JSON.stringify(row);__i2.beats.push(row)}
    const t=document.querySelector('#toast'),now=t&&!t.hidden?t.textContent:'';
    if(now!==toast){toast=now;if(now)__i2.toasts.push(now)}
  }).observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,
    attributeFilter:['open','data-beat','hidden']});
});"""

FOCUS = """()=>{const a=document.activeElement,m=[...document.querySelectorAll('dialog[open]')].at(-1);
  const d=a?.dataset||{};
  // Two bare buttons side by side, as at the pier, were both "button", so a full lap read as no lap.
  const twins=a?[...(a.parentElement?.children||[])].filter(x=>x.tagName===a.tagName):[];
  const nth=twins.length>1?'['+twins.indexOf(a)+']':'';
  const el=!a?'null':a.id?'#'+a.id:d.job?'[job='+d.job+']':d.print?'[print='+d.print+']':d.gp?'[gp='+d.gp+']':
    d.party?'[party='+d.party+']':a.parentElement?.id==='answers'?'#answers['+[...a.parentElement.children].indexOf(a)+']':
    a.tagName.toLowerCase()+(typeof a.className==='string'&&a.className?'.'+a.className.split(' ')[0]:nth);
  return {el,text:a?(a.innerText||a.getAttribute?.('aria-label')||'').trim().replace(/\\s+/g,' ').slice(0,26):'',
    inside:!!(m&&m.contains(a)),dialog:m?(m.id?'#'+m.id:'.'+m.className.split(' ')[0]):''}}"""

STOPS = """()=>{const m=[...document.querySelectorAll('dialog[open]')].at(-1);
  return [...m.querySelectorAll('button:not(:disabled):not([hidden]),select')].filter(b=>b.getClientRects().length).length}"""

MEASURE = """()=>{const m=[...document.querySelectorAll('dialog[open]')].at(-1),vw=innerWidth,vh=innerHeight;
  const box=e=>{const q=e.getBoundingClientRect();return {r:[q.x,q.y,q.width,q.height].map(Math.round),
    inView:q.left>=-1&&q.top>=-1&&q.right<=vw+1&&q.bottom<=vh+1}};
  const words=e=>(e.innerText||e.getAttribute('aria-label')||'').trim().replace(/\\s+/g,' ');
  const out={dialog:m.id||m.className,...box(m),scroll:[m.scrollHeight,m.clientHeight],buttons:[],texts:[],all:words(m)};
  for(const b of m.querySelectorAll('button,select')){
    if(b.hidden||!b.getClientRects().length)continue;
    const q=b.getBoundingClientRect(),top=document.elementFromPoint(q.x+q.width/2,q.y+q.height/2);
    out.buttons.push({text:words(b).slice(0,48),disabled:b.disabled,...box(b),hit:!!top&&(top===b||b.contains(top)),
      cut:b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1});
  }
  for(const e of m.querySelectorAll('#eyebrow,#speaker,#text,#south-reply,header,output,h2,h3,p,.life-count,.inn-pantry,footer,.starfin-place,.starfin-tip,figcaption,strong,small,span,em')){
    if(e.closest('button')||!e.getClientRects().length||!words(e))continue;
    const s=getComputedStyle(e),clips=s.overflowX!=='visible'||s.overflowY!=='visible'||s.textOverflow==='ellipsis';
    out.texts.push({el:e.id?'#'+e.id:e.tagName.toLowerCase()+(e.className&&typeof e.className==='string'?'.'+e.className.split(' ')[0]:''),
      text:words(e).slice(0,24),...box(e),cut:clips&&(e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1)});
  }
  return out}"""

HUD = """()=>{const vw=innerWidth,vh=innerHeight,out=[];
  for(const s of ['#use','#hint','#quest','#toast','#place','#pastime','#sound','#lang','#menu','#portrait','#player','#south-reply']){
    const e=document.querySelector(s);if(!e||e.hidden||!e.getClientRects().length||e.closest('[hidden]'))continue;
    const q=e.getBoundingClientRect();
    out.push({el:s,text:(e.innerText||e.title||'').trim().replace(/\\s+/g,' ').slice(0,70),r:[q.x,q.y,q.width,q.height].map(Math.round),
      inView:q.left>=-1&&q.top>=-1&&q.right<=vw+1&&q.bottom<=vh+1,cut:e.scrollWidth>e.clientWidth+1});
  }
  return out}"""


RENDERER = """()=>{const g=document.createElement('canvas').getContext('webgl2');if(!g)return 'no webgl';
  const e=g.getExtension('WEBGL_debug_renderer_info');return e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER)}"""


class Quiet(SimpleHTTPRequestHandler):
    # Reuse the browser connection pool for the module graph on every reload.
    protocol_version = "HTTP/1.1"
    timeout = 15

    def log_message(self, *args):
        pass


class Server(ThreadingHTTPServer):
    request_queue_size = 128   # a cold start asks for about a hundred modules at once


def keys_in(text):
    """The keys a line of help names. 空白鍵 and 方向鍵 are the same keys as Space and Arrows."""
    text = text.replace("空白鍵", " Space ").replace("方向鍵", " Arrows ").replace("左右鍵", " Arrows ")
    text = re.sub(r"(?<![A-Za-z])Arrow keys?(?![A-Za-z])", " Arrows ", text)
    return sorted(k for k in KEYS if re.search(r"(?<![A-Za-z0-9'’.])" + k + r"(?![A-Za-z0-9'’])", text))


def overlap(a, b):
    return a[0] < b[0] + b[2] and b[0] < a[0] + a[2] and a[1] < b[1] + b[3] and b[1] < a[1] + a[3]


class Run:
    """One isolated browser profile, a matrix of rows and the list of failed expectations."""

    def __init__(self, pw, origin, name, out, reduced=False):
        self.pw, self.origin, self.name, self.out, self.reduced = pw, origin, name, out, reduced
        self.profile = tempfile.mkdtemp(prefix="f054-focus-")
        self.context = self.page = None
        self.problems, self.rows, self.failed = [], [], []
        self.L = "zh"

    def open(self, query="", expect="d.frame>=4"):
        if self.context:
            self.context.close()
        self.context = self.pw.chromium.launch_persistent_context(
            self.profile, executable_path=shutil.which("chromium"), args=GPU,
            viewport={"width": 1280, "height": 720}, reduced_motion="reduce" if self.reduced else "no-preference")
        self.context.add_init_script(RECORD)
        page = self.page = self.context.pages[0]
        bad = self.problems.append
        page.on("pageerror", lambda e: bad(str(e)))
        page.on("console", lambda m: bad(m.text) if m.type == "error" else None)
        page.on("response", lambda r: bad(r.url) if r.status >= 400 else None)
        page.on("request", lambda r: bad(r.url) if urlsplit(r.url).scheme in ("http", "https")
                and urlsplit(r.url).hostname != "127.0.0.1" else None)
        page.set_default_timeout(60000)
        url = self.origin + "/demos/floor-054/?diagnostics=1&quality=low" + query
        for attempt in (1, 2):
            page.goto(url)
            renderer = page.evaluate(RENDERER)
            print("RENDERER", self.name, renderer, flush=True)
            if "d3d11" in GPU[0] and "SwiftShader" in renderer:
                raise SystemExit("--gpu 沒有用到顯卡，實際是 " + renderer)
            try:
                self.wait(expect, 150000)
                break
            except Exception:
                # A loaded machine sometimes leaves the first page on the loading card.
                print(self.name, "first frame late, attempt", attempt, flush=True)
                self.problems.clear()
                if attempt == 2:
                    raise
        return self.state()

    def close(self):
        if self.context:
            self.context.close()
        shutil.rmtree(self.profile, ignore_errors=True)

    # --- reading -----------------------------------------------------------
    def state(self):
        return json.loads(self.page.locator("#world").get_attribute("data-metrics"))

    def wait(self, condition, timeout=60000):
        self.page.wait_for_function(
            "()=>{const d=JSON.parse(document.querySelector('#world')?.dataset.metrics||'{}');return "
            + condition + "}", timeout=timeout)

    def frames(self, n=3):
        # The kitchen, the album and the photo stop the diagnostics while they are open.
        if self.js("()=>!!document.querySelector('#laurel-life[open],#inn-album[open],dialog.portrait54[open]')"):
            self.page.wait_for_timeout(100 * n)
        else:
            self.wait(f"d.frame>={self.state()['frame'] + n}")

    def later(self, seconds):
        """Game seconds, not wall seconds. The clock stands still while a window is open."""
        self.wait(f"d.t>={self.state()['t'] + seconds}")

    def js(self, source, arg=None):
        return self.page.evaluate(source, arg)

    def focus(self):
        return self.js(FOCUS)

    def modal(self):
        return self.js("()=>[...document.querySelectorAll('dialog[open]')].map(d=>d.id||d.className.split(' ')[0])")

    def mark(self):
        return self.js("()=>[__i2.attacks,__i2.ui.length]")

    def since(self, mark):
        attacks, ui = self.js("m=>[__i2.attacks-m[0],__i2.ui.slice(m[1])]", mark)
        return attacks, ui

    def T(self, zh, en):
        return en if self.L == "en" else zh

    def speaker(self):
        return self.page.locator("#speaker").inner_text()

    def answers(self):
        return self.page.locator("#dialog[open] #answers button").all_inner_texts()

    def prompt(self):
        use = self.page.locator("#use")
        return use.inner_text().replace("\n", " ").strip() if use.is_visible() else ""

    # --- reporting ---------------------------------------------------------
    def shot(self, name):
        if not self.out:
            return ""
        path = self.out / "shots" / f"{self.name}-{name}.jpg"
        self.page.screenshot(path=path, quality=88)
        return "shots/" + path.name

    def row(self, **cells):
        row = {"scenario": self.name, "lang": self.L, **cells}
        self.rows.append(row)
        print("ROW", json.dumps(row, ensure_ascii=False), flush=True)
        return row

    def check(self, ok, what, detail="", defect=""):
        """Record a broken expectation and go on, so one run shows every cell of the matrix.
        defect names a known fault of the game. It still fails, under that name."""
        if not ok:
            what = f"已知缺陷 {defect}｜{what}" if defect else what
            self.failed.append(f"[{self.L}] {what} {detail}".strip())
            print("KNOWN-DEFECT" if defect else "EXPECT-FAIL", self.name, self.L, what, detail, flush=True)
        return ok

    # --- acting ------------------------------------------------------------
    def hold(self, key, condition, timeout=30000):
        self.page.keyboard.down(key)
        try:
            self.wait(condition, timeout)
        except Exception:
            d = self.state()
            raise AssertionError(f"{key} never reached {condition}, stopped at {d['x']:.2f}, {d['z']:.2f}")
        finally:
            self.page.keyboard.up(key)

    def go(self, x=None, z=None, slack=.4):
        """Walk along one compass axis at a time with W, A, S and D."""
        if abs(self.state()["yaw"]) > .02:
            self.page.keyboard.press("r")
            self.wait("Math.abs(d.yaw)<.02")
        for name, target, less, more in (("z", z, "w", "s"), ("x", x, "a", "d")):
            if target is None:
                continue
            stuck = 0
            while abs((now := self.state()[name]) - target) > slack:
                key = less if now > target else more
                if abs(now - target) > 1.5 + slack:
                    self.hold(key, f"d.{name}<={target + 1.5}" if now > target else f"d.{name}>={target - 1.5}")
                else:
                    self.page.keyboard.down(key)
                    self.page.wait_for_timeout(45)
                    self.page.keyboard.up(key)
                self.frames(2)
                stuck = stuck + 1 if abs(self.state()[name] - now) < .01 else 0
                d = self.state()
                assert stuck < 8, f"{key} blocked before {name}={target}, at {d['x']:.2f}, {d['z']:.2f}"

    def use(self, target):
        self.wait(f"d.action==='{target}'", 20000)
        self.page.keyboard.press("f")

    def lang(self, want):
        """Use the language button. It cannot be reached while a window is open."""
        assert not self.modal(), self.modal()
        if (self.js("()=>document.documentElement.lang") == "en") != (want == "en"):
            self.page.locator("#lang").click()
            self.page.wait_for_function("w=>(document.documentElement.lang==='en')===w", arg=want == "en")
            self.frames(2)
        self.L = want

    def size(self, key):
        w, h = SIZES[key]
        if self.page.viewport_size != {"width": w, "height": h}:
            self.page.set_viewport_size({"width": w, "height": h})
            self.frames(3)

    def shut(self):
        """No window left open and the keyboard back on the canvas."""
        self.page.wait_for_function("()=>!document.querySelector('dialog[open]')", timeout=30000)
        # The album tells the game on the close event, a moment after the dialog is gone.
        # A key that lands in between is dropped, so wait for the world to run again.
        self.frames(2)
        return self.focus()["el"]

    def step(self):
        """One short real step towards the middle of the street. Returns the distance."""
        a = self.state()
        key, test = ("a", f"d.x<={a['x'] - .3}") if a["x"] > 0 else ("d", f"d.x>={a['x'] + .3}")
        self.hold(key, test, 8000)
        self.frames(2)
        b = self.state()
        return round(((b["x"] - a["x"]) ** 2 + (b["z"] - a["z"]) ** 2) ** .5, 2)

    def cycle(self):
        """Tab through every stop and one more, then back with Shift+Tab."""
        n = self.js(STOPS)
        start = self.focus()
        trail = {}
        for name, key in (("tab", "Tab"), ("shift", "Shift+Tab")):
            seen = []
            for _ in range(n + 1):
                self.page.keyboard.press(key)
                seen.append(self.focus())
            trail[name] = seen
        return n, start, trail


def describe(trail):
    return " → ".join(f["el"] + ("" if f["inside"] else "(外)") for f in trail)


def window(run, item, name, opener, enter=None, at=None, defect=""):
    """Open one window, walk the focus round it, close it with Esc and step away.
    enter() then opens it again and confirms something with the Enter key.
    at() walks back to the spot first, because the step afterwards overshoots."""
    at and at()
    mark = run.mark()
    before = run.state()
    opener()
    n, start, trail = run.cycle()
    everything = [start, *trail["tab"], *trail["shift"]]
    inside = all(f["inside"] for f in everything)
    behind = [f for f in everything if not f["inside"] and f["el"] != "body"]
    lap = n < 2 or all(len({f["el"] for f in t[:n]}) == n and t[n]["el"] == t[0]["el"] for t in trail.values())
    shot = run.shot(f"{name}-{run.L}")
    top = run.modal()
    run.page.keyboard.press("Escape")
    after = run.shut()
    walked = run.step()
    attacks, ui = run.since(mark)
    row = run.row(item=item, window=name, mode=REAL, dialog=",".join(top), stops=n, start=start["el"],
                  tab=describe(trail["tab"]), shift=describe(trail["shift"]), esc_focus=after, walked=walked,
                  attacks=attacks, ui_changes=len(ui), keys=2 * (n + 1) + 1, shot=shot,
                  hp=[before["hp"], run.state()["hp"]])
    run.check(not behind, f"{name}: 焦點進了背景的控制項", describe(behind))
    run.check(inside, f"{name}: Tab 有一格離開視窗，焦點落在 body", describe(trail["tab"]) + " ／ " + describe(trail["shift"]), defect)
    run.check(lap or not inside, f"{name}: Tab 沒有繞完 {n} 個停點", describe(trail["tab"]) + " ／ " + describe(trail["shift"]))
    run.check(after == "#world", f"{name}: Esc 後焦點不在 #world", after)
    run.check(walked >= .25, f"{name}: 關閉後走不動", str(walked))
    run.check(attacks == 0, f"{name}: 出劍 {attacks} 次")
    if enter:
        at and at()
        mark = run.mark()
        opener()
        told = enter()
        after = run.shut()
        walked = run.step()
        attacks, ui = run.since(mark)
        run.row(item=item, window=name + "·Enter", mode=REAL, enter=told, esc_focus=after, walked=walked,
                attacks=attacks, ui_changes=len(ui))
        run.check(after == "#world", f"{name}·Enter: 關閉後焦點不在 #world", after)
        run.check(walked >= .25 and attacks == 0, f"{name}·Enter: 走不動或出劍", f"{walked} m, {attacks}")
    return row


# --- shared openers --------------------------------------------------------
def hud_dialog(run, key=None, target=None):
    def opener():
        if target:
            run.use(target)
        else:
            run.page.keyboard.press(key)
        run.page.wait_for_selector("#dialog[open]")
    return opener


def life(run, place):
    def opener():
        run.page.keyboard.press("b")
        run.page.wait_for_selector(f"#laurel-life[open][data-place={place}] main article")
    return opener


def photo(run):
    run.page.keyboard.press("v")
    run.page.wait_for_selector("dialog.portrait54[open] .starfin-invite")


def album(run):
    run.page.keyboard.press("v")
    run.page.wait_for_selector("#inn-album[open]")
    run.page.wait_for_function("()=>document.querySelector('#inn-album figcaption').textContent!=='…'")


def tab_to(run, test, limit=12):
    """Press Tab until the focused control matches. Returns the number of presses."""
    for n in range(limit + 1):
        if run.js("t=>{const a=document.activeElement;return new Function('a','return '+t)(a)}", test):
            return n
        run.page.keyboard.press("Tab")
    raise AssertionError("Tab never reached " + test + ", at " + json.dumps(run.focus(), ensure_ascii=False))


def leave_dialog(run, limit=8):
    """Tab until the focus is no longer inside the open window. 0 when that never happens."""
    for n in range(1, limit + 1):
        run.page.keyboard.press("Tab")
        if not run.focus()["inside"]:
            return n
    return 0


def to_cart(run):
    run.go(z=7.4)
    run.go(x=-2.6)


def into_inn(run):
    run.go(x=1.5)
    run.go(z=DOOR[1])
    run.go(x=DOOR[0])
    run.use("inn")
    run.wait("d.zone==='inn'")


def out_of_inn(run):
    run.go(x=0, z=4.7)
    run.use("street")
    run.wait("d.zone==='outside'")
    run.go(x=1.5)


def to_gate(run):
    run.go(x=0)
    run.go(z=-17.0)


def to_pier(run, from_gate):
    if from_gate:
        run.go(x=-2.6)
        run.go(z=-18.3)
        run.use("path")
        run.wait("d.zone==='lake'")
    else:
        run.go(x=0)
        run.go(z=-6.3)                                        # south of Hemo, who stands at (3, -5)
        run.go(x=5.9)
        run.use("shore")
        run.wait("d.zone==='lake'")
    run.go(z=1.38)
    run.go(x=8.2)
    run.wait("d.action==='line'", 20000)


def cast(run):
    """F at the pier, then the keyboard picks the second answer."""
    run.use("line")
    run.page.wait_for_selector("#dialog[open]")
    run.page.keyboard.press("ArrowDown")
    run.page.keyboard.press("Enter")
    run.page.wait_for_selector('#casting[open][data-phase="ready"]')


# --- I2.1 ------------------------------------------------------------------
def i1a(run, opt):
    """Tab, Shift+Tab, Esc and Enter in every window between the street and the north gate."""
    run.open()
    item = "I2.1"

    def enter_closes(label):
        def enter():
            told = run.focus()["text"]
            run.page.keyboard.press("Enter")
            return f"Enter@{told}→關閉"
        return enter

    def atlas_enter():
        if not run.js("()=>[...document.querySelectorAll('#answers button')].some(b=>/^(標示|Mark)/.test(b.textContent))"):
            run.page.keyboard.press("Enter")
            return "沒有可標示的支線，Enter@收起地圖"
        n = tab_to(run, "/^(標示|Mark)/.test(a.textContent)")
        run.page.keyboard.press("Enter")
        run.page.wait_for_selector("#atlas g.errand")
        f = run.focus()
        run.check(f["inside"] and re.match("取消標示|Unmark", f["text"]) is not None, "地圖: 標示後焦點沒有留在同一條支線", json.dumps(f, ensure_ascii=False))
        pins = run.page.locator("#atlas g.errand").count()
        run.shot(f"atlas-marked-{run.L}")
        run.page.keyboard.press("Enter")
        run.page.wait_for_function("()=>!document.querySelector('#atlas g.errand')")
        run.page.keyboard.press("m")
        return f"Tab×{n}→Enter 標示（{pins} 個圖釘，焦點 {f['text']}）→Enter 取消→M 收起"

    def photo_enter():
        told = run.focus()["text"]
        run.page.keyboard.press("Enter")
        run.page.wait_for_selector("dialog.portrait54.starfin-shoot")
        during = []
        for _ in range(2):
            run.page.keyboard.press("Tab")
            during.append(run.focus())
        run.check(all(f["inside"] for f in during), "合照: 運鏡中 Tab 讓焦點離開視窗", describe(during))
        run.page.wait_for_selector("dialog.portrait54 .gp-preview[data-ready]", timeout=180000)
        n, start, trail = run.cycle()
        both = [start, *trail["tab"], *trail["shift"]]
        run.check(all(f["inside"] for f in both), "合照預覽: 焦點離開了視窗", describe(both))
        shot = run.shot(f"photo-preview-{run.L}")
        kept = ""
        if run.page.locator("dialog.portrait54 .starfin-keep").count():
            tab_to(run, "a.classList.contains('starfin-keep')")
            run.page.keyboard.press("Enter")
            run.page.wait_for_function("()=>/已收|Kept|僅本次|相簿已滿|Album full|Saved|無法收藏|Retry/.test(document.querySelector('.starfin-keep').textContent)")
            kept = run.page.locator(".starfin-keep").inner_text()
        run.page.keyboard.press("Escape")
        return f"Enter@{told}→拍攝→預覽 {n} 停點（起點 {start['el']}；{describe(trail['tab'])}）→Enter 收藏「{kept}」→Esc　{shot}"

    def garden_enter():
        told = run.focus()
        run.page.keyboard.press("Enter")
        run.page.wait_for_function("()=>/已放進花籃|added to basket/.test(document.querySelector('#laurel-life output').textContent)", timeout=45000)
        f = run.focus()
        run.check(f["inside"], "採花: 採完後焦點離開視窗", json.dumps(f, ensure_ascii=False))
        note = run.page.locator("#laurel-life output").inner_text()
        run.page.keyboard.press("Escape")
        return f"Enter@{told['el']}→{note}→焦點 {f['el']}→Esc"

    def pantry():
        return run.page.locator("#laurel-life .inn-pantry").inner_text().replace("\n", " ") if run.page.locator("#laurel-life .inn-pantry").count() else ""

    def kitchen_enter():
        if not run.page.locator('#laurel-life [data-job="cook:soup"]:enabled').count():
            run.page.keyboard.press("Escape")
            return "沒有食材，無法下廚（只驗 Esc）"
        stock = pantry()
        tab_to(run, "a.dataset.job==='cook:soup'")
        run.page.keyboard.press("Enter")
        run.page.wait_for_selector('#laurel-life [data-job="fire"]')
        n, start, trail = run.cycle()
        both = [start, *trail["tab"], *trail["shift"]]
        run.check(all(f["inside"] for f in both), "灶台: 焦點離開了視窗", describe(both))
        shot = run.shot(f"stove-{run.L}")
        # Esc at the stove leaves the kitchen. Nothing may have gone into the pot.
        run.page.keyboard.press("Escape")
        run.check(run.shut() == "#world", "灶台: Esc 後焦點不在 #world")
        life(run, "inn")()
        run.check(pantry() == stock, "灶台: Esc 取消後食材變了", stock + " → " + pantry())
        tab_to(run, "a.dataset.job==='cook:soup'")
        run.page.keyboard.press("Enter")
        run.page.wait_for_selector('#laurel-life [data-job="fire"]')
        tab_to(run, "a.dataset.job==='assist'")
        run.page.keyboard.press("Enter")
        run.page.wait_for_function("()=>/代煮好了|The cook made/.test(document.querySelector('#laurel-life output').textContent)", timeout=45000)
        f, note = run.focus(), run.page.locator("#laurel-life output").inner_text()
        run.check(f["inside"] and f["el"] != "[job=eat:soup]", "灶台: 起鍋後焦點落在享用", json.dumps(f, ensure_ascii=False))
        run.shot(f"kitchen-served-{run.L}")
        run.page.keyboard.press("Escape")
        return f"Enter@下廚→灶台 {n} 停點（{describe(trail['tab'])}）→Esc 取消（食材不變）→再 Enter→Tab 到代煮 Enter→{note}→焦點 {f['el']}→Esc　{shot}"

    def album_enter():
        if not run.page.locator('#inn-album [data-print="delete"]:enabled').count():
            run.page.keyboard.press("Escape")
            return "相簿是空的（只驗 Esc）"
        paged = ""
        if run.page.locator('#inn-album [data-print="next"]:enabled').count():
            caption = run.page.locator("#inn-album figcaption").inner_text()
            run.page.keyboard.press("ArrowRight")
            turned = run.page.locator("#inn-album figcaption").inner_text()
            out = leave_dialog(run)
            if out:
                run.page.keyboard.press("ArrowRight")
                stuck = run.page.locator("#inn-album figcaption").inner_text() == turned
                run.check(not stuck, "相簿: 焦點落在 body 時方向鍵不翻頁", f"Tab×{out} 後 → 鍵，仍是 {turned[:6]}", ALBUM_TAB)
                run.page.keyboard.press("Tab")
            paged = f"→ 鍵翻頁 {caption[:5]}→{turned[:5]}；Tab×{out} 到 body 後 → 鍵{'無效' if out and stuck else '有效'}；"
            run.check(turned != caption, "相簿: 方向鍵沒有翻頁", caption)
        tab_to(run, "a.dataset.print==='delete'")
        run.page.keyboard.press("Enter")
        asked = run.page.locator('#inn-album [data-print="confirm"]').is_visible()
        run.page.keyboard.press("Escape")
        still = run.modal() == ["inn-album"] and not run.page.locator('#inn-album [data-print="confirm"]').is_visible()
        f = run.focus()
        count = run.page.locator("#inn-album figcaption").inner_text()
        run.check(asked and still and f["el"] == "[print=delete]", "相簿: 第一次 Esc 沒有只收回移除提問", json.dumps([asked, still, f], ensure_ascii=False))
        run.page.keyboard.press("Escape")
        return paged + f"Tab 到移除 Enter→出現確認→Esc 收回提問（相簿仍開，焦點 {f['el']}，{count}）→Esc 闔上"

    def gate_enter():
        tab_to(run, "/晚點再來|Later/.test(a.textContent)")
        told = run.focus()["text"]
        run.page.keyboard.press("Enter")
        return f"Tab→Enter@{told}→關閉"

    for lang in opt.langs:                                    # street, as loaded
        run.lang(lang)
        street = lambda: run.go(x=0, z=10)
        window(run, item, "選單", hud_dialog(run, "Escape"), enter_closes("menu"), street)
        window(run, item, "生活指引", hud_dialog(run, "b"), enter_closes("guide"), street)
        window(run, item, "地圖標示", hud_dialog(run, "m"), atlas_enter, street)
        window(run, item, "合照", lambda: photo(run), photo_enter, street)
    to_cart(run)
    for lang in opt.langs:
        run.lang(lang)
        window(run, item, "花車採花", life(run, "garden"), garden_enter, lambda: to_cart(run))
    into_inn(run)
    for lang in opt.langs:
        run.lang(lang)
        counter = lambda: run.go(x=0, z=3.5)
        window(run, item, "旅店廚房", life(run, "inn"), kitchen_enter, counter)
        window(run, item, "旅店相簿", lambda: album(run), album_enter, counter, ALBUM_TAB)
        window(run, item, "旅店聽聲", hud_dialog(run, target="shutters"), enter_closes("listen"), lambda: run.go(*LISTEN))
    out_of_inn(run)
    for lang in opt.langs:
        run.lang(lang)
        window(run, item, "北門對話", hud_dialog(run, target="rain"), gate_enter, lambda: to_gate(run))
    d = run.state()
    run.check(not d["brief"] and d["col"] == 0, "北門: 取消後任務狀態變了")


def i1b(run, opt):
    """The pier: a native dialog, and Esc while the reeling key is still down."""
    run.open()
    item = "I2.1"
    to_pier(run, from_gate=False)
    for lang in opt.langs:
        run.lang(lang)
        run.go(z=1.38)
        run.go(x=8.2)

        def line_enter():
            run.page.keyboard.press("ArrowDown")
            told = run.focus()["text"]
            run.page.keyboard.press("Enter")
            run.page.wait_for_selector('#casting[open][data-phase="ready"]')
            run.page.keyboard.press("Enter")          # the dialog itself has the focus, nothing to confirm
            run.frames(4)
            phase = run.page.locator("#casting").get_attribute("data-phase")
            run.check(phase == "ready", "釣台: Enter 在未選按鈕時起了作用", phase)
            run.page.keyboard.press("Escape")
            return f"↓ Enter@{told}→釣台（Enter 無作用，仍是 {phase}）→Esc"

        pier = lambda: (run.go(z=1.38), run.go(x=8.2))
        window(run, item, "釣台對話", hud_dialog(run, target="line"), line_enter, pier)
        window(run, item, "釣台", lambda: cast(run), None, pier, PIER_TAB)
        run.go(z=1.38)
        run.go(x=8.2)
        cast(run)
        out = leave_dialog(run)
        if out:
            run.page.keyboard.down("Space")
            run.page.wait_for_timeout(500)
            phase = run.page.locator("#casting").get_attribute("data-phase")
            run.page.keyboard.up("Space")
            run.page.wait_for_timeout(300)
            run.page.keyboard.press("Tab")
            back = run.focus()
            run.row(item=item, window="釣台·Tab 到 body 後按空白鍵", mode=REAL, tabs=out, phase_while_space_held=phase,
                    next_tab=back["el"], shot=run.shot(f"pier-body-{lang}"))
            run.check(phase == "cast", "釣台: 焦點落在 body 時空白鍵不能蓄力", f"Tab×{out} 後按住空白鍵，data-phase={phase}", PIER_TAB)
        run.page.keyboard.press("Escape")
        run.shut()
        # With no direction key, Space dodges north. At x > 8.005 the rod
        # rack stops the player at z = -.104, before the rail at -1.019
        # (lakeshore.js, plus the .34 m clearance in game.js). The old
        # 8.2 ± .4 straddled that edge. Walk BEFORE casting and keep the
        # full tolerance inside both the pier's 2.46 m reach and a clear lane.
        # The optional negative control stays inside the old start rectangle.
        x, z, slack = (8.32, 1.18, .2) if opt.i1b_rod_control else (7.4, 1.38, .4)
        run.go(x=x, z=z, slack=slack)
        run.wait("d.zone==='lake' && d.action==='line'", 20000)
        start = run.state()
        run.check(abs(start["x"] - x) <= slack and abs(start["z"] - z) <= slack and abs(start["yaw"]) <= .02,
                  "釣台: 下竿前起點或朝向不符", str((start["x"], start["z"], start["yaw"])))
        mark = run.mark()
        run.js("()=>{__i2.pier=[]}")
        cast(run)
        # Esc while Space is held. The rest of that key press belongs to the pier.
        run.page.keyboard.down("Space")
        run.page.wait_for_selector('#casting[data-phase="cast"]')
        run.page.keyboard.press("Escape")
        after = run.shut()
        a = run.state()
        run.page.keyboard.down("Space")               # what auto-repeat sends while the key stays down
        run.frames(4)
        run.page.keyboard.up("Space")
        run.frames(6)
        b = run.state()
        drift = round(((b["x"] - a["x"]) ** 2 + (b["z"] - a["z"]) ** 2) ** .5, 2)
        run.page.keyboard.press("Space")              # a fresh press is the street's again
        run.later(.6)
        c = run.state()
        dodge = round(((c["x"] - b["x"]) ** 2 + (c["z"] - b["z"]) ** 2) ** .5, 2)
        trace = run.js("()=>{const frames=__i2.pier; __i2.pier=null; return frames}")
        def sample(d):
            return {k: d[k] for k in ("frame", "t", "x", "z", "yaw", "sp")}

        attacks, ui = run.since(mark)
        row = run.row(item=item, window="釣台·按住空白鍵時 Esc", mode=REAL, esc_focus=after, held_key_moved=drift,
                      sp_held=[round(a["sp"]), round(b["sp"])], next_space_moved=dodge, sp_next=round(c["sp"]),
                      attacks=attacks, ui_changes=len(ui), lane="rod" if opt.i1b_rod_control else "deck",
                      before_cast=sample(start), after_esc=sample(a), before_space=sample(b), after_space=sample(c))
        row["trace"] = trace  # full frame series in the matrix, milestones only on stdout
        held = [d for d in trace if d["frame"] <= b["frame"]]
        fresh = [d for d in trace if b["frame"] < d["frame"] <= c["frame"]]
        run.check(held and all(abs(d["x"] - start["x"]) < .01 and abs(d["z"] - start["z"]) < .01
                               and d["sp"] >= start["sp"] - .5 for d in held), "釣台: 下竿至重新按鍵前移動或耗力")
        run.check(after == "#world", "釣台: 收竿後焦點不在 #world", after)
        run.check(drift < .1 and b["sp"] >= a["sp"] - .5, "釣台: 收竿當下的空白鍵變成了閃避", f"{drift} m")
        run.check(dodge > 1.5, "釣台: 收竿後下一次空白鍵沒有閃避", f"{dodge} m")
        run.check(fresh and min(d["sp"] for d in fresh) < b["sp"] - .5, "釣台: 再按空白鍵未消耗閃避體力")
        run.check(c["z"] < b["z"] and abs(c["x"] - b["x"]) < .1, "釣台: 再按空白鍵未向北閃避")
        run.check(attacks == 0, "釣台: 出劍", str(attacks))


# --- I2.2 ------------------------------------------------------------------
def measured(run, name, size):
    """One row for the window that is open now, at this size and in this language."""
    run.frames(2)
    m = run.js(MEASURE)
    live = [b for b in m["buttons"] if not b["disabled"]]
    bad = [b["text"] for b in m["buttons"] if not b["inView"] or b["cut"] or (not b["disabled"] and not b["hit"])]
    cut = [t["el"] + "「" + t["text"] + "」" for t in m["texts"] if t["cut"] or not t["inView"]]
    scrolls = m["scroll"][0] > m["scroll"][1] + 1
    shot = run.shot(f"{name}-{size}-{run.L}")
    run.row(item="I2.2", window=name, size="×".join(map(str, SIZES[size])), mode=REAL, dialog=m["dialog"][:20],
            rect=m["r"], buttons=len(m["buttons"]), clickable=len(live), widest=max((b["r"][2] for b in m["buttons"]), default=0),
            bad_buttons=bad, cut_text=cut, needs_scroll=scrolls, shot=shot)
    run.check(m["inView"], f"{name} {size}: 視窗超出畫面", str(m["r"]))
    run.check(not bad, f"{name} {size}: 選項不可見、被蓋住或截字", "; ".join(bad))
    run.check(not cut, f"{name} {size}: 文字截斷或出界", "; ".join(cut))
    run.check(not scrolls, f"{name} {size}: 要捲動才看得到全部", str(m["scroll"]))
    return m


def layout(run, name, opener, closer="Escape", sizes=SIZES):
    """Measure one window at both sizes in both languages. Returns the text per language."""
    words = {}
    for size in sizes:
        run.size(size)
        for lang in run.langs:
            run.lang(lang)
            opener()
            m = measured(run, name, size)
            if size == "hd":
                words[lang] = m["all"]
            if callable(closer):
                closer()
            else:
                run.page.keyboard.press(closer)
            run.shut()
    run.size("hd")
    if len(words) == 2:
        zh, en = keys_in(words["zh"]), keys_in(words["en"])
        run.row(item="I2.2", window=name + "·按鍵", mode=REAL, lang_pair="zh/en", keys_zh=" ".join(zh), keys_en=" ".join(en),
                numbers_zh=" ".join(re.findall(r"[−+＋-]?\d[\d,]*(?:\s*Col)?", words["zh"])[:12]),
                numbers_en=" ".join(re.findall(r"[−+＋-]?\d[\d,]*(?:\s*Col)?", words["en"])[:12]))
        run.check(zh == en, f"{name}: 中英文提到的按鍵不同", f"{zh} ≠ {en}")
        col = [re.findall(r"[−+＋-]?\d[\d,]*\s*Col", words[lang]) for lang in ("zh", "en")]
        run.check(col[0] == col[1], f"{name}: 中英文的 Col 金額不同", f"{col[0]} ≠ {col[1]}")
    return words


def hud_layout(run, name):
    for size in SIZES:
        run.size(size)
        both = {}
        for lang in run.langs:
            run.lang(lang)
            run.frames(3)
            h = run.js(HUD)
            both[lang] = h
            bad = [e["el"] + "「" + e["text"][:20] + "」" for e in h if not e["inView"] or (e["cut"] and e["el"] in ("#use", "#hint", "#toast"))]
            clash = [a["el"] + "×" + b["el"] for i, a in enumerate(h) for b in h[i + 1:] if overlap(a["r"], b["r"])]
            run.row(item="I2.2", window="介面·" + name, size="×".join(map(str, SIZES[size])), mode=REAL,
                    parts={e["el"]: e["text"][:44] for e in h if e["el"] in ("#use", "#hint", "#pastime", "#quest")},
                    out_or_cut=bad, overlaps=clash, shot=run.shot(f"hud-{name}-{size}-{lang}"))
            run.check(not bad, f"介面 {name} {size}: 提示出界或截字", "; ".join(bad))
            run.check(not clash, f"介面 {name} {size}: 提示互相蓋住", "; ".join(clash))
        if len(both) == 2:
            for el in ("#use", "#hint", "#pastime"):
                pair = [next((e["text"] for e in both[lang] if e["el"] == el), "") for lang in ("zh", "en")]
                run.check(keys_in(pair[0]) == keys_in(pair[1]), f"介面 {name}: {el} 中英文按鍵不同", " ／ ".join(pair))
    run.size("hd")


def i2(run, opt):
    """Long English, numbers and key hints at 1280×720 and 1920×1080."""
    run.open()
    run.langs = opt.langs
    hud_layout(run, "街口")
    layout(run, "選單", hud_dialog(run, "Escape"))
    layout(run, "生活指引", hud_dialog(run, "b"))
    layout(run, "地圖標示", hud_dialog(run, "m"))
    layout(run, "合照選人", lambda: photo(run))
    run.go(z=6.35)
    hud_layout(run, "朔姨")
    layout(run, "朔姨·長衣", hud_dialog(run, target="shuo"))
    to_cart(run)
    life(run, "garden")()                                     # two stems for the kitchen
    run.page.keyboard.press("Enter")
    run.page.wait_for_function("()=>/已放進花籃|added to basket/.test(document.querySelector('#laurel-life output').textContent)", timeout=45000)
    run.page.keyboard.press("Escape")
    run.shut()
    layout(run, "花車採花", life(run, "garden"))
    into_inn(run)
    hud_layout(run, "旅店")
    layout(run, "旅店廚房", life(run, "inn"))

    def stove():
        life(run, "inn")()
        tab_to(run, "a.dataset.job==='cook:soup'")
        run.page.keyboard.press("Enter")
        run.page.wait_for_selector('#laurel-life [data-job="fire"]')
    layout(run, "旅店灶台", stove)
    layout(run, "旅店相簿", lambda: album(run))
    run.go(x=.84)
    run.go(z=-.5)
    layout(run, "旅店櫃檯·房價", hud_dialog(run, target="rest"))
    run.go(*LISTEN)
    layout(run, "旅店聽聲", hud_dialog(run, target="shutters"))
    out_of_inn(run)
    run.go(x=0)
    run.go(z=-4.3)
    hud_layout(run, "桂花攤")
    layout(run, "禾沫", hud_dialog(run, target="hemo"))
    layout(run, "桂花攤買賣", life(run, "market"))
    to_gate(run)
    hud_layout(run, "北門")
    layout(run, "北門對話", hud_dialog(run, target="rain"))


class Stopped:
    """check-demo.py's page. It stops once, at the dialog that pays the first clear."""

    def __init__(self, page, stop, shot=None):
        self._page, self._stop, self._shot = page, stop, shot

    def screenshot(self, **more):
        """check-demo.py photographs each stage of its route. That is where i6d looks."""
        return self._shot(**more) if self._shot else self._page.screenshot(**more)

    def __getattr__(self, name):
        return getattr(self._page, name)

    def wait_for_selector(self, selector, **more):
        found = self._page.wait_for_selector(selector, **more)
        if self._stop and selector == "dialog[open]" and re.search("討伐|Aster defeated", self._page.locator("#speaker").inner_text()):
            stop, self._stop = self._stop, None
            stop()
        return found


def raid(page, origin, output, before_final_strike=None):
    """check-demo.py's own route to the boss and home again: no branch, the raid ending."""
    spec = importlib.util.spec_from_file_location("demo054", Path(__file__).with_name("check-demo.py"))
    demo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(demo)
    options = argparse.Namespace(**dict.fromkeys(
        "shops_only parade lake_only cross relay stairs encore bait vista compact".split(), False))
    options.before_final_strike = before_final_strike
    demo.play(page, origin, "none", output, "raid", False, None, "after", options)


def i2e(run, opt):
    """Use the HUD language switch before victory so the actual one-time payout opens in English."""
    run.open()

    class Paid(Exception):
        pass

    def cleared():
        for size in SIZES:
            run.size(size)
            m = measured(run, "first-clear", size)
            run.check(all(label in m["all"] for label in ("Floor 055 unlocked", "＋1,200 Col", "Return to town", "Inspect the stairs"))
                      and re.search(r"＋[\d,]+ EXP", m["all"]) is not None, f"Missing payout or choices {size}", m["all"])
            n, start, trail = run.cycle()
            both = [start, *trail["tab"], *trail["shift"]]
            run.row(item="I2.2", window="first-clear", size=size, mode=REAL, stops=n, start=start["el"],
                    tab=describe(trail["tab"]), shift=describe(trail["shift"]), text=m["all"])
            run.check(n >= 2 and start["el"] == "#answers[0]" and all(f["inside"] for f in both),
                      f"Lost payout focus {size}", describe(both))
            tab_to(run, "a===document.querySelector('#answers').firstChild")
        run.page.keyboard.press("f")
        run.wait("d.zone==='outside' && d.clear && d.col===1200")
        raise Paid()

    try:
        raid(Stopped(run.page, cleared), run.origin, None, lambda: run.lang("en"))
    except Paid:
        return
    raise AssertionError("First-clear dialog was never measured")


def i2b(run, opt):
    """The first clear pays 1,200 Col. check-demo.py's own route walks and fights there, in Chinese.
    Afterwards the cleared town is measured in both languages."""
    run.open()
    told = {}

    def cleared():
        for size in SIZES:
            run.size(size)
            m = measured(run, "討伐完成", size)
            run.check("＋1,200 Col" in m["all"] and re.search(r"＋[\d,]+ EXP", m["all"]) is not None, f"討伐完成 {size}: 看不到獎勵數", m["all"][-60:])
        run.size("hd")
        n, start, trail = run.cycle()
        both = [start, *trail["tab"], *trail["shift"]]
        told.update(last_hit="尾刀獎勵" in m["all"], cuffs=any("護腕" in b["text"] for b in m["buttons"]), text=m["all"][-90:])
        run.row(item="I2.1", window="討伐完成", mode=REAL, stops=n, start=start["el"], tab=describe(trail["tab"]),
                shift=describe(trail["shift"]), **told)
        run.check(all(f["inside"] for f in both), "討伐完成: 焦點離開了對話", describe(both))
        run.check(n >= 2 and start["el"] == "#answers[0]", "討伐完成: 開啟時焦點不在第一個選項", start["el"])
        tab_to(run, "a===document.querySelector('#answers').firstChild")      # where check-demo.py expects it

    raid(Stopped(run.page, cleared), run.origin, None)
    run.check(bool(told), "討伐完成: check-demo.py 沒有走到討伐對話")
    d = run.state()
    run.check(d["clear"] and d["col"] == 1200, "通關後: 不是 1,200 Col", str(d["col"]))
    hud_layout(run, "通關後街口")
    words = layout(run, "選單·通關後", hud_dialog(run, "Escape"))
    for lang, text in words.items():
        run.check("1200 Col" in text, f"選單·通關後 {lang}: 看不到 1200 Col", text[-60:])
    words = layout(run, "討伐紀念合照", lambda: photo(run))
    run.check("討伐紀念合照" in words.get("zh", "討伐紀念合照") and "Victory portrait" in words.get("en", "Victory portrait"),
              "合照: 通關後標題不是紀念合照", str({k: v[:40] for k, v in words.items()}))
    if told.get("cuffs"):
        def cuffs():
            run.page.keyboard.press("Escape")
            run.page.wait_for_selector("#dialog[open]")
            tab_to(run, "/護腕|Cuffs/.test(a.textContent)")
            run.page.keyboard.press("Enter")
            run.page.wait_for_function("()=>/月桂護腕|Laurel Cuffs/.test(document.querySelector('#speaker').textContent)")
        layout(run, "月桂護腕", cuffs)


# --- I2.3 ------------------------------------------------------------------
NAMES = {"hemo": ("禾沫", "Hemo"), "shuo": ("朔姨", "Shuo"), "baicen": ("柏岑", "Baicen"),
         "rain": ("舟", "Zhou"), "zhou": ("舟", "Zhou")}
PROMPTS = {"rain": ("小雨", "Rain"), "zhou": ("小雨", "Rain")}


def who(run, place, life_place, guide=False):
    """F, G, B and V at one spot. Each key gets one receiver, and the other keys wait."""
    def pre():
        d = run.state()
        f = d.get("festival") or {}
        return d, {"action": d.get("action"), "prompt": run.prompt(), "pos": [round(d["x"], 1), round(d["z"], 1)],
                   "parade": f"{f.get('phase')} {round(f.get('elapsed') or 0, 1)}"}

    def others(keys):
        """Keys pressed inside an open window. Nothing may change and no second window may open."""
        mark, top = run.mark(), run.modal()
        for k in keys:
            run.page.keyboard.press(k)
        run.frames(3)
        _, ui = run.since(mark)
        return run.modal() == top and not ui, ui

    # F
    d, cells = pre()
    target = d.get("action")
    mark = run.mark()
    run.page.keyboard.down("f")
    run.page.keyboard.down("f")                               # auto-repeat of the same press
    run.page.keyboard.up("f")
    run.page.wait_for_selector("#dialog[open]")
    run.frames(3)
    speaker, pages = run.speaker(), run.since(mark)[1]
    shot = run.shot(f"{place}-F-{run.L}")
    quiet, ui = others(["g", "b", "v"])
    name, called = NAMES[target][run.L == "en"], PROMPTS.get(target, NAMES[target])[run.L == "en"]
    run.row(item="I2.3", key="F", place=place, mode=REAL, **cells, receiver=speaker, dialogs=run.modal(), pages=len(pages),
            other_keys_ignored=quiet, shot=shot)
    run.check(called in cells["prompt"] and name in speaker, f"{place} F: 提示、目標與對話不是同一人", f"{target}｜{cells['prompt']}｜{speaker}")
    run.check(run.modal() == ["dialog"] and len(pages) == 1, f"{place} F: 一次按鍵觸發了 {len(pages)} 個畫面", str(pages))
    run.check(quiet, f"{place} F: 對話中 G、B、V 起了作用", str(ui))
    run.page.keyboard.press("Escape")
    run.check(run.shut() == "#world", f"{place} F: Esc 後焦點不在 #world")
    run.check(run.since(mark)[0] == 0, f"{place} F: 出劍")

    # G
    run.wait("d.action==='%s'" % target, 20000)
    d, cells = pre()
    mark = run.mark()
    run.page.keyboard.press("g")
    run.wait("d.greeting>0", 15000)
    began = run.state()["greeting"]
    run.wait("d.greeting<1.5", 15000)
    shot = run.shot(f"{place}-G-{run.L}")
    now = run.state()
    attacks, ui = run.since(mark)
    run.row(item="I2.3", key="G", place=place, mode=REAL, **cells, receiver="揮手 greeting=%.2f（回禮者只能看圖）" % began,
            dialogs=run.modal(), pages=len(ui), action_after=now.get("action"), shot=shot)
    run.check(not run.modal() and not ui, f"{place} G: 揮手時開了視窗", str(ui))
    run.check(now.get("action") == target, f"{place} G: 揮手後 F 的目標變了", f"{target}→{now.get('action')}")
    run.check(attacks == 0, f"{place} G: 出劍")

    # B
    d, cells = pre()
    mark = run.mark()
    run.page.keyboard.press("b")
    run.page.wait_for_selector("dialog[open]")
    if not guide:
        run.page.wait_for_selector("#laurel-life[open] main article")
    run.frames(3)
    got = run.modal()
    receiver = run.speaker() if guide else run.page.locator("#laurel-life").get_attribute("data-place")
    shot = run.shot(f"{place}-B-{run.L}")
    quiet, ui = others(["f", "g", "v"] if not guide else ["g", "v"])
    run.row(item="I2.3", key="B", place=place, mode=REAL, **cells, receiver=receiver, dialogs=got, pages=len(run.since(mark)[1]),
            other_keys_ignored=quiet, shot=shot)
    want = run.T("沿花香散步", "A walk in bloom") if guide else life_place
    run.check(receiver == want and len(got) == 1, f"{place} B: 開的不是這裡的活動", f"{receiver}｜{got}")
    run.check(quiet, f"{place} B: 視窗中其他鍵起了作用", str(ui))
    run.page.keyboard.press("Escape")
    run.check(run.shut() == "#world", f"{place} B: Esc 後焦點不在 #world")

    # V
    d, cells = pre()
    mark = run.mark()
    run.page.keyboard.press("v")
    run.page.wait_for_selector("dialog.portrait54[open] .starfin-invite")
    run.frames(3)
    got = run.modal()
    receiver = run.page.locator(".starfin-place").inner_text()
    shot = run.shot(f"{place}-V-{run.L}")
    quiet, ui = others(["f", "g", "b"])
    run.row(item="I2.3", key="V", place=place, mode=REAL, **cells, receiver=receiver, dialogs=got, pages=len(run.since(mark)[1]),
            other_keys_ignored=quiet, shot=shot)
    run.check(got == ["portrait54"] and run.T("月桂城", "Laurel City") in receiver, f"{place} V: 開的不是主街合照", f"{receiver}｜{got}")
    run.check(quiet, f"{place} V: 合照中其他鍵起了作用", str(ui))
    run.page.keyboard.press("Escape")
    run.check(run.shut() == "#world", f"{place} V: Esc 後焦點不在 #world")
    run.check(run.since(mark)[0] == 0, f"{place} V: 出劍")
    run.wait("d.action==='%s'" % target, 20000)


def i3(run, opt):
    """Who answers F, G, B and V where residents, the parade and the main quest overlap."""
    run.open()
    # Reach Hemo's corner before the procession sets off at 5.2 s, and stay in its lane.
    run.hold("w", "d.z<=-2.9")
    run.go(z=-4.3)
    run.wait("d.festival.phase==='welcome' && d.festival.elapsed>=2.4", 30000)
    for lang in opt.langs:
        run.lang(lang)
        run.go(x=0, z=-4.3)
        who(run, "桂花攤·迎鯨隊伍", "market")
    passed = [r["parade"] for r in run.rows if r.get("place") == "桂花攤·迎鯨隊伍"]
    run.check(any(p.startswith("welcome") and 2 <= float(p.split()[1]) <= 9.6 for p in passed), "桂花攤: 沒有在隊伍行進中按到鍵", str(passed))
    to_gate(run)
    for lang in opt.langs:
        run.lang(lang)
        to_gate(run)
        who(run, "北門·小雨與舟", None, guide=True)
    run.go(x=-1.5)
    run.go(z=-15.5)
    for lang in opt.langs:
        run.lang(lang)
        run.go(x=-1.5, z=-15.5)
        who(run, "掛燈亭·柏岑", None, guide=True)
    run.go(x=0)
    to_cart(run)
    for lang in opt.langs:
        run.lang(lang)
        to_cart(run)
        who(run, "花車·朔姨", "garden")


# --- I2.4 ------------------------------------------------------------------
def i4(run, opt):
    """Drag, middle button, short click and scrolling inside a dialog."""
    run.open()
    page, mouse = run.page, run.page.mouse
    spot = next(p for p in ((640, 300), (640, 380), (500, 330), (800, 330))
                if run.js("p=>document.elementFromPoint(p[0],p[1]).id", list(p)) == "world")
    x, y = spot

    def act(name, fn, want, place, turned=None, settle=1.2):
        a, mark = run.state(), run.mark()
        fn()
        run.later(settle)
        run.wait("!d.attack", 20000)
        b = run.state()
        attacks, ui = run.since(mark)
        yaw = round(b["yaw"] - a["yaw"], 3)
        run.row(item="I2.4", place=place, act=name, mode=REAL, attacks=attacks, expected=want, yaw_change=yaw,
                sp=[round(a["sp"]), round(b["sp"])], ui_changes=len(ui), focus=run.focus()["el"], hp=b["hp"])
        run.check(attacks == want, f"{place} {name}: 斬擊 {attacks} 次，應為 {want}")
        if turned is not None:
            run.check((abs(yaw) > .3) == turned, f"{place} {name}: 視角變化 {yaw}")
        if abs(yaw) > .02:
            page.keyboard.press("r")
            run.wait("Math.abs(d.yaw)<.02")

    def drag(button="left", dx=200):
        mouse.move(x, y)
        mouse.down(button=button)
        mouse.move(x + dx, y, steps=5)
        mouse.up(button=button)

    def press(ms):
        mouse.move(x, y)
        mouse.down()
        page.wait_for_timeout(ms)
        mouse.up()

    def basics(place, lang):
        act("拖曳 200 px", drag, 0, place, turned=True)
        act("中鍵單擊", lambda: mouse.click(x, y, button="middle"), 0, place, turned=False)
        act("中鍵拖曳 200 px", lambda: drag("middle"), 0, place, turned=False)
        act("右鍵短按（格擋）", lambda: mouse.click(x, y, button="right"), 0, place, turned=False)
        act("滾輪", lambda: (mouse.move(x, y), mouse.wheel(0, 400)), 0, place, turned=False)
        act("短按左鍵", lambda: mouse.click(x, y), 1, place, turned=False, settle=2)
        act("按住左鍵 0.7 秒（蓄力）", lambda: press(700), 1, place, turned=False, settle=2)

    for lang in opt.langs:
        run.lang(lang)
        basics("主街 " + lang, lang)
        # A dialog takes the pointer. Nothing inside it may reach the sword or the camera.
        a, mark = run.state(), run.mark()
        page.keyboard.press("Escape")
        page.wait_for_selector("#dialog[open]")
        box = page.locator("#dialog").bounding_box()
        text = page.locator("#text").bounding_box()
        mouse.click(text["x"] + 40, text["y"] + 12)
        mouse.move(text["x"] + 40, text["y"] + 12)
        mouse.down()
        mouse.move(text["x"] + 240, text["y"] + 40, steps=4)
        mouse.up()
        mouse.wheel(0, 300)
        mouse.click(text["x"] + 40, text["y"] + 12, button="middle")
        mouse.click(12, 700)                                  # the backdrop
        mouse.click(box["x"] + box["width"] / 2, max(4, box["y"] - 30)) if box["y"] > 40 else None
        still = run.modal() == ["dialog"]
        page.locator("#dialog[open] #answers button").first.click()
        after = run.shut()
        run.later(.8)
        b = run.state()
        attacks, ui = run.since(mark)
        run.row(item="I2.4", place="主街 " + lang, act="選單內：點字、拖曳、滾輪、中鍵、點背景，再點「繼續」", mode=REAL,
                attacks=attacks, expected=0, yaw_change=round(b["yaw"] - a["yaw"], 3), stayed_open=still, focus=after,
                ui_changes=len(ui), shot=run.shot(f"menu-pointer-{lang}"))
        run.check(attacks == 0 and abs(b["yaw"] - a["yaw"]) < .01, "選單內的滑鼠事件觸發了斬擊或轉向", f"{attacks}, {b['yaw'] - a['yaw']}")
        run.check(still and after == "#world", "選單: 點背景關掉了對話，或關閉後焦點不在 #world", f"{still} {after}")
        # A short window makes the map scroll. The wheel must move the card, not the world.
        a, mark = run.state(), run.mark()
        for height in (480, 400, 330, 260):                   # shrink until the card has to scroll
            page.set_viewport_size({"width": 1280, "height": height})
            run.frames(3)
            page.keyboard.press("m")
            page.wait_for_selector("#atlas")
            room = run.js("()=>{const d=document.querySelector('#dialog');return [d.scrollHeight,d.clientHeight]}")
            if room[0] > room[1] + 1 or height == 260:      # at 260 the check below reports it
                break
            page.keyboard.press("Escape")
            run.shut()
        text = page.locator("#text").bounding_box()
        mouse.move(text["x"] + 60, text["y"] + 20)
        mouse.wheel(0, 240)
        run.frames(4)
        top = run.js("()=>document.querySelector('#dialog').scrollTop")
        shot = run.shot(f"map-scrolled-{lang}")
        if run.modal():
            page.keyboard.press("Escape")
        after = run.shut()
        page.set_viewport_size({"width": 1280, "height": 720})
        run.later(.6)
        b = run.state()
        attacks, ui = run.since(mark)
        run.row(item="I2.4", place="主街 " + lang, act=f"地圖（1280×{height}）內滾輪 240", mode=REAL, attacks=attacks, expected=0,
                scroll_room=room, scroll_top=top, yaw_change=round(b["yaw"] - a["yaw"], 3), focus=after, shot=shot)
        run.check(attacks == 0 and abs(b["yaw"] - a["yaw"]) < .01, "地圖內滾輪觸發了斬擊或轉向")
        run.check(room[0] > room[1] + 1 and top > 0, "地圖: 縮到 260 高仍不必捲動，或超出卻捲不動", f"{room} top={top}")
    # Beyond the gate a fight is allowed. One click is one swing.
    run.lang(opt.langs[0])
    run.go(z=-16.0)
    run.go(x=WEST)
    run.go(z=CLEAR)
    d = run.state()
    assert d["z"] < -21 and d["music"] == "field", (d["z"], d["music"])
    hp = d["hp"]
    basics("北門外花徑", opt.langs[0])
    run.row(item="I2.4", place="北門外花徑", act="位置與生命", mode=REAL, pos=[round(d["x"], 1), round(d["z"], 1)], track=d["music"],
            hp=[hp, run.state()["hp"]], shot=run.shot("field-click"))


# --- I2.5 ------------------------------------------------------------------
BLUR = "()=>{window.dispatchEvent(new Event('blur'))}"
BACK = "()=>{window.dispatchEvent(new Event('focus'))}"
# Returning from the synthetic case must restore the native getters.
# Leaving a constant false on document.hidden masks a real tab switch.
HIDE = """h=>{
  if(h){
    if(Object.hasOwn(document,'hidden')||Object.hasOwn(document,'visibilityState'))
      throw Error('Expected native visibility getters before simulating a hidden page');
    Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});
    Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'});
  }else{
    delete document.hidden;
    delete document.visibilityState;
  }
  document.dispatchEvent(new Event('visibilitychange'))}"""


def i5(run, opt):
    """Hold a movement or guard key, lose the window, come back."""
    run.open()
    page, kb = run.page, run.page.keyboard

    def speed(key, seconds=.7):
        """Metres per game second while the key is pressed now."""
        kb.down(key)
        run.frames(3)
        a = run.state()
        run.later(seconds)
        b = run.state()
        kb.up(key)
        run.frames(2)
        return round(abs(b["z"] - a["z"]) / (b["t"] - a["t"]), 2)

    def drift(seconds=.7):
        a = run.state()
        run.later(seconds)
        b = run.state()
        return round(((b["x"] - a["x"]) ** 2 + (b["z"] - a["z"]) ** 2) ** .5, 2)

    def home():
        run.go(x=0, z=6)

    home()
    run_speed = speed("w")
    home()
    kb.down("k")
    run.frames(3)
    guard_speed = speed("w")
    kb.up("k")
    run.row(item="I2.5", case="基準", mode=REAL, run_speed=run_speed, guard_speed=guard_speed, ratio=round(guard_speed / run_speed, 2))
    assert run_speed > 2 and .2 < guard_speed / run_speed < .6, (run_speed, guard_speed)

    def away_blur():
        run.js(BLUR)
        page.wait_for_timeout(400)
        inactive = run.state()
        page.wait_for_timeout(300)
        frozen = abs(run.state()["t"] - inactive["t"]) < .001
        run.js(BACK)
        return "合成 window blur→focus", SIM, frozen

    def away_hidden():
        run.js(HIDE, True)
        try:
            page.wait_for_timeout(600)
            t = run.state()["t"]
            page.wait_for_timeout(300)
            frozen = abs(run.state()["t"] - t) < .001
        finally:
            run.js(HIDE, False)
        assert run.js("()=>!Object.hasOwn(document,'hidden')&&!Object.hasOwn(document,'visibilityState')"), "visibility mock leaked"
        return "改寫 document.hidden 並發 visibilitychange", SIM, frozen

    def away_tab():
        # A second tab in front. Headless Chromium may keep the first one visible.
        other = run.context.new_page()
        other.goto("about:blank")
        other.bring_to_front()
        page.wait_for_timeout(700)
        hidden = run.js("()=>[document.hidden,document.hasFocus()]")
        other.close()
        page.bring_to_front()
        page.wait_for_timeout(300)
        return f"另開分頁並切到前面（hidden={hidden[0]}, hasFocus={hidden[1]}）", REAL if hidden[0] else SIM, hidden[0]

    def away_menu():
        kb.press("Escape")
        page.wait_for_selector("#dialog[open]")
        opened = run.modal() == ["dialog"]
        kb.press("Escape")
        focus = run.shut()
        return f"Esc 開選單再 Esc 關閉（焦點 {focus}）", REAL, opened and focus == "#world"

    def case(lang, held, away):
        """held is 'w', or 'k' for guard with W, or 'right' for a right-button guard with W."""
        home()
        guard = held != "w"
        if held == "k":
            kb.down("k")
        if held == "right":
            page.mouse.move(640, 300)
            page.mouse.down(button="right")
        kb.down("w")
        run.frames(4)
        moving = drift(.4)
        told, mode, happened = away()
        run.frames(4)
        still = drift(.7)
        kb.down("w")                                          # the operating system keeps repeating a held key
        run.frames(3)
        repeat = drift(.5)
        kb.up("w")
        run.frames(2)
        again = speed("w")                                    # a new press of W, the guard key still physically down
        if held == "k":
            kb.up("k")
            run.frames(2)
            kb.down("k")
            run.frames(3)
            renewed = speed("w")
            kb.up("k")
        elif held == "right":
            page.mouse.up(button="right")
            page.mouse.down(button="right")
            run.frames(3)
            renewed = speed("w")
            page.mouse.up(button="right")
        else:
            renewed = None
        f = run.focus()["el"]
        name = {"w": "按住 W", "k": "按住 K 格擋＋W", "right": "按住右鍵格擋＋W"}[held]
        run.row(item="I2.5", case=name, away=told, mode=mode, took_effect=happened, moving_before=moving, drift_after=still,
                drift_with_key_repeat=repeat, next_w_speed=again, next_guard_speed=renewed, focus=f)
        run.check(moving > .3, f"{name}／{told}: 離開前沒有在走", str(moving))
        if not happened and away is away_tab:
            # Headless Chromium keeps the first tab visible and focused. Nothing was tested here.
            run.rows[-1]["verdict"] = "待驗：無頭瀏覽器沒有真的切走，未列入通過"
            return
        run.check(still < .05 and repeat < .05, f"{name}／{told}: 回來後還在走", f"{still} m, 重複鍵 {repeat} m")
        run.check(again > run_speed * .8, f"{name}／{told}: 下一次 W 無效，或格擋沒有解除", f"{again} m/s（跑速 {run_speed}）")
        if guard:
            run.check(renewed < run_speed * .6, f"{name}／{told}: 重新按下格擋無效", f"{renewed} m/s")
        run.check(f == "#world", f"{name}／{told}: 焦點不在 #world", f)

    for lang in opt.langs:
        run.lang(lang)
        for held in ("w", "k", "right"):
            for away in (away_blur, away_hidden, away_tab, away_menu):
                if lang != opt.langs[0] and away is not away_menu:
                    continue                                  # only the menu has words in it
                case(lang, held, away)


# --- I2.6 ------------------------------------------------------------------
def quiet(run):
    """Mute with the sound button, and confirm the motion preference reached the page."""
    assert run.js("()=>matchMedia('(prefers-reduced-motion: reduce)').matches"), "reduced motion is not active"
    run.page.locator("#sound").click()
    run.wait("d.muted===true")
    d = run.state()
    run.row(item="I2.6", step="環境", mode="偏好設定：Playwright reduced_motion=reduce；靜音用聲音鈕", muted=d["muted"],
            reduced=True, shake=d.get("shakeOn"), sound_label=run.page.locator("#sound").get_attribute("aria-label"))
    run.check(d.get("shakeOn") is False, "減少動態: 鏡頭震動沒有預設關閉", str(d.get("shakeOn")))


def beats(run, last=2, timeout=12000):
    run.page.wait_for_function("n=>__i2.beats.some(r=>r&&r[0]===n)", arg=last, timeout=timeout)
    return [tuple(r) for r in run.js("()=>__i2.beats.splice(0)") if r]


def i6a(run, opt):
    """Muted and with reduced motion: the south window answers in captions."""
    run.open()
    run.lang(opt.langs[0])
    quiet(run)
    T = run.T
    run.go(z=-16.0)
    run.go(x=WEST)
    run.go(z=CLEAR)
    run.go(x=BENCH[0])
    run.go(z=BENCH[1])
    run.use("linen")
    run.page.wait_for_selector("#dialog[open]")
    run.page.locator("#dialog[open] #answers button", has_text=T("紅木圓頭", "Round red clip")).click()
    run.wait("d.save.laundry===true")
    run.shut()
    run.go(z=CLEAR)
    run.go(x=WEST)
    run.go(z=-16.0)
    run.go(x=0)
    run.go(z=4.0)
    run.go(x=1.5)
    run.go(z=SILL[1])
    run.go(x=SILL[0])
    run.use("window")
    run.page.wait_for_selector("#dialog[open]")
    m = run.js(MEASURE)
    run.row(item="I2.6", step="南窗交件對話", mode=REAL, text=run.page.locator("#text").inner_text()[:60], answers=run.answers(),
            cut=[t["el"] for t in m["texts"] if t["cut"] or not t["inView"]], shot=run.shot(f"window-dialog-{run.L}"))
    run.page.keyboard.press("Enter")
    run.wait("d.action!=='window'")
    run.shut()
    run.go(x=0)
    run.go(z=-4.3)
    run.use("hemo")
    run.page.wait_for_selector("#dialog[open]")
    run.js("()=>__i2.beats.splice(0)")
    run.page.keyboard.press("Enter")
    run.wait("d.col===160")
    heard = beats(run, 1)                                     # measure while the caption is still up
    strip = run.js("()=>{const s=document.querySelector('#south-reply');if(!s)return null;const q=s.getBoundingClientRect();"
                   "return {r:[q.x,q.y,q.width,q.height].map(Math.round),inView:q.top>=0&&q.bottom<=innerHeight&&q.left>=0&&q.right<=innerWidth,"
                   "size:getComputedStyle(s).fontSize,role:s.getAttribute('role')}}")
    shot = run.shot(f"south-street-{run.L}")
    heard += beats(run)
    toasts = run.js("()=>__i2.toasts.slice(-3)")
    run.row(item="I2.6", step="交還木栓（街上）", mode=REAL, muted=run.state()["muted"], captions=heard, strip=strip, toasts=toasts, shot=shot)
    run.check([b for b, _ in heard] == [0, 1, 2], "南窗（街上）: 字幕不是三拍", str(heard))
    run.check(T("收工了", "off work") in heard[0][1] and T("叩、叩", "Tap, tap") in heard[-1][1], "南窗（街上）: 字幕內容不對", str(heard))
    run.check(bool(strip) and strip["inView"], "南窗（街上）: 字幕不在畫面內", str(strip))
    run.check("+160 Col" in toasts, "南窗: 沒有 +160 Col 提示", str(toasts))
    run.page.wait_for_selector("#south-reply", state="detached", timeout=15000)
    run.go(x=1.5)
    into_inn(run)
    for lang in run.langs:
        run.lang(lang)
        T = run.T
        run.go(*LISTEN)
        run.js("()=>__i2.beats.splice(0)")
        run.use("shutters")
        run.page.wait_for_selector("#dialog[open]")
        heard = beats(run)
        m = run.js(MEASURE)
        strip = next((t for t in m["texts"] if t["el"] == "#south-reply"), None)
        shot = run.shot(f"south-inn-{lang}")
        run.row(item="I2.6", step="旅店聽聲", mode=REAL, muted=run.state()["muted"], speaker=run.speaker(),
                text=run.page.locator("#text").inner_text(), captions=heard, strip=strip, answers=run.answers(), shot=shot)
        run.check([b for b, _ in heard] == [0, 1, 2], f"旅店聽聲: 字幕不是三拍", str(heard))
        run.check(T("窗簾", "curtain") in heard[0][1] and T("叩、叩", "Tap, tap") in heard[-1][1], "旅店聽聲: 字幕內容不對", str(heard))
        run.check(bool(strip) and strip["inView"] and not strip["cut"], "旅店聽聲: 字幕不可見或截字", str(strip))
        # Q1 觀察：對話開著時右上角的聲音鈕點不到，要先關對話再切換靜音。
        covered = run.js("()=>{const q=document.querySelector('#sound').getBoundingClientRect(),e=document.elementFromPoint(q.x+q.width/2,q.y+q.height/2);"
                         "return e?(e.id||e.tagName):null}")
        run.row(item="I2.6", step="旅店聽聲·聲音鈕", mode=REAL, element_at_sound_button=covered, note="對話是 modal，#sound 被擋住")
        run.page.keyboard.press("Escape")
        run.check(run.shut() == "#world", "旅店聽聲: Esc 後焦點不在 #world")


def i6b(run, opt):
    """Muted and with reduced motion: the float, the line and the captions carry the pier."""
    run.open()
    quiet(run)
    to_pier(run, from_gate=False)
    signs = {"nibble": ("試咬　先等", "Nibble · wait"), "bite": ("沉了　按！", "Sunk · press!"),
             "tight": ("過緊　放開", "Too tight · let go"), "loose": ("過鬆　按住收線", "Too slack · hold to reel")}
    read = """()=>{const b=document.querySelector('#casting');if(!b)return null;const e=b.querySelector('em'),q=e.getBoundingClientRect();
      return {cue:b.dataset.cue,sign:e.hidden?'':e.textContent,phase:b.dataset.phase,title:b.querySelector('strong').textContent,
        status:b.querySelector('span').textContent,credit:b.dataset.credit,tension:+b.dataset.tension,
        inView:e.hidden||(q.top>=0&&q.left>=0&&q.right<=innerWidth&&q.bottom<=innerHeight),
        dash:b.querySelector('[data-p=line]').getAttribute('stroke-dasharray')||'',mark:(b.querySelector('[data-p=mark]').getAttribute('d')||'').length}}"""
    for lang in run.langs:
        run.lang(lang)
        run.go(z=1.38)
        run.go(x=8.2)
        cast(run)
        kb, page = run.page.keyboard, run.page
        seen, shots = {}, {}

        def look():
            s = run.js(read)
            if s and s["cue"] and s["cue"] not in seen:
                seen[s["cue"]] = s
                shots[s["cue"]] = run.shot(f"pier-{s['cue']}-{lang}")
            return s

        def settled():
            credit = page.locator("#casting").get_attribute("data-credit")
            return bool(credit) and credit != "pending"

        for attempt in range(3):                              # the same fish each time, the seed is fixed
            look()
            kb.down("Space")
            page.wait_for_selector('#casting[data-phase="cast"]')
            look()
            page.wait_for_timeout(500)
            kb.up("Space")
            deadline = time.time() + 150
            while time.time() < deadline:                     # strike when the float goes right under
                s = look()
                if s["phase"] == "bite":
                    kb.press("Space")
                if s["phase"] == "fight" or settled():
                    break
                page.wait_for_timeout(40)
            want, held = "tight", False                       # pull until it is too tight, then let it sag
            while time.time() < deadline and not settled():
                s = look()
                if s["phase"] != "fight":
                    break
                if want == "tight" and s["cue"] == "tight":
                    want = "loose"
                elif want == "loose" and s["cue"] == "loose":
                    want = "land"
                hold = want == "tight" or (want == "land" and s["cue"] not in ("tight", "dart"))
                if hold != held:
                    (kb.down if hold else kb.up)("Space")
                    held = hold
                page.wait_for_timeout(40)
            if held:
                kb.up("Space")
            page.wait_for_function("()=>{const c=document.querySelector('#casting').dataset.credit;return c&&c!=='pending'}", timeout=60000)
            if {"bite", "tight", "loose"} <= set(seen):
                break
            look()
            page.locator("#casting button").first.click()     # cast again
            page.wait_for_selector('#casting[data-phase="ready"]')
        end = run.js(read)
        shots["end"] = run.shot(f"pier-end-{lang}")
        m = run.js(MEASURE)
        for cue, s in seen.items():
            run.row(item="I2.6", step="釣台·" + cue, mode=SEED, muted=run.state()["muted"], sign=s["sign"], title=s["title"],
                    status=s["status"], line_dash=s["dash"], tick_marks=s["mark"] > 0, sign_in_view=s["inView"], shot=shots[cue])
            if cue in signs:
                run.check(s["sign"] == signs[cue][lang == "en"] and s["inView"], f"釣台 {cue}: 標語不對或出界", s["sign"])
        run.row(item="I2.6", step="釣台·結果", mode=SEED, title=end["title"], status=end["status"], credit=end["credit"],
                cues=sorted(seen), cut=[t["el"] + t["text"] for t in m["texts"] if t["cut"] or not t["inView"]],
                bad_buttons=[b["text"] for b in m["buttons"] if not b["inView"] or b["cut"]], shot=shots["end"])
        run.check("bite" in seen, "釣台: 沒有看到沉標的標語", str(sorted(seen)))
        run.check({"tight", "loose"} <= set(seen), "釣台: 沒有看到過緊與過鬆兩種標語", str(sorted(seen)))
        run.check("tight" not in seen or (seen["tight"]["mark"] > 0 and not seen["tight"]["dash"]), "釣台: 過緊時線上沒有三道刻痕")
        run.check("loose" not in seen or bool(seen["loose"]["dash"]), "釣台: 過鬆時線不是虛線")
        run.check(bool(end["title"]) and bool(end["status"]), "釣台: 結果沒有文字", str(end))
        kb.press("Escape")
        if run.modal():
            kb.press("Escape")
        run.check(run.shut() == "#world", "釣台: 收竿後焦點不在 #world")
        run.step()


def i6c(run, opt):
    """Muted and with reduced motion: the first handover, from the ball to the Laurel Arch."""
    run.open()
    run.lang(opt.langs[0])
    quiet(run)
    T, page, kb = run.T, run.page, run.page.keyboard
    to_gate(run)
    run.use("rain")
    page.wait_for_selector("#dialog[open]")
    kb.press("Enter")                                         # take the vacancy, go to the ball
    run.wait("d.mode==='idle' && d.guests>=4", 240000)
    hall = run.js("()=>({lang:document.documentElement.lang,help:document.querySelector('#help')?.textContent})")
    page.locator("#rain").click()
    run.wait("d.mode==='rain'", 60000)
    for _ in range(3):
        line = page.locator("#line").inner_text()
        page.locator("#next").click()
        page.wait_for_function("t=>document.querySelector('#line').textContent!==t", arg=line)
    run.wait("d.mode==='end' && d.phase===1 && d.age>3.25", 120000)
    ball = run.js("()=>({tag:document.querySelector('#tag').textContent,line:document.querySelector('#line').textContent})")
    music = run.state().get("music")
    run.row(item="I2.6", step="舞會·換我", mode=REAL, hall=hall, tag=ball["tag"], line=ball["line"][:70], music=music, shot=run.shot(f"ball-switch-{run.L}"))
    run.check(T("換我", "SWITCH") in ball["tag"] and T("換我", "Switch") in ball["line"], "舞會: 沒有換我的文字", str(ball))
    page.locator("#return").click()
    run.wait("d.save?.firstDance==='rain'", 120000)
    page.wait_for_function("()=>!document.querySelector('#plan').hidden", timeout=60000)
    run.check(run.state()["muted"] is True, "舞會回來後靜音被解除了")

    def board():
        return run.js("()=>({plan:document.querySelector('#plan').dataset.step,text:document.querySelector('#text').textContent,"
                      "labels:[...document.querySelectorAll('#plan b,#plan i')].map(e=>e.textContent).filter(Boolean)})")
    b = board()
    m = run.js(MEASURE)
    run.row(item="I2.6", step="北門試劍·擋住", mode=REAL, **b, answers=run.answers(), cut=[t["el"] for t in m["texts"] if t["cut"] or not t["inView"]],
            shot=run.shot(f"plan-blocked-{run.L}"))
    run.check(b["plan"] == "blocked" and T("換我", "Switch") in b["text"] and T("盾沿擋劍", "Blocked") in b["labels"], "試劍圖: 擋住的一格沒有文字", str(b))
    kb.press("f")
    page.wait_for_selector("#plan[data-step=safe]")
    b = board()
    run.row(item="I2.6", step="北門試劍·讓開", mode=REAL, **b, answers=run.answers(), shot=run.shot(f"plan-safe-{run.L}"))
    run.check(T("劍路已空", "Clear lane") in b["labels"], "試劍圖: 讓開的一格沒有文字", str(b))
    kb.press("f")
    page.wait_for_function("()=>document.querySelector('#plan').hidden")
    kb.press("Enter")                                         # go with Rain
    run.wait("d.goal==='arch' && d.route==='raid'", 60000)
    page.wait_for_selector("#dialog[open]")
    kb.press("f")
    run.shut()
    hp = run.state()["hp"]
    kb.down("Shift")
    run.hold("w", "d.z<=-47.0", 90000)
    kb.up("Shift")
    run.js("()=>__i2.toasts.splice(0)")
    run.use("arch")
    page.wait_for_function("t=>document.querySelector('#goal').innerText.includes(t)", arg=T("斜後", "diagonally"), timeout=30000)
    run.frames(3)
    cue = {"goal": page.locator("#goal").inner_text(), "toast": run.js("()=>__i2.toasts.slice()"), "rehearsal": run.state().get("rehearsal")}
    hud = run.js(HUD)
    run.row(item="I2.6", step="花冠門·讓位", mode=REAL, muted=run.state()["muted"], **cue,
            out_or_cut=[e["el"] for e in hud if not e["inView"] or (e["cut"] and e["el"] in ("#toast", "#quest"))], hp=[hp, run.state()["hp"]],
            shot=run.shot(f"arch-yield-{run.L}"))
    run.check(any(T("斜退讓位", "Step back diagonally") in t for t in cue["toast"]), "花冠門: 沒有讓位的文字提示", str(cue))
    kb.down("s")
    run.hold("a", "d.x<=-1.7", 30000)
    kb.up("s")
    run.wait("d.rehearsal==='dash' || d.rehearsal==='cut' || d.rehearsal==='open' || d.rehearsal==='done'", 30000)
    dash = {"goal": page.locator("#goal").inner_text(), "rehearsal": run.state().get("rehearsal")}
    shot = run.shot(f"arch-dash-{run.L}")
    run.wait("d.goal==='gallery'", 60000)
    run.frames(3)
    toasts = run.js("()=>__i2.toasts.slice()")
    run.row(item="I2.6", step="花冠門·同伴出劍到門開", mode=REAL, during=dash, toasts=toasts, goal=page.locator("#goal").inner_text(),
            shot=shot, shot_open=run.shot(f"arch-open-{run.L}"))
    run.check(any(T("門扣彈開了", "latch has sprung") in t for t in toasts), "花冠門: 沒有回身的文字提示", str(toasts))
    run.check(any(T("花冠門開了", "Gate open") in t for t in toasts), "花冠門: 沒有門開的文字提示", str(toasts))


CUES = """window.__cues=[];addEventListener('DOMContentLoaded',()=>{let last='';
  new MutationObserver(()=>{const e=document.querySelector('#boss span');
    const t=e&&e.getClientRects().length?e.textContent.replace(/[\\d.]+ s$/,'').trim():'';
    if(t&&t!==last){last=t;__cues.push(t)}
  }).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden']});
});"""
CUE = """()=>{const e=document.querySelector('#boss span'),q=e.getBoundingClientRect();
  return {text:e.textContent,size:getComputedStyle(e).fontSize,cut:e.scrollWidth>e.clientWidth+1,
    inView:q.width>0&&q.top>=0&&q.left>=0&&q.right<=innerWidth&&q.bottom<=innerHeight}}"""


def i6d(run, opt):
    """Muted and with reduced motion: the handovers in the boss room, in Chinese.
    check-demo.py's route fights. The sound goes off with the sound button on entering the room."""
    run.open()
    run.context.add_init_script(CUES)
    seen = {}

    def stage(path=None, **more):
        name = Path(path).stem.split("-", 1)[1]
        if name == "boss":
            quiet(run)
        if name in ("switch", "step", "phase1"):
            seen[name] = run.js(CUE)
            run.row(item="I2.6", step="王房·" + name, mode=REAL, muted=run.state()["muted"], cue=seen[name], shot=run.shot("boss-" + name))

    def cleared():
        cues, d = run.js("()=>__cues"), run.state()
        seen["all"] = cues
        run.row(item="I2.6", step="王房·全程提示", mode=REAL, muted=d["muted"], shake=d.get("shakeOn"), cues=cues,
                shot=run.shot("boss-clear"))
        run.check(d["muted"] is True and d.get("shakeOn") is False, "王房: 打完時不是靜音加減少動態", str([d["muted"], d.get("shakeOn")]))
        run.check(any("換我" in c and "F" in c and "Q" in c for c in cues), "王房: 沒有「換我」與按鍵的文字提示", str(cues))
        run.check(any("讓出劍路" in c for c in cues), "王房: 沒有讓位的文字提示", str(cues))
        run.check(any("出劍" in c and "J" in c for c in cues), "王房: 沒有出劍的文字提示", str(cues))

    raid(Stopped(run.page, cleared, stage), run.origin, Path("stage"))
    run.check("all" in seen, "王房: check-demo.py 沒有走到討伐對話")
    for name in ("switch", "step", "phase1"):
        cue = seen.get(name)
        run.check(bool(cue) and cue["inView"] and not cue["cut"] and bool(cue["text"]), f"王房 {name}: 提示不可見或截字", str(cue))
    run.check("換我" in (seen.get("switch") or {}).get("text", ""), "王房: 換手當下畫面上沒有「換我」", str(seen.get("switch")))


SCENARIOS = {"i1a": (i1a, False), "i1b": (i1b, False), "i2a": (i2, False), "i2b": (i2b, False), "i2e": (i2e, False), "i3": (i3, False), "i4": (i4, False),
             "i5": (i5, False), "i6a": (i6a, True), "i6b": (i6b, True), "i6c": (i6c, True), "i6d": (i6d, True)}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, help="folder for matrix-*.json and shots/")
    parser.add_argument("--only", help="an item, i1 … i6, or one scenario such as i6b")
    parser.add_argument("--i1b-rod-control", action="store_true",
                        help="negative control for --only i1b, expect the original distance check to fail at the rod rack")
    parser.add_argument("--lang", choices=["zh", "en", "both"], default="both")
    parser.add_argument("--docs", type=Path, help="serve another docs folder, for example ../results/_base/docs")
    parser.add_argument("--tag", default="", help="suffix for the matrix file, for example base")
    parser.add_argument("--gpu", action="store_true", help="ANGLE D3D11 on a real graphics card instead of SwiftShader")
    opt = parser.parse_args()
    if opt.i1b_rod_control and opt.only != "i1b":
        parser.error("--i1b-rod-control requires --only i1b")
    if opt.gpu:
        GPU[:] = ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"]
    opt.langs = ["zh", "en"] if opt.lang == "both" else [opt.lang]
    if opt.out:
        (opt.out / "shots").mkdir(parents=True, exist_ok=True)
    docs = (opt.docs or Path(__file__).resolve().parents[3] / "docs").resolve()
    chosen = [k for k in SCENARIOS if k.startswith(opt.only or "")]
    assert chosen, "unknown scenario " + str(opt.only)
    failed = []
    with Server(("127.0.0.1", 0), partial(Quiet, directory=str(docs))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        origin = f"http://127.0.0.1:{server.server_port}"
        try:
            for name in chosen:
                route, reduced = SCENARIOS[name]
                run = Run(pw, origin, name + (("-" + opt.tag) if opt.tag else ""), opt.out, reduced)
                run.langs = opt.langs
                began = time.time()
                try:
                    route(run, opt)
                    run.check(not run.problems, "主控台錯誤或外部請求", str(run.problems[:3]))
                    run.check(run.state()["error"] == 0, "WebGL 錯誤")
                except Exception as error:
                    run.failed.append("中斷：" + str(error).splitlines()[0][:300])
                    print("ABORT", name, error, flush=True)
                    try:
                        print(run.page.locator("#world").get_attribute("data-metrics"), flush=True)
                        run.shot("failure")
                    except Exception:
                        pass
                finally:
                    took = round(time.time() - began)
                    if opt.out:
                        (opt.out / f"matrix-{run.name}.json").write_text(json.dumps(
                            {"scenario": run.name, "docs": str(docs), "seconds": took, "failed": run.failed, "rows": run.rows},
                            ensure_ascii=False, indent=1), encoding="utf-8")
                    print(("FAIL" if run.failed else "PASS"), name, f"{took}s", f"{len(run.rows)} rows", flush=True)
                    for line in run.failed:
                        print("   ✕", line, flush=True)
                    failed += [name + ": " + line for line in run.failed]
                    run.close()
        finally:
            server.shutdown()
    if failed:
        raise SystemExit(f"{len(failed)} expectation(s) failed")


if __name__ == "__main__":
    main()
