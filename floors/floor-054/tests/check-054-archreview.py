# MIT · ai_assisted: true · human_reviewed: true
"""C · ?archreview=1 花冠門失誤回看的實機測試。全程真的按鍵與滑鼠，沒有傳送、補血或改存檔。

    python -B check-054-archreview.py --gpu --out DIR [--base BASE/docs] [--only raid teach] [--high]

沿用 check-054-focus.py 的 Run（獨立設定檔、獨立伺服器、被動紀錄）。候選掛在 /c/、基準掛在 /b/，
同一個來源所以共用同一份測試存檔：基準、關閉、開啟三組畫面是同一個進度、同一位同伴。
raid 是小雨出劍，teach 是樫出劍。每條路線先照原流程走到花冠門（含舞會），之後才分組。
退出碼非 0 代表有斷言沒過；每列結果與截圖路徑寫在 matrix-*.json。
"""
import argparse
import hashlib
import importlib.util
import json
import os
import shutil
import sys
import time
from functools import partial
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("focus054", HERE / "check-054-focus.py")
focus = importlib.util.module_from_spec(spec)
spec.loader.exec_module(focus)
REAL, SIM = focus.REAL, focus.SIM
SIZES = {"wide": (1280, 720), "short": (865, 495), "compact": (650, 366), "narrow": (390, 844)}

# Counts every write the page could make. Looking at the review must not move any of them.
COUNT = """window.__w={idb:0,storage:0,net:0,channel:0};
for(const k of ['put','add','delete','clear']){const f=IDBObjectStore.prototype[k];
  IDBObjectStore.prototype[k]=function(...a){__w.idb++;return f.apply(this,a)}}
for(const k of ['setItem','removeItem','clear']){const f=Storage.prototype[k];
  Storage.prototype[k]=function(...a){__w.storage++;return f.apply(this,a)}}
{const f=window.fetch;window.fetch=function(...a){__w.net++;return f.apply(this,a)}}
{const f=navigator.sendBeacon;navigator.sendBeacon=function(...a){__w.net++;return f.apply(this,a)}}
{const f=BroadcastChannel.prototype.postMessage;BroadcastChannel.prototype.postMessage=function(...a){__w.channel++;return f.apply(this,a)}}
"""
STORED = """async()=>{const out={local:{...localStorage},session:{...sessionStorage},idb:{}};
  for(const {name} of await indexedDB.databases()){
    const db=await new Promise((ok,no)=>{const r=indexedDB.open(name);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
    for(const s of db.objectStoreNames)out.idb[name+'/'+s]=await new Promise(ok=>{
      const q=db.transaction(s).objectStore(s).getAll();q.onsuccess=()=>ok(q.result)});
    db.close();
  }
  return JSON.stringify(out)}"""
ENTRY = """()=>{const e=document.querySelector('#archReview');if(!e)return null;
  const q=e.getBoundingClientRect(),hit=(a,b)=>!(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top);
  const over=['#use','#hint','#toast','#quest','#place','#actions','#stick','#recenter','#player','nav'].filter(s=>{
    const o=document.querySelector(s);return o&&!o.hidden&&o.getClientRects().length&&hit(q,o.getBoundingClientRect())});
  return {hidden:e.hidden,text:e.innerText.replace(/\\s+/g,' ').trim(),focused:document.activeElement===e,
    r:[q.x,q.y,q.width,q.height].map(Math.round),inView:e.hidden||(q.left>=0&&q.top>=0&&q.right<=innerWidth&&q.bottom<=innerHeight),over}}"""
BOARD = """()=>{const s=document.querySelector('#dialog[open] #archBoard');if(!s)return null;
  const q=s.getBoundingClientRect(),d=document.querySelector('#dialog').getBoundingClientRect();
  const labels=[...s.querySelectorAll('text')];
  const sizes=labels.map(t=>{const matrix=t.getScreenCTM();
    return Math.hypot(matrix.c,matrix.d)*parseFloat(getComputedStyle(t).fontSize)});
  return {label:s.getAttribute('aria-label'),words:[...s.querySelectorAll('text')].map(t=>t.textContent),
    said:document.querySelector('#text p')?.textContent,title:document.querySelector('#speaker').textContent,
    r:[q.x,q.y,q.width,q.height].map(Math.round),font:Math.min(...sizes),
    inView:q.left>=d.left&&q.right<=d.right&&q.top>=0&&q.bottom<=innerHeight,
    moving:document.getAnimations().filter(a=>s.contains(a.effect?.target)||a.effect?.target===document.querySelector('#dialog')).length}}"""


