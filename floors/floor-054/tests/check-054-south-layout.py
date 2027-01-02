# MIT · ai_assisted: true · human_reviewed: true
"""054 南窗回聲。兩種語言各走一個新檔，逐拍檢查戶外字幕和交談鍵。

python -B floors/floor-054/tests/check-054-south-layout.py --gpu --out ../south
可用 --docs ../previous/docs 比對舊版。預設模擬觸控，--desktop 改用滑鼠。
--junction 從石階路口交還，額外驗證方向提示仍可見。
Playwright 時鐘只在字幕出現後分格推進，避免截圖速度決定能否測到第二拍。
不改遊戲、存檔、座標或介面。需要 Playwright Chromium 和 check-sheet-route.py。
"""
import argparse
import importlib.util
import json
from datetime import datetime, timezone
from functools import partial
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve()
spec = importlib.util.spec_from_file_location("sheet", HERE.with_name("check-sheet-route.py"))
sheet = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sheet)

SIZES = [(360, 640), (375, 667), (390, 844), (480, 800), (320, 568), (360, 540),
         (568, 320), (610, 320), (667, 375), (720, 360), (1280, 720)]
CAPTIONS = {
    "zh": ["禾沫仰頭喊「娘，收工了！」", "叩。碗沿輕輕響了一聲。", "叩、叩。這是娘的回答。"],
    "en": ["Hemo calls up, “Mother, I’m off work!”", "Tap. A spoon touches the rim.", "Tap, tap. Mother’s answer."],
}
RENDERER = """()=>{const gl=document.querySelector('#world').getContext('webgl2');
    const ext=gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown'}"""

MEASURE = """()=>{
    const use=document.querySelector('#use'), sub=document.querySelector('#hud #south-reply');
    const a=use.getBoundingClientRect(), b=sub?.getBoundingClientRect();
    function visible(el,r){
      return !!r && r.width>0 && r.height>0 && r.top>=0 && r.bottom<=innerHeight &&
        r.left>=0 && r.right<=innerWidth && el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) &&
        el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1;
    }
    // The potion counter protrudes above its button. Its box must be tested separately.
    const conflicts=[], hud={};
    const others='#toast,#hint,#quest,#actions button,#potions,#recenter,#stick,#place,.tag.beacon,.tag.beacon span';
    const guide=document.querySelector('#hint.lake-turn:not([hidden])')?.getBoundingClientRect();
    for(const el of document.querySelectorAll(others)){
      const r=el.getBoundingClientRect();
      if(!r.width || !r.height || !el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))continue;
      const name=el.id||el.dataset.act||('beacon-'+el.tagName);
      hud[name]=r.toJSON();
      for(const [which,target] of [['use',a],['subtitle',b],['hint',guide]]){
        if(!target || which===name)continue;
        const dx=Math.min(r.right,target.right)-Math.max(r.left,target.left);
        const dy=Math.min(r.bottom,target.bottom)-Math.max(r.top,target.top);
        if(dx>0 && dy>0)conflicts.push({which,name,dx,dy});
      }
    }
    return {w:innerWidth,h:innerHeight,coarse:matchMedia('(pointer:coarse)').matches,conflicts,hud,
        guideVisible:!guide||visible(document.querySelector('#hint'),guide),
        centered:[a,b].every(r=>!!r && Math.abs((r.right+r.left-innerWidth)/2)<=1),
        beat:sub?.dataset.beat,caption:sub?.innerText.trim(),prompt:use.querySelector('span').innerText,
        reward:hud.toast?document.querySelector('#toast').innerText:null,
        use:a.toJSON(),subtitle:b?.toJSON(),visible:visible(use,a)&&visible(sub,b),
        clickable:!use.disabled && use.contains(document.elementFromPoint(a.x+a.width/2,a.y+a.height/2)),
        dx:b?Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left)):0,
        dy:b?Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)):0};
}"""


