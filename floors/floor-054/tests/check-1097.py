"""Run python check-1097.py GAME OUTPUT during after on an RTX 5080. Uses the existing check-demo walk and isolated tabs.
Reads summary fields from a fresh test database. No writes to saves by the probe.
MIT · ai_assisted: true · human_reviewed: true
"""
import argparse,importlib.util,sys
from functools import partial
from pathlib import Path
from threading import Thread
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from playwright.sync_api import sync_playwright
class Server(ThreadingHTTPServer):
    request_queue_size=128
    daemon_threads=True
class Quiet(SimpleHTTPRequestHandler):
    protocol_version='HTTP/1.1'
    def log_message(self,*args):pass
class AtConclusion(Exception):pass
def wait(p,condition):
    p.wait_for_function("()=>{const d=JSON.parse(document.querySelector('#world')?.dataset.metrics||'{}');return "+condition+"}",timeout=30000)
def stats(p):
    return p.evaluate("""async()=>await new Promise((ok,bad)=>{
     const open=indexedDB.open('aincrad-save');open.onerror=bad;
     open.onsuccess=()=>{const db=open.result;const r=db.transaction('saves','readonly').objectStore('saves').get('main');
     r.onsuccess=()=>{const d=typeof r.result==='string'?JSON.parse(r.result):r.result;const w=d.floor054_world;db.close();
     ok([w.checkpoint,d.progression.resume.safe_point,w.raidSize??null,w.result?.size??null,d.progression.cleared_bosses.includes(54),d.player.col])};
     r.onerror=bad}})""")
def renderer(p):
    name=p.evaluate("""()=>{const g=document.createElement('canvas').getContext('webgl2');return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}""")
    print('RENDERER',name,flush=True);assert 'RTX 5080' in name
def hold(p,key,expr):
    p.keyboard.down(key)
    try:wait(p,expr)
    finally:p.keyboard.up(key)
def south_gate(a,out):
    # Use the normal controls and the rendered camera, including the damping
    # period at the end of the walk. No save writes or coordinate injection.
    a.evaluate("""()=>{window.gateEyes=[];function record(){
      const d=JSON.parse(document.querySelector('#world').dataset.metrics)
      if(d.zone==='boss'&&d.eye)gateEyes.push([d.frame,d.z,d.eye[2]])
      if(window.gateRecording)requestAnimationFrame(record)
    }window.gateRecording=true;record()}""")
    for i,(key,expr) in enumerate([('s','d.z>11'),('s','d.z>13'),('s','d.z>15.5'),
                                   ('s','d.z>=17.99'),('w','d.z<10.3'),('s','d.z>15.5')]):
        hold(a,key,expr)
        a.wait_for_timeout(425)
        d=a.evaluate("()=>JSON.parse(document.querySelector('#world').dataset.metrics)")
        print("South",i,d['z'],d.get('eye'),d.get('action'),flush=True)
        a.screenshot(path=out/f'south-{i}.jpg',quality=95)
        if i in (2,3,5):assert d['action']=='exit'
        if i==3:
            for j,(key,angle) in enumerate([('ArrowRight','d.yaw<-.36'),('ArrowRight','d.yaw<-.72'),
                                            ('ArrowRight','d.yaw<-1.1'),('ArrowLeft','d.yaw>.5')]):
                hold(a,key,angle)
                wait(a,"d.action==='exit'")
                a.screenshot(path=out/f'turn-{j}.jpg',quality=95)
            a.keyboard.press('r')
            wait(a,"Math.abs(d.yaw)<.001")
        if i==4:assert d.get('action')!='exit'
    eyes=a.evaluate("()=>{window.gateRecording=false;return gateEyes}")
    if eyes:
        print('South frames',len(eyes),'max camera Z',max(e[2] for e in eyes),flush=True)
        assert max(e[2] for e in eyes)<18.45
        assert max(e[1] for e in eyes)>=17.99
def prep_a(p):
    a=p.context.new_page();renderer(a);a.goto(p.url)
    wait(a,"d.frame>=4 && d.zone==='tower' && d.goal==='bronze'")
    coord=a.evaluate("()=>{let d=JSON.parse(document.querySelector('#world').dataset.metrics);return [d.x,d.z]}")
    print('A started in tower',coord,flush=True)
    if coord[1]>0:
        hold(a,'w','d.z<=4')
        hold(a,'d','d.x>=3.2')
        hold(a,'w','d.z<=-9.1')
        hold(a,'a','d.x<=-3.3')
        hold(a,'w','d.z<=-17.85')
        hold(a,'d','d.x>=1.2')
    hold(a,'w','d.z<=-31.7')
    wait(a,"d.action==='bronze'")
    a.keyboard.press('f')
    a.locator('#dialog[open] #answers button',has_text='雙人').wait_for()
    print('A+B both at choice',stats(a),flush=True)
    p.bring_to_front()
    return a
