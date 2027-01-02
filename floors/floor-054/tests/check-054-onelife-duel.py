#!/usr/bin/env python3
# MIT · ai_assisted: true · human_reviewed: true
"""一命挑戰 T2：同一條雙人路線、阿斯特 25,200 HP，固定打法 × 對照規則的實走比較。

全部是真實鍵盤輸入：從北門走到王房，沒有補血、傳送、改遊戲資料或指定結局，也不喝藥。
每條是固定腳本，只能說明「這種按法在這組規則下發生什麼」，不能換算成一般玩家勝率，不宣稱已驗證平衡。

    python check-054-onelife-duel.py --gpu --out DIR [--styles stand noguard …] [--rules base A B AB C]

打法
  stand    站樁：照提示換手、出劍；王出招時站回中線，全程按住 K
  noguard  同上，但完全不按 K
  slow     正常換手、會退開，但每個反應都慢 1 秒
  expert   熟練：側面出劍，到柱旁喊退誘鉤，退出扇形
  timed    站在中線，每一招落點前約 0.2 秒才舉盾（甲案的正確讀招）
  repeat   和 stand 一樣全程按住 K，落點前再送出真正的按鍵自動重複事件（不該算重新舉盾）
  callout  和 noguard 一樣不按 K。生命低於 45% 時退到紅區外（右後方），救援對照下在那裡按 Q 求援
規則（只在 ?onelife=1 內生效，預設 base）
  base 原版　A guard=timed 格擋時機　B counter=short 破甲 3.2 秒與引柱加時　AB 兩案合用　C rescue=call 退出紅區主動求援
  （C 之下機器人在生命低於 45%、王沒有出招時按 Q 求援）
"""
import argparse
import json
import sys
import time
from functools import partial
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import importlib.util

spec = importlib.util.spec_from_file_location("onelife", HERE / "check-054-onelife.py")
one = importlib.util.module_from_spec(spec)
spec.loader.exec_module(one)
tx, sheet = one.tx, one.sheet

RULES = {"base": "", "A": "&guard=timed", "B": "&counter=short", "AB": "&guard=timed&counter=short", "C": "&rescue=call"}
STYLES = ("stand", "noguard", "slow", "expert", "timed", "repeat", "callout")
# 程式的初步判準（TRIAL.md）：舊站樁不能保持零傷，正確讀招可避免傷害。不是平衡結論。
CRITERIA = {
    ("base", "stand"): ("原版站樁零傷（要改的現況）", lambda r: r["受傷合計"] == 0),
    ("base", "expert"): ("原版熟練路線零傷", lambda r: r["受傷合計"] == 0 and r["結果"] == "擊倒"),
    ("A", "stand"): ("甲案站樁會破防受傷", lambda r: r["破防"] >= 1 and r["受傷合計"] > 0),
    ("A", "repeat"): ("甲案按鍵自動重複不算舉盾", lambda r: r["看準舉盾"] == 0 and r["破防"] >= 1),
    ("A", "timed"): ("甲案看準舉盾零傷", lambda r: r["受傷合計"] == 0 and r["看準舉盾"] == r["格擋次數"] >= 2),
    ("A", "expert"): ("甲案熟練路線零傷", lambda r: r["受傷合計"] == 0 and r["結果"] == "擊倒"),
    ("B", "expert"): ("乙案熟練路線零傷且引鉤成功", lambda r: r["受傷合計"] == 0 and r["引鉤入柱"] >= 1 and r["結果"] == "擊倒"),
    ("AB", "stand"): ("合用時站樁會受傷", lambda r: r["受傷合計"] > 0),
    ("AB", "expert"): ("合用時熟練路線零傷", lambda r: r["受傷合計"] == 0 and r["結果"] == "擊倒"),
    ("AB", "timed"): ("合用時看準舉盾零傷", lambda r: r["受傷合計"] == 0 and r["看準舉盾"] == r["格擋次數"] >= 2),
    ("base", "noguard"): ("原版不格擋靠自動救援通關（要比較的現況）", lambda r: r["同伴治療次數"] >= 1 and r["結果"] == "擊倒"),
    ("C", "noguard"): ("救援對照：站在紅區不動，不再被自動救起", lambda r: r["同伴治療次數"] == 0),
    ("C", "callout"): ("救援對照：退出紅區按 Q，同伴仍會來救", lambda r: r["同伴治療次數"] >= 1 and r["結果"] == "擊倒"),
}
# combat.js 的常數：招式全長、傷害、命中範圍。落點在全長的 70%。
MOVES = {"thrust": (2.4, 3250, "直線 長 8 × 寬 2.6"), "hook": (2.8, 2700, "扇形 半徑 5.6、左右各 82.8°")}
LAND = {k: round(v[0] * .7, 2) for k, v in MOVES.items()}

