# MIT · ai_assisted: true · human_reviewed: true
"""遊戲內近拍：在真的街景、燈光與後製裡，同機位拍居民的崗位與交衣，給新舊造型對照用。

這是攝影測試，不是玩法驗證：練習模式（不碰正式存檔）、全新的暫存瀏覽器資料夾、隱藏主角，
取景函式只存在這次測試的記憶體裡；「交衣」是把支線旗標暫時當成已完成才演得出來，沒有真的走完任務。

    python check-054-folk-scene.py --gpu --out <目錄> --tag new
    python check-054-folk-scene.py --gpu --docs <原版 docs> --out <目錄> --tag old --expect original
    python check-054-folk-scene.py --gpu --out <目錄> --tag new --shots exchange --warm 240 --frames 450   # 逐格，接影片用

    python check-054-folk-scene.py --gpu --out <目錄> --tag missing --missing folk-hemo.js --original hemo --roles baicen   # 缺檔回退

寫出 <tag>-<鏡位>-<幀>.jpg 與 <tag>-scene.json。算圖不是顯卡、有錯誤訊息、WebGL 出錯、造型不是預期的那一套就失敗。
"""
import argparse
import base64
import importlib.util
import json
import sys
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("budget", HERE / "check-054-budget.py")
budget = importlib.util.module_from_spec(spec)
spec.loader.exec_module(budget)   # 沿用它的伺服器、乾淨瀏覽器與幀尾錨點

