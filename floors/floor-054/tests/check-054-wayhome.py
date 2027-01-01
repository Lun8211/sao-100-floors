# MIT · ai_assisted: true · human_reviewed: true
"""F054 D 包 ?wayhome=1「帶我回月桂城」的實機檢查。需 Playwright 與 Chromium，僅供本機驗收。

每個情境用全新的瀏覽器資料夾。步行中的操作都是真實鍵盤或滑鼠事件，
只讀 ?diagnostics=1 公布的 data-walk、data-metrics、焦點與畫面文字。
下列不是正常實走，rows 的 mode 欄會標出來，報告要分欄：
  注入存檔    用共用存檔的 createDefault 寫一份指定旗標的主檔，省掉打到該進度的過程（不是平衡驗證）
  注入路段    先寫 sessionStorage 的步行紀錄，再走遊戲原本的 loadTrail 續走，用來站在精確的公尺數上
  注入旗標    攔下 game.js 多掛一行把 journal 交給測試，在預覽期間改 has()；正式遊玩中旗標不會在步行途中改變
  隔離入口    攔下 game.js 把 legOnly:false 換成 legOnly:true，只為了看局部模式的介面
  合成失焦    無頭瀏覽器沒有真正的切頁，改派 blur 事件
  固定時鐘    Date.now 從固定時刻起算，讓前後對照圖的季節、天氣、日照一致

    python -B check-054-wayhome.py --gpu --out <目錄>                     # 全部（旗標開啟的情境）
    python -B check-054-wayhome.py --gpu --only matrix --base <基準 docs> --out <目錄>
    python -B check-054-wayhome.py --gpu --only manual --docs <基準 docs> --flag "" --tag base --out <目錄>
    python -B check-054-wayhome.py --gpu --only compact --lang en --out <目錄>  # 同路口、兩窄窗
"""
import argparse
import json
import shutil
import tempfile
import time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import parse_qs

from playwright.sync_api import sync_playwright

GPU = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
FLOOR = "/demos/floor-054/"
STATIC = FLOOR + "style.css"      # same origin, runs no game code
TRAIL = "laurel-054-walk-v1-ridge"
CLOCK = "(()=>{const t0=Date.UTC(2026,4,14,2,30,0),p0=performance.now();Date.now=()=>t0+performance.now()-p0})()"
RENDERER = """()=>{const g=document.createElement('canvas').getContext('webgl2');if(!g)return 'no webgl';
  const e=g.getExtension('WEBGL_debug_renderer_info');return e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER)}"""
PUT = """raw=>new Promise((res,rej)=>{const r=indexedDB.open('aincrad-save',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('saves');r.onerror=()=>rej(r.error);
  r.onsuccess=()=>{const db=r.result,tx=db.transaction('saves','readwrite');tx.objectStore('saves').put(raw,'main');
    tx.oncomplete=()=>{db.close();res(true)};tx.onerror=tx.onabort=()=>rej(tx.error)}})"""
SNAP = """async()=>{
  const names=(await indexedDB.databases()).map(d=>d.name).sort();
  const save=!names.includes('aincrad-save')?null:await new Promise((res,rej)=>{
    const r=indexedDB.open('aincrad-save');r.onerror=()=>rej(r.error);
    r.onsuccess=()=>{const db=r.result,q=db.transaction('saves').objectStore('saves').get('main');
      q.onsuccess=()=>{db.close();res(q.result??null)};q.onerror=()=>{db.close();rej(q.error)}}});
  return {dbs:names,save,local:Object.fromEntries(Object.entries(localStorage)),session:Object.fromEntries(Object.entries(sessionStorage))}}"""
WALK = "JSON.parse(document.querySelector('#world').dataset.walk||'null')"
PANEL = """()=>{const p=document.querySelector('#walkPanel');if(!p)return null;
  const a=document.activeElement,sign=document.querySelector('#walkSign'),box=p.getBoundingClientRect();
  const seen=e=>{const q=e.getBoundingClientRect();return q.top>=box.top-1&&q.bottom<=box.bottom+1&&q.left>=-1&&q.right<=innerWidth+1};
  return {open:!p.hidden,title:p.querySelector('strong')?.textContent??null,status:p.querySelector('#walkHome')?.textContent??null,
    statusSeen:p.querySelector('#walkHome')?seen(p.querySelector('#walkHome')):null,
    buttons:[...p.querySelectorAll('button')].map(b=>b.textContent+(b.disabled?' [disabled]':'')),
    focus:p.contains(a)?a.textContent:a?.id||a?.tagName||null,focusSeen:p.contains(a)?seen(a):null,
    cut:[...p.querySelectorAll('button')].filter(b=>b.scrollWidth>b.clientWidth+1).map(b=>b.textContent),
    box:[box.x,box.y,box.width,box.height].map(Math.round),fits:box.left>=-1&&box.top>=-1&&box.right<=innerWidth+1&&box.bottom<=innerHeight+1,
    tip:p.querySelector('small')?.textContent??null,sign:sign.hidden?null:sign.textContent,
    keysHidden:document.querySelector('#walkKeys').hidden,hint:document.querySelector('#walkHint').textContent,
    html:p.innerHTML}}"""
NAMES = {"zh": {"hall": "月桂城", "pegs": "掛燈亭", "lake": "星降湖", "fields": "雲崖花徑", "tower": "王冠迴廊", "press": "王街盡頭", "landing": "落肩階", "shed": "湖畔花庭"},
         "en": {"hall": "Laurel City", "pegs": "Lanterns", "lake": "Starfall Lake", "fields": "Cloud Ridge", "tower": "Crown Gallery", "press": "Kingsway", "landing": "Landing", "shed": "Rosebank"}}
TEXT = {"zh": {"on": "帶我回月桂城", "off": "取消回城指引", "mark": "→ 回城", "next": "下一站", "hint": "回城下一站", "arrived": "已到月桂城", "none": "沒有開放的路回月桂城",
               "shut": "這條路已關閉", "changed": "路況變了", "turn": "折返", "close": "繼續步行", "left": "還有 {} 段"},
        "en": {"on": "Take me back to Laurel City", "off": "Cancel guidance home", "mark": "→ Home", "next": "Next:", "hint": "Home via", "arrived": "You have reached Laurel City", "none": "No open road leads to Laurel City",
               "shut": "That road has closed", "changed": "Conditions changed", "turn": "Turn around", "close": "Close", "left": "{} road"}}
# sample 1 · lift 2 · brake 4 · cleared 8 · shared 16, as in route-expectations.json
BITS = ["sample", "lift", "brake", "cleared", "shared"]
SPOTS = {"hall": ("town", "home"), "pegs": ("town", "north"), "lake": ("lake", "pier"), "tower": ("tower", "entry")}


class Quiet(SimpleHTTPRequestHandler):
    # Reuse the browser connection pool for the module graph on every reload.
    protocol_version = "HTTP/1.1"
    timeout = 15

    def log_message(self, *args):
        pass


class Server(ThreadingHTTPServer):
    request_queue_size = 128
    daemon_threads = True


