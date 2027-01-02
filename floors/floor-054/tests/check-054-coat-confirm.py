# MIT · ai_assisted: true · human_reviewed: true
"""第 054 層十七號衣票。實走領票、兩次試衣、店內外確認及重讀。

只讀 DOM、diagnostics 與隔離瀏覽器的 IndexedDB，不傳送、不設旗標。
觸控是 Playwright 模擬觸控螢幕。用共用 GPU 鎖排隊執行，輸出目錄必須是新目錄。
  python -B check-054-coat-confirm.py --gpu --shots ../new-dir [--docs ../baseline/docs]
  加 --lang zh --size 1280x720 --where outside --choice shared --input mouse 可單跑一格。
"""
import argparse
import hashlib
import importlib.util
import itertools
import json
import traceback
from functools import partial
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("transactions", HERE / "check-054-transactions.py")
tx = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tx)
L = {
    "zh": dict(fit="替兩班試衣", long="放下兩摺", pack="摺好收衣", short="向外反摺兩道", back="放進花冠鋪回籃",
               talk="看看委託", desk="交班桌", shared="輪穿 · 守燈小徑", split="剪兩領 · 旅店折價",
               once="只能選一次", yes="確定交票", no="擱下剪刀"),
    "en": dict(fit="Fit the coat", long="Let out both folds", pack="Pack the coat",
               short="Fold outward twice", back="Return the coat", talk="Ask about errands",
               desk="The evening handover", shared="Share · Shortcut", split="Split · Cheaper inn",
               once="A permanent decision", yes="Confirm", no="Put down the shears"),
}
DOM = """()=>{const d=document.querySelector('#dialog'),a=document.activeElement;
  return {open:d.open,kicker:d.querySelector('#eyebrow').textContent,focus:a.id||a.textContent,
    inside:d.contains(a),buttons:[...d.querySelectorAll('#answers button')].map(b=>{
      const {left,top,right,bottom}=b.getBoundingClientRect(),x=(left+right)/2,y=(top+bottom)/2;
      return {text:b.textContent,left,top,right,bottom,center:[x,y],
        visible:left>=0&&right<=innerWidth&&top>=0&&bottom<=innerHeight&&b.contains(document.elementFromPoint(x,y))};
    })}}"""