FPS = 30
# stand：隱藏的主角站哪（交衣只在主角走到北段街上時才演）。eye／focus：鏡頭。at：拍第幾幀。
SHOTS = {
    "post-hemo": {"stand": [0, -2], "eye": [1.35, 1.3, -2.75], "focus": [3, .9, -5], "fov": 36, "at": [30, 75, 120]},
    "post-baicen": {"stand": [0, -8], "eye": [-1.3, 1.4, -12.6], "focus": [-3, .95, -15], "fov": 38, "at": [30, 75, 120]},
    "exchange": {"stand": [2.6, -12], "flags": ["shared"], "eye": [-3.2, 1.4, -12.1], "focus": [-3.5, .98, -15.1], "fov": 32,
                 "at": [30, 60, 90, 120, 150, 180, 210, 240, 270, 300]},
    # 朔姨的花攤、迎賓街的路人、南窗、持盾見習生（教學完成後站在北段）。這幾個不要暖場：迎賓隊伍只在開場。
    "post-shuo": {"stand": [0, 2.5], "eye": [-.7, 1.35, 3.0], "focus": [-2, .95, 5.42], "fov": 36, "at": [30, 75, 120]},
    "street": {"stand": [0, 3], "eye": [0, 1.75, 9.6], "focus": [0, 1, -2], "fov": 50, "at": [30, 90, 150]},
    # 路人往自己的停點走：西側 0、4 號與東側 2、6 號往北，1、5 與 3、7 號往南。鏡頭各站在他們面前。
    "guests-04": {"stand": [0, 3], "eye": [-1.2, 1.4, -6.6], "focus": [-2.7, 1, -2.2], "fov": 38, "at": [90, 180, 270, 360]},
    "guests-26": {"stand": [0, 3], "eye": [1.7, 1.4, -6.4], "focus": [3.4, 1, -2], "fov": 38, "at": [90, 180, 270, 360]},
    "guests-15": {"stand": [0, 3], "eye": [-1.0, 1.4, -5.6], "focus": [-2.3, 1, -9.6], "fov": 38, "at": [90, 180, 270, 360]},
    "guests-37": {"stand": [0, 3], "eye": [1.6, 1.4, -5.4], "focus": [3.6, 1, -9.4], "fov": 38, "at": [90, 180, 270, 360]},
    "window": {"stand": [0, 3], "eye": [4.2, 5.0, 10.6], "focus": [7.61, 4.7, 9.18], "fov": 30, "at": [30, 75]},
    "window-north": {"stand": [0, 3], "eye": [4.0, 4.7, 7.2], "focus": [7.61, 4.7, 9.18], "fov": 30, "at": [30, 75]},
    # 持盾見習生只在通關後、走教學線的北門出現（homecoming.js）：這兩個機位把存檔強制視為已通關，只供攝影。
    "recruit": {"stand": [0, -10], "flags": ["teach"], "cleared": True, "eye": [-.3, 1.3, -16.9], "focus": [1.9, .8, -14.3], "fov": 36, "at": [30, 75, 120, 165]},
    "recruit-side": {"stand": [0, -10], "flags": ["teach"], "cleared": True, "eye": [-.5, 1.3, -12.3], "focus": [1.9, .8, -14.3], "fov": 36, "at": [30, 75, 120, 165]},
}
SCENE_JS = """
    if(!visiting&&!disposed&&frames>=1){
      const has=journal.has;
      window.__folkStage=v=>{
        journal.has=k=>(v.flags||[]).includes(k)||has(k);
        if(v.cleared)Object.defineProperty(journal,'complete',{get:()=>true,configurable:true});
        arrive('outside');
        p.set(v.stand[0],g.site.site.height?.(v.stand[0],v.stand[1])??0,v.stand[1]);
        t=4.53;g.vista=0;arm.reset();frame(last);
        return {blocked:blocked(),dialog:!!ui.open};
      };
      window.__folkShot=(v,steps)=>{
        for(let i=0;i<steps;i++)frame(last+1000/%d);
        hero.root.visible=false;
        camera.clearViewOffset();camera.fov=v.fov;camera.updateProjectionMatrix();
        camera.position.set(...v.eye);camera.lookAt(...v.focus);camera.updateMatrixWorld();
        drawScene();
        const i=renderer.info.render;
        return {calls:i.calls,triangles:i.triangles,error:renderer.getContext().getError(),
          look:Object.fromEntries(Object.entries(npcs).map(([k,a])=>[k,a.root.userData.folk??'original'])),
          sculpted:(n=>{npcs.shuo.root.parent.traverse(o=>{if(o.visible&&o.userData.folk==='sculpt')n++});return n})(0),
          image:canvas.toDataURL('image/jpeg',.92)};
      };return;
    }
""" % FPS


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gpu", action="store_true")
    ap.add_argument("--docs", type=Path, default=budget.DOCS)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--tag", default="new")
    ap.add_argument("--shots", default=",".join(SHOTS))
    ap.add_argument("--expect", choices=["sculpt", "original", "any"], default="sculpt")
    ap.add_argument("--roles", default="hemo,baicen", help="要核對造型的居民")
    ap.add_argument("--frames", type=int, help="改成連拍：總幀數（每秒 %d 幀）" % FPS)
    ap.add_argument("--every", type=int, default=1)
    ap.add_argument("--warm", type=int, default=0, help="開拍前先讓街景走這麼多幀（開場的路人會擋鏡，交衣也還沒開始）")
    ap.add_argument("--quality", choices=["high", "low"], default="high")
    ap.add_argument("--missing", default="", help="這些 floor-054 檔改回 404：驗證樣板檔不見時遊戲照常、該居民回原造型")
    ap.add_argument("--original", default="", help="預期是原造型的居民（搭配 --missing）")
    args = ap.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    budget.Server.docs = args.docs.resolve()
    budget.VIEW = {"width": 1280, "height": 720}
    source = (budget.Server.docs / budget.FLOOR / "game.js").read_text(encoding="utf-8")
    assert source.count(budget.ANCHOR) == 1, "game.js 的幀尾錨點變了，取景函式插不進去"
    body = source.replace(budget.ANCHOR, SCENE_JS + budget.ANCHOR).replace("    drawScene();\n    if(params.has", "    \n    if(params.has")
    report, bad = {"docs": str(args.docs), "tag": args.tag, "shots": {}}, []
    with budget.Server(("127.0.0.1", 0), budget.Handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        run = budget.Session(pw, args.gpu, "addEventListener('unhandledrejection',e=>{window.__dead=String(e.reason)})")
        try:
            page = run.page
            report["renderer"] = run.renderer
            page.set_default_timeout(300000)
            page.route("**/" + budget.FLOOR + "/game.js", lambda r: r.fulfill(content_type="text/javascript", body=body))
            for lost in filter(None, args.missing.split(",")):
                page.route("**/" + budget.FLOOR + "/" + lost, lambda r: r.fulfill(status=404, body=""))
            page.goto(f"http://127.0.0.1:{server.server_port}/{budget.FLOOR}/?practice=1&diagnostics=1" + ("&quality=low" if args.quality == "low" else ""),
                      wait_until="domcontentloaded")
            page.wait_for_function("()=>!!window.__folkShot || !!window.__dead || /無法/.test(document.querySelector('#loading')?.textContent)")
            assert page.evaluate("!!window.__folkShot"), "遊戲沒有啟動：" + str(run.problems[:3])
            page.wait_for_load_state("networkidle")
            if args.warm:
                page.evaluate("v=>window.__folkStage(v)", SHOTS["post-hemo"])
                page.evaluate("([v,n])=>window.__folkShot(v,n).calls", [SHOTS["post-hemo"], args.warm])
            for name in args.shots.split(","):
                shot = SHOTS[name]
                stage = page.evaluate("v=>window.__folkStage(v)", shot)
                page.evaluate("v=>window.__folkShot(v,0)", shot)   # 第一張丟棄：貼圖與陰影還沒上傳
                frames = list(range(0, args.frames + 1, args.every)) if args.frames else shot["at"]
                rows, age = [], 0
                for f in frames:
                    m = page.evaluate("([v,n])=>window.__folkShot(v,n)", [shot, f - age])
                    age = f
                    (args.out / f"{args.tag}-{name}-{f:03d}.jpg").write_bytes(base64.b64decode(m.pop("image").split(",")[1]))
                    rows.append({"frame": f, **m})
                    if m["error"]:
                        bad.append(f"{name} {f}: WebGL error {m['error']}")
                    for role in args.roles.split(","):
                        if args.expect != "any" and m["look"].get(role) != args.expect:
                            bad.append(f"{name} {f}: {role} 是 {m['look'].get(role)}，預期 {args.expect}")
                    for role in filter(None, args.original.split(",")):
                        if m["look"].get(role) != "original":
                            bad.append(f"{name} {f}: {role} 是 {m['look'].get(role)}，缺檔時預期 original")
                report["shots"][name] = {"stage": stage, "frames": rows}
                print("scene", args.tag, name, len(rows), "calls", max(r["calls"] for r in rows), "triangles", max(r["triangles"] for r in rows), "sculpted", max(r["sculpted"] for r in rows), stage, flush=True)
            # 故意弄丟的檔會留下 404 與載入失敗的訊息，那是這次要看的情形，不算問題。
            lost = [x for x in args.missing.split(",") if x]
            report["problems"] = [p for p in run.problems if not (lost and (any(x in p for x in lost) or "status of 404" in p))]
            bad += report["problems"]
        finally:
            run.close()
            server.shutdown()
    (args.out / f"{args.tag}-scene.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    print("renderer", report["renderer"])
    if bad:
        print("FAIL", len(bad))
        for b in bad[:12]:
            print(" ", b)
        sys.exit(1)
    print("PASS folk scene", args.tag)


if __name__ == "__main__":
    main()
