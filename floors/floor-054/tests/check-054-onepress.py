# MIT · ai_assisted: true · human_reviewed: true
"""E 廚房單按加熱（?onepress=1）的瀏覽器實走。真實按鍵與滑鼠，隔離的瀏覽器資料夾，不讀寫玩家資料。

    python -B floors/floor-054/tests/check-054-onepress.py --gpu --out 外部資料夾 [--only flags pot …] [--lang zh en]
    python -B floors/floor-054/tests/check-054-onepress.py --gpu --docs 基準/docs --only baseline visual --out 外部資料夾

情境　flags     缺省、0、1、與 bosscue 同開、非 1 的值：模式控制只在 onepress 完全等於 1 時出現
　　　baseline  不帶旗標：按住跨過 heat→serve 之後是否仍在加熱、放開是否直接起鍋（記錄，不判對錯）；--same-as 與另一次紀錄比對
　　　pot       兩語系各用滑鼠與鍵盤真的做完一鍋（按住、單按），扣料恰一次，焦點回到選料
　　　edges     Tab 正反向、長按重複、滑出取消、切頁、失焦、切語言重繪、Esc、重開三次、燒焦重試、代煮、跨階段長按
　　　data      留魚、選魚、取消、寫入拒絕後重試、重讀、另一分頁先消耗同一尾
　　　calm      減少動態、靜音、窄窗，用鍵盤單按做完一鍋
　　　visual    同條件畫面（切料、加熱、起鍋），供與基準對照
欄位　實走＝真實輸入；注入＝直接寫本機魚簍或呼叫頁面函式；模擬＝合成事件或故障。每列都標明。
"""
import argparse
import importlib.util
import json
import os
import sys
import time
from functools import partial
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent


