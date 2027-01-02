"""預先計算五片花海和五境入口的間接光，存成 light/*.bin.gz。

  python docs/demos/floor-043/tools/bake_light.py          重新產生
  python docs/demos/floor-043/tools/bake_light.py --check  只核對，內容過期時以 1 結束
  兩者都可以在後面列出機位，例如 F01 W03，只處理這幾個。

改動這些地方的地形、大型植物、材質顏色、日照或入口鏡頭後要重新產生，否則回光仍是舊的。
計算沿用網頁本身的程式，所以存檔與當場計算逐位相同。
"""
import base64
import gzip
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from ab_gate import ROOT, serve
from playwright.sync_api import sync_playwright

OUT = Path(__file__).resolve().parent.parent / 'light'
VIEWS = ['F01', 'F06', 'F07', 'F08', 'F09', 'W01', 'W02', 'W03', 'W04', 'W05']
SINGLE = ['W04', 'W05']
HOOK = '''(()=>{window.__light=[];window.floor43Bake=(key,o)=>{let s='';
for(const k of ['smooth','moment','daylight'])for(const b of o[k])s+=String.fromCharCode(b);
window.__light.push([key,btoa(s)])}})()'''


def main():
    check = '--check' in sys.argv
    server, stale = serve(ROOT), []
    with sync_playwright() as p:
        for view in [v for v in sys.argv[1:] if v in VIEWS] or VIEWS:
            browser = p.chromium.launch(channel='msedge', args=['--use-angle=default', '--ignore-gpu-blocklist'])
            page = browser.new_page(viewport={'width': 1280, 'height': 720})
            page.set_default_timeout(150000)
            page.add_init_script(HOOK)
            page.goto(f'http://127.0.0.1:{server.server_address[1]}/docs/demos/floor-043/?quality=high#{view}', wait_until='commit')
            page.wait_for_function("window.floor43&&document.getElementById('loading')?.hidden&&!floor43.pending", polling=200)
            # 火境和風境晝夜共用一份。
            if view not in SINGLE:
                page.evaluate("document.getElementById('sun').click()")
                page.wait_for_function('__light.length>1', polling=200)
            # 有些機位一開場就是日暮，由鍵值判斷是哪一份。
            for key, data in page.evaluate('__light')[:2]:
                dusk = 'dusk' if key.startswith(f'{view}-true') and view not in SINGLE else 'day'
                raw, path = base64.b64decode(data), OUT / f'{view}-{dusk}.bin.gz'
                assert key.startswith(view + '-'), key
                same = path.exists() and gzip.decompress(path.read_bytes()) == raw
                print(view, dusk, 'same' if same else 'STALE' if check else 'written', flush=True)
                if same:
                    continue
                stale.append(path.name)
                if not check:
                    OUT.mkdir(exist_ok=True)
                    path.write_bytes(gzip.compress(raw, 9, mtime=0))
            browser.close()
    server.shutdown()
    return int(check and bool(stale))


if __name__ == '__main__':
    sys.exit(main())