class Run:
    def __init__(self, pw, origin, docs, name, opt, lang="zh", size=(1280, 720), flag=None, reduced=False, video=False, edit=None):
        self.pw, self.origin, self.docs, self.name, self.opt, self.L = pw, origin, docs, name, opt, lang
        self.flag = opt.flag if flag is None else flag
        # Like URLSearchParams.get(), inspect the first value even when other experiments share the URL.
        self.guided = parse_qs(self.flag, keep_blank_values=True).get("wayhome", [""])[0] == "1"
        self.profile = tempfile.mkdtemp(prefix="f054-wayhome-")
        self.rows, self.failed, self.problems, self.requests = [], [], [], []
        self.t, self.n = TEXT[lang], NAMES[lang]
        self.videos = (opt.out / "video" / name) if video and opt.out else None
        more = {"record_video_dir": str(self.videos), "record_video_size": {"width": size[0], "height": size[1]}} if self.videos else {}
        self.context = pw.chromium.launch_persistent_context(
            self.profile, executable_path=shutil.which("chromium"), args=GPU, viewport={"width": size[0], "height": size[1]},
            reduced_motion="reduce" if reduced else "no-preference", **more)
        self.began = time.time()           # 錄影從這裡開始，rows 的 at_s 就是影片時間碼（秒）
        self.context.add_init_script(CLOCK)
        self.page = page = self.context.pages[0]
        page.on("pageerror", lambda e: self.problems.append(str(e)))
        page.on("console", lambda m: self.problems.append(m.text) if m.type == "error" else None)
        page.on("response", lambda r: self.problems.append(f"{r.status} {r.url}") if r.status >= 400 else None)
        page.on("request", lambda r: self.requests.append(r.url.split("/")[-1].split("?")[0]))
        page.set_default_timeout(60000)
        if edit:
            needle, patch = edit
            body = (docs / "demos/floor-054/game.js").read_text(encoding="utf-8")
            assert body.count(needle) == 1, needle
            page.route("**/demos/floor-054/game.js", lambda r: r.fulfill(body=body.replace(needle, patch), content_type="text/javascript"))

    # --- set up ------------------------------------------------------------
    def seed(self, mask, spot, extra=()):
        """注入存檔。"""
        page = self.page
        page.goto(self.origin + STATIC)
        doc = page.evaluate("import('/shared/aincrad-save/save.js').then(m=>m.createDefault(54,'Rin'))")
        flags = ["brief", "raid", *[k for i, k in enumerate(BITS) if mask & 1 << i and k not in ("lift", "brake")], *extra]
        doc["world_flags"] = {"flag_f054_" + k: True for k in flags}
        scene, checkpoint = SPOTS[spot]
        doc["floor054_world"] = {"scene": scene, "checkpoint": checkpoint, "phase": "morning", "welcomeSeen": True,
                                 "invitation": True, "firstDance": "rain", "lift": bool(mask & 2), "brake": bool(mask & 4)}
        text = json.dumps(doc, ensure_ascii=False)
        assert page.evaluate("t=>import('/shared/aincrad-save/save.js').then(m=>m.inspect(t).status)", text) == "ok"
        assert page.evaluate(PUT, text)

    def open(self, more=""):
        query = "?diagnostics=1&quality=low" + ("&lang=en" if self.L == "en" else "") + ("&" + self.flag if self.flag else "") + more
        page = self.page
        page.goto(self.origin + FLOOR + query)
        renderer = page.evaluate(RENDERER)
        print("RENDERER", self.name, renderer, "| URL", page.url, flush=True)
        self.renderer = renderer
        if "d3d11" in GPU[0] and "NVIDIA" not in renderer:
            raise SystemExit("--gpu 沒有用到顯卡，實際是 " + renderer)
        page.wait_for_function("()=>JSON.parse(document.querySelector('#world')?.dataset.metrics||'{}').frame>=4", timeout=150000)
        return self.state()

    def close(self):
        video = self.page.video
        self.context.close()
        if video and self.videos:
            Path(video.path()).replace(self.videos.parent / (self.name + ".webm"))
            shutil.rmtree(self.videos, ignore_errors=True)
        shutil.rmtree(self.profile, ignore_errors=True)

    # --- reading -----------------------------------------------------------
    def state(self):
        return json.loads(self.page.locator("#world").get_attribute("data-metrics"))

    def walk(self):
        return self.page.evaluate("()=>" + WALK)

    def panel(self):
        return self.page.evaluate(PANEL)

    def snap(self):
        return self.page.evaluate(SNAP)

    def wait_walk(self, condition, timeout=120000):
        self.page.wait_for_function("()=>{const w=" + WALK + ";return w&&(" + condition + ")}", timeout=timeout)
        return self.walk()

    def shot(self, name):
        if self.opt.out:
            self.page.screenshot(path=self.opt.out / "shots" / f"{self.name}-{name}.jpg", type="jpeg", quality=92)

    def row(self, step, mode="實走", **cells):
        self.rows.append({"step": step, "at_s": round(time.time() - self.began, 1), "mode": mode, **cells})

    def check(self, ok, what, detail=""):
        if not ok:
            self.failed.append(what + ("　" + str(detail)[:400] if detail != "" else ""))
            print("   ✕", self.name, what, str(detail)[:400], flush=True)
        return ok

    # --- real input ----------------------------------------------------------
    def enter(self):
        """M、選到步行、Enter。回傳地圖上那顆按鈕的字。"""
        page = self.page
        page.keyboard.press("m")
        page.wait_for_selector("#atlas")
        find = "()=>{const a=document.activeElement;return a&&/步行全境|Walk the floor|續走至|Resume to/.test(a.textContent)?a.textContent:null}"
        for _ in range(14):
            label = page.evaluate(find)
            if label:
                break
            page.keyboard.press("ArrowDown")
        assert label, "地圖上沒有步行按鈕"
        page.keyboard.press("Enter")
        page.wait_for_selector("#range054")
        self.wait_walk("w.loaded!==false&&w.t>0")
        return label

    def menu(self, want=True):
        self.page.keyboard.press("m")
        self.page.wait_for_function("want=>document.querySelector('#walkPanel').hidden!==want", arg=want)
        return self.panel()

    def to(self, text, keys=("ArrowDown",), limit=12):
        """真的按方向鍵或 Tab，直到焦點落在含有該字的按鈕上。"""
        for i in range(limit):
            focus = self.panel()["focus"] or ""
            if text in focus:
                return i
            self.page.keyboard.press(keys[i % len(keys)])
        raise AssertionError(f"走不到按鈕 {text}，焦點停在 {focus}")

    def pick(self, text):
        self.to(text)
        self.page.keyboard.press("Enter")
        self.page.wait_for_timeout(120)
        return self.panel()

    def fast(self, at, timeout=120000):
        """Shift＋T 疾行到下一個路口（遊戲原有的操作）。"""
        page = self.page
        page.keyboard.down("Shift")
        page.keyboard.press("t")
        try:
            return self.wait_walk(f"w.at==='{at}'&&!w.auto&&w.remain<3", timeout)
        finally:
            page.keyboard.up("Shift")

    def hold(self, key, ms):
        self.page.keyboard.down(key)
        self.page.wait_for_timeout(ms)
        self.page.keyboard.up(key)
        self.page.wait_for_timeout(120)
        return self.walk()

    def quit(self):
        """Esc 收面板（若開著），再 Esc 離開步行。"""
        if self.panel()["open"]:
            self.page.keyboard.press("Escape")
            self.page.wait_for_function("()=>document.querySelector('#walkPanel').hidden")
        self.page.keyboard.press("Escape")
        self.page.wait_for_function("()=>!document.querySelector('#range054')")
        self.page.wait_for_timeout(300)

    def leave(self, key="f"):
        self.page.keyboard.press(key)
        self.page.wait_for_function("()=>!document.querySelector('#range054')")
        self.page.wait_for_function("()=>document.activeElement&&document.activeElement.id==='world'&&!document.querySelector('dialog[open]')")
        self.page.wait_for_timeout(400)
        return self.state()


def home_on(run, at, next_key, left):
    """在路口面板啟用指引，核對提示、標記、焦點，以及啟用本身不會移動人。"""
    before = run.walk()
    p = run.pick(run.t["on"])
    after = run.walk()
    name = run.n[next_key]
    marked = [b for b in p["buttons"] if run.t["mark"] in b]
    run.check(p["open"] and p["status"] and run.t["next"] in p["status"] and name in p["status"] and run.t["left"].format(left) in p["status"],
              f"{at}: 提示沒有寫下一站 {name} 與剩 {left} 段", p["status"])
    run.check(len(marked) == 1 and name in marked[0] and run.t["mark"] in (p["focus"] or ""), f"{at}: 建議的路沒有標記或焦點不在上面", [marked, p["focus"]])
    run.check(any(run.t["off"] in b for b in p["buttons"]) and not any(run.t["on"] in b for b in p["buttons"]), f"{at}: 啟用後按鈕沒有變成取消", p["buttons"])
    run.check(p["sign"] and name in p["sign"], f"{at}: 路標預覽不是下一站", p["sign"])
    run.check((after["id"], after["d"], after["auto"], after["at"]) == (before["id"], before["d"], before["auto"], before["at"]) and not after["auto"],
              f"{at}: 啟用提示時移動了、啟動了 T 或換了路", [before, after])
    run.check(after.get("homeward") is True and after.get("preview") == next_key, f"{at}: 診斷值不符", after)
    run.row(f"{at} 啟用指引", status=p["status"], buttons=p["buttons"], focus=p["focus"], sign=p["sign"], d=after["d"], auto=after["auto"])
    return p


def junction(run, at):
    w = run.walk()
    run.check(w["at"] == at and not w["auto"], f"應該停在 {at}", w)
    return w


