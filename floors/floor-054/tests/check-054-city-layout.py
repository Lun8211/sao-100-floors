# MIT · ai_assisted: true · human_reviewed: true
"""054 城內左上玩家資訊與右上工具列。量實際矩形，不看 CSS 數字。

python -B floors/floor-054/tests/check-054-city-layout.py --gpu --out ../city
--docs ../base/docs 改量舊版。預設模擬觸控，--desktop 改用滑鼠。
--compare 舊版的 measurements.json，逐格確認工具鈕沒有比舊版小。
--routes 可選 peg（待機、轉向、實際開關、可交談、一般交木栓）、steps（石階路口）、
raid（王房，花朵與合照鈕隱藏）、clip（320×568 開關短片，另存 webm）。

每個路線是一個全新的瀏覽器資料夾，走法沿用 check-054-south-layout.py，王房沿用
check-054-bosscue.py 的本機存檔樣本。中途不重新載入。不改遊戲、存檔或座標。
這是版面與操作檢查，不是實體手機、真人試玩或效能量測。
"""
import argparse
import importlib.util
import json
import runpy
from datetime import datetime, timezone
from functools import partial
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve()
spec = importlib.util.spec_from_file_location("south", HERE.with_name("check-054-south-layout.py"))
south = importlib.util.module_from_spec(spec)
spec.loader.exec_module(south)
sheet = south.sheet
RAID = runpy.run_path(str(HERE.with_name("check-054-bosscue.py")))

SIZES = [(320, 568), (360, 640), (375, 667), (390, 844), (480, 800), (568, 320),
         (610, 320), (611, 375), (667, 375), (720, 360), (1280, 720)]
KEEP = {(320, 568), (568, 320), (610, 320), (1280, 720)}     # 沒出錯也留圖的視窗
CITY = ["#pastime", "#portrait", "#sound", "#lang", "#menu"]
ROOM = ["#sound", "#lang", "#menu"]
ROWS = {"peg": 3 * len(SIZES) + 3, "steps": 2 * len(SIZES), "raid": len(SIZES), "clip": 1}
DUSK = ("Wait until dusk", "等到傍晚，交還木栓")
QUIET = "()=>!document.querySelector('dialog[open]') && document.activeElement?.id==='world'"