# 每幀讀一次既有的 diagnostics，只在戰況改變時記一筆。移動量逐幀累加。
TRACE = """()=>{const log=window.__f054duel={events:[],path:0,spMin:1e9};let last=null,key='';
const tick=()=>{const raw=document.querySelector('#world')?.dataset.metrics;
  if(raw){const d=JSON.parse(raw);
    if(d.zone==='boss'){
      if(last)log.path+=Math.hypot(d.x-last.x,d.z-last.z);
      last={x:d.x,z:d.z};log.spMin=Math.min(log.spMin,d.sp);
      const b=d.boss||{},r=b.raid||{},s=d.stance||{};
      const now=[d.rescue,b.phase,d.hp,r.target,r.heals,b.passes,b.misses,b.caught,s.blocks,s.timed,s.broke,s.shaky,d.save?.potions].join('|');
      if(now!==key){key=now;log.events.push({wall:Date.now(),t:+d.t.toFixed(3),stage:d.rescue,phase:b.phase,hp:d.hp,sp:Math.round(d.sp),
        ratio:b.ratio,x:+d.x.toFixed(2),z:+d.z.toFixed(2),target:r.target,heals:r.heals,supply:r.supply,saves:r.saves,
        passes:b.passes,misses:b.misses,caught:b.caught,window:b.window,stance:d.stance,potions:d.save?.potions})}
    }}
  requestAnimationFrame(tick)};tick()}"""


class Run(one.Run):
    """加上錄影：--video 時整趟錄成 webm（沒有索引，取格或轉檔請用 ffmpeg）。"""
    video = None

    def launch(self):
        if not self.video:
            return super().launch()
        if self.context:
            self.context.close()
        self.began = time.time()   # 影片大約從這裡開始。事件的「影片秒」由此換算，誤差約半秒
        self.context = self.pw.chromium.launch_persistent_context(
            self.profile, args=self.gpu, viewport={"width": self.size[0], "height": self.size[1]},
            record_video_dir=str(self.video), record_video_size={"width": self.size[0], "height": self.size[1]})
        for script in self.init + [sheet.WATCH]:
            self.context.add_init_script(script)
        self.page = self.watch(self.context.pages[0])
        self.context.expose_function("__f054io", lambda text: self.io.append(text))


def to_boss(run, en=False):
    """北門 → 花徑 → 塔廊 → 王房門前 → 推門（雙人）。和 check-054-onelife.py 的 door 同一條路。"""
    page = run.page
    page.keyboard.down("Shift")
    run.hold("w", "d.z<=-59.4", 90000)
    page.keyboard.up("Shift")
    run.use("gallery")
    run.wait("d.zone==='tower'", 30000)
    run.hold("d", "d.x>=3.2", 20000)
    run.hold("w", "d.z<=-9", 30000)
    run.hold("a", "d.x<=-3.3", 20000)
    run.hold("w", "d.z<=-17.85", 30000)
    run.hold("d", "d.x>=1.2", 20000)
    run.hold("w", "d.z<=-31.7", 40000)
    run.use("bronze")
    run.speaker("Last retreat" if en else "最後撤退點")
    run.choose("Open the doors · Duo" if en else "推門迎戰 · 雙人")
    run.wait("d.zone==='boss' && d.rescue==='ready'", 30000)