class Mounts(focus.Quiet):
    """/c/ is the candidate docs folder and /b/ the base one. Read only."""
    roots = {}

    def translate_path(self, path):
        clean = urlsplit(path).path
        for key, root in self.roots.items():
            if clean.startswith(f"/{key}/"):
                self.directory = str(root)
                return super().translate_path(clean[len(key) + 1:])
        return str(HERE / "no-such-file")


class Arch(focus.Run):
    quality = "&quality=low"
    video = None

    def open(self, query="", mount="c", size="wide", expect="d.frame>=4"):
        if self.context:
            self.context.close()
        w, h = SIZES[size]
        more = {"record_video_dir": str(self.video), "record_video_size": {"width": w, "height": h}} if self.video else {}
        self.context = self.pw.chromium.launch_persistent_context(
            self.profile, executable_path=shutil.which("chromium"), args=focus.GPU,
            viewport={"width": w, "height": h}, reduced_motion="reduce" if self.reduced else "no-preference", **more)
        self.began = time.time()
        self.context.add_init_script(focus.RECORD + COUNT)
        page = self.page = self.context.pages[0]
        bad = self.problems.append
        page.on("pageerror", lambda e: bad(str(e)))
        page.on("console", lambda m: bad(m.text) if m.type == "error" else None)
        page.on("response", lambda r: bad(r.url) if r.status >= 400 else None)
        page.on("request", lambda r: bad(r.url) if urlsplit(r.url).scheme in ("http", "https")
                and urlsplit(r.url).hostname != "127.0.0.1" else None)
        page.set_default_timeout(60000)
        self.url = f"{self.origin}/{mount}/demos/floor-054/?diagnostics=1{self.quality}{query}"
        page.goto(self.url)
        self.renderer = page.evaluate(focus.RENDERER)
        print("RENDERER", self.name, self.renderer, flush=True)
        if "d3d11" in focus.GPU[0]:
            expected = os.getenv("FLOOR054_GPU", "").casefold()
            device = self.renderer.casefold()
            if ("direct3d11" not in device or expected not in device
                    or any(x in device for x in ("swiftshader", "basic render", "warp", "llvmpipe"))):
                raise SystemExit("--gpu 需要硬體 D3D11，指定裝置須符合 FLOOR054_GPU。實際是 " + self.renderer)
        self.wait(expect, 150000)
        print("URL", page.url, flush=True)
        return self.state()

    def clip(self):
        """Close the context so the recording is written, and return its file name."""
        page, self.context, self.page = self.page, None, None
        video = page.video
        page.context.close()
        return Path(video.path()).name if video else ""

    def at(self):
        return round(time.time() - self.began, 1)

    def resize(self, size):
        w, h = SIZES[size]
        self.page.set_viewport_size({"width": w, "height": h})
        self.frames(3)


def to_arch(run):
    """From wherever the save resumes, on foot to the threshold of the Laurel Arch."""
    kb = run.page.keyboard
    if run.modal():
        kb.press("Escape")
        run.shut()
    run.go(x=0)
    kb.down("Shift")
    run.hold("w", "d.z<=-46.95", 90000)
    kb.up("Shift")
    run.go(x=0, slack=.25)
    run.wait("d.action==='arch'", 20000)


def invite(run):
    run.use("arch")
    run.wait("d.rehearsal==='draw'", 20000)


def too_little(run):
    """A short step straight back. Not enough to clear the lane, so the cue must stay."""
    kb = run.page.keyboard
    kb.down("s")
    run.page.wait_for_timeout(60)
    kb.up("s")
    run.later(1.5)
    return run.state()


def step_aside(run, side):
    kb, key = run.page.keyboard, "a" if side < 0 else "d"
    kb.down("s")
    kb.down(key)
    try:
        run.wait("d.rehearsal!=='draw'", 30000)
    finally:
        kb.up(key)
        kb.up("s")


def come_back_early(run, side):
    """Clear the lane, then turn straight back in while the partner is still running."""
    kb, out, back = run.page.keyboard, "a" if side < 0 else "d", "d" if side < 0 else "a"
    kb.down("s")
    kb.down(out)
    run.wait("d.rehearsal==='dash'", 30000)
    kb.up(out)
    kb.up("s")
    kb.down(back)
    try:
        run.wait("d.rehearsal!=='dash'", 10000)
    finally:
        kb.up(back)
    d = run.state()
    assert d["rehearsal"] == "meet" and d["stopped"], "沒有做出過早回身：" + str(d["rehearsal"])
    return d