# --- scenarios ---------------------------------------------------------------
def manual(run):
    """不用指引，照原流程選路：王冠迴廊 → 掛燈亭 → 月桂城。基準版與候選關閉時的畫面文字要一模一樣。"""
    run.seed(23, "tower")
    d = run.open()
    assert d["zone"] == "tower", d
    label = run.enter()
    trace = [("atlas", label)]
    w = junction(run, "tower")
    p = run.menu()
    run.shot("1-tower-panel")
    trace.append(("tower", p["title"], p["buttons"], p["focus"], p["tip"], p["html"]))
    run.row("王冠迴廊按 M", buttons=p["buttons"], focus=p["focus"])
    run.pick(run.n["pegs"])
    run.fast("pegs")
    trace.append(("pegs-hint", run.panel()["hint"]))
    run.row("疾行到掛燈亭", hint=run.panel()["hint"])
    p = run.menu()
    run.shot("2-pegs-panel")
    trace.append(("pegs", p["title"], p["buttons"], p["focus"], p["tip"], p["html"]))
    run.row("掛燈亭按 M", buttons=p["buttons"], focus=p["focus"])
    run.pick(run.n["hall"])
    run.fast("hall")
    run.page.wait_for_timeout(300)
    trace.append(("hall-hint", run.panel()["hint"]))
    run.row("疾行到月桂城", hint=run.panel()["hint"])
    run.shot("3-hall")
    p = run.menu()
    trace.append(("hall", p["title"], p["buttons"], p["focus"], p["tip"], p["html"]))
    run.shot("4-hall-panel")
    run.menu(False)
    d = run.leave("f")
    trace.append(("town", d["zone"], round(d["x"], 1), round(d["z"], 1)))
    run.check(d["zone"] == "outside" and abs(d["z"] - 7) < 1.5, "F 沒有回到月桂城主街", d)
    run.check("wayhome.js" not in run.requests or run.guided, "關閉時下載了規劃器", "")
    run.row("F 進城", zone=d["zone"], z=round(d["z"], 2), requested_wayhome="wayhome.js" in run.requests)
    run.trace = trace


def full(run):
    """王冠迴廊（守燈小徑已開，遮罩 23）用指引回城：應走第 8、3 段。"""
    run.seed(23, "tower")
    d = run.open()
    assert d["zone"] == "tower", d
    before = run.snap()
    run.enter()
    junction(run, "tower")
    p = run.menu()
    run.shot("1-tower-panel")
    run.check(p["status"] is None and sum(run.t["on"] in b for b in p["buttons"]) == 1 and not any(run.t["mark"] in b for b in p["buttons"]),
              "路口面板一開始應該只多一顆「帶我回月桂城」，沒有提示", p)
    order = p["buttons"]
    run.check(run.t["on"] in order[-2] and run.t["close"] in order[-1] and len(order) == 5, "新按鈕應排在道路清單之後、繼續步行之前", order)
    home_on(run, "tower", "pegs", 2)
    run.shot("2-tower-guided")
    still = run.walk()
    run.page.wait_for_timeout(1500)
    run.check(run.walk()["d"] == still["d"] and run.panel()["open"], "聚焦在建議上 1.5 秒，人動了或面板關了", run.walk())
    run.page.keyboard.press("Enter")
    w = run.wait_walk("w.id===8")
    run.check(not w["auto"] and w["remain"] > 1800, "確認後應該站在第 8 段起點，不自動前進", w)
    run.page.wait_for_timeout(1200)
    run.check(abs(run.walk()["remain"] - w["remain"]) < .001, "確認後沒有按鍵卻前進了", run.walk())
    run.fast("pegs")
    run.page.wait_for_timeout(300)
    hint = run.panel()["hint"]
    run.check(run.t["hint"] in hint and run.n["hall"] in hint, "到掛燈亭後提示列沒有寫回城下一站", hint)
    run.shot("3-pegs-hint")
    p = run.menu()
    run.check(p["status"] and run.n["hall"] in p["status"] and run.t["left"].format(1) in p["status"] and run.t["mark"] in (p["focus"] or ""), "掛燈亭：應建議月桂城、剩 1 段", p)
    run.shot("4-pegs-panel")
    run.row("掛燈亭重算", status=p["status"], buttons=p["buttons"], focus=p["focus"], hint=hint)
    run.page.keyboard.press("Enter")
    run.wait_walk("w.id===3")
    run.fast("hall")
    run.page.wait_for_timeout(300)
    w, hint = run.walk(), run.panel()["hint"]
    run.check(run.t["arrived"] in hint and w.get("homeward") is False, "到月桂城後應顯示已到城並結束指引", [hint, w])
    run.shot("5-hall-arrived")
    p = run.menu()
    run.check(p["status"] and run.t["arrived"] in p["status"] and not any(run.t["mark"] in b for b in p["buttons"]) and any(run.t["on"] in b for b in p["buttons"]),
              "月桂城面板：已到城、沒有建議、可再啟用", p)
    run.shot("6-hall-panel")
    run.row("抵達月桂城", status=p["status"], buttons=p["buttons"], hint=hint)
    during = run.snap()
    run.check(during["save"] == before["save"] and during["local"] == before["local"] and during["dbs"] == before["dbs"], "步行與指引期間存檔或 localStorage 變了", "")
    record = json.loads(during["session"].get(TRAIL, "{}"))
    run.check(sorted(record) == ["d", "home", "id", "offset", "sign"] and list(during["session"]) == [TRAIL], "sessionStorage 多了欄位或項目", during["session"])
    run.menu(False)
    d = run.leave("f")
    run.check(d["zone"] == "outside" and abs(d["z"] - 7) < 1.5, "F 沒有回到月桂城主街", d)
    after = run.snap()
    run.check(TRAIL not in after["session"] and not after["session"], "離開步行後 sessionStorage 應清空", after["session"])
    run.row("F 進城", zone=d["zone"], z=round(d["z"], 2), session=after["session"])


def detour(run):
    """不照建議走，每到新路口重算：迴廊→花徑（建議是掛燈亭）→掛燈亭→星降湖（建議是月桂城）→月桂城。"""
    run.seed(23, "tower")
    run.open()
    run.enter()
    run.menu()
    home_on(run, "tower", "pegs", 2)
    run.pick(run.n["fields"])
    w = run.wait_walk("w.id===6")
    run.check(w.get("homeward") is True, "自行改道後指引應該還開著", w)
    run.fast("fields")
    p = run.menu()
    run.check(p["status"] and run.n["pegs"] in p["status"] and run.t["left"].format(2) in p["status"], "雲崖花徑：應從這裡重算，下一站掛燈亭、剩 2 段", p["status"])
    run.shot("1-fields-replanned")
    run.row("改道到雲崖花徑後重算", status=p["status"], buttons=p["buttons"], focus=p["focus"])
    run.page.keyboard.press("Enter")
    run.wait_walk("w.id===4")
    run.fast("pegs")
    p = run.menu()
    run.check(run.n["hall"] in p["status"] and run.t["left"].format(1) in p["status"], "掛燈亭：下一站月桂城", p["status"])
    run.pick(run.n["lake"])
    run.wait_walk("w.id===2")
    run.fast("lake")
    run.page.wait_for_timeout(300)
    p = run.menu()
    run.check(run.n["hall"] in p["status"] and run.t["left"].format(1) in p["status"] and run.t["mark"] in (p["focus"] or ""), "星降湖：走錯後應重算為直達月桂城", p)
    run.shot("2-lake-replanned")
    run.row("走到星降湖後重算", status=p["status"], buttons=p["buttons"], focus=p["focus"])
    run.page.keyboard.press("Enter")
    run.wait_walk("w.id===0")
    run.fast("hall")
    run.page.wait_for_timeout(300)
    run.check(run.t["arrived"] in run.panel()["hint"], "改道後仍應抵達月桂城", run.panel()["hint"])
    d = run.leave("e")
    run.check(d["zone"] == "outside", "E 沒有進城", d)
    run.row("E 進城", zone=d["zone"], z=round(d["z"], 2))