class Run(tx.Run):
    def launch(self):
        self.context = self.pw.chromium.launch_persistent_context(
            self.profile, args=tx.D3D11, viewport={"width": self.size[0], "height": self.size[1]},
            has_touch=self.touch)
        self.page = self.watch(self.context.pages[0])

    def settle(self, frames=5):
        self.wait(f"d.frame>={self.state()['frame'] + frames} && !d.saving", 10000)

    def snapshot(self, step):
        self.settle()
        raw = self.snap()["save"]
        d = self.state()
        row = dict(step=step, col=d["col"], coat=d["coat"], dom=self.page.evaluate(DOM),
                   sha256=hashlib.sha256(raw.encode()).hexdigest(), rev=json.loads(raw)["save_meta"]["rev"],
                   flags=tx.fields(raw)["flags"])
        self.log.append(row)
        return raw, row["dom"]

    def shot(self, step):
        self.page.screenshot(path=self.shots / f"{self.name}-{step}.png")

    def start(self, lang, where):
        self.l = L[lang]
        self.open("&lang=" + lang)
        renderer = self.page.evaluate(tx.RENDERER)
        print(self.name, renderer, flush=True)
        self.log.append(dict(renderer=renderer))
        software = ("swiftshader", "llvmpipe", "software", "basic render", "warp", "unknown")
        if "D3D11" not in renderer or any(s in renderer.lower() for s in software):
            raise SystemExit("STOP: expected hardware Direct3D11")
        self.go(z=6.35)
        self.use("shuo")
        self.choose(self.l["fit"])
        self.wait("d.side==='hemo'")
        self.go(z=-14.3)
        self.use("baicen")
        self.choose(self.l["long"])
        self.choose(self.l["pack"])
        self.wait("d.save.phase==='afternoon' && d.side==='hemo'")
        self.go(z=-4.3)
        self.use("hemo")
        self.choose(self.l["short"])
        self.choose(self.l["back"])
        self.wait("d.side==='shuo'")
        self.shop = where == "shop"
        if self.shop:
            self.go(z=4)
            self.go(x=-4.55)
            self.use("shop")
            self.wait("d.zone==='shop'")
            self.go(z=0, slack=.12)
            self.go(x=2.3, slack=.12)
        else:
            self.go(x=0)
            self.go(z=tx.DESK)
        self.before, _ = self.snapshot("before")
        assert tx.fields(self.before)["flags"] == ["long", "receipt", "short"]
        assert self.state()["col"] == 0 and not self.state()["coat"]

    def begin(self):
        self.use("florist" if self.shop else "shuo")
        if self.shop:
            self.choose(self.l["talk"])
        self.speaker(self.l["desk"])
        self.settle()
        return self.page.evaluate(DOM)["buttons"][self.index]

    def pending(self, step):
        raw, ui = self.snapshot(step)
        assert raw == self.before and not self.state()["coat"] and self.state()["col"] == 0, step
        assert ui["open"] and self.l["once"] in ui["kicker"], (step, ui)
        assert ui["inside"] and ui["focus"] != self.l["yes"], (step, ui)
        assert [b["text"] for b in ui["buttons"]] == [self.l["yes"], self.l["no"]], ui
        assert all(b["visible"] for b in ui["buttons"]), ui
        return ui

    def cancel(self, key="Escape"):
        if key:
            self.page.keyboard.press(key)
        else:
            self.choose(self.l["no"])
        self.page.wait_for_function("()=>!document.querySelector('dialog[open]')&&document.activeElement.id==='world'", timeout=5000)
        assert self.snapshot("cancel")[0] == self.before

    def pointer(self, gap):
        button = self.begin()
        assert button["text"] == self.l[self.choice] and button["visible"], button
        click = self.page.touchscreen.tap if self.touch else self.page.mouse.click
        self.log.append(dict(choice=button, gap_ms=gap))
        click(*button["center"])
        self.page.wait_for_timeout(gap)
        first = self.page.evaluate(DOM)
        self.log.append(dict(first=first))
        click(*button["center"])
        ui = self.pending("same-position-twice")
        assert first["inside"] and first["focus"] != self.l["yes"], first
        # The whole previous choice, including the edges, must miss the irreversible action.
        confirm = ui["buttons"][0]
        assert (confirm["bottom"] <= button["top"] or confirm["top"] >= button["bottom"]
                or confirm["right"] <= button["left"] or confirm["left"] >= button["right"]), (button, ui)
        click(*button["center"])
        self.pending("same-position-three-times")
        self.shot("confirm")
        self.cancel(None)

    def keyboard(self):
        kb = self.page.keyboard
        for key in ("Enter", "Space", "f", "e"):
            self.begin()
            if self.index:
                kb.press("ArrowRight")
            kb.down(key)
            kb.down(key)
            kb.down(key)
            kb.up(key)
            self.pending("hold-" + key)
            kb.press(key)
            self.pending("repeat-" + key)
            self.cancel()

    def finish(self, method):
        button = self.begin()
        if method == "keyboard":
            kb = self.page.keyboard
            if self.index:
                kb.press("ArrowRight")
            kb.press("Enter")
            self.pending("deliberate")
            kb.press("Tab")
            assert self.page.evaluate(DOM)["focus"] == self.l["yes"]
            kb.press("Enter")
        else:
            click = self.page.touchscreen.tap if self.touch else self.page.mouse.click
            click(*button["center"])
            ui = self.pending("deliberate")
            click(*ui["buttons"][0]["center"])
        self.wait("d.coat && d.col===850 && !d.saving", 10000)
        raw, _ = self.snapshot("confirmed")
        before, after = json.loads(self.before), json.loads(raw)
        assert after["save_meta"]["rev"] == before["save_meta"]["rev"] + 1
        before["world_flags"]["flag_f054_" + self.choice] = True
        before["player"]["col"] = 850
        before["floor054_world"]["phase"] = "evening"
        for d in (before, after):
            del d["saved_at_iso"], d["save_meta"]
        assert before == after, (tx.fields(self.before), tx.fields(raw))
        self.shot("done")
        self.page.reload()
        self.wait("d.frame>=4 && d.coat && d.col===850", 60000)
        assert self.snapshot("reload")[0] == raw
        self.clean()


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--gpu", action="store_true", required=True)
    p.add_argument("--docs", type=Path, default=HERE.parents[2] / "docs")
    p.add_argument("--shots", type=Path, required=True)
    p.add_argument("--gap", type=int, default=150)
    for key, values in dict(lang=list(L), size=["1280x720", "390x844"], where=["outside", "shop"],
                            choice=["shared", "split"], input=["mouse", "keyboard", "touch"]).items():
        p.add_argument("--" + key, nargs="+", choices=values if key != "size" else None, default=values)
    args = p.parse_args()
    args.shots.mkdir(parents=True, exist_ok=False)
    failures = []
    sheet = tx.sheet
    sheet.GPU[:] = tx.D3D11
    groups = [["touch"]] if "touch" in args.input else []
    if desktop := [i for i in args.input if i != "touch"]:
        groups.insert(0, desktop)
    with sheet.Server(("127.0.0.1", 0), partial(sheet.Quiet, directory=str(args.docs.resolve()))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        origin = f"http://127.0.0.1:{server.server_port}"
        for lang, size, where, choice, methods in itertools.product(args.lang, args.size, args.where, args.choice, groups):
            name = "-".join([lang, size, where, choice, *methods])
            run = Run(pw, origin, name, args.shots)
            run.size = tuple(map(int, size.split("x")))
            run.touch = "touch" in methods
            run.index, run.choice = int(choice == "split"), choice
            try:
                run.start(lang, where)
                if "mouse" in methods or run.touch:
                    run.pointer(args.gap)
                if "keyboard" in methods:
                    run.keyboard()
                run.finish(methods[-1])
                print("PASS", name, flush=True)
            except Exception:
                failures.append(name)
                run.log.append(dict(error=traceback.format_exc()))
                traceback.print_exc()
                if run.page and not run.page.is_closed():
                    run.shot("failed")
            finally:
                (args.shots / f"{name}.json").write_text(json.dumps(run.log, ensure_ascii=False, indent=2), encoding="utf-8")
                run.close()
        server.shutdown()
    print("FAILURES", failures, flush=True)
    return int(bool(failures))


if __name__ == "__main__":
    raise SystemExit(main())