class Street(sheet.Run):
    def start(self, args, lang):
        if args.gpu:
            self.gpu = ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"]
        self.context = self.pw.chromium.launch_persistent_context(
            self.profile, args=self.gpu, viewport={"width": 1200, "height": 675},
            is_mobile=not args.desktop, has_touch=not args.desktop, device_scale_factor=1)
        page = self.page = self.context.pages[0]
        page.clock.install()
        page.add_init_script(sheet.WATCH)
        page.on("pageerror", lambda e: self.problems.append(str(e)))
        page.on("response", lambda r: self.problems.append(r.url) if r.status >= 400 else None)
        page.goto(self.origin + "/demos/floor-054/?diagnostics=1&quality=low&lang=" + lang)
        self.wait("d.frame>=4")
        renderer = page.evaluate(RENDERER)
        print(lang, renderer, flush=True)
        if args.gpu and ("D3D11" not in renderer or any(x in renderer.lower() for x in
                           ("swiftshader", "llvmpipe", "basic render", "warp"))):
            raise AssertionError("Expected hardware D3D11: " + renderer)
        return renderer

    def deliver(self, lang, junction):
        en = lang == "en"
        d = self.note("start")
        assert not d["practice"] and d["col"] == 0 and not d["save"].get("laundry")
        sheet.to_bench(self)
        self.use("linen")
        self.choose("Round red clip" if en else "紅木圓頭")
        self.wait("d.save.laundry===true")
        sheet.to_town(self)
        self.go(z=sheet.SILL[1])
        self.go(x=sheet.SILL[0])
        self.use("window")
        self.choose("Pad only the rattling frame" if en else "只墊會響的木框")
        self.page.locator("#toast").filter(has_text="Take the latch" if en else "木栓交給禾沫").wait_for()
        self.go(x=1.1 if junction else 0)
        self.go(z=-6.2 if junction else -4.3)
        self.use("hemo")
        assert ("palm wide" if en else "留一掌寬") in self.say()
        self.page.set_viewport_size({"width": 360, "height": 640})
        self.note("before")
        self.choose("Wait until dusk" if en else "等到傍晚，交還木栓")
        self.wait("d.col===160 && d.action==='hemo'")

    def measure(self, lang, args, result):
        page = self.page
        # Waiting for individual selectors in real time can miss much of the 730 ms
        # between taps. Stop once and advance the game's rAF in bounded increments.
        page.locator('#hud #south-reply[data-beat="0"]').wait_for(timeout=9000)
        when = datetime.fromtimestamp((page.evaluate("Date.now()") + 100) / 1000, timezone.utc)
        page.clock.pause_at(when)
        for beat, caption in enumerate(CAPTIONS[lang]):
            for _ in range(30):
                if page.evaluate("()=>document.querySelector('#south-reply')?.dataset.beat") == str(beat):
                    break
                page.clock.run_for(64)
            else:
                raise AssertionError(f"missing caption beat {beat}")
            for w, h in SIZES:
                page.set_viewport_size({"width": w, "height": h})
                # The browser delivers resize on its own clock. Wait for the
                # low-quality WebGL buffer before ticking virtual game frames,
                # or a late resize clears the canvas just before the screenshot.
                page.wait_for_function("""()=>{
                    const c=document.querySelector('#world');
                    return c.width===Math.floor(innerWidth*.72) &&
                           c.height===Math.floor(innerHeight*.72);
                }""", polling=16, timeout=3000)
                page.clock.run_for(48)
                row = page.evaluate(MEASURE)
                name = f"{lang}-{beat}-{w}x{h}"
                row["name"] = name
                result["rows"].append(row)
                checks = {
                    "viewport": (row["w"], row["h"]) == (w, h) and row["coarse"] != args.desktop,
                    "caption": row.get("beat") == str(beat) and row.get("caption") == caption,
                    "interaction": row["prompt"] == ("Speak with Hemo" if lang == "en" else "與禾沫交談"),
                    "visible": row["visible"], "clickable": row["clickable"],
                    "reward": beat != 0 or row["reward"] == "+160 Col",
                    "centered": row["centered"], "other HUD": not row["conflicts"],
                    "junction": ("hint" in row["hud"]) == args.junction and row["guideVisible"],
                    "separate": row["dx"] == 0 or row["dy"] == 0,
                }
                failed = [k for k, ok in checks.items() if not ok]
                if failed:
                    result["errors"].append([name, failed])
                if args.out:
                    page.screenshot(path=args.out / f"{name}.png")
            page.set_viewport_size({"width": 360, "height": 640})
        page.clock.resume()
        page.locator("#south-reply").wait_for(state="detached", timeout=10000)
        assert self.beats() == list(enumerate(CAPTIONS[lang]))
        assert self.note("after")["col"] == 160
        button = page.locator("#use")
        if args.desktop:
            button.click()
        else:
            button.tap()
        assert ("cloud" if lang == "en" else "一朵雲") in self.say()
        self.wait("!d.action")
        assert not button.is_visible() and not page.locator("#toast").is_visible()
        assert self.note("reopened")["col"] == 160


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--docs", type=Path, default=HERE.parents[3] / "docs")
    parser.add_argument("--out", type=Path)
    parser.add_argument("--gpu", action="store_true")
    parser.add_argument("--desktop", action="store_true")
    parser.add_argument("--junction", action="store_true")
    args = parser.parse_args()
    if args.out:
        args.out.mkdir(parents=True, exist_ok=True)
    results = {}
    handler = partial(sheet.Quiet, directory=str(args.docs.resolve()))
    with sheet.Server(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        origin = f"http://127.0.0.1:{server.server_port}"
        for lang in CAPTIONS:
            run = Street(pw, origin, lang, args.out, False)
            result = results[lang] = dict(rows=[], steps=run.log, errors=[])
            try:
                result["renderer"] = run.start(args, lang)
                run.deliver(lang, args.junction)
                run.measure(lang, args, result)
            except Exception as exc:
                result["errors"].append(["route", repr(exc)])
                if args.out and run.page and not run.page.is_closed():
                    run.page.screenshot(path=args.out / f"{lang}-failed.png")
            finally:
                run.close()
                if args.out:
                    (args.out / "measurements.json").write_text(
                        json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
            print(lang, len(result["rows"]), result["errors"], flush=True)
        server.shutdown()
    if any(r["errors"] or len(r["rows"]) != 3 * len(SIZES) for r in results.values()):
        raise SystemExit("FAIL south layout")
    print("PASS south layout", sum(len(r["rows"]) for r in results.values()))


if __name__ == "__main__":
    main()