def edge(run):
    """端點 3 公尺：2.9、恰好 3、3.01。兩端都驗。"""
    run.seed(1, "hall")
    run.open()
    length = run.page.evaluate("import('/demos/floor-054/country.js').then(m=>m.links[3].length)")
    cases = [("城端 2.9", 2.9, "hall"), ("城端 3", 3, "hall"), ("城端 3.01", 3.01, None),
             ("亭端 3.01", length - 3.01, None), ("亭端 3", length - 3, "pegs"), ("亭端 2.9", length - 2.9, "pegs")]
    for label, d, at in cases:
        run.page.evaluate("([k,v])=>sessionStorage.setItem(k,JSON.stringify(v))", [TRAIL, {"id": 3, "d": d, "offset": 0, "sign": 1, "home": "hall"}])
        run.enter()
        w = run.walk()
        run.check(w["id"] == 3 and w["d"] == d and w["at"] == at, f"{label}: 續走位置不對", w)
        p = run.menu()
        has_toggle = any(run.t["on"] in b for b in p["buttons"])
        if at is None:
            run.check(not has_toggle and len(p["buttons"]) == 2 and run.t["turn"] in p["buttons"][0] and run.t["close"] in p["buttons"][1] and p["status"] is None,
                      f"{label}: 路中應只有折返與繼續步行", p["buttons"])
        else:
            run.check(has_toggle and p["status"] is None, f"{label}: 端點應該有回城按鈕", p["buttons"])
            p2 = run.pick(run.t["on"])
            if at == "hall":
                run.check(run.t["arrived"] in (p2["status"] or "") and not any(run.t["mark"] in b for b in p2["buttons"]) and any(run.t["on"] in b for b in p2["buttons"]),
                          f"{label}: 人在月桂城，應回已到城", p2)
            else:
                run.check(run.n["hall"] in (p2["status"] or "") and run.t["left"].format(1) in p2["status"], f"{label}: 應建議月桂城", p2["status"])
            p = p2
        run.shot("edge-" + label.replace(" ", "-"))
        run.row(label, mode="注入路段", d=d, at=at, buttons=p["buttons"], status=p["status"])
        if label == "亭端 3":
            # 指引開著，走出 3 公尺再走回來。S 是遊戲原有的後退。
            run.menu(False)
            run.check(run.t["hint"] in run.panel()["hint"], "端點應有回城下一站", run.panel()["hint"])
            w = run.hold("s", 350)
            mid = run.panel()["hint"]
            run.check(w["at"] is None and run.t["hint"] not in mid and w.get("homeward") is True, "走出 3 公尺後路中不該提示，但指引要保留", [w, mid])
            p = run.menu()
            run.check(not any(run.t["on"] in b or run.t["off"] in b for b in p["buttons"]) and p["status"] is None and len(p["buttons"]) == 2, "路中面板不該有回城項目", p["buttons"])
            run.shot("edge-mid-road")
            run.pick(run.t["turn"])            # 路中折返：只換方向
            w2 = run.walk()
            run.check(w2["next"] == "hall" and w2.get("homeward") is True and abs(w2["d"] - w["d"]) < .001, "折返應只換方向、不動人、不關指引", [w, w2])
            run.menu()
            run.pick(run.t["turn"])
            run.hold("w", 900)
            w3 = run.wait_walk("w.at==='pegs'", 8000)
            back = run.panel()["hint"]
            run.check(run.t["hint"] in back, "走回端點後提示應回來", back)
            run.row("亭端 3 走出再走回", mode="實走", out_d=w["d"], out_hint=mid, back_d=w3["d"], back_hint=back)
        run.quit()


EXPOSE = ("const main=story(g,journal,ui,audio,save,visit,attend);", "const main=story(g,journal,ui,audio,save,visit,attend);window.__f054journal=journal;")
FORCE = "flags=>{const j=window.__f054journal;j.__real??=j.has;j.has=k=>k in flags?flags[k]:j.__real(k)}"


def stale(run):
    """預覽期間旗標變了再確認。旗標在正式遊玩的步行途中不會變，這裡是注入。"""
    # A：建議的路被關掉（守燈小徑 shared 失效）
    run.seed(23, "tower")
    run.open()
    run.enter()
    run.menu()
    home_on(run, "tower", "pegs", 2)
    run.page.evaluate(FORCE, {"shared": False})
    before = run.walk()
    run.page.keyboard.press("Enter")
    run.page.wait_for_timeout(300)
    p, w = run.panel(), run.walk()
    run.check(w["id"] == before["id"] and w["d"] == before["d"] and w["id"] != 8, "A：路已關還是被帶上去了", w)
    run.check(p["open"] and run.t["shut"] in p["status"] and run.n["fields"] in p["status"] and run.t["left"].format(3) in p["status"], "A：應說明這條路已關閉並改建議雲崖花徑、剩 3 段", p["status"])
    old = [b for b in p["buttons"] if run.n["pegs"] in b]
    run.check(old and "[disabled]" in old[0] and run.t["mark"] not in old[0] and run.t["mark"] in (p["focus"] or "") and run.n["fields"] in p["focus"], "A：舊建議應撤掉並停用，焦點移到新建議", p)
    run.shot("A-road-closed")
    run.row("A 建議的路關閉後確認", mode="注入旗標", status=p["status"], buttons=p["buttons"], focus=p["focus"], id=w["id"])
    run.page.keyboard.press("Enter")
    w = run.wait_walk("w.id===6")
    run.row("A 再確認新建議", mode="注入旗標", id=w["id"])
    run.quit()
    # B：舊建議還開著，但已經不是最少換路（守燈小徑在預覽時開通）
    run.page.evaluate(FORCE, {"shared": False})
    run.page.wait_for_timeout(300)
    run.enter()
    run.menu()
    home_on(run, "tower", "fields", 3)
    run.page.evaluate(FORCE, {"shared": True})
    before = run.walk()
    run.page.keyboard.press("Enter")
    run.page.wait_for_timeout(300)
    p, w = run.panel(), run.walk()
    run.check(w["id"] == before["id"] and w["d"] == before["d"], "B：建議過期了還是照舊路走", w)
    run.check(p["open"] and run.t["changed"] in p["status"] and run.n["pegs"] in p["status"] and run.t["left"].format(2) in p["status"] and run.n["pegs"] in (p["focus"] or ""),
              "B：應說明路況變了並改建議掛燈亭、剩 2 段", p)
    run.shot("B-suggestion-changed")
    run.row("B 建議過期後確認", mode="注入旗標", status=p["status"], buttons=p["buttons"], focus=p["focus"])
    # 自行選非建議的路不受攔阻
    run.pick(run.n["fields"])
    w = run.wait_walk("w.id===6")
    run.row("B 之後自行選雲崖花徑", mode="注入旗標", id=w["id"], homeward=w.get("homeward"))
    run.quit()
    # C：回不了城（花冠門 sample 失效，迴廊三條路全關）
    run.page.evaluate(FORCE, {"shared": True, "sample": True})
    run.page.wait_for_timeout(300)
    run.enter()
    run.menu()
    home_on(run, "tower", "pegs", 2)
    run.page.evaluate(FORCE, {"sample": False})
    before = run.walk()
    run.page.keyboard.press("Enter")
    run.page.wait_for_timeout(300)
    p, w = run.panel(), run.walk()
    run.check(w["id"] == before["id"] and w["d"] == before["d"] and w.get("homeward") is False, "C：無路可回時應撤掉指引且不移動", w)
    run.check(p["open"] and run.t["shut"] in p["status"] and run.t["none"] in p["status"] and not any(run.t["mark"] in b for b in p["buttons"]) and any(run.t["on"] in b for b in p["buttons"]),
              "C：應說明沒有開放的路，按鈕回到可啟用", p)
    run.shot("C-no-road")
    run.row("C 無路可回", mode="注入旗標", status=p["status"], buttons=p["buttons"], focus=p["focus"])
    p = run.pick(run.t["on"])
    run.check(run.t["none"] in (p["status"] or "") and not any(run.t["off"] in b for b in p["buttons"]), "C：再按一次仍是無路，不會假裝開著", p)
    run.row("C 再啟用", mode="注入旗標", status=p["status"], buttons=p["buttons"])
    # D：玩家取消回城後，預覽中才關閉的道路也不可手動踏入。
    run.page.evaluate(FORCE, {"shared": True, "sample": True})
    run.menu(False)
    run.menu()
    home_on(run, "tower", "pegs", 2)
    run.pick(run.t["off"])
    run.to(run.n["pegs"])
    run.page.evaluate(FORCE, {"shared": False})
    before = run.walk()
    run.page.keyboard.press("Enter")
    run.page.wait_for_timeout(300)
    p, w = run.panel(), run.walk()
    run.check((w["id"], w["d"]) == (before["id"], before["d"]) and not w["homeward"] and
              p["open"] and run.t["shut"] in (p["status"] or "") and
              any(run.n["pegs"] in b and "[disabled]" in b for b in p["buttons"]),
              "D：取消指引後仍須核對通行條件，關閉的路不得手動進入", [w, p["status"]])
    run.shot("D-manual-closed")
    run.row("D 取消後手動選擇已關閉的路", mode="注入旗標", status=p["status"], buttons=p["buttons"], id=w["id"])


