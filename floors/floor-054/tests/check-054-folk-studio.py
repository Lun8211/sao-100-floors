# MIT · ai_assisted: true · human_reviewed: true
"""F054 居民造型棚拍：同一台正交攝影機拍任何一棵 docs 樹的演員，做舊模／新模同角度對照。Requires Playwright and Chromium, not used in production.

不改遊戲檔：伺服器在記憶體裡多回一頁 /__studio.html，頁內直接匯入那棵樹的 actors.js，
用遊戲自己的蒙皮、材質與表情在素色底上算圖；沒有街景、天候與後製，所以顏色不等於遊戲畫面，只比造型。
每張圖同時記下算圖方式、看得見的網格、每個角度的繪製次數與三角面。

    python check-054-folk-studio.py --gpu --out <目錄> --tag new                      # 這棵樹，新造型
    python check-054-folk-studio.py --gpu --out <目錄> --tag old --docs <原版 docs>   # 原版，同一組鏡位
    python check-054-folk-studio.py --gpu --out <目錄> --tag fallback --look original # 這棵樹指定原造型

檢查（任何一項不成立就以非零結束）：--gpu 時實際算圖必須是 ANGLE D3D11 的顯卡；頁面沒有錯誤訊息；
每張圖不是一片底色；--expect sculpt 時每位演員都是精雕造型且只有一個看得見的網格。
"""
import argparse
import json
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

HERE = Path(__file__).resolve().parent
DOCS = HERE.parents[2] / "docs"
SOFT = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
HARD = ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"]
OFFLINE = ["--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1"]
RENDERER = """()=>{const c=document.createElement('canvas'),g=c.getContext('webgl2')||c.getContext('webgl');if(!g)return 'no webgl';
const e=g.getExtension('WEBGL_debug_renderer_info');return e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER)}"""
# 名稱 → createActor 的種類與來客設定，與遊戲裡建立這個人的參數相同
# （promenade.js 的八條隊伍與南窗、game.js 的旅店掌櫃、homecoming.js 的持盾見習生）。
LANES = [(.95, ['#b9445e', '#5e294d', '#ffa759', '#6a3745'], '#f9d1ad'), (1.01, ['#367e8e', '#18304b', '#eeca64', '#4a3746'], '#e2b08c'),
         (.91, ['#844080', '#40224b', '#f38b5c', '#af643d'], '#cc8865'), (.865, ['#485fb6', '#392451', '#ff8073', '#e5b167'], '#c98f6b'),
         (.89, ['#4d7d71', '#294352', '#f16e51', '#5d3432'], '#f3c9a4'), (.94, ['#b04438', '#6b2141', '#ebbb65', '#443652'], '#efc4a0'),
         (.99, ['#216e8d', '#18284b', '#ffbc52', '#9b6b47'], '#b8795a'), (.84, ['#dd5a35', '#803851', '#f6c881', '#694f45'], '#d9a27c')]
ROLES = {"hemo": ["hemo", None], "baicen": ["baicen", None], "shuo": ["shuo", None], "oak": ["oak", None], "zhou": ["zhou", None],
         "innhost": ["hemo", {"palette": ['#a7483f', '#68273e', '#f2cd74', '#47333a']}],
         "window": ["shuo", {"palette": ['#267095', '#242d53', '#ffae5a', '#864432'], "height": .938}],
         "trainee": ["zhou", {"trainee": True, "palette": ['#364e77', '#172345', '#d5bf76', '#6c472c']}],
         **{f"guest{i}": ["hemo" if i in (0, 3, 4, 6) else "baicen", {"palette": p, "height": h, "look": i, "skin": k}] for i, (h, p, k) in enumerate(LANES)}}
# 鏡位：對準的骨頭（None 為腳下原點）、相對位移 x,y、寬、高（公尺）、每公尺像素、仰角。
VIEWS = {"full": [None, 0, 1.02, 1.2, 2.15, 420, 0], "head": ["Head", 0, .06, .46, .5, 1100, 0],
         "right-hand": ["RightHand", 0, -.05, .36, .4, 1400, 0], "left-hand": ["LeftHand", 0, -.05, .36, .4, 1400, 0],
         "palm": ["LeftHand", 0, -.06, .3, .3, 1800, -35], "hem": [None, 0, .42, 1.0, .75, 800, 0],
         "sole": ["RightFoot", .09, -.02, .6, .36, 1300, -40]}
