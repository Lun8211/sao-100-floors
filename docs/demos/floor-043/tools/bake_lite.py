"""預先計算望遠鏡和小動物的遠處輕量網格，存成 light/lite.bin.gz。

  python docs/demos/floor-043/tools/bake_lite.py          重新產生
  python docs/demos/floor-043/tools/bake_lite.py --check  只核對，內容過期時以 1 結束

props/ 裡的模型、herd.js、mend.js 或 weld.js 改動後要重新產生。外形最多偏離六毫米，十八米外才使用。
"""
import base64
import gzip
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from ab_gate import ROOT, serve
from playwright.sync_api import sync_playwright

OUT = Path(__file__).resolve().parent.parent / 'light/lite.bin.gz'
WORK = '''async (names) => {
  const T = await import('/docs/demos/floor-041/three.module.min.js');
  const { forge } = await import('/docs/demos/floor-043/forge.js');
  const { thin } = await import('/docs/demos/floor-043/tools/thin.js');
  const out = {};
  for (const name of names) {
    const { parts, instanced } = await forge(name);
    out[name] = [...parts, ...instanced].map(({ geo }) => {
      const g = new T.BufferGeometry();
      for (const [k, a] of Object.entries(geo.attributes))
        g.setAttribute(k, new T.BufferAttribute(a.array, a.size, a.normalized));
      if (geo.index) g.setIndex(new T.BufferAttribute(geo.index, 1));
      const faces = geo.groups.length > 1 ? null : thin(g, 0.006);
      if (!faces) return null;
      const bytes = [];
      let last = 0;
      for (const v of faces) {
        const d = v - last;
        let z = d < 0 ? (-d - 1) * 2 + 1 : d * 2;
        last = v;
        while (z > 127) { bytes.push((z & 127) | 128); z >>>= 7; }
        bytes.push(z);
      }
      let s = '';
      for (const b of bytes) s += String.fromCharCode(b);
      return [g.attributes.position.count, geo.index ? geo.index.length : 0, faces.length, btoa(s)];
    });
  }
  return out;
}'''


def main():
    import json

    check, server, done = '--check' in sys.argv, serve(ROOT), {}
    with sync_playwright() as p:
        browser = p.chromium.launch(channel='msedge')
        page = browser.new_page()
        page.set_default_timeout(170000)
        page.goto(f'http://127.0.0.1:{server.server_address[1]}/docs/demos/floor-043/tools/', wait_until='commit')
        names = page.evaluate("import('/docs/demos/floor-043/forge.js').then((m) => m.names)")
        # 分成幾頁同時算。
        pages = [browser.new_page() for _ in range(5)]
        for q in pages:
            q.set_default_timeout(170000)
            q.goto(page.url, wait_until='commit')
        for i, q in enumerate(pages):
            q.evaluate('([f, n]) => { window.job = eval(f)(n) }', [f'({WORK})', names[i::len(pages)]])
        for q in pages:
            done |= q.evaluate('job')
        browser.close()
    server.shutdown()
    table, body = {}, b''
    for name in names:
        table[name] = []
        for row in done[name]:
            if row:
                table[name].append([*row[:3], len(body)])
                body += base64.b64decode(row[3])
            else:
                table[name].append(None)
    raw = json.dumps(table, separators=(',', ':')).encode() + b'\n' + body
    same = OUT.exists() and gzip.decompress(OUT.read_bytes()) == raw
    if not same and not check:
        OUT.write_bytes(gzip.compress(raw, 9, mtime=0))
    print('lite', 'same' if same else 'STALE' if check else 'written', len(raw), OUT.stat().st_size if OUT.exists() else 0)
    return int(check and not same)


if __name__ == '__main__':
    sys.exit(main())