def cancel(run):
    """取消後提示立刻消失；Esc、M 只收面板，不取消指引。"""
    run.seed(23, "tower")
    run.open()
    if run.opt.muted:
        run.page.locator("#sound").click()
        run.page.locator("#world").focus()
        run.check(run.state()["muted"] is True, "沒有靜音", run.state()["muted"])
    run.enter()
    run.menu()
    home_on(run, "tower", "pegs", 2)
    run.shot("1-guided")
    p = run.pick(run.t["off"])
    w = run.walk()
    run.check(p["open"] and p["status"] is None and not any(run.t["mark"] in b for b in p["buttons"]) and run.t["on"] in (p["focus"] or "") and p["sign"] is None and w.get("homeward") is False,
              "取消後提示、標記或路標預覽還在", p)
    run.shot("2-cancelled")
    run.row("取消", status=p["status"], buttons=p["buttons"], focus=p["focus"], sign=p["sign"])
    run.menu(False)
    run.check(run.t["hint"] not in run.panel()["hint"], "取消後提示列還有回城字樣", run.panel()["hint"])
    for key in ("Escape", "m"):
        run.menu()
        home_on(run, "tower", "pegs", 2) if not run.walk().get("homeward") else None
        run.page.keyboard.press(key)
        run.page.wait_for_function("()=>document.querySelector('#walkPanel').hidden&&document.activeElement.id==='world'")
        w, hint = run.walk(), run.panel()["hint"]
        run.check(w.get("homeward") is True and run.t["hint"] in hint and run.n["pegs"] in hint and bool(run.page.evaluate("()=>!!document.querySelector('#range054')")),
                  f"{key} 應只收起面板，指引保留", [w, hint])
        run.row(f"{key} 收起面板", hint=hint, homeward=w.get("homeward"))
    p = run.menu()
    run.check(run.t["mark"] in (p["focus"] or "") and run.t["off"] in "".join(p["buttons"]), "再開面板應仍顯示建議", p)
    p = run.pick(run.t["off"])
    run.check(p["status"] is None, "第二次取消", p)


def reload(run):
    """讀檔：指引只在這次步行。重讀後照原規則續走路段，提示清掉，再選時重算。"""
    run.seed(23, "tower")
    run.open()
    run.enter()
    run.menu()
    home_on(run, "tower", "pegs", 2)
    run.page.keyboard.press("Enter")
    run.wait_walk("w.id===8")
    run.page.keyboard.down("Shift")
    run.page.keyboard.press("t")
    run.wait_walk("w.remain<1200")
    run.page.keyboard.press("t")
    run.page.keyboard.up("Shift")
    run.page.wait_for_timeout(300)
    w = run.walk()
    run.check(not w["auto"] and w["at"] is None and w.get("homeward") is True, "應停在第 8 段路中、指引開著", w)
    run.check(run.t["hint"] not in run.panel()["hint"], "路中不該有回城提示", run.panel()["hint"])
    run.shot("0-mid-road")
    run.page.reload()
    run.page.wait_for_function("()=>JSON.parse(document.querySelector('#world')?.dataset.metrics||'{}').frame>=4", timeout=150000)
    stored = json.loads(run.snap()["session"][TRAIL])
    run.check(sorted(stored) == ["d", "home", "id", "offset", "sign"] and stored["id"] == 8, "重讀後的步行紀錄多了欄位", stored)
    label = run.enter()
    w2 = run.walk()
    run.check(w2["id"] == 8 and abs(w2["d"] - stored["d"]) < .001 and w2.get("homeward") is False and ("續走" in label or "Resume" in label), "重讀後應續走同一路段，指引清掉", [label, w2])
    hint = run.panel()["hint"]
    run.fast("pegs")
    run.page.wait_for_timeout(300)
    run.check(run.t["hint"] not in run.panel()["hint"], "重讀後不該還有回城提示", run.panel()["hint"])
    p = run.menu()
    run.check(p["status"] is None and any(run.t["on"] in b for b in p["buttons"]) and not any(run.t["mark"] in b for b in p["buttons"]), "重讀後面板應回到未啟用", p)
    run.shot("1-after-reload")
    run.row("路中重讀後續走", label=label, stored=stored, hint=hint, buttons=p["buttons"])
    home_on(run, "pegs", "hall", 1)
    run.row("重讀後再選，重新計算", status=run.panel()["status"])
    run.quit()
    # 失效路段：紀錄指向守燈小徑，但這份存檔沒有 shared，loadTrail 應拒收並從頭選第一條開放的路
    run.seed(1, "tower")
    run.open()
    run.page.evaluate("([k,v])=>sessionStorage.setItem(k,JSON.stringify(v))", [TRAIL, {"id": 8, "d": 900, "offset": 0, "sign": -1, "home": "tower"}])
    label = run.enter()
    w = run.walk()
    run.check(w["id"] == 6 and w["at"] == "tower" and "續走" not in label and "Resume" not in label, "失效路段應該被拒收", [label, w])
    p = run.menu()
    home_on(run, "tower", "fields", 3)
    run.row("讀到失效路段", mode="注入路段", label=label, id=w["id"], status=run.panel()["status"])
    run.page.keyboard.press("Escape")
    run.quit()


def othertab(run):
    """另一個分頁寫入同一份存檔後，本頁離開步行。沿用原本的同步流程；基準版（--flag "" --docs 基準）也跑同一段來對照。"""
    guided = run.guided
    run.seed(1, "tower")
    run.open()
    other = run.context.new_page()
    other.goto(run.origin + STATIC)
    wrote = other.evaluate("import('/demos/floor-054/journey.js').then(m=>m.journey()).then(async j=>{const r=await j.record('receipt',{phase:'morning'});j.close();return r})")
    other.close()
    run.page.bring_to_front()
    run.page.wait_for_timeout(300)
    run.enter()
    run.menu()
    if guided:
        home_on(run, "tower", "fields", 3)
        run.page.keyboard.press("Enter")
    else:
        run.pick(run.n["fields"])
    run.wait_walk("w.id===6")
    run.fast("fields")
    run.page.keyboard.press("f")
    run.page.wait_for_function("()=>!document.querySelector('#range054')")
    run.page.wait_for_timeout(1500)
    say = run.page.evaluate("()=>document.querySelector('#dialog[open]')?document.querySelector('#speaker').textContent+'｜'+document.querySelector('#text').textContent:document.querySelector('#toast')?.textContent")
    d = run.state()
    flags = sorted(k[10:] for k, v in json.loads(run.snap()["save"])["world_flags"].items() if v)
    run.shot("1-after-leaving")
    run.check(wrote and "receipt" in flags and d["zone"] == "outside", "另一頁的交件進度應保留，並能離開步行", [wrote, flags, d["zone"]])
    run.row("另一分頁寫入後離開步行", mode="實走（第二分頁用 journey.js 寫入）", guided=guided, wrote=wrote, says=say, zone=d["zone"], z=round(d["z"], 1), flags=flags)
    print("OTHERTAB", json.dumps({"guided": guided, "says": say, "zone": d["zone"], "z": round(d["z"], 1), "flags": flags}, ensure_ascii=False), flush=True)


RESTART = """async()=>{const m=await import('/shared/aincrad-save/save.js');
  const s=m.openSave({floor:54,handle:'Rin',mirror:false});await s.load();
  const r=await s.replace(null,{confirmed:true});s.close();return {ok:r.ok,status:r.status}}"""
SAY = "()=>document.querySelector('#dialog[open]')?document.querySelector('#speaker').textContent+'｜'+document.querySelector('#text').textContent+'｜'+[...document.querySelectorAll('#answers button')].map(b=>b.textContent).join('、'):''"


