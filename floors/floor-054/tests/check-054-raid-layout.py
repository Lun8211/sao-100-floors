# MIT · ai_assisted: true · human_reviewed: true
"""Run with --gpu --out <dir>. --docs <dir> selects an older build for comparison.

Use the existing local raid save fixture, without changing game.js or enabling
the optional direction cue. Measure the actual visible HUD on the entry frame
after resizing. This checks layout, not combat balance or device performance.
"""
import argparse
import json
import runpy
from functools import partial
from http.server import SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
RAID = runpy.run_path(str(HERE / "check-054-bosscue.py"))
VIEWS = [(360, 640), (375, 667), (390, 844), (480, 800), (320, 568),
         (610, 800), (611, 800), (568, 320), (610, 320), (610, 375), (611, 375),
         (667, 375), (720, 360), (844, 390), (960, 540), (921, 561), (1024, 600),
         (1280, 720), (1920, 1080)]

MEASURE = """() => {
  const boxes = {}, issues = [], overlaps = {};
  const state = JSON.parse(document.querySelector('#world').dataset.metrics);
  const boss = ['#boss strong', '#boss em', '#boss .bar', '#boss span'];
  const hud = ['#formation', '#player', '#hud nav', '#markers .tag.main span'];
  if (document.querySelector('#place')?.checkVisibility()) hud.push('#place');
  for (const s of [...boss,...hud]) {
    const e = document.querySelector(s);
    if (!e || !e.checkVisibility({opacityProperty:true,visibilityProperty:true})) {
      issues.push(s+' missing'); continue;
    }
    const r = e.getBoundingClientRect();
    boxes[s] = [r.left,r.top,r.right,r.bottom];
    if (r.width <= 0 || r.height <= 0 || r.left < -.5 || r.top < -.5 ||
        r.right > innerWidth+.5 || r.bottom > innerHeight+.5)
      issues.push(s+' outside viewport');
    if ((s==='#formation' || s==='#boss span') &&
        (e.scrollWidth > e.clientWidth+1 || e.scrollHeight > e.clientHeight+1))
      issues.push(s+' overflow');
    if (s==='#hud nav') {
      if (!e.querySelector('#menu')?.checkVisibility()) issues.push('missing menu button');
    } else if (s !== '#boss .bar' && !e.innerText.trim()) issues.push(s+' empty');
  }
  function check(a,b) {
    const p=boxes[a], q=boxes[b];
    if (!p || !q) return;
    const dx=Math.min(p[2],q[2])-Math.max(p[0],q[0]);
    const dy=Math.min(p[3],q[3])-Math.max(p[1],q[1]);
    if (dx>0 && dy>0) {
      issues.push(a+' / '+b);
      overlaps[a+' / '+b]=[dx,dy];
    }
  }
  for (const a of hud) for (const b of boss) check(a,b);
  for (const s of hud.slice(1)) check('#formation',s);
  if (document.querySelector('dialog[open]') || state.zone!=='boss' || state.error)
    issues.push('invalid raid scene');
  return {boxes,issues,overlaps,team:state.boss?.raid?.size,lang:document.documentElement.lang,
          width:innerWidth,height:innerHeight,coarse:matchMedia('(pointer:coarse)').matches};
}"""


class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    timeout = 10

    def log_message(self, *args):
        pass


def measure(browser, url, args, size, lang, results):
    with browser.new_context(viewport=dict(width=360, height=640),
                             has_touch=True, is_mobile=True, device_scale_factor=1) as ctx:
        page = ctx.new_page()
        page.on("pageerror", lambda err: results["errors"].append(str(err)))
        page.goto(url + "style.css")
        if not page.evaluate(RAID["SEED"], size):
            raise AssertionError("Cannot create isolated raid save")
        page.goto(url + "?diagnostics=1&lang=" + lang)
        page.wait_for_function("()=>{const d=" + RAID["STATE"] +
                               ";return d.zone==='boss' && d.frame>=20 && d.boss}", timeout=75000)
        gpu = page.evaluate("""()=>{
          const g=document.querySelector('#world').getContext('webgl2');
          const e=g.getExtension('WEBGL_debug_renderer_info');
          return g.getParameter(e?e.UNMASKED_RENDERER_WEBGL:g.RENDERER)
        }""")
        print(size, lang, gpu, flush=True)
        if args.gpu and ("D3D11" not in gpu or any(x in gpu.lower() for x in
                        ("swiftshader", "llvmpipe", "software", "basic render", "warp"))):
            raise AssertionError("Expected GPU D3D11 rendering")
        if gpu not in results["renderers"]:
            results["renderers"].append(gpu)
        for w, h in VIEWS:
            page.set_viewport_size(dict(width=w, height=h))
            page.evaluate("()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))")
            row = page.evaluate(MEASURE)
            if (row["team"] != size or not row["lang"].startswith(lang) or not row["coarse"]
                    or (row["width"], row["height"]) != (w, h)):
                row["issues"].append("unexpected party, language, input or viewport")
            tag = f"p{size}-{lang}-{w}x{h}"
            if row["issues"]:
                print("FAIL", tag, row["issues"])
            if row["issues"] or size == 6 or w == 360:
                page.screenshot(path=args.out / (tag + ".png"))
            results["rows"].append(dict(tag=tag, **row))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--docs", type=Path, default=HERE.parents[2] / "docs")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--gpu", action="store_true")
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    results = dict(rows=[], errors=[], renderers=[])
    handler = partial(Handler, directory=str(args.docs.resolve()))
    with RAID["Server"](("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(args=(RAID["HARD"] if args.gpu else RAID["SOFT"]) +
                                     ["--mute-audio", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1"])
        try:
            for size in (6, 2, 36):
                for lang in ("zh", "en"):
                    measure(browser, f"http://127.0.0.1:{server.server_port}"+RAID["FLOOR"],
                            args, size, lang, results)
        finally:
            browser.close()
            server.shutdown()
            (args.out / "layout.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf8")
    failures = sum(bool(r["issues"]) for r in results["rows"])
    print(f"{len(results['rows'])} views, {failures} failed, errors: {results['errors']}")
    if failures or results["errors"] or len(results["rows"]) != 6 * len(VIEWS):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