def fight(run, style, limit=300):
    """依 d.rescue（王房階段）決定按鍵。回傳結束時的對話框標題，逾時回傳 None。"""
    page, kb, held = run.page, run.page.keyboard, set()
    lag = 1.0 if style == "slow" else 0
    full = run.state()["hp"]

    def keys(*want):
        for k in held - set(want):
            kb.up(k)
        for k in set(want) - held:
            kb.down(k)
        held.clear()
        held.update(want)

    def toward(d, x=None, z=None, slack=.12):
        out = []
        if x is not None and abs(d["x"] - x) > slack:
            out.append("a" if d["x"] > x else "d")
        if z is not None and abs(d["z"] - z) > slack:
            out.append("w" if d["z"] > z else "s")
        return out

    seen, at, origin, lured, pressed, began, shots, asked = None, 0, None, False, False, time.time(), set(), -9

    def once(tag, when):
        if when and tag not in shots:
            shots.add(tag)
            run.shot(tag)
    try:
        while time.time() - began < limit:
            if page.locator("#dialog[open]").count():
                keys()
                return page.locator("#dialog[open] #speaker").inner_text()
            d = run.state()
            stage, boss = d.get("rescue"), d.get("boss") or {}
            if stage != seen:
                seen, at, pressed, lured = stage, d["t"], False, False
                origin = {"x": d["x"], "z": d["z"]}
            age, phase = d["t"] - at, boss.get("phase", 1)
            stance = d.get("stance") or {}
            once("unsteady", stance.get("shaky"))
            once("broken", stance.get("broke"))
            once(f"forecast{phase}", stage == "guard" and age > .4)
            once(f"hook{phase}", stage == "hook" and age > 1.2)
            once("caught", stage == "caught" and age > .3)
            once(f"stun{phase}", stage == "stun" and age > .5)
            # 救援對照：照畫面提示，生命低於 45%、眼前沒有紅區時按 Q 求援。不在金圈回應時按，避免和換手混在一起。
            clear = stage not in MOVES or style == "callout" and abs(d["x"]) >= 1.7 and d["z"] >= 2
            if (d.get("rules") or {}).get("call") and d["hp"] < .45 * full and clear and stage != "ready" and d["t"] - asked > .8:
                once("call", True)
                kb.press("q")
                asked = d["t"]
            if stage == "ready":
                if d.get("action") == "answer":
                    keys()
                    if not pressed and age >= lag:
                        kb.press("q" if phase == 2 else "f")
                        pressed = True
                else:   # 回金圈：先對中線，再前後找到「回應換手」
                    keys(*(toward(d, x=0, slack=.35) or toward(d, z=.35, slack=.25)))
            elif stage == "yield":
                side = "d" if phase == 2 or origin["x"] >= 0 else "a"
                out = abs(d["x"]) > 1.78 and d["z"] > origin["z"] + 1.05
                keys(*([] if out or age < lag else ["s", side]))
            elif stage == "stun":
                if age < lag:
                    keys()
                elif abs(d["x"]) > 3.35:
                    keys("a" if d["x"] > 0 else "d")
                elif d["z"] > -.87:
                    keys("w")
                else:
                    keys("j")
            elif stage in ("guard", "thrust", "hook", "caught"):
                attack = stage in MOVES
                # 連續兩次同名招式（第三階段的直刺、直刺）階段名不變，用招式全長取餘數算這一招的進度。
                beat = age % MOVES[stage][0] if attack else age
                if style in ("stand", "noguard", "timed", "repeat", "callout"):
                    hurt = style == "callout" and d["hp"] < .45 * full
                    centre = toward(d, x=1.9, z=2.3, slack=.2) if hurt else toward(d, x=0, slack=.42)
                    if centre:
                        keys(*centre)
                    elif style in ("stand", "repeat"):
                        keys("k")
                        if style == "repeat" and attack and LAND[stage] - .25 <= beat <= LAND[stage]:
                            kb.down("k")   # 已按住的鍵再 down：Playwright 送出 repeat=true 的 keydown
                    elif style == "timed" and attack and LAND[stage] - .2 <= beat <= LAND[stage] + .15:
                        keys("k")
                    else:
                        keys()
                elif style == "slow":
                    # 側面不在直刺線上。看到招式一秒後才往後退出鉤的半徑。
                    keys(*(["s"] if attack and age >= lag and d["z"] < 2.25 else []))
                else:   # expert：第二階段左柱、第三階段右柱。喊退後退出扇形
                    side = -1 if phase == 2 else 1
                    if phase == 1 or lured or boss.get("caught", 0) >= phase - 1 and stage == "caught":
                        keys(*(["s"] if lured and d["z"] < 2.25 else []))
                    elif d.get("action") == "bait":
                        keys()
                        kb.press("q")
                        lured = True
                    elif d["z"] < -1.3:
                        keys("s")
                    elif side * d["x"] < 2.96:
                        keys("a" if side < 0 else "d")
                    else:
                        keys()
            else:   # dash、cancel、dead：不擋劍路
                keys()
            page.wait_for_timeout(16)
    finally:
        for k in list(held):
            kb.up(k)
    return None