def swap(run):
    """換檔：步行途中另一個分頁把存檔重新開始，本頁再走完、離開、重新載入。
    這裡只記錄遊戲原本怎麼處理，並確認指引沒留下任何東西；基準版（--flag= --docs 基準）跑同一段，SWAP 那行拿來逐欄對照。"""
    guided = run.guided
    run.seed(23, "pegs")
    run.open()
    run.enter()
    run.menu()
    if guided:
        home_on(run, "pegs", "hall", 1)
    other = run.context.new_page()
    other.goto(run.origin + STATIC)
    did = other.evaluate(RESTART)
    run.check(did.get("ok") is True, "另一分頁未成功換檔", did)
    fresh = run.snap()["save"]
    other.close()
    run.page.bring_to_front()
    run.page.wait_for_timeout(600)
    p = run.panel()
    run.row("另一分頁重新開始存檔後，本頁的面板", mode="注入（第二分頁用共用存檔模組 replace）", did=did, status=p["status"], buttons=p["buttons"], focus=p["focus"])
    run.pick(run.n["hall"])
    run.wait_walk("w.id===3")
    run.fast("hall")
    run.page.keyboard.press("f")
    run.page.wait_for_function("()=>!document.querySelector('#range054')")
    run.page.wait_for_timeout(2000)
    say = run.page.evaluate(SAY)
    snap = run.snap()
    flags = sorted(k[10:] for k, v in json.loads(snap["save"])["world_flags"].items() if v)
    run.shot("1-leaving-after-swap")
    buttons = run.page.locator("#dialog[open] #answers button").all_text_contents()
    run.check(buttons == ["重讀上次存檔" if run.L == "zh" else "Reload last save"],
              "換檔後只可重讀", buttons)
    run.check(snap["save"] == fresh and not flags, "離開步行時覆寫了另一分頁的新檔", flags)
    run.row("F 離開步行", says=say, flags=flags, session=sorted(snap["session"]), local=sorted(snap["local"]))
    run.check(TRAIL not in snap["session"], "離場後步行路段未清空", sorted(snap["session"]))
    run.check(run.page.locator("#dialog[open] #answers button:focus").count() == 1,
              "換檔後焦點不在重讀按鈕", run.page.evaluate("document.activeElement?.outerHTML.slice(0,200)"))
    with run.page.expect_navigation(wait_until="domcontentloaded", timeout=20000):
        run.page.keyboard.press("Enter")
    run.page.wait_for_function("()=>JSON.parse(document.querySelector('#world')?.dataset.metrics||'{}').frame>=4", timeout=150000)
    run.page.wait_for_timeout(1500)
    after, zone = run.snap(), run.state()["zone"]
    run.check(not after["session"] and not any(json.loads(after["save"])["world_flags"].values()),
              "重讀後帶回舊路段或旗標", [sorted(after["session"]), json.loads(after["save"])["world_flags"]])
    left = run.page.evaluate("()=>[!!document.querySelector('#walkHome'),!!document.querySelector('#range054')]")
    run.check(left == [False, False] and not any("home" in k.lower() or "way" in k.lower() for k in [*after["session"], *after["local"]]), "重新載入後不該留著指引或新的儲存鍵", [left, sorted(after["session"]), sorted(after["local"])])
    run.shot("2-after-reload")
    run.row("重新載入", zone=zone, says=run.page.evaluate(SAY), session=sorted(after["session"]), local=sorted(after["local"]))
    print("SWAP", json.dumps({"says": say, "flags": flags, "session": sorted(snap["session"]), "local": sorted(snap["local"]), "zone_after_reload": zone,
                              "session_after": sorted(after["session"]), "local_after": sorted(after["local"])}, ensure_ascii=False), flush=True)


def practice(run):
    """練習模式：沒有 sessionStorage 紀錄；人在月桂城時按回城直接回已到城。"""
    run.open("&practice=1")
    d = run.state()
    run.check(d["practice"] is True, "不是練習模式", d["practice"])
    run.enter()
    p = run.menu()
    p = run.pick(run.t["on"])
    run.check(run.t["arrived"] in (p["status"] or "") and not any(run.t["off"] in b for b in p["buttons"]), "人在月桂城應回已到城", p)
    run.pick(run.n["lake"])
    run.wait_walk("w.id===0")
    run.fast("lake")
    run.menu()
    home_on(run, "lake", "hall", 1)
    s = run.snap()
    run.check(not s["session"] and not s["local"].get(TRAIL), "練習模式不該寫步行紀錄", s["session"])
    run.shot("1-practice-lake")
    run.row("練習模式", status=run.panel()["status"], session=s["session"])


def keys(run):
    """Tab、Shift+Tab、上下鍵、Enter、M、Esc、滑鼠預覽、P、T、F／E、站著不動。"""
    page = run.page
    run.seed(23, "pegs")
    d = run.open()
    assert d["zone"] == "outside" and d["z"] < -11, d
    run.enter()
    junction(run, "pegs")
    p = run.menu()
    labels = [b for b in p["buttons"] if "[disabled]" not in b]
    run.check(len(labels) == 6 and run.t["on"] in labels[4] and run.t["close"] in labels[5], "掛燈亭應有四條路、回城、繼續步行", p["buttons"])

    def lap(key, shift=False):
        seen = []
        for _ in range(len(labels)):
            if shift:
                page.keyboard.press("Shift+Tab")
            else:
                page.keyboard.press(key)
            seen.append(run.panel()["focus"])
        return seen
    start = labels.index(p["focus"])
    forward = [labels[(start + i + 1) % 6] for i in range(6)]
    for name, got in (("Tab", lap("Tab")), ("ArrowDown", lap("ArrowDown"))):
        run.check(got == forward, f"{name} 的順序不是清單順序", got)
        run.row(name + " 一圈", order=got)
    backward = [labels[(start - i - 1) % 6] for i in range(6)]
    for name, got in (("Shift+Tab", lap("", True)), ("ArrowUp", lap("ArrowUp"))):
        run.check(got == backward, f"{name} 的順序不是反向", got)
        run.row(name + " 一圈", order=got)
    # 滑鼠移到按鈕上只是預覽
    before = run.walk()
    page.locator("#walkPanel button", has_text=run.t["on"]).hover()
    p = run.panel()
    run.check(run.t["on"] in p["focus"] and p["sign"] is None, "滑鼠移到回城按鈕：應取得焦點且不顯示路標", p)
    page.locator("#walkPanel button", has_text=run.n["lake"]).hover()
    p = run.panel()
    run.check(run.n["lake"] in p["focus"] and p["sign"] and run.n["lake"] in p["sign"] and run.walk()["d"] == before["d"], "滑鼠預覽星降湖", p)
    run.row("滑鼠預覽", focus=p["focus"], sign=p["sign"])
    page.locator("#walkPanel button", has_text=run.t["on"]).click()
    page.wait_for_timeout(150)
    p, w = run.panel(), run.walk()
    run.check(run.n["hall"] in (p["status"] or "") and w.get("homeward") is True and w["d"] == before["d"] and not w["auto"] and sum(run.t["mark"] in b for b in p["buttons"]) == 1, "滑鼠點回城：只開提示", [p, w])
    run.check(run.t["mark"] in (p["focus"] or "") and run.n["hall"] in (p["sign"] or ""),
              "滑鼠點回城後，靜止游標不應搶走建議路線的焦點與路標", p["focus"])
    run.row("滑鼠點回城", status=p["status"], focus=p["focus"], sign=p["sign"])
    run.shot("1-mouse-on")
    page.locator("#walkPanel button", has_text=run.n["tower"]).hover()
    p = run.panel()
    run.check(p["sign"] and run.n["tower"] in p["sign"] and run.walk()["id"] == before["id"], "滑鼠預覽別條路時不換路", p)
    run.row("滑鼠啟用後預覽別條路", status=p["status"], sign=p["sign"], id=run.walk()["id"])
    # 先真的按下場景或面板左側內距，再用鍵盤。不用程式指定焦點。
    for target, key in (("world", "Escape"), ("walkPanel", "m")):
        if not run.panel()["open"]:
            run.menu()
        page.locator("#walkPanel button", has_text=run.n["tower"]).hover()
        prior = run.panel()
        x, y, hit = page.evaluate("""id=>{
          const r=document.querySelector('#walkPanel').getBoundingClientRect();
          const x=Math.ceil(id==='world'?innerWidth*.75:r.left+5),y=Math.floor((r.top+r.bottom)/2);
          return [x,y,document.elementFromPoint(x,y)?.id];
        }""", target)
        assert hit == target, (target, x, y, hit)
        page.mouse.click(x, y)
        clicked = run.panel()
        page.keyboard.press("ArrowUp")
        moved = run.panel()
        page.keyboard.press(key)
        closed, w = run.panel(), run.walk()
        run.row("點空白後仍能換預覽及收面板", hit=hit, xy=[x, y], prior=prior["focus"], clicked=clicked["focus"],
                arrow=moved["focus"], key=key, closed=not closed["open"], focus=closed["focus"])
        run.check(clicked["open"] and run.n["tower"] in (prior["focus"] or "") and clicked["focus"] == prior["focus"]
                  and clicked["sign"] == prior["sign"] and run.n["fields"] in (moved["sign"] or "")
                  and not closed["open"] and closed["focus"] == "world" and w.get("homeward") and not w["auto"]
                  and (w["id"], w["d"]) == (before["id"], before["d"]),
                  f"點 {hit} 空白後應保留焦點、可切預覽並用 {key} 收起，不能換路", run.rows[-1])
    assert not run.panel()["open"], "點空白後無法收起面板"
    page.wait_for_function("()=>document.querySelector('#walkPanel').hidden&&document.activeElement.id==='world'")
    hint = run.panel()["hint"]
    run.check(run.t["hint"] in hint, "M 收面板後提示列應有回城下一站", hint)
    # 站著不動 6 秒：不催促
    seen = set()
    for _ in range(30):
        seen.add(page.evaluate("()=>document.querySelector('#walkHint').textContent+'|'+document.querySelector('#toast')?.textContent+'|'+!!document.querySelector('dialog[open]')+'|'+document.querySelector('#walkPanel').hidden"))
        page.wait_for_timeout(200)
    w = run.walk()
    run.check(len(seen) == 1 and w["d"] == before["d"] and not w["auto"], "站著 6 秒，畫面文字或位置變了", sorted(seen))
    run.row("站著不動 6 秒", texts=sorted(seen), d=w["d"])
    run.shot("2-idle-hint")
    # P 拍照：整層介面隱藏，不催促
    page.keyboard.press("p")
    hidden = page.evaluate("()=>getComputedStyle(document.querySelector('#range054')).visibility")
    page.wait_for_timeout(3000)
    still = page.evaluate("()=>[getComputedStyle(document.querySelector('#range054')).visibility,!!document.querySelector('dialog[open]'),document.querySelector('#walkPanel').hidden]")
    run.check(hidden == "hidden" and still == ["hidden", False, True] and run.walk()["d"] == before["d"], "P 之後 3 秒應維持乾淨畫面", [hidden, still])
    run.shot("3-photo-clean")
    page.keyboard.press("p")
    run.check(page.evaluate("()=>getComputedStyle(document.querySelector('#range054')).visibility") == "visible", "再按 P 應恢復介面", "")
    run.row("P 拍照 3 秒", visibility=[hidden, still[0]], homeward=run.walk().get("homeward"))
    # 合成失焦回來
    page.evaluate("()=>window.dispatchEvent(new Event('blur'))")
    page.wait_for_timeout(500)
    w = run.walk()
    run.check(w.get("homeward") is True and not w["auto"] and w["d"] == before["d"], "失焦回來：指引保留、不移動", w)
    run.row("失焦回來", mode="合成失焦", homeward=w.get("homeward"), auto=w["auto"])
    # T 自走是玩家自己按的；在路口按 T 沿目前的路走，指引不改它
    page.keyboard.press("t")
    w = run.wait_walk("w.auto===true")
    page.wait_for_timeout(700)
    page.keyboard.press("t")
    page.wait_for_timeout(200)
    w2 = run.walk()
    run.check(not w2["auto"] and w2["id"] == before["id"] and abs(w2["d"] - before["d"]) > 1, "T 應沿原路自走、再按停下", [before, w2])
    run.row("T 自走與停下", id=w2["id"], moved=round(abs(w2["d"] - before["d"]), 1), homeward=w2.get("homeward"))
    page.keyboard.press("m")                       # 路中：折返
    p = run.panel()
    run.check(len(p["buttons"]) == 2 and p["status"] is None, "路中面板", p["buttons"])
    run.pick(run.t["turn"])
    run.fast("pegs")
    page.wait_for_timeout(300)
    run.check(run.t["hint"] in run.panel()["hint"], "折返回到路口，提示回來", run.panel()["hint"])
    run.row("路中折返回路口", hint=run.panel()["hint"])
    # E 進門：掛燈亭的門是北門
    d = run.leave("e")
    run.check(d["zone"] == "outside" and abs(d["z"] + 16.7) < 1.5, "E 應進北門", d)
    run.row("E 進門", zone=d["zone"], z=round(d["z"], 1))
    # 重入三次：每次都是乾淨的
    for i in range(3):
        run.enter()
        p = run.menu()
        count = page.evaluate("()=>[document.querySelectorAll('#range054').length,document.querySelectorAll('#walkHome').length]")
        run.check(count == [1, 0] and p["status"] is None and any(run.t["on"] in b for b in p["buttons"]) and run.walk().get("homeward") is False, f"第 {i + 1} 次重入不是乾淨的", [count, p])
        home_on(run, "pegs", "hall", 1)
        run.quit()
        run.row(f"重入 {i + 1}", panes=count)