PAGE = """<!doctype html><meta charset="utf-8"><title>F054 studio</title><style>html,body{margin:0;background:#888}canvas{display:block}</style>
<script type="importmap">{"imports":{"three":"./demos/floor-041/three.module.min.js"}}</script><canvas id="studio"></canvas>
<script type="module">
import * as T from 'three';
const q=new URLSearchParams(location.search);
// 原版的樹沒有 folk.js；由伺服器告知，避免 404 被當成頁面錯誤。
const folk=__FOLK__?await import('./demos/floor-054/folk.js'):null;
if(q.get('look')==='original')folk?.selectFolk('original');
const {createActor}=await import('./demos/floor-054/actors.js');
const renderer=new T.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:true,preserveDrawingBuffer:true});
renderer.setPixelRatio(1);renderer.setScissorTest(true);renderer.info.autoReset=false;
const scene=new T.Scene();scene.background=new T.Color('#dcd6cc');
// 與遊戲街上白天相同的天光、日光與色調映射；日光跟著鏡頭轉，每個角度受光一致。原造型是受光材質，沒有燈會全黑。
renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.02;
const sun=new T.DirectionalLight(0xffefd9,2.32);scene.add(new T.HemisphereLight(0xd3eeff,0xbc8262,1.23),sun,sun.target);
const STATES={rest:{sheathed:true},talk:{sheathed:true,talk:true},walk:{sheathed:true,speed:1},slow:{sheathed:true,speed:.34}};
let actor=null;
window.shoot=({kind,guest,pose,seconds,yaws,view,gear,face})=>{
  if(actor){scene.remove(actor.root);actor.dispose?.()}
  actor=createActor(kind,guest?{...guest}:null);
  if(gear)actor.equip(gear);
  scene.add(actor.root);
  for(let i=0;i<=Math.round(seconds*60);i++)actor.update(.6+i/60,1/60,STATES[pose]);
  if(face)actor.face?.(face);
  scene.updateMatrixWorld(true);
  const [anchor,dx,dy,w,h,ppm,pitch]=view,focus=new T.Vector3();
  if(anchor)actor.root.getObjectByName(anchor).getWorldPosition(focus);
  focus.x+=dx;focus.y+=dy;
  const W=Math.round(w*ppm),H=Math.round(h*ppm),cam=new T.OrthographicCamera(-w/2,w/2,h/2,-h/2,.1,30),p=pitch*Math.PI/180;
  renderer.setSize(W*yaws.length,H,false);renderer.info.reset();
  yaws.forEach((yaw,i)=>{
    const a=yaw*Math.PI/180;
    cam.position.set(focus.x+9*Math.sin(a)*Math.cos(p),focus.y+9*Math.sin(p),focus.z+9*Math.cos(a)*Math.cos(p));cam.lookAt(focus);
    sun.target.position.copy(focus);sun.position.set(focus.x+10*Math.sin(a-.6),focus.y+12,focus.z+10*Math.cos(a-.6));sun.target.updateMatrixWorld();
    renderer.setViewport(i*W,0,W,H);renderer.setScissor(i*W,0,W,H);renderer.render(scene,cam);
  });
  const meshes=[];actor.root.traverse(o=>{if(o.isMesh&&o.visible)meshes.push(o.name||o.type)});
  // 畫面是不是只有底色、主體是不是沒受光的黑影：取樣比對。
  const gl=renderer.getContext(),px=new Uint8Array(4*W*yaws.length),seen=new Map(),lum=[];
  for(const y of [.2,.35,.5,.65,.8]){gl.readPixels(0,Math.round(H*y),W*yaws.length,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
    for(let i=0;i<px.length;i+=16){const k=px[i]>>3<<10|px[i+1]>>3<<5|px[i+2]>>3;seen.set(k,(seen.get(k)||0)+1);lum.push([k,(.2126*px[i]+.7152*px[i+1]+.0722*px[i+2])/255])}}
  const ground=[...seen].sort((a,b)=>b[1]-a[1])[0][0],body=lum.filter(s=>s[0]!==ground);
  return {folk:actor.root.userData.folk??'original',meshes,calls:renderer.info.render.calls/yaws.length,triangles:renderer.info.render.triangles/yaws.length,
    tones:seen.size,light:+(body.reduce((a,s)=>a+s[1],0)/Math.max(1,body.length)).toFixed(3),size:[W*yaws.length,H]};
};
window.ready=true;
</script>"""