def back_to_gate(run):
    run.go(x=0, z=-46.7, slack=.25)
    run.wait("d.action==='arch'", 20000)


def entry(run):
    return run.js(ENTRY)


def opened(run):
    run.page.wait_for_selector("#dialog[open] #archBoard", timeout=10000)
    run.frames(2)
    return run.js(BOARD)


def closed(run):
    run.page.wait_for_function("()=>!document.querySelector('dialog[open]')", timeout=10000)
    run.frames(2)
    run.check(not run.js("()=>!!document.querySelector('#archBoard')"), "收起後，對話框仍留著舊圖")
    return run.focus()["el"]


def settle(run):
    """Stamina refills while the world runs. Wait until it stands still, so only the review can change it."""
    for _ in range(40):
        a = run.state()["sp"]
        run.later(.4)
        if run.state()["sp"] == a:
            return
    raise AssertionError("體力一直在變")


def facts(run):
    d = run.state()
    keep = ("hp", "sp", "col", "save", "route", "goal", "side", "rehearsal", "clear", "coat", "brief", "equipped", "crown", "practice")
    return {k: d.get(k) for k in keep}, run.js("()=>({...__w})"), hashlib.sha256(run.js(STORED).encode()).hexdigest()


def prepare(run, route):
    """The normal opening: meet Rain, the ball, the briefing, then the choice of who strikes."""
    page, kb = run.page, run.page.keyboard
    focus.to_gate(run)
    run.use("rain")
    page.wait_for_selector("#dialog[open]")
    kb.press("Enter")
    run.wait("d.mode==='idle' && d.guests>=4", 240000)
    partner = "rain" if route == "raid" else "boat"
    page.locator("#" + partner).click()
    run.wait(f"d.mode==='{partner}'", 60000)
    for _ in range(3):
        line = page.locator("#line").inner_text()
        page.locator("#next").click()
        page.wait_for_function("t=>document.querySelector('#line').textContent!==t", arg=line)
    run.wait("d.mode==='end' && d.phase===1 && d.age>3.25", 120000)
    if route == "teach":
        page.locator("#menu").click()
        run.wait("d.mode==='idle'")
        page.locator("#menu").click()
    else:
        page.locator("#return").click()
    run.wait(f"d.save?.firstDance==='{partner}'", 120000)
    page.wait_for_function("()=>!document.querySelector('#plan').hidden", timeout=60000)
    kb.press("f")
    page.wait_for_selector("#plan[data-step=safe]")
    kb.press("f")
    page.wait_for_function("()=>document.querySelector('#plan').hidden")
    if route == "teach":
        kb.press("ArrowRight")
    kb.press("Enter")
    run.wait(f"d.goal==='arch' && d.route==='{route}'", 60000)
    page.wait_for_selector("#dialog[open]")
    kb.press("f")
    run.shut()
    run.row(item="C0", step="走到可邀請的進度", mode=REAL, route=route, save=run.state()["save"].get("checkpoint"))


def same_moment(run, label, side, who):
    """The comparable frames: the cue, the blocked lane and the immediate retry."""
    to_arch(run)
    invite(run)
    run.later(.4)
    a = run.shot(f"{label}-1-invite")
    d = come_back_early(run, side)
    run.later(.3)
    b = run.shot(f"{label}-2-blocked")
    toast = run.js("()=>__i2.toasts.slice(-1)[0]")
    e = entry(run)
    back_to_gate(run)
    invite(run)
    run.later(.4)
    c = run.shot(f"{label}-3-retry")
    run.row(item="C1", step="同條件畫面", mode=REAL, version=label, who=who, side=side, url=run.page.url, toast=toast,
            entry=e, link=run.js("()=>!!document.querySelector('link[href*=arch-review]')"), shots=[a, b, c])
    run.check("擋住劍路了" in (toast or "") or "Blocked" in (toast or ""), f"{label}: 原提示不見了", str(toast))
    return e