def laps(run):
    """月桂城 ⇄ 掛燈亭來回三次，每次都從掛燈亭用指引回城。"""
    run.seed(23, "hall")
    run.open()
    run.enter()
    for i in range(3):
        run.menu()
        run.pick(run.n["pegs"])
        run.wait_walk("w.id===3&&w.remain>900")
        run.fast("pegs")
        run.menu()
        home_on(run, "pegs", "hall", 1)
        run.page.keyboard.press("Enter")
        run.wait_walk("w.id===3&&w.remain>900&&w.next==='hall'")
        run.fast("hall")
        run.page.wait_for_timeout(300)
        w, hint = run.walk(), run.panel()["hint"]
        count = run.page.evaluate("()=>[document.querySelectorAll('#range054').length,document.querySelectorAll('#walkPanel button').length]")
        run.check(run.t["arrived"] in hint and w.get("homeward") is False and count[0] == 1, f"第 {i + 1} 趟", [hint, w, count])
        run.row(f"來回 {i + 1}", hint=hint, homeward=w.get("homeward"), error=w["error"])
    run.shot("1-third-arrival")
    d = run.leave("f")
    run.check(d["zone"] == "outside", "F", d)


def check_separation(run, tag):
    """Compare the visible HUD rectangles, including the pointer under the sign."""
    geo = run.page.evaluate("""async guided=>{
      await document.fonts.ready;
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      const boxes={},issues=[];
      for(const id of ['Name','Weather','Next','Height','Sign','Panel',...(guided?['Home']:[])]){
        const el=document.querySelector('#walk'+id);
        if(!el){issues.push(id+' missing');continue}
        const r=el.getBoundingClientRect();
        if(r.width<=0||r.height<=0){issues.push(id+' missing');continue}
        if(id==='Home'&&(el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1))issues.push('Home overflow');
        const b=[r.left,r.top,r.right,r.bottom+(id==='Sign'?16:0)];
        if(b[0]<-1||b[1]<-1||b[2]>innerWidth+1||b[3]>innerHeight+1)issues.push(id+' clipped');
        for(const [other,a] of Object.entries(boxes)){
          if(id==='Home'&&other==='Panel'&&getComputedStyle(el).position!=='fixed'){
            if(b[0]<a[0]-1||b[1]<a[1]-1||b[2]>a[2]+1||b[3]>a[3]+1)issues.push('Home outside panel');
            continue;
          }
          const dx=Math.min(a[2],b[2])-Math.max(a[0],b[0]),dy=Math.min(a[3],b[3])-Math.max(a[1],b[1]);
          if(dx>1&&dy>1)issues.push(other+' / '+id+' '+Math.round(dx)+'x'+Math.round(dy));
        }
        boxes[id]=b;
      }
      return {boxes,issues};
    }""", run.guided)
    run.check(not geo["issues"], tag+"：地名、天氣、里程、路標、面板或回城提示有遮擋", geo["issues"])
    run.row(tag, **geo)


def compact(run):
    """Same place, road, clock and camera for base (--flag wayhome=0) and guided runs."""
    run.seed(23, "pegs")
    run.open()
    run.enter()
    run.menu()
    if run.guided:
        home_on(run, "pegs", "hall", 1)
    else:
        run.to(run.n["hall"])
    for width,height in [(650,366),(480,800)]:
        run.page.set_viewport_size({"width":width, "height":height})
        tag=f"pegs-{width}x{height}"
        check_separation(run, tag)
        p = run.panel()
        # Leave a clear central band for the walker as well as the projected sign.
        run.check(p["box"][0]+p["box"][2] <= width*.45+1, tag+"：面板伸入畫面中央", p["box"])
        run.check(run.n["hall"] in (p["sign"] or "") and p["focusSeen"] and p["fits"] and not p["cut"],
                  tag+"：路標、焦點或按鈕不完整", [p["sign"],p["focusSeen"],p["box"],p["cut"]])
        run.shot(tag)


def layout(run):
    """各語言、各尺寸下面板、提示與路口提示列放得下、看得到。"""
    run.seed(23, "pegs")
    run.open()
    run.enter()
    run.menu()
    p = home_on(run, "pegs", "hall", 1)
    size = run.page.viewport_size
    check_separation(run, "面板及路標")
    run.check(p["fits"] and p["focusSeen"] and not p["cut"], "面板超出視窗、焦點不在可見範圍或按鈕文字被切", [p["box"], p["focusSeen"], p["cut"]])
    run.shot("1-panel")
    run.row("面板", size=size, box=p["box"], fits=p["fits"], statusSeen=p["statusSeen"], focusSeen=p["focusSeen"], cut=p["cut"], status=p["status"], buttons=p["buttons"])
    run.to(run.t["off"])
    p = run.panel()
    run.check(p["focusSeen"], "按到取消鈕時它不在可見範圍", p["box"])
    run.shot("2-toggle-focused")
    run.page.keyboard.press("Escape")
    run.page.wait_for_function("()=>document.querySelector('#walkPanel').hidden")
    box = run.page.evaluate("()=>{const q=document.querySelector('#walkHint').getBoundingClientRect();return {text:document.querySelector('#walkHint').textContent,r:[q.x,q.y,q.width,q.height].map(Math.round),fits:q.left>=-1&&q.right<=innerWidth+1&&q.bottom<=innerHeight+1&&q.top>=-1}}")
    run.check(box["fits"] and run.t["hint"] in box["text"], "提示列超出視窗", box)
    run.shot("3-hint")
    run.row("提示列", **box)