# 文字量字本身（Range），計量條量元素。#plaque 是半透明底板，另列在 container。
MEASURE = """()=>{
  const see=e=>!!e&&e.checkVisibility({checkOpacity:true,checkVisibilityCSS:true});
  const box=r=>[r.left,r.top,r.right,r.bottom].map(v=>Math.round(v*100)/100);
  const ink=e=>{const g=document.createRange();g.selectNodeContents(e);return g.getBoundingClientRect()};
  const cut=(a,b)=>{const dx=Math.min(a[2],b[2])-Math.max(a[0],b[0]),dy=Math.min(a[3],b[3])-Math.max(a[1],b[1]);
    return dx>.01&&dy>.01?[Math.round(dx*100)/100,Math.round(dy*100)/100]:null};
  const buttons={},parts={},others={},issues=[];
  const modal=!!document.querySelector('dialog[open]');
  for(const b of document.querySelectorAll('#hud nav button')){
    if(!see(b))continue;
    const r=b.getBoundingClientRect(),name='#'+b.id;
    buttons[name]=box(r);
    if(r.width<=0||r.height<=0||r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight)issues.push(['outside',name]);
    const hit=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);
    if(!modal&&!b.contains(hit))issues.push(['covered',name,hit?(hit.id||hit.tagName):null]);
  }
  for(const s of ['.bar.hp','.bar.sp','#vitals','#handle','#level','#crest']){
    const e=document.querySelector('#player '+s),text=s[0]==='#'&&s!=='#crest';
    if(!see(e)){issues.push(['missing',s]);continue}
    if(text&&!e.textContent.trim())issues.push(['empty',s]);
    parts[s]=box(text?ink(e):e.getBoundingClientRect());
    if(text&&e.scrollWidth>e.clientWidth+1)issues.push(['clipped',s,e.scrollWidth,e.clientWidth]);
  }
  // 圓徽蓋在底板上面。數字退到圓徽底下就等於被裁掉。
  for(const s of ['#vitals','#handle','#level']){
    const d=parts[s]&&parts['#crest']&&cut(parts[s],parts['#crest']);
    if(d)issues.push(['clipped',s,'#crest',...d]);
  }
  for(const s of ['#quest','#place','#toast','#use','#hint','#south-reply','#boss','#formation','#recenter']){
    const e=document.querySelector('#hud '+s);
    if(see(e)&&e.getBoundingClientRect().width>0)others[s]=box(e.getBoundingClientRect());
  }
  const names=Object.keys(buttons);
  for(const [i,a] of names.entries()){
    for(const b of names.slice(i+1)){const d=cut(buttons[a],buttons[b]);if(d)issues.push(['buttons',a,b,...d])}
    for(const p in parts){const d=cut(parts[p],buttons[a]);if(d)issues.push(['overlap',p,a,...d])}
    for(const o in others){const d=cut(others[o],buttons[a]);if(d)issues.push(['hud',o,a,...d])}
  }
  for(const p in parts)for(const o in others){const d=cut(parts[p],others[o]);if(d)issues.push(['hud',p,o,...d])}
  for(const [a,b] of [['#quest','#south-reply'],['#quest','#recenter']]){
    const d=others[a]&&others[b]&&cut(others[a],others[b]);
    if(d)issues.push(['hud',a,b,...d]);
  }
  const plaque=document.querySelector('#plaque'),container=see(plaque)?box(plaque.getBoundingClientRect()):null;
  if(container)for(const a of names){const d=cut(container,buttons[a]);if(d)issues.push(['container','#plaque',a,...d])}
  const player=getComputedStyle(document.querySelector('#player')),nav=getComputedStyle(document.querySelector('#hud nav'));
  const d=JSON.parse(document.querySelector('#world').dataset.metrics||'{}');
  return {w:innerWidth,h:innerHeight,coarse:matchMedia('(pointer:coarse)').matches,lang:document.documentElement.lang,
    zone:d.zone,action:d.action??null,dialog:modal,buttons,parts,container,others,issues,
    style:{playerWidth:player.width,playerTransform:player.transform,navGap:nav.gap,navRight:nav.right,
           edge:getComputedStyle(document.documentElement).getPropertyValue('--edge')}};
}"""