def enter_two(a):
    a.bring_to_front()
    a.locator('#dialog[open] #answers button',has_text='雙人').click()
    wait(a,"d.zone==='boss' || document.querySelector('#toast')?.innerText?.includes('已同步')")
    print('A chose duo',stats(a),flush=True)
class Routed:
    def __init__(self,p,mode,out):
        self.p=p;self.mode=mode;self.out=out;self.a=None;self.keyboard=self
        self.down=p.keyboard.down;self.up=p.keyboard.up
    def __getattr__(self,n):return getattr(self.p,n)
    def press(self,key,**kwargs):
        p=self.p
        if key=='f' and self.a is None and p.locator('#dialog[open] #answers button',has_text='六人小隊').count():
            self.a=prep_a(p)
            self.a.screenshot(path=self.out/'door.jpg')
            p.locator('#dialog[open] #answers button',has_text='六人小隊').click()
            wait(p,"d.zone==='boss'")
            print('B entered six',stats(p),flush=True)
            assert stats(p)==['entry','entry',6,None,False,0]
            if self.mode=='during':
                enter_two(self.a)
                assert stats(p)==['entry','entry',2,None,False,0]
                south_gate(self.a,self.out)
                wait(self.a,"d.action==='exit'")
                p.bring_to_front()
            return
        p.keyboard.press(key,**kwargs)
    def wait_for_selector(self,selector,*args,**kwargs):
        v=self.p.wait_for_selector(selector,*args,**kwargs)
        if self.a and selector=='dialog[open]':
            raise AtConclusion()
        return v
def run(pw,origin,mode,game,out):
    spec=importlib.util.spec_from_file_location('demo',game/'floors/floor-054/tests/check-demo.py')
    demo=importlib.util.module_from_spec(spec);spec.loader.exec_module(demo)
    options=argparse.Namespace(**dict.fromkeys('shops_only parade lake_only cross relay stairs encore bait vista compact'.split(),False))
    with pw.chromium.launch(args=['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']) as browser:
        ctx=browser.new_context(viewport={'width':865,'height':495})
        ctx.on('requestfailed',lambda r:print('REQUEST FAILED',r.failure,flush=True))
        p=ctx.new_page();renderer(p)
        out.mkdir(exist_ok=True)
        q=Routed(p,mode,out)
        try:
            demo.play(q,origin,'none',None,'raid',False,None,'after',options)
            raise AssertionError('Did not reach the expected end-of-battle dialog')
        except AtConclusion:
            p.wait_for_timeout(300)
            print('B after battle',stats(p),p.locator('#speaker').inner_text(),p.locator('#text').inner_text().replace('\n',' ')[:150],flush=True)
            p.screenshot(path=out/(mode+'-battle.jpg'),quality=95)
            expected=['clear','clear',6,6,True,1200]
            assert stats(p)==expected and '討伐完成' in p.locator('#speaker').inner_text()
            if mode=='after':
                enter_two(q.a)
            else:
                q.a.bring_to_front()
                wait(q.a,"d.action==='exit'")
                q.a.screenshot(path=out/'retreat.jpg',quality=95)
                q.a.keyboard.press('f')
            wait(q.a,"d.clear && d.goal==='return' && !d.boss")
            q.a.screenshot(path=out/('sync-'+mode+'.jpg'),quality=95)
            print('A synchronized',stats(q.a),flush=True)
            assert stats(q.a)==expected
            p.bring_to_front()
            p.reload(wait_until='load')
            wait(p,"d.frame>=12 && d.zone==='boss'")
            state=p.evaluate("()=>{const d=JSON.parse(document.querySelector('#world').dataset.metrics);return [d.zone, d.goal, d.boss, d.raid?.size, d.x,d.z]}")
            print('B reloaded',mode,stats(p),state,flush=True)
            p.screenshot(path=out/('reload-'+mode+'.jpg'),quality=95)
            assert stats(p)==expected and state[:3]==['boss','return',None]
            print('PASS #1097',mode,flush=True)
        except Exception:
            p.screenshot(path=out/('failure-'+mode+'.jpg'))
            if q.a:q.a.screenshot(path=out/('failure-A-'+mode+'.jpg'))
            raise
        finally:ctx.close()
if __name__=='__main__':
    game=Path(sys.argv[1]).resolve();out=Path(sys.argv[2]).resolve()
    with Server(('127.0.0.1',0),partial(Quiet,directory=str(game/'docs'))) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        assert sys.argv[3:] and all(m in ('during','after') for m in sys.argv[3:])
        try:
            for mode in sys.argv[3:]:run(pw,f'http://127.0.0.1:{server.server_port}',mode,game,out)
        finally:server.shutdown()