def legonly(run):
    """隔離入口：局部模式（legOnly=true）只有第 0 段。"""
    run.seed(23, "lake")
    d = run.open()
    assert d["zone"] == "lake", d
    run.enter()
    w = junction(run, "lake")
    p = run.menu()
    run.check(len(p["buttons"]) == 3 and run.n["hall"] in p["buttons"][0] and run.t["on"] in p["buttons"][1], "局部模式在星降湖只該有月桂城一條路", p["buttons"])
    home_on(run, "lake", "hall", 1)
    run.shot("1-lake-guided")
    p = run.pick(run.t["off"])
    run.check(p["status"] is None and not any(run.t["mark"] in b for b in p["buttons"]), "局部模式：取消", p)
    home_on(run, "lake", "hall", 1)
    run.page.keyboard.press("Enter")
    run.wait_walk("w.id===0")
    run.fast("hall")
    run.page.wait_for_timeout(300)
    p = run.menu()
    run.check(run.t["arrived"] in (p["status"] or "") and len(p["buttons"]) == 3 and run.n["lake"] in p["buttons"][0], "局部模式到城：只有回湖一條路，不列其他道路", p)
    run.shot("2-hall-arrived")
    s = run.snap()["session"]
    run.check(list(s) == ["laurel-054-walk-v1-shore"], "局部模式用自己的紀錄鍵", s)
    run.row("局部模式", mode="隔離入口", buttons=p["buttons"], status=p["status"], session=list(s))


def matrix(pw, origin, docs, opt, new):
    """旗標：缺省、0、1、與 bosscue 同開，以及不完全等於 1 的寫法。關閉時與基準版逐字相同。"""
    rows, failed, traces = [], [], {}
    forms = [("", False), ("wayhome=0", False), ("wayhome=1", True), ("wayhome=1&bosscue=1", True), ("bosscue=1", False),
             ("wayhome=true", False), ("wayhome=11", False), ("wayhome=", False), ("wayhome=01", False)]
    for flag, on in forms:
        run = new("matrix-" + (flag or "none").replace("&", "+").replace("=", "-"), flag=flag)
        try:
            if on:
                run.seed(23, "tower")
                run.open()
                run.enter()
                p = run.menu()
                home_on(run, "tower", "pegs", 2)
                run.shot("panel")
            elif flag in ("", "wayhome=0"):
                manual(run)
                traces[flag] = run.trace
                p = {"buttons": run.trace[1][2]}
            else:
                run.seed(23, "tower")
                run.open()
                run.enter()
                p = run.menu()
                traces[flag] = [None, ("tower", p["title"], p["buttons"], p["focus"], p["tip"], p["html"])]
            w = run.walk() or {}
            got = {"flag": flag, "url": run.page.url, "expect_on": on, "requested_wayhome": "wayhome.js" in run.requests,
                   "toggle": any(run.t["on"] in b or run.t["off"] in b for b in p["buttons"]), "walk_has_homeward": "homeward" in w,
                   "renderer": run.renderer, "problems": run.problems[:3]}
            run.check(got["requested_wayhome"] == on and got["toggle"] == on, "旗標 " + (flag or "缺省") + " 的開關狀態不對", got)
            run.check(not run.problems, "主控台錯誤", run.problems[:3])
            rows.append(got)
        except Exception as error:
            run.failed.append("中斷：" + str(error).splitlines()[0][:300])
            print("ABORT", run.name, error, flush=True)
        finally:
            failed += [run.name + ": " + x for x in run.failed]
            print("PASS" if not run.failed else "FAIL", run.name, flush=True)
            run.close()
    if opt.base:
        Server.docs = opt.base
        run = new("matrix-base", flag="", docs=opt.base)
        try:
            manual(run)
            traces["base"] = run.trace
            failed += [run.name + ": " + x for x in run.failed]
        finally:
            run.close()
            Server.docs = docs
        for flag, on in forms:
            if not on and flag in traces:
                same = traces[flag] == traces["base"] if traces[flag][0] else traces[flag][1] == traces["base"][1]
                rows.append({"flag": flag, "same_as_base": same, "steps": len(traces[flag])})
                if not same:
                    failed.append(f"旗標 {flag or '缺省'} 的畫面文字與基準版不同")
                    print("   ✕ differs from base", flag, [a for a, b in zip(traces[flag], traces["base"]) if a != b][:1], flush=True)
    if opt.out:
        (opt.out / "matrix-flags.json").write_text(json.dumps({"rows": rows, "failed": failed, "traces": traces}, ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")
    return failed


SCENARIOS = {"manual": manual, "full": full, "detour": detour, "edge": edge, "stale": stale, "cancel": cancel, "reload": reload,
             "othertab": othertab, "swap": swap, "practice": practice, "keys": keys, "laps": laps, "layout": layout, "legonly": legonly,
             "compact": compact}
EDITS = {"stale": EXPOSE, "legonly": ("legOnly:false", "legOnly:true")}
VIDEO = {"manual", "full", "detour", "cancel"}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path)
    parser.add_argument("--only", nargs="+", choices=["matrix", *SCENARIOS])
    parser.add_argument("--lang", choices=["zh", "en"], default="zh")
    parser.add_argument("--size", default="1280x720")
    parser.add_argument("--flag", default="wayhome=1", help="接在網址後的旗標；基準版或關閉時給空字串")
    parser.add_argument("--docs", type=Path, help="改供應別的 docs，例如基準版")
    parser.add_argument("--base", type=Path, help="matrix 用：基準版 docs，關閉時的畫面文字要與它相同")
    parser.add_argument("--tag", default="")
    parser.add_argument("--gpu", action="store_true")
    parser.add_argument("--reduced", action="store_true", help="prefers-reduced-motion: reduce")
    parser.add_argument("--muted", action="store_true", help="cancel 情境先按靜音")
    opt = parser.parse_args()
    if opt.gpu:
        GPU[:] = ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"]
    if opt.out:
        (opt.out / "shots").mkdir(parents=True, exist_ok=True)
    docs = (opt.docs or Path(__file__).resolve().parents[3] / "docs").resolve()
    size = tuple(int(x) for x in opt.size.split("x"))
    chosen = opt.only or ["matrix", *[k for k in SCENARIOS if k != "manual"]]
    failed = []

    class Handler(Quiet):
        def translate_path(self, path):
            self.directory = str(Server.docs)
            return super().translate_path(path)

    Server.docs = docs
    with Server(("127.0.0.1", 0), partial(Handler, directory=str(docs))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        origin = f"http://127.0.0.1:{server.server_port}"
        tag = ("-" + opt.tag) if opt.tag else ""

        def new(name, flag=None, docs=docs, **more):
            return Run(pw, origin, docs, name + tag, opt, opt.lang, size, flag, opt.reduced, **more)
        for name in chosen:
            began = time.time()
            if name == "matrix":
                failed += matrix(pw, origin, docs, opt, new)
                print("DONE matrix", round(time.time() - began), "s", flush=True)
                continue
            run = new(name, video=name in VIDEO, edit=EDITS.get(name))
            try:
                SCENARIOS[name](run)
                run.check(not run.problems, "主控台錯誤或失敗的請求", run.problems[:3])
                w = run.walk()
                run.check(not w or w["error"] == 0, "WebGL 錯誤", w)
            except Exception as error:
                run.failed.append("中斷：" + str(error).splitlines()[0][:300])
                print("ABORT", name, repr(error)[:600], flush=True)
                try:
                    print("walk", run.walk(), "| panel", {k: v for k, v in (run.panel() or {}).items() if k != "html"}, flush=True)
                    run.shot("failure")
                except Exception:
                    pass
            finally:
                took = round(time.time() - began)
                if opt.out:
                    (opt.out / f"rows-{run.name}.json").write_text(json.dumps(
                        {"scenario": run.name, "docs": str(docs), "flag": run.flag, "lang": opt.lang, "size": size, "reduced": opt.reduced,
                         "renderer": getattr(run, "renderer", None), "seconds": took, "failed": run.failed, "rows": run.rows},
                        ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")
                print("FAIL" if run.failed else "PASS", name, f"{took}s", f"{len(run.rows)} rows", flush=True)
                failed += [name + ": " + line for line in run.failed]
                run.close()
        server.shutdown()
    if failed:
        raise SystemExit(f"{len(failed)} expectation(s) failed")


if __name__ == "__main__":
    main()