class City(south.Street):
    def start(self, args, lang, seed=None, size=(1200, 675), video=None):
        """Street.start 加上王房存檔樣本與錄影。其餘啟動條件相同。"""
        self.args, self.lang, self.result = args, lang, dict(rows=[], steps=self.log, errors=[])
        if args.gpu:
            self.gpu = RAID["HARD"]
        extra = dict(record_video_dir=str(video), record_video_size=dict(width=size[0], height=size[1])) if video else {}
        self.context = self.pw.chromium.launch_persistent_context(
            self.profile, args=self.gpu, viewport=dict(width=size[0], height=size[1]),
            is_mobile=not args.desktop, has_touch=not args.desktop, device_scale_factor=1, **extra)
        page = self.page = self.context.pages[0]
        page.clock.install()
        page.add_init_script(sheet.WATCH)
        page.on("pageerror", lambda e: self.problems.append(str(e)))
        page.on("response", lambda r: self.problems.append(r.url) if r.status >= 400 else None)
        if seed:
            page.goto(self.origin + RAID["FLOOR"] + "style.css")
            assert page.evaluate(RAID["SEED"], seed), "Cannot create isolated raid save"
        page.goto(self.origin + RAID["FLOOR"] + "?diagnostics=1&quality=low&lang=" + lang)
        self.wait("d.zone==='boss' && d.frame>=20 && d.boss" if seed else "d.frame>=4", 75000)
        renderer = self.result["renderer"] = page.evaluate(south.RENDERER)
        print(self.name, renderer, flush=True)
        if args.gpu and ("RTX 5080" not in renderer or "D3D11" not in renderer or any(
                x in renderer.lower() for x in ("swiftshader", "llvmpipe", "software", "basic render", "warp"))):
            raise AssertionError("Expected RTX 5080 D3D11: " + renderer)
        page.evaluate("window.__stay=1")     # 重新載入就會消失

    # --- 量測 --------------------------------------------------------------
    def view(self, w, h, paused=False):
        page = self.page
        page.set_viewport_size(dict(width=w, height=h))
        page.wait_for_function("""()=>{const c=document.querySelector('#world');
            return c.width===Math.floor(innerWidth*.72) && c.height===Math.floor(innerHeight*.72)}""",
                               polling=16, timeout=5000)
        if paused:
            page.clock.run_for(48)
        else:
            page.evaluate("()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))")

    def record(self, state, size, expect=CITY, shot=False):
        w, h = size
        row = self.page.evaluate(MEASURE)
        row["name"] = name = f"{self.name}-{state}-{w}x{h}"
        issues = row["issues"]
        if (row["w"], row["h"]) != size or row["coarse"] == self.args.desktop or not row["lang"].startswith(self.lang):
            issues.append(["setup", row["w"], row["h"], row["coarse"], row["lang"]])
        if sorted(row["buttons"]) != sorted(expect):
            issues.append(["tools", sorted(row["buttons"])])
        if row["dialog"] or self.page.evaluate("window.__stay") != 1:
            issues.append(["scene", "dialog" if row["dialog"] else "reloaded"])
        old = self.args.old.get(name)
        for b, (l, t, r, bottom) in row["buttons"].items():
            if old and b in old["buttons"]:
                ol, ot, o_r, ob = old["buttons"][b]
                if r - l < o_r - ol - .01 or bottom - t < ob - ot - .01:
                    issues.append(["smaller", b, round(r - l, 2), round(bottom - t, 2), round(o_r - ol, 2), round(ob - ot, 2)])
        if self.args.old and not old:
            issues.append(["no baseline row"])
        self.result["rows"].append(row)
        if issues:
            print("FAIL", name, json.dumps(issues, ensure_ascii=False), flush=True)
        if issues or shot or size in KEEP:
            self.page.screenshot(path=self.args.out / (name + ".png"))
        return row

    def sweep(self, state, expect=CITY, paused=False):
        for size in SIZES:
            self.view(*size, paused)
            self.record(state, size, expect)
        if not paused:
            self.view(1200, 675)

    def rotate(self):
        """直 → 橫 → 直，不重新載入。回到直式要與第一次逐格相同。"""
        seen = []
        for i, size in enumerate([(320, 568), (568, 320), (320, 568)]):
            self.view(*size)
            row = self.record(f"turn{i}", size, shot=True)
            seen.append((row["buttons"], row["parts"], row["container"]))
        if seen[0] != seen[2]:
            self.result["errors"].append(["turn", "portrait layout differs after turning back"])

    # --- 實際操作 ------------------------------------------------------------
    def step(self, name, action):
        try:
            action()
        except Exception as exc:
            self.result["errors"].append([name, repr(exc)[:400]])
            self.page.screenshot(path=self.args.out / f"{self.name}-failed-{name.replace(' ', '-')}.png")
            self.page.keyboard.press("Escape")
            self.page.wait_for_timeout(400)

    def controls(self, size):
        """每個工具鈕真的按一次，按完回到原狀、焦點回畫布、人物能走。"""
        page, tag = self.page, f"{size[0]}x{size[1]}"
        self.view(*size)
        press = (lambda s: page.locator(s).click()) if self.args.desktop else (lambda s: page.locator(s).tap())
        slow = 900 if self.name.endswith("clip") else 0      # 短片要讓人看得到開與關，不影響判定

        def shot(n):
            page.screenshot(path=self.args.out / f"{self.name}-{tag}-{n}.png")
            page.wait_for_timeout(slow)
        layout = lambda: {k: v for k, v in page.evaluate(MEASURE).items() if k in ("buttons", "parts", "container")}
        before, seen = layout(), self.result.setdefault("opened", {})

        def window(name, open_it, selector):
            def run():
                open_it()
                page.wait_for_selector(selector, timeout=8000)
                seen[f"{tag} {name}"] = page.evaluate(
                    "()=>[...document.querySelectorAll('dialog[open]')].map(d=>(d.id||d.className)+'｜'+(d.querySelector('h1,h2')?.textContent||''))")
                shot(name)
                page.keyboard.press("Escape")
                page.wait_for_function(QUIET, timeout=8000)
                page.wait_for_timeout(slow)
                self.free()
            self.step(f"{tag} {name}", run)

        def toggle(name, selector, read):
            def run():
                first = page.evaluate(read)
                press(selector)
                page.wait_for_function(f"v=>({read})()!==v", arg=first, timeout=5000)
                shot(name)
                press(selector)
                page.wait_for_function(f"v=>({read})()===v", arg=first, timeout=5000)
                page.wait_for_function(QUIET, timeout=5000)
                page.wait_for_timeout(slow)
            self.step(f"{tag} {name}", run)

        window("flower", lambda: press("#pastime"), "dialog[open]")
        window("key-b", lambda: page.keyboard.press("b"), "dialog[open]")
        window("photo", lambda: press("#portrait"), "dialog.portrait54[open]")
        toggle("sound", "#sound", "()=>document.querySelector('#sound').getAttribute('aria-label')")
        toggle("lang", "#lang", "()=>document.documentElement.lang")

        def menu():
            press("#menu")
            page.wait_for_selector("#dialog[open]", timeout=8000)
            self.quiet_b("menu")
            shot("menu")
            page.keyboard.press("Escape")
            page.wait_for_function(QUIET, timeout=8000)
            self.free()
        self.step(f"{tag} menu", menu)
        if layout() != before:
            self.result["errors"].append([f"{tag} restore", "layout changed after the controls"])
        shot("after")
        self.go(x=0, slack=.15)     # free() 每次往外側走一步，回到街心再上路

    def quiet_b(self, where):
        """對話開著時按 B，不能再開生活視窗，也不能換掉內容。"""
        page = self.page
        read = "()=>[...document.querySelectorAll('dialog[open]')].map(d=>d.id+'｜'+d.innerText).join('¶')"
        first = page.evaluate(read)
        page.keyboard.press("b")
        page.wait_for_timeout(400)
        if page.evaluate(read) != first or "｜" not in first:
            self.result["errors"].append([f"b during {where}", page.evaluate(read)[:200]])

    # --- 路線上的停點 ----------------------------------------------------------
    def use(self, target):
        if target == "hemo":
            self.wait("d.action==='hemo'", 15000)
            self.sweep("talk")
        super().use(target)

    def choose(self, label):
        if label in DUSK:
            self.quiet_b("hemo")
        super().choose(label)

    def route(self, kind, args, lang, video):
        if kind == "raid":
            self.start(args, lang, seed=6)
            self.sweep("raid", ROOM)
            return
        if kind == "clip":
            self.start(args, lang, size=(320, 568), video=video)
            self.record("clip", (320, 568), shot=True)
            self.controls((320, 568))
            return
        self.start(args, lang)
        d = self.note("start")
        assert not d["practice"] and d["col"] == 0 and not d["save"].get("laundry")
        if kind == "peg":
            self.sweep("idle")
            self.view(341, 568)
            # A saved name can force the level onto two lines just beyond
            # the small-plaque breakpoint. Restore the live label afterwards.
            assert self.page.evaluate("""()=>{
              const name=document.querySelector('#handle'),level=document.querySelector('#level');
              const original=name.textContent, test=()=>level.getBoundingClientRect().height;
              try{
                name.textContent='Rin';
                const one=test();
                name.textContent='PLAYER';
                return one>0&&test()<=one+.01&&level.scrollWidth<=level.clientWidth+1;
              }finally{name.textContent=original}
            }"""), 'saved name wrapped the level'
            self.rotate()
            self.controls((320, 568))
            self.controls((1280, 720) if args.desktop else (568, 320))
            self.view(1200, 675)
        self.deliver(lang, kind == "steps")
        page = self.page
        page.locator('#hud #south-reply[data-beat="0"]').wait_for(timeout=9000)
        page.clock.pause_at(datetime.fromtimestamp((page.evaluate("Date.now()") + 100) / 1000, timezone.utc))
        self.sweep(kind, paused=True)
        for size in [(611, 320), (620, 320), (640, 320), (740, 320)]:
            self.view(*size, paused=True)
            probe = page.evaluate(south.MEASURE)
            assert probe['beat'] == '0' and probe['visible'] and probe['clickable'] and not probe['conflicts'], (size, probe['conflicts'])
            self.result.setdefault("landscape", []).append(probe)
            if size == (620, 320):
                page.screenshot(path=args.out / f"{self.name}-reply-620x320.png")
        page.clock.resume()


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--docs", type=Path, default=HERE.parents[3] / "docs")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--gpu", action="store_true")
    parser.add_argument("--desktop", action="store_true")
    parser.add_argument("--compare", type=Path)
    parser.add_argument("--lang", choices=["zh", "en", "both"], default="both")
    parser.add_argument("--routes", nargs="+", choices=list(ROWS), default=["peg", "steps", "raid"])
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    args.old = {}
    if args.compare:
        for run in json.loads(args.compare.read_text(encoding="utf-8")).values():
            args.old.update({row["name"]: row for row in run["rows"]})
    results, failed = {}, 0
    handler = partial(sheet.Quiet, directory=str(args.docs.resolve()))
    with sheet.Server(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        origin = f"http://127.0.0.1:{server.server_port}"
        for lang in (["zh", "en"] if args.lang == "both" else [args.lang]):
            for kind in args.routes:
                name = f"{lang}-{kind}"
                run = City(pw, origin, name, None, False)
                run.result = dict(rows=[], steps=run.log, errors=[])
                try:
                    run.route(kind, args, lang, args.out)
                except Exception as exc:
                    run.result["errors"].append(["route", repr(exc)[:600]])
                    if run.page and not run.page.is_closed():
                        run.page.screenshot(path=args.out / f"{name}-failed.png")
                finally:
                    # 常駐設定檔的錄影在關閉瀏覽器時才寫完，之後只能改檔名。
                    film = run.page.video.path() if run.page and run.page.video and kind == "clip" else None
                    run.close()
                    if film:
                        Path(film).replace(args.out / f"{name}.webm")
                    result = results[name] = run.result
                    (args.out / "measurements.json").write_text(
                        json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
                bad = [r for r in result["rows"] if r["issues"]]
                short = len(result["rows"]) != ROWS[kind]
                failed += len(bad) + len(result["errors"]) + short
                print(name, len(result["rows"]), "rows,", len(bad), "failed,", "errors:", result["errors"],
                      "ROW COUNT" if short else "", flush=True)
        server.shutdown()
    rows = sum(len(r["rows"]) for r in results.values())
    kinds = {}
    for r in results.values():
        for row in r["rows"]:
            for issue in row["issues"]:
                kinds[issue[0]] = kinds.get(issue[0], 0) + 1
    print("issues by kind", json.dumps(kinds, ensure_ascii=False))
    if failed:
        raise SystemExit(f"FAIL city layout, {failed} of {rows} rows or steps")
    print("PASS city layout", rows)


if __name__ == "__main__":
    main()