class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path.split("?")[0] != "/__studio.html":
            return super().do_GET()
        has = (Path(self.directory) / "demos/floor-054/folk.js").is_file()
        body = PAGE.replace("__FOLK__", "true" if has else "false").encode("utf8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--gpu", action="store_true", help="ANGLE D3D11；實際是軟體算圖就立刻停")
    parser.add_argument("--docs", type=Path, default=DOCS, help="要拍的 docs 目錄，預設是這棵樹")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--tag", default="new", help="檔名開頭，例如 old、new、fallback")
    parser.add_argument("--look", choices=["sculpt", "original"], default="sculpt")
    parser.add_argument("--expect", choices=["sculpt", "original", "any"], default="any")
    parser.add_argument("--cast", default="hemo,baicen")
    parser.add_argument("--poses", default="rest")
    parser.add_argument("--views", default="full,head")
    parser.add_argument("--yaws", default="0,45,90,180")
    parser.add_argument("--seconds", type=float, default=2.6)
    parser.add_argument("--gear", default="", help="逗號分隔，例如 shawl")
    parser.add_argument("--face", default="", help="例如 blink=0,smile=1")
    args = parser.parse_args()
    from playwright.sync_api import sync_playwright
    args.out.mkdir(parents=True, exist_ok=True)
    docs = args.docs.resolve()
    server = ThreadingHTTPServer(("127.0.0.1", 0), lambda *a: Handler(*a, directory=str(docs)))
    Thread(target=server.serve_forever, daemon=True).start()
    yaws = [float(v) for v in args.yaws.split(",")]
    gear = {k: True for k in args.gear.split(",") if k} or None
    face = {k: float(v) for k, v in (p.split("=") for p in args.face.split(",") if p)} or None
    problems, shots = [], []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=(HARD if args.gpu else SOFT) + OFFLINE)
        page = browser.new_page(viewport={"width": 1280, "height": 800})
        page.on("pageerror", lambda e: problems.append("pageerror " + str(e)))
        page.on("console", lambda m: problems.append("console " + m.text) if m.type == "error" else None)
        page.goto(f"http://127.0.0.1:{server.server_address[1]}/__studio.html?look={args.look}")
        renderer = page.evaluate(RENDERER)
        print("renderer", renderer, flush=True)
        if args.gpu and ("SwiftShader" in renderer or "Direct3D11" not in renderer):
            raise SystemExit("STOP 不是顯卡 ANGLE D3D11：" + renderer)
        page.wait_for_function("window.ready===true", timeout=60000)
        for name in args.cast.split(","):
            kind, guest = ROLES[name]
            for pose in args.poses.split(","):
                for view in args.views.split(","):
                    info = page.evaluate("a=>shoot(a)", {"kind": kind, "guest": guest, "pose": pose, "seconds": args.seconds,
                                                         "yaws": yaws, "view": VIEWS[view], "gear": gear, "face": face})
                    file = args.out / f"{args.tag}-{name}-{pose}-{view}.png"
                    page.set_viewport_size({"width": max(320, info["size"][0]), "height": max(240, info["size"][1])})
                    page.locator("#studio").screenshot(path=str(file))
                    info.update(role=name, pose=pose, view=view, file=file.name)
                    shots.append(info)
                    if info["tones"] < 6:
                        problems.append(f"{file.name} 幾乎只有底色")
                    if info["light"] < .06:
                        problems.append(f"{file.name} 主體幾乎全黑（亮度 {info['light']}），沒有受光")
                    if args.expect != "any" and info["folk"] != args.expect:
                        problems.append(f"{name} 是 {info['folk']}，預期 {args.expect}")
                    if args.expect == "sculpt" and info["meshes"] != ["Folk_Skin"]:
                        problems.append(f"{name} 看得見的網格 {info['meshes']}")
                    print(file.name, info["folk"], "calls", info["calls"], "triangles", info["triangles"], flush=True)
        browser.close()
    server.shutdown()
    report = {"docs": str(docs), "tag": args.tag, "look": args.look, "gpu": args.gpu, "renderer": renderer, "yaws": yaws,
              "gear": gear, "face": face, "shots": shots, "problems": problems}
    (args.out / f"{args.tag}-studio.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf8")
    if problems:
        print("\n".join(problems))
        sys.exit(1)
    print(f"ok {len(shots)} shots")


if __name__ == "__main__":
    main()