def attacks(ev):
    """連續兩次同名招式在紀錄裡是同一個階段名，依招式全長切開。"""
    out, i = [], 0
    while i < len(ev):
        name = ev[i]["stage"]
        j = i
        while j < len(ev) and ev[j]["stage"] == name:
            j += 1
        if name in MOVES:
            length, end = MOVES[name][0], ev[j]["t"] if j < len(ev) else ev[j - 1]["t"]
            for n in range(max(1, round((end - ev[i]["t"]) / length))):
                out.append((name, ev[i]["t"] + n * length, ev[i]["t"] + (n + 1) * length))
        i = j
    return out


def digest(style, rule, title, log, start_hp):
    ev = log["events"]
    tally = lambda e, k: (e.get("stance") or {}).get(k, 0)
    moves = []
    for name, t0, t1 in attacks(ev):
        before = [e for e in ev if e["t"] <= t0 + .001][-1]
        inside = [e for e in ev if t0 + .001 < e["t"] <= t1 + .02]
        after = inside[-1] if inside else before
        hit = next((e for e in inside if e["hp"] < before["hp"] or tally(e, "blocks") > tally(before, "blocks")), None)
        moves.append({"影片秒": before.get("影片秒"), "階段": before["phase"], "招式": name, "目標": (inside[0] if inside else before)["target"], "預告秒": LAND[name],
                      "命中範圍": MOVES[name][2], "量到的落點秒": round(hit["t"] - t0, 2) if hit else None,
                      "落點時位置": [hit["x"], hit["z"]] if hit else [after["x"], after["z"]],
                      "HP前": before["hp"], "HP後": min([before["hp"]] + [e["hp"] for e in inside]),
                      "格擋": tally(after, "blocks") - tally(before, "blocks"), "看準舉盾": tally(after, "timed") - tally(before, "timed"),
                      "破防": tally(after, "broke") - tally(before, "broke"), "SP": after["sp"]})
    hp = [e["hp"] for e in ev] or [start_hp]
    lost = sum(max(0, a - b) for a, b in zip(hp, hp[1:]))
    gained = sum(max(0, b - a) for a, b in zip(hp, hp[1:]))
    last = next((e for e in reversed(ev) if e.get("phase") is not None), {})
    stance = last.get("stance") or {}
    opens = {}
    for a, b in zip([{"stage": None}] + ev, ev):
        if b["stage"] == "stun" and a["stage"] != "stun":
            opens[b["phase"]] = opens.get(b["phase"], 0) + 1
    result = ("逾時" if title is None else "擊倒" if "擊倒" in title or "Aster defeated" in title
              else "倒下" if "倒下" in title or title.startswith("Defeated") else title)
    return {"打法": style, "規則": rule, "結果": result, "戰鬥秒": round(ev[-1]["t"] - ev[0]["t"], 1) if ev else 0,
            "進房HP": start_hp, "最低HP": min(hp), "結束HP": hp[-1], "受傷合計": lost, "回復合計": gained,
            "同伴治療次數": last.get("heals"), "喝藥數": 4 - (last.get("potions") if last.get("potions") is not None else 4),
            "格擋次數": stance.get("blocks"), "看準舉盾": stance.get("timed"), "破防": stance.get("broke"),
            "最低SP": round(log["spMin"]), "換手成功": last.get("passes"), "換手取消": last.get("misses"), "引鉤入柱": last.get("caught"),
            "各階段破甲次數": opens, "王剩餘比例": last.get("ratio"), "移動量m": round(log["path"], 1), "逐招": moves}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--styles", nargs="+", choices=STYLES, default=list(STYLES[:4]))
    parser.add_argument("--rules", nargs="+", choices=list(RULES), default=["base"])
    parser.add_argument("--docs", type=Path, default=HERE.parents[2] / "docs")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--query", default="", help="每一趟都加的網址參數，例如 &quality=low")
    parser.add_argument("--still", action="store_true", help="模擬系統的「減少動態」")
    parser.add_argument("--video", action="store_true", help="每一趟錄成 OUT/video-規則-打法/*.webm")
    parser.add_argument("--only", nargs="+", default=[], help="只跑這幾組，寫成 規則-打法，例如 A-timed C-noguard")
    parser.add_argument("--size", default="", help="視窗大小，例如 390x844。預設和其他挑戰測試相同")
    parser.add_argument("--gpu", action="store_true", help="ANGLE D3D11 instead of SwiftShader")
    args = parser.parse_args()
    if args.gpu:
        sheet.GPU[:] = tx.D3D11
    args.out.mkdir(parents=True, exist_ok=True)
    table, failed = [], []
    with sheet.Server(("127.0.0.1", 0), partial(sheet.Quiet, directory=str(args.docs.resolve()))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        origin = f"http://127.0.0.1:{server.server_port}"
        print("serving", args.docs.resolve(), "| launch args", " ".join(sheet.GPU), flush=True)
        try:
            for rule in args.rules:
                for style in args.styles:
                    name = f"{rule}-{style}"
                    if args.only and name not in args.only:
                        continue
                    run = Run(pw, origin, name, args.out)
                    if args.video:
                        run.video = args.out / f"video-{name}"
                    if args.size:
                        run.size = tuple(int(n) for n in args.size.split("x"))
                    try:
                        run.launch()
                        if args.still:
                            run.page.emulate_media(reduced_motion="reduce")
                        en = "lang=en" in args.query
                        if en:   # 英文介面：入口標題與按鈕文字不同，其餘按鍵一樣
                            run.gate(RULES[rule] + args.query, title="One-Life")
                            run.page.locator("#dialog[open] #answers button").first.click()
                            run.wait("d.frame>=4", 150000)
                        else:
                            run.begin(RULES[rule] + args.query)
                        to_boss(run, en)
                        start = run.state()
                        run.page.evaluate(TRACE)
                        run.shot("enter")
                        title = fight(run, style)
                        log = run.page.evaluate("window.__f054duel")
                        for e in log["events"]:
                            wall = e.pop("wall")
                            if args.video:
                                e["影片秒"] = round(wall / 1000 - run.began, 1)
                        run.shot("end")
                        row = digest(style, rule, title, log, start["hp"])
                        row["藥水起始"] = (start.get("save") or {}).get("potions")
                        row["挑戰檔"] = run.book()
                        (args.out / f"{name}.json").write_text(json.dumps({"summary": row, "events": log["events"]}, ensure_ascii=False, indent=1), encoding="utf8", newline="")
                        row.setdefault("判準", "")
                        table.append(row)
                        assert not run.problems, run.problems
                        assert title is not None, "逾時：這條腳本沒有打完"
                        if (rule, style) in CRITERIA:
                            text, test = CRITERIA[rule, style]
                            row["判準"] = text + ("：符合" if test(row) else "：不符合")
                            assert test(row), row["判準"]
                        print("DONE", name, json.dumps({k: v for k, v in row.items() if k not in ("逐招", "挑戰檔")}, ensure_ascii=False), flush=True)
                    except Exception as error:
                        failed.append(name)
                        print("FAIL", name, type(error).__name__, str(error)[:1200], flush=True)
                        print("problems", run.problems[:6], flush=True)
                        if run.page and not run.page.is_closed():
                            print(run.page.evaluate("[document.body?.innerText.slice(0,400),document.querySelector('#world')?.dataset.metrics]"))
                            run.page.screenshot(path=args.out / f"{name}-failure.png")
                    finally:
                        run.close()
        finally:
            server.shutdown()
    columns = ["規則", "打法", "結果", "戰鬥秒", "最低HP", "結束HP", "受傷合計", "回復合計", "同伴治療次數", "喝藥數", "格擋次數", "看準舉盾", "破防",
               "最低SP", "換手成功", "換手取消", "引鉤入柱", "各階段破甲次數", "移動量m", "判準"]
    lines = ["|" + "|".join(columns) + "|", "|" + "---|" * len(columns)]
    for row in table:
        lines.append("|" + "|".join(json.dumps(row[c], ensure_ascii=False) if isinstance(row[c], dict) else str(row[c]) for c in columns) + "|")
    (args.out / "summary.md").write_text("\n".join(lines) + "\n", encoding="utf8", newline="")
    (args.out / "summary.json").write_text(json.dumps(table, ensure_ascii=False, indent=1), encoding="utf8", newline="")
    print("\n".join(lines))
    print("FAILED " + " ".join(failed) if failed else "ALL RAN")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