def load(name):
    spec = importlib.util.spec_from_file_location(name.replace("-", "_"), HERE / (name + ".py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


tx = load("check-054-transactions")
sheet = tx.sheet
LIFE = "#laurel-life"
FIRE = LIFE + ' [data-job="fire"]'
MODE = LIFE + " .life-stove button:not([data-job])"
EXPECT = os.getenv("FLOOR054_GPU", "").casefold()
REAL, INJECT, SIM = "實走", "注入", "模擬"

# 每幀記下灶台按鈕文字、指針位置與 aria-pressed。只讀畫面，不碰遊戲狀態。
SAMPLER = """window.__stove=[];(function tick(){const f=document.querySelector('#laurel-life [data-job="fire"]');
  if(f){const b=document.querySelector('#laurel-life .life-meter b');
    __stove.push([performance.now(),f.textContent,parseFloat(b.style.left)||0,f.getAttribute('aria-pressed')]);
    if(__stove.length>30000)__stove.shift()}
  requestAnimationFrame(tick)})()"""
STOVE = """()=>{const d=document.querySelector('#laurel-life');if(!d)return null;
  const f=d.querySelector('[data-job="fire"]'),m=d.querySelector('.life-stove button:not([data-job])'),b=d.querySelector('.life-meter b');
  const a=document.activeElement;
  return {fire:f?f.textContent:null,pressed:f?f.getAttribute('aria-pressed'):null,name:f?f.getAttribute('aria-label'):null,
    mode:m?m.textContent:null,modePressed:m?m.getAttribute('aria-pressed'):null,modeName:m?m.getAttribute('aria-label'):null,
    meter:b?(parseFloat(b.style.left)||0)/100:null,out:d.querySelector('output').textContent,
    stops:[...d.querySelectorAll('button:enabled,select')].map(x=>x.dataset.job||(x.tagName==='SELECT'?'select':'mode')),
    focus:!a?'null':a.id?'#'+a.id:a.dataset.job||(a.tagName==='SELECT'?'select':a.closest('.life-stove')?'mode':a.tagName.toLowerCase()),
    inside:d.contains(a),lang:document.documentElement.lang}}"""
# 注入：用遊戲自己的 angling.js 把一尾釣獲記進本機魚簍（真正釣魚要另一個小遊戲）。
CATCH = """async list=>{const {creel}=await import('/demos/floor-054/angling.js');const bag=creel(false);
  for(const [species,quality] of list){const id=await bag.issue();
    if(!await bag.land(id,{item:'054_fish_'+species,species,quality,status:'success'}))throw Error('land '+species)}
  return true}"""
# 注入：直接把本機魚簍裡的朝霞桂加到指定數量，省掉反覆等花車 8.5 秒。
FLOWERS = """n=>new Promise((res,rej)=>{const r=indexedDB.open('laurel-054-fishing',1);r.onerror=()=>rej(r.error);
  r.onsuccess=()=>{const db=r.result,t=db.transaction('creels','readwrite'),s=t.objectStore('creels'),g=s.get('laurel-054-creel-v1');
    g.onsuccess=()=>{const d=JSON.parse(g.result);d.skills.inventory.dawn=n;d.rev++;s.put(JSON.stringify(d),'laurel-054-creel-v1')};
    t.oncomplete=()=>{db.close();res(true)};t.onerror=t.onabort=()=>rej(t.error)}})"""
# 模擬錯誤：只擋本機魚簍的交易，armed 幾次就失敗幾次。
FAIL = """(()=>{window.__creelFail=0;window.__creelFailed=0;const real=IDBDatabase.prototype.transaction;
  IDBDatabase.prototype.transaction=function(stores,mode,...rest){
    if(this.name==='laurel-054-fishing'&&window.__creelFail>0){window.__creelFail--;window.__creelFailed++;
      throw new DOMException('simulated write failure','QuotaExceededError')}
    return real.call(this,stores,mode,...rest)}})()"""
BLUR = "()=>{window.dispatchEvent(new Event('blur'))}"
HIDE = """h=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>h});
  Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>h?'hidden':'visible'});
  document.dispatchEvent(new Event('visibilitychange'))}"""
ROWS, FAILED, SEEN = [], [], []
STRICT = [False]


class Kitchen(tx.Run):
    def __init__(self, pw, origin, name, shots, lang="zh", flag="&onepress=1", size=(960, 540), reduced=False, video=None, init=()):
        super().__init__(pw, origin, name, shots, [SAMPLER, *init])
        self.lang, self.flag, self.size, self.reduced, self.video = lang, flag, size, reduced, video

    def launch(self):
        if self.context:
            self.context.close()
        more = {"record_video_dir": str(self.video), "record_video_size": {"width": self.size[0], "height": self.size[1]}} if self.video else {}
        self.context = self.pw.chromium.launch_persistent_context(
            self.profile, args=self.gpu, viewport={"width": self.size[0], "height": self.size[1]},
            reduced_motion="reduce" if self.reduced else "no-preference", **more)
        for script in self.init + [sheet.WATCH]:
            self.context.add_init_script(script)
        self.page = self.watch(self.context.pages[0])

    def load(self, page, query="", expect="d.frame>=4"):
        super().load(page, query, expect)
        if STRICT[0] and not SEEN:
            SEEN.append(page.evaluate(tx.RENDERER))
            print("RENDERER", SEEN[0], flush=True)
            device = SEEN[0].casefold()
            if ("direct3d11" not in device or EXPECT not in device
                    or any(x in device for x in ("swiftshader", "basic render", "warp", "llvmpipe"))):
                raise SystemExit("--gpu 需要硬體 D3D11，指定裝置須符合 FLOOR054_GPU。實際是 " + SEEN[0])

    def close(self):
        super().close()
        self.context = None

    # --- 讀 ---------------------------------------------------------------
    def T(self, zh, en):
        return en if self.lang == "en" else zh

    def query(self):
        return self.flag + ("&lang=en" if self.lang == "en" else "")

    def st(self):
        return self.page.evaluate(STOVE)

    def phase(self, s=None):
        text = (s or self.st())["fire"] or ""
        return "chop" if ("切料" in text or "Chop" in text) else "serve" if ("起鍋" in text or "Serve" in text) else "heat" if text else ""

    def bag(self):
        return tx.bag(self.snap())

    def row(self, case, column, ok, detail):
        """ok 為 None＝這台機器上條件沒成立，記成未驗證，不算通過也不算失敗。"""
        ROWS.append({"run": self.name, "lang": self.lang, "case": case, "欄": column, "ok": ok if ok is None else bool(ok), "detail": detail})
        print(("N/A " if ok is None else "OK  " if ok else "FAIL"), self.name, self.lang, f"[{column}]", case, "|", detail, flush=True)
        if ok is not None and not ok:
            FAILED.append(f"{self.name}/{self.lang}: {case}: {detail}")
            if self.shots:
                self.page.screenshot(path=self.shots / f"FAIL-{self.name}-{self.lang}-{len(FAILED)}.png")
        return ok

    def shot(self, name):
        if self.shots:
            self.page.screenshot(path=self.shots / f"{name}.png")
        return name + ".png"

    def samples(self):
        return self.page.evaluate("()=>__stove")

    # --- 走到廚房 ---------------------------------------------------------
    def stock(self, fish=False, flowers=None, catches=()):
        """實走：花車採兩枝朝霞桂，（可選）桂花攤買一尾鮮魚，走進旅店。其餘庫存是注入，逐列標明。"""
        if fish:
            self.go(z=-4.3)
            self.stall("market")
            self.job("buy:fish")
            self.said(self.T("鮮魚 +1", "Fresh fish +1"))
            self.dismiss()
        self.go(z=7.5)
        self.go(x=-2.3)
        self.stall("garden")
        self.job("pick:dawn")
        self.said(self.T("朝霞桂 × 2", "Dawn laurel × 2"))
        self.dismiss()
        if flowers:
            self.page.evaluate(FLOWERS, flowers)
        if catches:
            self.page.evaluate(CATCH, list(catches))
        self.go(x=1.5)
        self.go(z=sheet.DOOR[1])
        self.go(x=sheet.DOOR[0])
        self.use("inn")
        self.wait("d.zone==='inn'")

    def cook(self, dish, by="mouse"):
        target = self.page.locator(f'{LIFE} [data-job="cook:{dish}"]')
        if by == "mouse":
            target.click()
        else:
            target.focus()
            self.page.keyboard.press("Enter")
        self.page.wait_for_selector(FIRE)
        self.page.wait_for_timeout(120)     # the Enter that opened the stove is released before the first cut

    def centre(self, selector=FIRE):
        b = self.page.locator(selector).bounding_box()
        return b["x"] + b["width"] / 2, b["y"] + b["height"] / 2

    def press(self, by):
        """一次完整的按壓：滑鼠按下放開，或一個鍵按下放開。"""
        if by == "mouse":
            self.page.mouse.move(*self.centre())
            self.page.mouse.down()
            self.page.mouse.up()
        else:
            self.page.keyboard.press(by)

    def down(self, by):
        if by == "mouse":
            self.page.mouse.move(*self.centre())
            self.page.mouse.down()
        else:
            self.page.keyboard.down(by)

    def up(self, by):
        self.page.mouse.up() if by == "mouse" else self.page.keyboard.up(by)

    def chop(self, by):
        for n in (1, 2, 3):
            self.press(by)
            self.page.wait_for_timeout(260)
        self.wait_phase("heat")

    def wait_phase(self, name, timeout=30000):
        words = {"chop": ["切料", "Chop"], "serve": ["起鍋", "Serve"]}.get(name)
        if words:
            self.page.wait_for_function("w=>w.some(x=>(document.querySelector('#laurel-life [data-job=\"fire\"]')?.textContent||'').includes(x))", arg=words, timeout=timeout)
        else:
            self.page.wait_for_function("()=>{const t=document.querySelector('#laurel-life [data-job=\"fire\"]')?.textContent||'';"
                                        "return t&&!/切料|Chop|起鍋|Serve/.test(t)}", timeout=timeout)

    def meter(self, test, timeout=15000):
        self.page.wait_for_function("()=>{const m=(parseFloat(document.querySelector('#laurel-life .life-meter b')?.style.left)||0)/100;"
                                    f"const t=document.querySelector('#laurel-life [data-job=\"fire\"]')?.textContent||'';return /起鍋|Serve/.test(t)||({test})}}", timeout=timeout)

    def tap_mode(self, on=True, by="mouse"):
        now = self.st()["modePressed"] == "true"
        if now == on:
            return
        if by == "mouse":
            self.page.locator(MODE).click()
            self.page.locator(FIRE).focus()      # 測試準備：把焦點放回火力鈕（程式呼叫）
        else:
            for _ in range(8):
                if self.st()["focus"] == "mode":
                    break
                self.page.keyboard.press("Tab")
            self.page.keyboard.press("Enter")
            for _ in range(8):
                if self.st()["focus"] == "fire":
                    break
                self.page.keyboard.press("Shift+Tab")

    def heat(self, by, tap):
        """同一串開關火：開到指針過 0.62，關掉，等它自己翻到起鍋。兩種模式用同一個時機。"""
        began = time.time()
        self.press(by) if tap else self.down(by)
        self.meter("m>=.62")
        peak = self.st()
        self.press(by) if tap else self.up(by)
        self.wait_phase("serve")
        return {"peak": round(peak["meter"], 3), "seconds": round(time.time() - began, 2), "pressed_at_peak": peak["pressed"]}

    def served(self, timeout=45000):
        self.said(self.T("做好了：", "You made "))


def gain(samples, ms=1000):
    """由每幀紀錄算出翻到起鍋那一刻的熱度、熟度，以及之後 ms 毫秒內熟度增加多少（熟度＝指針 × 0.28）。"""
    flip = next((i for i in range(1, len(samples)) if ("起鍋" in samples[i][1] or "Serve" in samples[i][1])
                 and not ("起鍋" in samples[i - 1][1] or "Serve" in samples[i - 1][1])), None)
    if flip is None:
        return None
    t0, d0 = samples[flip][0], samples[flip][2] / 100 * .28
    later = next((s for s in samples[flip:] if s[0] >= t0 + ms), samples[-1])
    return {"heat_before_flip": round(samples[flip - 1][2] / 100, 3), "doneness_at_flip": round(d0, 3),
            "ms": round(later[0] - t0), "doneness_gain": round(later[2] / 100 * .28 - d0, 3)}


def across(run, by, tap=None):
    """跨階段長按：開火進青色區，關一下，再開著跨過 heat→serve，之後多按 1.1 秒才放手。回傳量到的數字。"""
    run.page.evaluate("()=>{__stove.length=0}")
    run.chop(by)
    (run.press if tap else run.down)(by)
    run.meter("m>=.5")
    (run.press if tap else run.up)(by)
    run.meter("m<=.42")
    (run.press if tap else run.down)(by)
    run.wait_phase("serve")
    at = run.st()
    run.page.wait_for_timeout(1100)
    still = run.st()
    out = {"by": by, "after_flip": gain(run.samples()), "pressed_after_flip": at["pressed"], "phase_1s_later": run.phase(still), "note_1s_later": still["out"]}
    if not tap:
        run.up(by)
    run.page.wait_for_timeout(350)
    end = run.page.evaluate(STOVE)
    out["served_on_release"] = bool(end) and ("做好了" in end["out"] or "You made" in end["out"])
    out["failed_on_release"] = bool(end) and ("火候過頭" in end["out"] or "Overcooked" in end["out"])
    out["phase_after_release"] = run.phase(end) if end and end["fire"] else "menu"
    return out


# --- 情境 -----------------------------------------------------------------
def flags(new, opt):
    run = new("flags")
    run.flag = ""
    run.open(run.query())
    run.stock()
    for query, want in (("", False), ("&onepress=0", False), ("&onepress=1", True), ("&onepress=1&bosscue=1", True), ("&bosscue=1", False),
                        ("&onepress=true", False), ("&onepress=", False), ("&onepress=10", False), ("&onepress=1&onepress=0", True)):
        run.flag = query
        run.load(run.page, run.query(), "d.frame>=4 && d.zone==='inn'")
        url = run.page.url
        run.stall("inn")
        run.cook("soup")
        s = run.st()
        there = s["mode"] is not None
        run.row("旗標 " + (query or "（缺省）"), REAL, there == want and query in url and (len(s["stops"]) == (5 if want else 4)) and s["pressed"] is None,
                f"URL {url.split('?')[1]}｜模式控制 {'有' if there else '無'}｜灶台停點 {s['stops']}｜火力鈕「{s['fire']}」aria-pressed={s['pressed']}")
        if query in ("", "&onepress=1", "&onepress=1&bosscue=1"):
            run.shot(f"flags-{run.lang}-{(query or 'default').replace('&', '').replace('=', '')}")
        run.page.keyboard.press("Escape")
        run.page.wait_for_function("()=>!document.querySelector('dialog[open]')")
    stored = json.dumps(run.snap(), ensure_ascii=False)
    run.row("旗標不進存檔", REAL, "onepress" not in stored, "本機資料庫與 localStorage 全文搜尋 onepress：" + ("有" if "onepress" in stored else "無"))
    run.clean()


def baseline(new, opt):
    """不帶旗標的原介面。只記錄，供基準與候選（旗標關閉）互相比對。"""
    run = new("baseline")
    run.flag = ""
    run.open(run.query())
    run.stock(flowers=9)
    record = {}
    for by in ("mouse", "Space", "Enter"):
        run.stall("inn")
        run.cook("soup")
        s = run.st()
        record["stops"] = s["stops"]
        got = across(run, by)
        record[by] = got
        run.row(f"原介面 {by} 按住跨過 heat→serve", REAL, got["after_flip"] is not None, json.dumps(got, ensure_ascii=False))
        run.page.keyboard.press("Escape")
        run.page.wait_for_function("()=>!document.querySelector('dialog[open]')")
    record["bag"] = {k: v for k, v in run.bag().items() if k != "rev"}
    if opt.out:
        (opt.out / f"baseline-{run.lang}.json").write_text(json.dumps(record, ensure_ascii=False, indent=1), encoding="utf-8")
    if opt.same_as:
        other = json.loads((opt.same_as / f"baseline-{run.lang}.json").read_text(encoding="utf-8"))
        for by in ("mouse", "Space", "Enter"):
            a, b = record[by], other[by]
            same = all(a[k] == b[k] for k in ("pressed_after_flip", "phase_1s_later", "note_1s_later", "served_on_release", "failed_on_release", "phase_after_release"))
            close = abs(a["after_flip"]["doneness_gain"] - b["after_flip"]["doneness_gain"]) <= .012
            run.row(f"與對照紀錄相同 {by}", REAL, same and close, f"這次 {json.dumps(a, ensure_ascii=False)}｜對照 {json.dumps(b, ensure_ascii=False)}")
        run.row("與對照紀錄相同 灶台停點與庫存", REAL, record["stops"] == other["stops"] and record["bag"] == other["bag"], f"{record['stops']} {record['bag']}｜{other['stops']} {other['bag']}")
    run.clean()


def pot(new, opt):
    run = new("pot", video=True)
    run.open(run.query())
    run.stock(fish=True, flowers=4)
    start = run.bag()
    run.stall("inn")
    # 一、按住模式，滑鼠，花羹。
    run.cook("soup")
    s = run.st()
    run.row("進灶台預設按住", REAL, s["modePressed"] == "false" and s["pressed"] is None and s["focus"] == "fire",
            f"模式鈕「{s['mode']}」aria-pressed={s['modePressed']}（名稱 {s['modeName']}）｜火力鈕「{s['fire']}」｜焦點 {s['focus']}")
    run.shot(f"pot-{run.lang}-1-chop")
    run.chop("mouse")
    s = run.st()
    run.row("按住：加熱階段文字", REAL, s["pressed"] is None and run.T("按住加火", "Hold to heat") in s["fire"], f"「{s['fire']}」｜提示「{s['out']}」")
    a = run.heat("mouse", tap=False)
    s = run.st()
    run.row("按住：放開後翻到起鍋，尚未盛起", REAL, run.phase(s) == "serve", f"{a}｜「{s['fire']}」｜提示「{s['out']}」")
    run.shot(f"pot-{run.lang}-2-serve")
    run.page.wait_for_timeout(500)
    run.press("mouse")
    run.served()
    s, one = run.st(), run.bag()
    run.row("按住＋滑鼠做完一鍋花羹", REAL, (one["dawn"], one.get("soup", 0), one["rev"]) == (start["dawn"] - 1, start.get("soup", 0) + 1, start["rev"] + 1)
            and s["focus"] == "cook:soup", f"朝霞桂 {start['dawn']}→{one['dawn']}，花羹 {start.get('soup', 0)}→{one.get('soup', 0)}，寫入 rev {start['rev']}→{one['rev']}｜焦點 {s['focus']}｜「{s['out']}」")
    # 二、單按模式，鍵盤，花羹。用 Tab 找到模式鈕。
    run.cook("soup", by="key")
    run.tap_mode(True, by="key")
    s = run.st()
    run.row("鍵盤切到單按", REAL, s["modePressed"] == "true" and s["focus"] == "fire", f"模式鈕「{s['mode']}」aria-pressed={s['modePressed']}｜焦點 {s['focus']}")
    run.chop("Space")
    s = run.st()
    run.row("單按：切料最後一下放開沒有開火", REAL, s["pressed"] == "false" and "○" in s["fire"] and s["meter"] == 0,
            f"「{s['fire']}」aria-pressed={s['pressed']}（名稱 {s['name']}）｜指針 {s['meter']}｜提示「{s['out']}」")
    run.shot(f"pot-{run.lang}-3-tap-off")
    run.press("Space")
    run.page.wait_for_timeout(450)
    s = run.st()
    run.row("單按：Space 一下開火，放開仍加熱", REAL, s["pressed"] == "true" and "●" in s["fire"] and s["meter"] > .1, f"「{s['fire']}」aria-pressed={s['pressed']}｜指針 {s['meter']:.3f}")
    run.shot(f"pot-{run.lang}-4-tap-on")
    run.meter("m>=.62")
    peak = run.st()["meter"]
    run.press("Space")
    off_now = run.st()["pressed"]          # aria-pressed 當下就變；可見文字在下一幀跟上
    run.page.wait_for_timeout(60)
    s = run.st()
    run.row("單按：再按一下關火", REAL, off_now == "false" and s["pressed"] == "false" and "○" in s["fire"], f"按下當下 aria-pressed={off_now}；一幀後「{s['fire']}」aria-pressed={s['pressed']}｜關火時指針 {peak:.3f}")
    run.wait_phase("serve")
    s = run.st()
    run.row("單按：起鍋階段不再是切換鈕", REAL, s["pressed"] is None and s["name"] is None and not s["out"].startswith(run.T("做好了", "You made")),
            f"「{s['fire']}」aria-pressed={s['pressed']}｜提示「{s['out']}」")
    run.page.wait_for_timeout(500)
    run.press("Enter")
    run.served()
    s, two = run.st(), run.bag()
    run.row("單按＋鍵盤做完一鍋花羹", REAL, (two["dawn"], two["soup"], two["rev"]) == (one["dawn"] - 1, one["soup"] + 1, one["rev"] + 1) and s["focus"] == "cook:soup",
            f"朝霞桂 {one['dawn']}→{two['dawn']}，花羹 {one['soup']}→{two['soup']}，寫入 rev {one['rev']}→{two['rev']}｜焦點 {s['focus']}｜「{s['out']}」")
    # 三、同一次進廚房會記住模式。單按，滑鼠，魚湯。
    run.cook("stew")
    s = run.st()
    run.row("同一次進廚房記住單按，火是關的", REAL, s["modePressed"] == "true" and s["pressed"] is None, f"模式鈕「{s['mode']}」｜火力鈕「{s['fire']}」")
    run.chop("mouse")
    b = run.heat("mouse", tap=True)
    run.page.wait_for_timeout(500)
    run.press("mouse")
    run.served()
    s, three = run.st(), run.bag()
    run.row("單按＋滑鼠做完一鍋魚湯", REAL, (three.get("fish", 0), three["stew"], three["dawn"], three["rev"]) == (0, 1, two["dawn"], two["rev"] + 1) and s["focus"] in ("select", "pantry", "section"),
            f"鮮魚 1→{three.get('fish', 0)}，魚湯 0→{three['stew']}，朝霞桂不變 {three['dawn']}，寫入 rev {two['rev']}→{three['rev']}｜{b}｜焦點 {s['focus']}｜「{s['out']}」")
    run.row("按住與單按用同一串開關火，耗時相近", REAL, abs(a["seconds"] - b["seconds"]) < .5 and abs(a["peak"] - b["peak"]) < .06, f"按住 {a}｜單按 {b}")
    # 四、Enter 與數字鍵 Enter 也只切一次。
    run.cook("soup")
    run.chop("Enter")
    seen = []
    for key in ("Enter", "NumpadEnter", "Space", "Enter"):
        run.press(key)
        run.page.wait_for_timeout(120)
        seen.append(run.st()["pressed"])
    run.row("Enter／NumpadEnter／Space 各切一次", REAL, seen == ["true", "false", "true", "false"], str(seen))
    # 五、Esc 回遊戲。再進廚房是按住。
    run.page.keyboard.press("Escape")
    run.page.wait_for_function("()=>!document.querySelector('dialog[open]') && document.activeElement.id==='world'")
    after = run.bag()
    run.row("Esc 離開灶台：沒下鍋、沒扣料，焦點回遊戲", REAL, after == three, f"庫存不變 {after == three}｜焦點 #world")
    run.stall("inn")
    run.cook("soup")
    s = run.st()
    run.row("離開後清除模式，再進來是按住", REAL, s["modePressed"] == "false", f"模式鈕「{s['mode']}」aria-pressed={s['modePressed']}")
    run.page.keyboard.press("Escape")
    run.clean()


def edges(new, opt):
    run = new("edges")
    run.open(run.query())
    run.stock(flowers=9)
    start = run.bag()
    page, kb = run.page, run.page.keyboard
    run.stall("inn")
    run.cook("soup")
    run.tap_mode(True)
    # Tab 正反向。
    page.locator(FIRE).focus()
    stops = run.st()["stops"]
    trail = []
    for key in ["Tab"] * len(stops) + ["Shift+Tab"] * len(stops):
        kb.press(key)
        s = run.st()
        trail.append((key, s["focus"], s["inside"]))
    forward, back = [f for k, f, _ in trail if k == "Tab"], [f for k, f, _ in trail if k != "Tab"]
    run.row("Tab 正反向各繞一圈都在視窗內", REAL, all(i for _, _, i in trail) and set(forward) == set(stops) == set(back) and forward[-1] == "fire" and back[-1] == "fire"
            and "mode" in stops, f"停點 {stops}｜Tab {forward}｜Shift+Tab {back}")
    # 切料時長按 Enter：自動重複不連切。
    kb.down("Enter")
    for _ in range(12):
        kb.down("Enter")
    kb.up("Enter")
    page.wait_for_timeout(80)               # 按鈕文字每幀才重畫一次
    s = run.st()
    run.row("切料長按 Enter 只切一刀", REAL, "1/3" in s["fire"], f"「{s['fire']}」")
    run.press("Space")
    run.page.wait_for_timeout(260)
    run.press("Space")
    run.wait_phase("heat")
    # 加熱時長按 Space：只切換一次。
    kb.down("Space")
    for _ in range(12):
        kb.down("Space")
    page.wait_for_timeout(250)
    held = run.st()
    kb.up("Space")
    page.wait_for_timeout(150)
    s = run.st()
    run.row("單按長按 Space 與自動重複只開一次火", REAL, held["pressed"] == "true" and s["pressed"] == "true" and run.phase(s) == "heat", f"按著 {held['pressed']}，放開後 {s['pressed']}，「{s['fire']}」")
    # 焦點離開火力鈕就關火。
    kb.press("Tab")
    s = run.st()
    run.row("焦點離開火力鈕就關火", REAL, s["pressed"] == "false" and s["focus"] != "fire", f"焦點 {s['focus']}｜aria-pressed={s['pressed']}")
    cold = s["meter"]
    page.wait_for_timeout(300)
    run.row("關火後指針下降", REAL, run.st()["meter"] < cold, f"{cold:.3f}→{run.st()['meter']:.3f}")
    kb.press("Shift+Tab")
    # 滑出取消（單按）。
    x, y = run.centre()
    page.mouse.move(x, y)
    page.mouse.down()
    on = run.st()["pressed"]
    page.mouse.move(x, y - 160, steps=4)
    page.mouse.up()
    page.wait_for_timeout(150)
    s = run.st()
    run.row("單按：按下後滑出再放開＝取消，火關著且沒起鍋", REAL, on == "true" and s["pressed"] == "false" and run.phase(s) == "heat", f"按下時 {on}，滑出放開後 {s['pressed']}，「{s['fire']}」")
    # 切到另一分頁（真的開一頁）、合成隱藏、合成失焦。每次先回到剛進加熱、火關著的狀態。
    def fresh():
        page.locator(LIFE + ' [data-job="back"]').click()
        run.said(run.T("已取消", "Cancelled"))
        run.cook("soup")
        run.chop("Space")
        run.press("Space")
        return run.st()["pressed"]

    for name, column in (("另開分頁再切回", REAL), ("document.hidden + visibilitychange", SIM), ("window blur", SIM)):
        lit, left = fresh(), True
        if column == SIM:
            page.evaluate(HIDE, True) if "hidden" in name else page.evaluate(BLUR)
            page.wait_for_timeout(400)
            mid = run.st()
            page.evaluate(HIDE, False) if "hidden" in name else page.evaluate("()=>window.dispatchEvent(new Event('focus'))")
        else:
            other = run.context.new_page()
            other.goto("about:blank")
            other.bring_to_front()
            page.wait_for_timeout(500)
            hidden = page.evaluate("()=>[document.hidden,document.hasFocus()]")
            mid = run.st()
            other.close()
            page.bring_to_front()
            left = hidden[0] or not hidden[1] or mid["pressed"] == "false"
            name += f"（離開時 hidden={hidden[0]}, hasFocus={hidden[1]}）"
        page.wait_for_timeout(400)
        s = run.st()
        quiet = s["pressed"] != "true" and run.phase(s) in ("heat", "serve") and not s["out"].startswith(run.T("做好了", "You made"))
        run.row("離開畫面就關火，回來不自動開火、不自動盛起：" + name, column,
                (lit == "true" and mid["pressed"] != "true" and quiet) if left else None,
                f"離開前 {lit}，離開中 {mid['pressed']}，回來 {s['pressed']}，「{s['fire']}」，焦點 {s['focus']}"
                + ("" if left else "｜這台無頭瀏覽器沒有把原分頁設成隱藏或失焦，這一列沒驗到"))
    # 切語言重繪。對話框是 modal，語言鈕點不到；真的去點一次，再用程式呼叫一次。
    fresh()
    box = page.locator("#lang").bounding_box()
    before = run.st()
    if box:
        page.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        page.wait_for_timeout(200)
    s = run.st()
    run.row("滑鼠點對話框外的語言鈕：被原生對話框擋住，語言沒變、焦點沒落在語言鈕", REAL, s["lang"] == before["lang"] and s["focus"] != "#lang",
            f"lang {before['lang']}→{s['lang']}｜焦點 {s['focus']}｜火 {s['pressed']}（點在視窗外，焦點離開火力鈕即關火）")
    fresh()
    lit = run.st()
    page.evaluate("()=>document.querySelector('#lang').click()")
    page.wait_for_timeout(250)
    s = run.st()
    other = "English" if run.lang == "zh" else "中文"
    run.row("程式切語言重繪：關火，文字換成另一語言", INJECT, lit["pressed"] == "true" and s["pressed"] == "false" and s["lang"] != lit["lang"]
            and s["fire"] != lit["fire"] and s["mode"] != lit["mode"] and s["out"] != lit["out"] and s["focus"] != "#lang",
            f"{lit['lang']}「{lit['fire']}」「{lit['mode']}」→{s['lang']}「{s['fire']}」「{s['mode']}」「{s['out']}」｜焦點 {s['focus']}")
    run.shot(f"edges-{run.lang}-other-language")
    page.evaluate("()=>document.querySelector('#lang').click()")
    page.wait_for_timeout(250)
    # 取消，食材不變。
    page.locator(LIFE + ' [data-job="back"]').click()
    run.said(run.T("已取消", "Cancelled"))
    s = run.st()
    run.row("取消：回到菜單，食材沒扣", REAL, run.bag() == start and s["focus"] == "cook:soup", f"「{s['out']}」｜焦點 {s['focus']}")
    # 跨階段長按：兩種模式都在翻到起鍋時關火，放手不盛起，之後獨立一下才起鍋。
    gains = {}
    for mode, by in (("hold", "mouse"), ("hold", "Space"), ("hold", "Enter"), ("tap", "mouse"), ("tap", "Space")):
        run.cook("soup")
        run.tap_mode(mode == "tap")
        got = across(run, by, tap=mode == "tap")
        gains[mode + "/" + by] = got["after_flip"]["doneness_gain"]
        ok = (not got["served_on_release"] and not got["failed_on_release"] and got["phase_after_release"] == "serve"
              and got["pressed_after_flip"] is None and got["after_flip"]["doneness_gain"] < .07)
        run.row(f"跨階段長按 {mode}/{by}：翻到起鍋即關火，放手沒有盛起", REAL, ok, json.dumps(got, ensure_ascii=False))
        before = run.bag()
        run.press(by)
        run.served()
        after = run.bag()
        run.row(f"跨階段長按 {mode}/{by}：之後獨立一下才起鍋，扣料恰一次", REAL, (after["dawn"], after["soup"], after["rev"]) == (before["dawn"] - 1, before.get("soup", 0) + 1, before["rev"] + 1),
                f"朝霞桂 {before['dawn']}→{after['dawn']}，花羹 {before.get('soup', 0)}→{after['soup']}，rev {before['rev']}→{after['rev']}")
    # 一直開著火：燒焦失敗，不扣料；重試時火是關的、模式還在。
    before = run.bag()
    run.cook("soup")
    run.tap_mode(True)
    run.chop("mouse")
    run.press("mouse")
    began = time.time()
    run.said(run.T("火候過頭", "Overcooked"))
    s, after = run.st(), run.bag()
    run.row("單按一直開著火：燒焦失敗，沒做成也沒扣料", REAL, after == before and s["focus"] == "cook:soup", f"{time.time() - began:.1f} 秒後「{s['out']}」｜庫存不變 {after == before}｜焦點 {s['focus']}")
    run.cook("soup")
    s = run.st()
    run.row("失敗後重試：火是關的，模式仍是單按", REAL, s["modePressed"] == "true" and s["pressed"] is None and run.phase(s) == "chop", f"「{s['fire']}」｜模式「{s['mode']}」")
    # 開著火時請店家代煮：恰扣一次。
    run.chop("Space")
    run.press("Space")
    page.wait_for_timeout(300)
    page.locator(LIFE + ' [data-job="assist"]').click()
    run.said(run.T("店家代煮好了", "The cook made"))
    done = run.bag()
    run.row("開著火時改請店家代煮：恰扣一次", REAL, (done["dawn"], done["soup"], done["rev"]) == (after["dawn"] - 1, after["soup"] + 1, after["rev"] + 1),
            f"朝霞桂 {after['dawn']}→{done['dawn']}，花羹 {after['soup']}→{done['soup']}，rev {after['rev']}→{done['rev']}")
    # 重開三次：每次都是按住、火關著、沒有自己開火或盛起，庫存不動。
    seen = []
    for n in range(3):
        kb.press("Escape")
        page.wait_for_function("()=>!document.querySelector('dialog[open]') && document.activeElement.id==='world'")
        run.stall("inn")
        run.cook("soup", by="key")
        first = run.st()
        run.tap_mode(True, by="key")
        run.chop("Enter")
        run.press("Enter")
        page.wait_for_timeout(200)
        seen.append((first["modePressed"], first["pressed"], run.phase(first), run.st()["pressed"]))
    kb.press("Escape")
    page.wait_for_function("()=>!document.querySelector('dialog[open]') && document.activeElement.id==='world'")
    run.row("Esc 後重開三次：每次預設按住、不自動開火；開著火按 Esc 不扣料", REAL, seen == [("false", None, "chop", "true")] * 3 and run.bag() == done,
            f"{seen}｜庫存不變 {run.bag() == done}｜焦點 #world")
    if opt.out:
        (opt.out / f"edges-gains-{run.lang}.json").write_text(json.dumps(gains, ensure_ascii=False, indent=1), encoding="utf-8")
    run.clean()


def data(new, opt):
    run = new("data", init=[FAIL])
    run.open(run.query())
    run.stock(fish=True, catches=[("pearl", "normal"), ("star", "perfect")])
    run.row("備料", INJECT, True, "實走：買一尾鮮魚、採兩枝朝霞桂。注入：珠鱗鯽 · 普通 ×1、星斑鱒 · 極品 ×1（angling.js 的 issue／land）")
    PEARL, STAR = "054_fish_pearl", "054_fish_star@perfect"
    page = run.page
    run.stall("inn")
    start = run.bag()
    # 留魚：星斑鱒先留著，選單上不能再選。
    page.locator(LIFE + " select").select_option(STAR)
    page.wait_for_timeout(150)
    page.locator(LIFE + ' [data-job="hold"]').click()
    options = page.locator(LIFE + " select option").evaluate_all("o=>o.map(x=>x.value)")
    run.row("留魚：星斑鱒先留著後不在選料清單", REAL, STAR not in options and run.bag() == start, f"清單 {options}｜「{run.st()['out']}」｜庫存與寫入不變")
    # 選魚：珠鱗鯽。單按做完一鍋。
    page.locator(LIFE + " select").select_option(PEARL)
    page.wait_for_timeout(150)
    run.cook("stew")
    run.tap_mode(True)
    line = page.locator(LIFE + " .inn-pot").inner_text()
    run.chop("mouse")
    run.heat("mouse", tap=True)
    page.wait_for_timeout(400)
    run.press("mouse")
    run.served()
    one = run.bag()
    run.row("選魚：只扣選中的珠鱗鯽一尾，別的魚不動，寫入一次", REAL,
            (one.get(PEARL, 0), one["fish"], one[STAR], one["stew"], one["dawn"], one["rev"]) == (0, 1, 1, 1, start["dawn"], start["rev"] + 1),
            f"這一鍋「{line}」｜珠鱗鯽 1→{one.get(PEARL, 0)}，鮮魚 {one['fish']}，星斑鱒 {one[STAR]}，魚湯 {one['stew']}，rev {start['rev']}→{one['rev']}｜「{run.st()['out']}」")
    # 取消：開著火按取消。
    run.cook("stew")
    run.chop("mouse")
    run.press("mouse")
    page.wait_for_timeout(300)
    page.locator(LIFE + ' [data-job="back"]').click()
    run.said(run.T("已取消", "Cancelled"))
    run.row("取消：開著火取消，不扣、不寫", REAL, run.bag() == one, f"「{run.st()['out']}」｜庫存與 rev 不變 {run.bag() == one}")
    # 寫入拒絕後重試。
    run.cook("stew")
    run.chop("mouse")
    run.heat("mouse", tap=True)
    page.wait_for_timeout(400)
    page.evaluate("()=>{__creelFail=1}")
    run.press("mouse")
    run.said(run.T("無法存取花籃", "Basket unavailable"))
    refused = run.bag()
    failed = page.evaluate("()=>__creelFailed")
    run.row("寫入被拒：沒有出餐、沒有扣魚", SIM, refused == one and failed == 1, f"擋下 {failed} 次交易｜「{run.st()['out']}」｜庫存與 rev 不變 {refused == one}")
    run.shot(f"data-{run.lang}-write-refused")
    page.keyboard.press("Escape")
    page.wait_for_function("()=>!document.querySelector('dialog[open]')")
    run.stall("inn")
    run.cook("stew")
    s = run.st()
    run.tap_mode(True)
    run.chop("mouse")
    run.heat("mouse", tap=True)
    page.wait_for_timeout(400)
    run.press("mouse")
    run.served()
    two = run.bag()
    run.row("寫入被拒後重試：鮮魚恰扣一尾、魚湯恰多一碗", REAL, (two.get("fish", 0), two["stew"], two[STAR], two["rev"]) == (0, 2, 1, one["rev"] + 1) and s["modePressed"] == "false",
            f"鮮魚 1→{two.get('fish', 0)}，魚湯 1→{two['stew']}，星斑鱒 {two[STAR]}（上一輪先留著，離開後恢復可選但沒被拿去煮），rev {one['rev']}→{two['rev']}｜重進廚房模式 aria-pressed={s['modePressed']}")
    # 重讀。
    page.keyboard.press("Escape")
    page.wait_for_function("()=>!document.querySelector('dialog[open]')")
    run.load(page, run.query(), "d.frame>=4 && d.zone==='inn'")
    stored = json.dumps(run.snap(), ensure_ascii=False)
    run.stall("inn")
    run.cook("stew")
    s = run.st()
    run.row("重讀：庫存相同，模式回到按住，存檔沒有模式或旗標", REAL, run.bag() == two and s["modePressed"] == "false" and "onepress" not in stored,
            f"庫存相同 {run.bag() == two}｜模式鈕「{s['mode']}」｜儲存全文搜尋 onepress：無")
    page.keyboard.press("Escape")
    page.wait_for_function("()=>!document.querySelector('dialog[open]')")
    # 另一分頁先消耗同一尾。先補一尾珠鱗鯽，證明不會換別尾。
    page.evaluate(CATCH, [["pearl", "normal"]])
    a, b = page, run.tab(run.query(), "d.frame>=4 && d.zone==='inn'")
    for p in (a, b):
        with run.on(p):
            run.stall("inn")
            p.locator(LIFE + " select").select_option(STAR)
            p.wait_for_timeout(150)
    before = run.bag()
    with run.on(b):
        run.job("cook:stew")
        run.job("assist")
        run.said(run.T("店家代煮好了", "The cook made"))
        mid = run.bag()
    with run.on(a):
        run.cook("stew")
        run.tap_mode(True)
        run.chop("mouse")
        run.heat("mouse", tap=True)
        a.wait_for_timeout(400)
        run.press("mouse")
        run.said(run.T("已不在", "is gone"))
        s, after = run.st(), run.bag()
        run.shot(f"data-{run.lang}-other-tab-took-it")
    run.row("另一分頁先煮掉同一尾：這一鍋沒做、沒換別尾、沒重複出餐", REAL,
            (mid.get(STAR, 0), mid["stew"], mid["rev"]) == (0, before["stew"] + 1, before["rev"] + 1) and after == mid and after[PEARL] == 1 and s["focus"] == "select",
            f"乙：星斑鱒 1→{mid.get(STAR, 0)}，魚湯 {before['stew']}→{mid['stew']}，rev {before['rev']}→{mid['rev']}｜甲單按起鍋後「{s['out']}」，珠鱗鯽仍 {after[PEARL]}，魚湯仍 {after['stew']}，rev 仍 {after['rev']}｜焦點 {s['focus']}")
    run.clean()


def calm(new, opt):
    run = new("calm", size=(560, 720), reduced=True)
    run.open(run.query())
    if run.page.locator("#sound").is_visible():
        run.page.locator("#sound").click()
        run.wait("d.muted===true")
    muted = run.state()["muted"]
    run.stock()
    start = run.bag()
    run.stall("inn")
    run.cook("soup", by="key")
    run.tap_mode(True, by="key")
    run.shot(f"calm-{run.lang}-narrow-chop")
    run.chop("Space")
    got = run.heat("Space", tap=True)
    run.shot(f"calm-{run.lang}-narrow-serve")
    run.page.wait_for_timeout(400)
    run.press("Space")
    run.served()
    after, s = run.bag(), run.st()
    fits = run.page.evaluate("()=>[...document.querySelectorAll('#laurel-life .life-stove button')].every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&b.scrollWidth<=b.clientWidth+1})")
    reduced = run.page.evaluate("()=>matchMedia('(prefers-reduced-motion: reduce)').matches")
    run.row("減少動態＋靜音＋窄窗 560×720，鍵盤單按做完一鍋", REAL, muted and reduced and fits and (after["dawn"], after["soup"]) == (start["dawn"] - 1, 1),
            f"muted={muted} reduced={reduced}｜灶台按鈕都在視窗內且文字未截斷 {fits}｜{got}｜朝霞桂 {start['dawn']}→{after['dawn']}，花羹 {after['soup']}｜「{s['out']}」")
    run.clean()


def visual(new, opt):
    """同一路線、同一尺寸、同一階段的畫面。基準用 --docs 指到基準並加 --flag ''。"""
    for size in ((1280, 720), (560, 720)):
        run = new(f"visual{size[0]}", size=size, video=True)
        run.open(run.query())
        run.stock()
        tag = f"{opt.tag}-{run.lang}-{size[0]}"
        run.stall("inn")
        run.shot(f"{tag}-0-menu")
        run.cook("soup")
        run.shot(f"{tag}-1-chop")
        run.chop("mouse")
        run.shot(f"{tag}-2-heat-idle")
        has_mode = run.st()["mode"] is not None
        if has_mode:
            run.tap_mode(True)
            run.page.locator(FIRE).focus()
            run.shot(f"{tag}-2b-onepress-off")
            run.press("Space")
            run.meter("m>=.5")
            run.shot(f"{tag}-2c-onepress-on")
            run.press("Space")
        else:
            run.down("mouse")
            run.meter("m>=.5")
            run.shot(f"{tag}-2c-holding")
            run.up("mouse")
        run.wait_phase("serve")
        run.shot(f"{tag}-3-serve")
        run.press("mouse")
        run.served()
        run.shot(f"{tag}-4-served")
        s = run.st()
        run.row(f"畫面 {tag}", REAL, True, f"模式控制 {'有' if has_mode else '無'}｜「{s['out']}」")
        run.page.keyboard.press("Escape")
        run.clean()
        run.close()


ROUTES = {"flags": flags, "baseline": baseline, "pot": pot, "edges": edges, "data": data, "calm": calm, "visual": visual}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", nargs="+", choices=list(ROUTES))
    parser.add_argument("--lang", nargs="+", choices=["zh", "en"], default=["zh", "en"])
    parser.add_argument("--docs", type=Path, default=HERE.parents[2] / "docs")
    parser.add_argument("--out", type=Path)
    parser.add_argument("--flag", default="&onepress=1", help="query added to every page of pot, edges, data, calm and visual")
    parser.add_argument("--tag", default="candidate", help="prefix for the visual stills")
    parser.add_argument("--same-as", type=Path, help="folder holding an earlier baseline-<lang>.json to compare with")
    parser.add_argument("--gpu", action="store_true", help="Require hardware ANGLE D3D11, optionally matching FLOOR054_GPU")
    opt = parser.parse_args()
    if opt.gpu:
        sheet.GPU[:] = tx.D3D11
        STRICT[0] = True
    shots = video = None
    if opt.out:
        shots, video = opt.out / "shots", opt.out / "video"
        shots.mkdir(parents=True, exist_ok=True)
    failed, times = [], {}
    with sheet.Server(("127.0.0.1", 0), partial(sheet.Quiet, directory=str(opt.docs.resolve()))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        origin = f"http://127.0.0.1:{server.server_port}"
        print("serving", opt.docs.resolve(), "| launch args", " ".join(sheet.GPU), "| flag", repr(opt.flag), flush=True)
        try:
            for name in opt.only or ROUTES:
                for lang in opt.lang:
                    runs, began = [], time.time()

                    def new(label, **more):
                        if more.pop("video", False) and video:
                            more["video"] = video / f"{label}-{lang}"
                        runs.append(Kitchen(pw, origin, label, shots, lang, opt.flag, **more))
                        return runs[-1]
                    try:
                        ROUTES[name](new, opt)
                        print("DONE", name, lang, flush=True)
                    except Exception as error:
                        failed.append(f"{name}/{lang}")
                        FAILED.append(f"{name}/{lang}: 中斷 {type(error).__name__} {str(error)[:300]}")
                        run = runs[-1] if runs else None
                        print("ABORT", name, lang, type(error).__name__, str(error)[:1500], flush=True)
                        if run and run.page and not run.page.is_closed():
                            print(json.dumps(run.page.evaluate(STOVE), ensure_ascii=False), run.page.locator("#world").get_attribute("data-metrics"), run.problems, flush=True)
                            if shots:
                                run.page.screenshot(path=shots / f"ABORT-{name}-{lang}.png")
                    finally:
                        for run in runs:
                            run.close()
                        times[f"{name}/{lang}"] = round(time.time() - began)
        finally:
            server.shutdown()
    if opt.out:
        (opt.out / "rows.json").write_text(json.dumps(ROWS, ensure_ascii=False, indent=1), encoding="utf-8")
    print("\n耗時（秒）", json.dumps(times, ensure_ascii=False))
    print(f"{sum(r['ok'] is True for r in ROWS)} / {len(ROWS)} 列通過，{sum(r['ok'] is None for r in ROWS)} 列未驗證")
    for line in FAILED:
        print("   ✕", line)
    sys.exit(1 if FAILED else 0)


if __name__ == "__main__":
    main()