def off_cases(run, who):
    """Default and an explicit 0 behave as the base does. Nothing of the experiment is in the page."""
    for query, label in (("", "off"), ("&archreview=0", "zero"), ("&archreview=true", "true")):
        run.open(query)
        e = same_moment(run, label, -1, who)
        run.page.keyboard.press("x")
        run.frames(3)
        run.check(e is None and not run.modal(), f"{label}: 關閉時仍有回看入口或 X 有反應", str(e))
        run.check(not run.js("()=>!!document.querySelector('link[href*=arch-review]')"), f"{label}: 關閉時仍載入樣式")


def review_cases(run, who, name, full):
    """?archreview=1. The whole card: wait, fail, look five times, retry at once, the other side, success."""
    T = run.T
    run.video = run.out / "video" if run.out else None
    run.open("&archreview=1")
    page, kb = run.page, run.page.keyboard
    began = run.began
    stamp = lambda what: run.row(item="C9", step="時間碼", what=what, seconds=round(time.time() - began, 1))
    e = entry(run)
    run.check(e and e["hidden"], "開啟後、失誤前就看得到入口", str(e))
    to_arch(run)
    invite(run)
    stamp("邀請")
    d = too_little(run)
    e = entry(run)
    run.row(item="C2", step="沒讓夠·等待", mode=REAL, who=who, rehearsal=d["rehearsal"], entry=e, goal=page.locator("#goal").inner_text(),
            shot=run.shot(f"on-{name}-0-waiting"))
    run.check(d["rehearsal"] == "draw" and e["hidden"], "沒讓夠: 不該有回看，也不該離開原指引", str(d["rehearsal"]))
    kb.press("x")
    run.frames(3)
    run.check(not run.modal(), "沒讓夠: X 打開了東西", str(run.modal()))

    for side in (-1, 1):
        word = T("左", "left") if side < 0 else T("右", "right")
        if side > 0:
            back_to_gate(run)
            invite(run)
            e = entry(run)
            run.check(e["hidden"], "重邀後舊紀錄仍看得到", str(e))
            kb.press("x")
            run.frames(3)
            run.check(not run.modal(), "重邀後 X 仍打開舊回看", str(run.modal()))
            run.row(item="C2", step="立即重邀", mode=REAL, who=who, rehearsal=run.state()["rehearsal"], entry=e, shot=run.shot(f"on-{name}-3-retry"))
        mark = run.mark()
        d = come_back_early(run, side)
        stamp("擋路 " + word)
        run.frames(3)
        e, f = entry(run), run.focus()
        _, ui = run.since(mark)
        toast = run.js("()=>__i2.toasts.slice(-1)[0]")
        run.row(item="C2", step="回來太早·入口", mode=REAL, who=who, side=word, entry=e, focus=f["el"], windows=ui, toast=toast,
                shot=run.shot(f"on-{name}-1-blocked-{word}"))
        run.check(e and not e["hidden"] and e["inView"] and not e["over"], "擋路後入口不可見、出界或蓋到別的提示", str(e))
        run.check(f["el"] == "#world" and not e["focused"] and not run.modal() and not any("archBoard" in u or "那一步" in u or "That attempt" in u for u in ui),
                  "回看自己彈出或搶了焦點", str([f, ui]))
        run.check(T("擋住劍路了", "Blocked") in (toast or ""), "原提示不見了", str(toast))
        # Open at once. The partner is still stepping aside, and the world waits.
        kb.press("x")
        b = opened(run)
        stamp("回看 " + word)
        t0 = run.state()["t"]
        still = round(t0 - d["t"], 3)          # game seconds between the block and the open view
        page.wait_for_timeout(500)
        frozen = run.state()["t"] == t0
        inside = run.focus()
        m = run.js(focus.MEASURE)
        run.row(item="C3", step="回看畫面", mode=REAL, who=who, side=word, seconds_after_block=still, board=b, focus=inside, clock_stopped=frozen,
                answers=run.answers(), shot=run.shot(f"on-{name}-2-review-{word}"))
        run.check(still < .68, "回看是在退讓結束後才打開的，沒驗到「不必等」", str(still))
        run.check(b and b["inView"] and b["moving"] == 0 and frozen, "回看圖出界、有動畫或遊戲時間還在走", str(b))
        run.check(word in b["label"] and who in b["label"] and any(who in w for w in b["words"]), "圖上沒有標出左右或同伴", str(b))
        run.check(T("同伴還沒通過", "before your partner had passed") in b["said"] and T("青箭頭朝內", "cyan arrows point inward") in b["said"], "說明文字不對", b["said"])
        run.check(inside["inside"] and m["inView"] and m["scroll"][0] <= m["scroll"][1] + 1, "回看視窗出界、要捲動或焦點不在裡面", str(m["r"]))
        kb.press("x")
        run.check(closed(run) == "#world", "X 收起後焦點沒有回到遊戲")

    # Five more looks at the same attempt, by every way in and out. Nothing may change.
    back_to_gate(run)
    settle(run)
    before = facts(run)
    ways = [("x", "x"), ("click", "Escape"), ("x", "f"), ("click", "Enter"), ("x", "click")]
    labels = []
    for way_in, way_out in ways:
        if way_in == "click":
            page.locator("#archReview").click()
        else:
            kb.press(way_in)
        b = opened(run)
        labels.append(b["label"])
        if way_out == "click":
            page.locator("#dialog #answers button").click()
        else:
            kb.press(way_out)
        run.check(closed(run) == "#world", f"{way_in}→{way_out}: 收起後焦點沒有回到遊戲")
    after = facts(run)
    run.row(item="C4", step="連看五次", mode=REAL, who=who, ways=ways, same_view=len(set(labels)) == 1, state_same=before[0] == after[0],
            writes_before=before[1], writes_after=after[1], stored_same=before[2] == after[2], stored_sha256=after[2], state=after[0])
    run.check(len(set(labels)) == 1, "五次看到的不是同一次", str(labels))
    run.check(before == after, "回看改到了生命、進度、背包、獎勵、寫入次數或存檔", json.dumps([before[:2], after[:2]], ensure_ascii=False)[:600])
    # Close with F, then F again at the gate. The second press must reach the arch.
    kb.press("x")
    opened(run)
    kb.press("f")
    closed(run)
    kb.press("f")
    run.wait("d.rehearsal==='draw'", 5000)
    stamp("關閉後立即 F 重邀")
    run.row(item="C4", step="收起後 F 沒被吞", mode=REAL, who=who, rehearsal=run.state()["rehearsal"], entry=entry(run))
    run.check(entry(run)["hidden"], "重邀後入口還在")

    if full:
        # Languages and sizes. The language button cannot be reached while a window is open.
        for lang in ("en", "zh"):
            come_back_early(run, -1 if lang == "en" else 1)
            run.frames(3)
            run.lang(lang)
            for size in SIZES:
                run.resize(size)
                e = entry(run)
                use_hidden = run.js("()=>document.querySelector('#use').hidden")
                shot_e = run.shot(f"on-{name}-entry-{size}-{lang}")
                kb.press("x")
                b = opened(run)
                m = run.js(focus.MEASURE)
                cut = [t["el"] + "「" + t["text"] + "」" for t in m["texts"] if t["cut"] or not t["inView"]]
                bad = [x["text"] for x in m["buttons"] if not x["inView"] or x["cut"] or not x["hit"]]
                run.row(item="C5", step="語言與尺寸", mode=REAL, lang=lang, size="×".join(map(str, SIZES[size])), entry=e, board=b,
                        dialog=m["r"], needs_scroll=m["scroll"][0] > m["scroll"][1] + 1, cut_text=cut, bad_buttons=bad,
                        shots=[shot_e, run.shot(f"on-{name}-review-{size}-{lang}")])
                run.check(e and not e["hidden"] and e["inView"] and not e["over"], f"{size} {lang}: 入口出界或蓋到別的提示", str(e))
                if size == "compact" and use_hidden:
                    run.check(e["r"][1] >= SIZES[size][1]*.80, f"{size} {lang}: 入口擋住主角上半身", str(e["r"]))
                run.check(b["inView"] and m["inView"] and not cut and not bad and m["scroll"][0] <= m["scroll"][1] + 1,
                          f"{size} {lang}: 回看出界、截字或要捲動", str([m["r"], cut, bad]))
                run.check(b["font"] >= 9, f"{size} {lang}: 圖上的字小於 9px", str(b["font"]))
                run.check((lang == "en") == ("Review" in e["text"]), f"{lang}: 入口文字沒有跟著語言", e["text"])
                kb.press("Escape")
                closed(run)
            run.resize("wide")
            back_to_gate(run)
            invite(run)
        run.lang("zh")
        # Away and back: another tab in front, then a synthetic blur. The entry is still there, nothing opened.
        come_back_early(run, -1)
        other = run.context.new_page()
        other.goto("about:blank")
        other.bring_to_front()
        page.wait_for_timeout(700)
        hidden = run.js("()=>[document.hidden,document.hasFocus()]")
        other.close()
        page.bring_to_front()
        page.wait_for_timeout(300)
        run.js(focus.BLUR)
        page.wait_for_timeout(300)
        run.js(focus.BACK)
        page.locator("#world").focus()
        run.frames(3)
        e = entry(run)
        kb.press("x")
        b = opened(run)
        kb.press("x")
        closed(run)
        run.row(item="C6", step="失焦回來", mode=SIM, hidden_focus=hidden, entry=e, modal_after=run.modal(), board=bool(b))
        run.check(e and not e["hidden"] and b, "失焦回來後入口或回看不見了", str(e))
        # Give up: walk away. The record goes with the partner.
        kb.press("r")
        run.hold("s", "d.z>=-37", 30000)
        run.later(1)
        e = entry(run)
        kb.press("x")
        run.frames(3)
        run.row(item="C6", step="走遠放棄", mode=REAL, z=round(run.state()["z"], 1), entry=e, modal=run.modal())
        run.check(e["hidden"] and not run.modal(), "走遠後舊紀錄還看得到", str(e))
    else:
        come_back_early(run, -1)
    clip = run.clip()
    run.row(item="C9", step="連續片段", file="video/" + clip if clip else "", note="時間碼為開頁後秒數")
    run.video = None

    if full:
        # Re-entry three times. A reload is a load from the save: no record survives it.
        for n, (query, reduced, size) in enumerate((("&archreview=1", False, "wide"), ("&archreview=1&lang=en", False, "narrow"),
                                                     ("&archreview=1&bosscue=1", True, "wide")), 1):
            run.reduced = reduced
            run.open(query, size=size)
            run.L = "en" if "lang=en" in query else "zh"
            e = entry(run)
            run.check(e and e["hidden"], f"重入 {n}: 讀檔後還留著舊紀錄", str(e))
            if reduced:
                page = run.page
                page.locator("#sound").click()
                run.wait("d.muted===true")
            to_arch(run)
            invite(run)
            come_back_early(run, 1 if n == 2 else -1)
            run.frames(3)
            e = entry(run)
            run.page.keyboard.press("x")
            b = opened(run)
            run.row(item="C7", step="重入", mode=REAL, n=n, url=run.page.url, size=size, reduced=reduced, muted=run.state()["muted"],
                    reduced_matches=run.js("()=>matchMedia('(prefers-reduced-motion: reduce)').matches"), entry=e, board=b,
                    shot=run.shot(f"on-{name}-reentry-{n}"))
            run.check(e and not e["hidden"] and e["inView"] and not e["over"] and b and b["inView"] and b["moving"] == 0,
                      f"重入 {n}: 入口或回看不對", str([e, b]))
            run.page.keyboard.press("x")
            closed(run)
        run.reduced = False
        run.L = "zh"


def success(run, who, name, label, query="", mount="c", side=1):
    """Wait for the partner to pass, then step back in. The original way through the gate."""
    run.video = run.out / "video" if run.out else None   # one unbroken clip per version, finished when the context closes
    run.open(query, mount=mount)
    marks = {}
    to_arch(run)
    invite(run)
    marks["邀請"] = run.at()
    if "archreview=1" in query:
        come_back_early(run, -1)
        marks["擋路"] = run.at()
        run.check(not entry(run)["hidden"], "成功前應該留著上一次失誤")
        back_to_gate(run)
        invite(run)
        marks["立即重邀"] = run.at()
    step_aside(run, side)
    marks["讓開"] = run.at()
    run.later(.3)
    a = run.shot(f"{label}-{name}-4-passing")
    run.wait("['open','done'].includes(d.rehearsal)", 15000)
    x0 = run.state()["x"]
    run.go(x=0, slack=.4)
    x1 = run.state()["x"]
    marks["回中線"] = run.at()
    run.check(side*x0 >= 1.15 and abs(x1)<1.15, "必須真的從側邊走回中線", str([side,x0,x1]))
    run.wait("d.goal==='gallery'", 60000)
    marks["開門"] = run.at()
    run.frames(3)
    e = entry(run)
    run.page.keyboard.press("x")
    run.frames(3)
    d = run.state()
    run.row(item="C8", step="等通過再回身", mode=REAL, version=label, who=who, side=side, from_x=x0, return_x=x1, url=run.page.url, goal=d["goal"], rehearsal=d["rehearsal"],
            toasts=run.js("()=>__i2.toasts.slice(-3)"), entry=e, modal=run.modal(), shots=[a, run.shot(f"{label}-{name}-5-open")])
    run.check(d["rehearsal"] in ("open", "done") and d["goal"] == "gallery", "原開門路線沒有成功", str(d["rehearsal"]))
    run.check((e is None or e["hidden"]) and not run.modal() and not run.js("()=>!!document.querySelector('#archBoard')"), "成功後還留著回看", str(e))
    if run.video:
        run.row(item="C9", step="連續片段·成功", version=label, file="video/" + Path(run.page.video.path()).name, seconds=marks, note="時間碼為開頁後秒數")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--base", type=Path, help="base docs folder, for the same-moment frames")
    parser.add_argument("--docs", type=Path, default=HERE.parents[2] / "docs")
    parser.add_argument("--only", nargs="*", choices=["raid", "teach"], default=["raid", "teach"])
    parser.add_argument("--gpu", action="store_true")
    parser.add_argument("--high", action="store_true", help="standard quality instead of quality=low")
    opt = parser.parse_args()
    if opt.gpu:
        focus.GPU[:] = ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"]
    if opt.high:
        Arch.quality = ""
    (opt.out / "shots").mkdir(parents=True)
    Mounts.roots = {"c": opt.docs.resolve(), **({"b": opt.base.resolve()} if opt.base else {})}
    failed = []
    with focus.Server(("127.0.0.1", 0), partial(Mounts, directory=str(opt.docs.resolve()))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        origin = f"http://127.0.0.1:{server.server_port}"
        for route in opt.only:
            who, name = ("小雨", "rain") if route == "raid" else ("樫", "oak")
            run = Arch(pw, origin, "c-" + name, opt.out)
            began = time.time()
            try:
                run.open()
                run.row(item="C0", step="環境", renderer=run.renderer, agent=run.js("()=>navigator.userAgent"),
                        docs=str(opt.docs.resolve()), base=str(opt.base.resolve()) if opt.base else "", quality="standard" if opt.high else "low")
                prepare(run, route)
                if opt.base:
                    run.open(mount="b")
                    same_moment(run, "base", -1, who)
                off_cases(run, who)
                review_cases(run, who, name, full=route == "raid")
                # The gate opens only once per save, so the base runs on a copy of this profile.
                if run.context:
                    run.context.close()
                    run.context = None
                trials = [("on-left", "c", "&archreview=1", -1)]
                if opt.base:
                    trials.insert(0, ("base", "b", "", 1))
                for label, mount, query, side in trials:
                    twin = Arch(pw, origin, run.name, opt.out)
                    assert not any(Path(twin.profile).iterdir())
                    shutil.copytree(run.profile, twin.profile, dirs_exist_ok=True, ignore_dangling_symlinks=True)
                    try:
                        success(twin, who, name, label, query=query, mount=mount, side=side)
                    finally:
                        run.rows += twin.rows
                        run.failed += twin.failed
                        run.problems += twin.problems
                        twin.close()
                success(run, who, name, "on", "&archreview=1")
                run.check(not run.problems, "主控台錯誤或外部請求", str(run.problems[:3]))
                run.check(run.state()["error"] == 0, "WebGL 錯誤")
            except BaseException as error:
                run.failed.append("中斷：" + str(error).splitlines()[0][:300])
                print("ABORT", route, repr(error), flush=True)
                try:
                    print(run.page.locator("#world").get_attribute("data-metrics"), flush=True)
                    run.shot("failure")
                except Exception:
                    pass
                if isinstance(error, (KeyboardInterrupt, SystemExit)):
                    raise
            finally:
                took = round(time.time() - began)
                (opt.out / f"matrix-{run.name}.json").write_text(json.dumps(
                    {"scenario": run.name, "route": route, "seconds": took, "failed": run.failed, "rows": run.rows},
                    ensure_ascii=False, indent=1), encoding="utf-8")
                print("FAIL" if run.failed else "PASS", route, f"{took}s", f"{len(run.rows)} rows", flush=True)
                for line in run.failed:
                    print("   ✕", line, flush=True)
                failed += [route + ": " + line for line in run.failed]
                run.close()
        server.shutdown()
    if failed:
        raise SystemExit(f"{len(failed)} expectation(s) failed")


if __name__ == "__main__":
    main()
