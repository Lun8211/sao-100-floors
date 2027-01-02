import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createStatusHud, hpView, levelView, effectsKey, quickLabel, titlePlace, shouldFold, colorVars, DEFAULT_LABELS } from '../status-hud.js';
import { createMenuPages } from '../pages.js';
import { createHudFrame, buildHudFrame, roundButton, iconShapes, skillCell, nextHero, THUMB_EVENTS, DEFAULT_KEYS } from '../frame.js';

// A small stand-in for the DOM: enough for the parts this module builds. It has no innerHTML, so writing it fails a test.
const camel = s => s.replace(/-(.)/g,(_,c) => c.toUpperCase());
class Style { setProperty(k,v) { this[k] = String(v); } removeProperty(k) { delete this[k]; } }
class Target {
  heard = [];
  addEventListener(type,fn) { this.heard.push([type,fn]); }
  removeEventListener(type,fn) { this.heard = this.heard.filter(h => h[0] !== type || h[1] !== fn); }
  fire(type,event = {}) { for (const [t,fn] of [...this.heard]) if (t === type) fn(event); }
}
class El extends Target {
  constructor(tag) { super(); this.tagName = tag.toUpperCase(); this.children = []; this.dataset = {}; this.style = new Style();
    this.attrs = {}; this.hidden = false; this._text = ''; this.className = ''; const self = this;
    this.classList = {toggle(c,on) { const s = new Set(self.className.split(' ').filter(Boolean)); (on ?? !s.has(c)) ? s.add(c) : s.delete(c); self.className = [...s].join(' '); },
      add(c) { this.toggle(c,true); }, remove(c) { this.toggle(c,false); }, contains(c) { return self.className.split(' ').includes(c); }}; }
  set innerHTML(v) { throw Error('innerHTML: '+v); }
  get textContent() { return this._text+this.children.map(c => c.textContent).join(''); }
  set textContent(v) { this._text = String(v); this.children = []; }
  get firstChild() { return this.children[0]; } get lastChild() { return this.children.at(-1); } get firstElementChild() { return this.children[0]; }
  adopt(n) { const node = typeof n === 'string' ? Object.assign(new El('#text'),{_text:n}) : n; node.remove(); node.parent = this; return node; }
  append(...n) { for (const c of n) { const node = this.adopt(c); this.children.push(node); } }
  prepend(n) { const node = this.adopt(n); this.children.unshift(node); }
  before(...n) { for (const c of n) { const node = this.parent.adopt(c); this.parent.children.splice(this.parent.children.indexOf(this),0,node); } }
  replaceChildren(...n) { this.children = []; this._text = ''; this.append(...n); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this); this.parent = null; }
  setAttribute(k,v) { this.attrs[k] = v; if (k === 'class') this.className = v; else if (k === 'id') this.id = v; else if (k === 'hidden') this.hidden = true;
    else if (k.startsWith('data-')) this.dataset[camel(k.slice(5))] = v; }
  getAttribute(k) { return this.attrs[k]; } hasAttribute(k) { return k in this.attrs; } removeAttribute(k) { delete this.attrs[k]; }
  matches(sel) { const [,tag,id,cls,attr,value] = sel.match(/^([\w-]*)(?:#([\w-]+))?(?:\.([\w-]+))?(?:\[([\w-]+)(?:=([\w-]+))?\])?$/);
    return (!tag || this.tagName === tag.toUpperCase()) && (!id || this.id === id) && (!cls || this.classList.contains(cls))
      && (!attr || (attr in this.attrs && (value === undefined || this.attrs[attr] === value))); }
  get all() { return this.children.flatMap(c => [c,...c.all]); }
  querySelectorAll(sel) { return sel.split(' ').reduce((from,one) => from.flatMap(n => n.all.filter(c => c.matches(one))),[this]); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
  setPointerCapture() {} getBoundingClientRect() { return {left:0,top:0,width:120,height:120}; }
  get offsetWidth() { return 0; }
}
function doc() {
  const page = new El('html'), meta = new El('meta'), body = new El('body');
  meta.setAttribute('name','viewport');
  meta.content = 'width=device-width';
  page.append(meta,body);
  return Object.assign(new Target(),{documentElement:page,body,meta,defaultView:new Target(),createElement:t => new El(t),createElementNS:(_,t) => new El(t),
    querySelector:s => page.querySelector(s)});
}

test('views stay pure and clamp', () => {
  assert.equal(hpView(null),null);
  assert.deepEqual(hpView({now:20,max:100}),{text:'20',share:.2,low:true});
  assert.equal(hpView({now:120,max:100}).share,1);
  assert.deepEqual(levelView({level:3,exp:5,need:10}),{title:'Lv.3',detail:'5 / 10',share:.5});
  assert.equal(levelView({level:9,exp:0,need:0}).detail,DEFAULT_LABELS.max);
  assert.equal(effectsKey([{id:'poison',left:3},{id:'haste',left:1}]),'poison3,haste1');
  assert.equal(quickLabel({name:'藥水',count:2,left:0,slot:1}),'1 藥水 ×2');
  assert.equal(titlePlace({name:'ab',x:.5,y:.2,age:.5}).opacity,'1');
  assert.equal(shouldFold({ready:true,status:'',chosen:null,fighting:true,fought:11,after:10}),true);
  assert.equal(shouldFold({ready:true,status:'',chosen:false,fighting:true,fought:11,after:10}),false);
  assert.equal(shouldFold({ready:true,status:'載入中',chosen:true,fighting:false,fought:0,after:10}),false);
});

test('builds its own sh-* parts with the floor name, labels and colours, and draws state', () => {
  const d = doc(), used = [];
  const hud = createStatusHud({document:d,name:'85F',labels:{currency:'珂爾'},colors:{accent:'#f00'},send:e => used.push(e),foldKey:''});
  const root = d.body.children[0];
  assert.equal(root.className,'sh-root');
  assert.equal(root.dataset.floor,'85F');
  assert.equal(root.style['--sh-accent'],'#f00');
  assert.equal(root.style['--sh-hp-low'],'#f0645a');
  assert.ok(root.children.every(c => c.className.startsWith('sh-')));
  hud.render({place:'某地',objective:'去北方',warning:'小心',hp:{now:10,max:100},growth:{level:2,exp:1,need:4},
    quick:[{id:'p',name:'藥水',count:3,slot:1}],wallet:50,effects:[{id:'poison',name:'中毒',glyph:'毒',left:4,share:.5,text:'扣血'}],
    combat:{count:3,left:.5,numbers:[{id:1,value:12,x:.5,y:.5,age:0}],foes:[{id:'a',name:'狼',level:5,share:.4,x:.1,y:.2,named:true}]}});
  const {nodes} = hud;
  assert.equal(nodes.place.textContent,'某地');
  assert.equal(nodes.objective.textContent,'去北方\n小心');
  assert.equal(nodes.hp.hidden,false);
  assert.ok(nodes.hp.classList.contains('low'));
  assert.equal(nodes.level.querySelector('b').textContent,'Lv.2');
  assert.equal(nodes.quick.querySelector('b').textContent,'50 珂爾');
  assert.equal(nodes.effects.children.length,1);
  assert.equal(nodes.foes.children[0].firstChild.textContent,'Lv.5 狼');
  assert.equal(nodes.combo.hidden,false);
  assert.equal(nodes.hits.children.length,1);
  nodes.quick.children.find(c => c.dataset.item === 'p').onpointerdown();
  assert.deepEqual(used,[{id:'item.use',item:'p'}]);
  hud.render({hp:null,combat:null,quick:[],wallet:0,effects:[]});
  assert.equal(nodes.hp.hidden,true);
  assert.equal(nodes.foes.children.length,0);
  assert.equal(nodes.hits.children.length,0);
  assert.equal(nodes.quick.hidden,true);
});

test('uses nodes a floor hands over and builds nothing for them', () => {
  const d = doc(), hp = new El('div');
  hp.append(new El('span'),new El('i'),new El('b'));
  const nodes = Object.fromEntries(['place','objective','message','hints','level','effects','quick','foes','hits','combo','skillName'].map(p => [p,new El('div')]));
  nodes.level.append(new El('b'),new El('i'),new El('small'));
  nodes.quick.append(new El('b'));
  nodes.combo.append(new El('b'),new El('i'));
  const hud = createStatusHud({document:d,nodes:{...nodes,hp},foldKey:''});
  assert.equal(d.body.children.length,0,'no root is made when every part is given');
  hud.render({hp:{now:80,max:100}});
  assert.equal(hp.querySelector('b').textContent,'80');
  assert.equal(hp.querySelector('i').style['--left'],'0.8');
});

test('hints fold after the set seconds of fighting and unfold when it ends', () => {
  const d = doc(), hud = createStatusHud({document:d,foldKey:'',foldAfter:2});
  hud.render({ready:true,hints:['WASD'],combat:{foes:[{id:'a',name:'x',level:1,share:1,x:0,y:0}]}});
  hud.tick(1);
  assert.equal(hud.nodes.hints.classList.contains('folded'),false);
  hud.tick(1.5);
  assert.equal(hud.nodes.hints.classList.contains('folded'),true);
  hud.render({combat:null});
  hud.tick(.1);
  assert.equal(hud.nodes.hints.classList.contains('folded'),false);
});

test('with foldRead the hints stay folded once they have been read, and the fold key opens them for good', () => {
  const keys = [], d = Object.assign(doc(),{defaultView:{addEventListener:(type,call) => keys.push(call),removeEventListener() {}}});
  const hud = createStatusHud({document:d,foldRead:3}), folded = () => hud.nodes.hints.classList.contains('folded');
  hud.tick(9);
  assert.equal(folded(),false,'loading does not count');
  hud.render({ready:true,hints:['WASD']});
  hud.tick(2); assert.equal(folded(),false);
  hud.tick(1.5); assert.equal(folded(),true);
  const fight = on => { hud.render({combat:on ? {foes:[{id:'a',name:'x',level:1,share:1,x:0,y:0}]} : null}); hud.tick(.1); };
  fight(true); fight(false); assert.equal(folded(),true,'the end of a fight does not open them');
  keys[0]({code:'KeyH'}); assert.equal(folded(),false);
  fight(true); assert.equal(folded(),false,'opened by hand they stay open');
  keys[0]({code:'KeyH'}); assert.equal(folded(),true);
});

test('menu pages build the bag and the log and send menu events', () => {
  const d = doc(), sent = [];
  const pages = createMenuPages({document:d,send:e => sent.push(e)});
  const bag = pages.bag({tabs:[{id:'all',name:'全部',count:1}],sorts:[{id:'new',name:'新'}],list:[{id:'p',name:'藥水',count:2}],
    selected:{id:'p',name:'藥水',count:2,use:true,text:'回復'},slots:[{n:1,key:'Z',name:'藥水',count:2,id:'p'}],empty:'空',sort:'new',tab:'all'});
  assert.equal(bag.className,'mbag');
  const use = bag.children[3].children.find(c => c.attrs['aria-label'] === '操作').children[0];
  use.onclick();
  assert.deepEqual(sent.at(-1),{id:'menu.use',item:'p'});
  const log = pages.log({objective:'走',sections:[{title:'主線',rows:[]}]});
  assert.equal(log.children.at(-1).textContent,'（目前沒有）');
});

test('a skill button shows seconds, energy or a lock', () => {
  assert.deepEqual(skillCell({left:.5,seconds:3}),{over:'3',left:.5,ready:false,locked:false});
  assert.deepEqual(skillCell({left:0,full:.42}),{over:'42%',left:.5800000000000001,ready:false,locked:false});
  assert.deepEqual(skillCell({left:0,full:1}),{over:'',left:0,ready:true,locked:false});
  assert.equal(skillCell({locked:true}).over,'未學');
});

test('the party switch takes the first hero not playing', () => {
  assert.equal(nextHero([{slot:1,active:true},{slot:2},{slot:3}]).slot,2);
  assert.equal(nextHero([{slot:1,active:true}]),undefined);
  assert.equal(nextHero(undefined),undefined);
});

test('the thumb buttons send the floor-024 events', () => {
  assert.deepEqual(Object.keys(THUMB_EVENTS).sort(),['attack','burst','dash','dodge','main']);
  assert.deepEqual(DEFAULT_KEYS,{dash:'Q',main:'E',guard:'R',burst:'T'});
});

const config = (more = {}) => ({hero:'桐人',place:'尼德拉特',title:'85F　／　清流',loading:'載入中',slots:['board'],asideButtons:[{id:'reset',text:'重設'}],
  keys:{main:'K',burst:'L',guard:'Q'},buttons:[{id:'sound',label:'音樂',icon:'M0 0',toggle:['音樂開','音樂關']},{id:'night',label:'夜晚',icon:'M1 1',pressed:false},
    {id:'atlas',label:'百層塔圖',icon:'M2 2',href:'../../#atlas'},{id:'switch',label:'切換主角',icon:'<circle r="1"/>',party:true,solo:true}],...more});
const css = name => readFileSync(new URL('../'+name,import.meta.url),'utf8').replace(/\/\*[\s\S]*?\*\//g,'');

test('the frame has every part, with the floor names passed in', () => {
  const d = doc(), {status,...nodes} = buildHudFrame(config({document:d}));
  for (const [name,node] of Object.entries({...nodes,...status})) assert.ok(node,name);
  for (const id of ['sound','night','atlas','switch','board','reset']) assert.ok(d.querySelector('#'+id),id);
  assert.equal(nodes.hero.textContent,'桐人');
  assert.equal(nodes.hero.getAttribute('title'),'切換主角');
  assert.equal(status.place.textContent,'尼德拉特');
  assert.equal(d.querySelector('aside.hf strong').textContent,'85F　／　清流');
  assert.equal(nodes.output.textContent,'載入中');
  assert.equal(d.querySelector('[data-act=main] kbd').textContent,'K');
  assert.equal(d.querySelector('[data-act=dash] kbd').textContent,'Q','keys not given keep the default');
  assert.equal(status.hp.hidden,true);
  const count = d.body.children.length;
  assert.equal(buildHudFrame(config({document:d})).hero,nodes.hero,'a second call finds the same nodes');
  assert.equal(d.body.children.length,count);
});

test('round buttons: switch, link, plain and solo', () => {
  const d = doc(), sound = roundButton(d,{id:'sound',icon:'M0',toggle:['開','關'],pressed:false});
  assert.equal(sound.tagName,'LABEL');
  assert.equal(sound.querySelector('button').getAttribute('aria-pressed'),'false');
  assert.equal(sound.querySelector('button').textContent,'關');
  assert.equal(roundButton(d,{id:'a',label:'塔',icon:'M0',href:'x'}).getAttribute('href'),'x');
  assert.equal(roundButton(d,{id:'s',label:'換',icon:'',solo:true}).className,'round hf-solo');
  assert.equal(roundButton(d,{id:'n',label:'夜',icon:'M0',pressed:true}).getAttribute('aria-pressed'),'true');
  assert.equal(roundButton(d,{id:'n',label:'夜',icon:'M0'}).hasAttribute('aria-pressed'),false);
});

test('text from config is never read as markup', () => {
  const bad = '<img src=x onerror=alert(1)>', d = doc();
  const ui = createHudFrame(config({document:d,hero:bad,place:bad,title:bad,loading:bad,labels:{attack:bad,combo:bad},keys:{dash:bad},asideButtons:[{id:'reset',text:bad}]}));
  const hud = createStatusHud({document:d,nodes:ui.nodes.status,foldKey:''});
  ui.render({party:[{slot:1,name:bad,active:true}],prompt:{label:bad},combat:{ready:true,skills:[{slot:'main',name:bad,left:0}]}});
  hud.render({place:bad,objective:bad,message:bad,hints:[bad],effects:[{id:'x',name:bad,glyph:bad,left:1,share:1,text:bad}],
    quick:[{id:'p',name:bad,count:1}],combat:{foes:[{id:'f',name:bad,level:1,share:1,x:0,y:0}],title:{name:bad,x:0,y:0,age:0}}});
  assert.equal(d.querySelector('img'),null);
  assert.equal(ui.nodes.hero.textContent,bad);
  assert.equal(ui.nodes.status.place.textContent,bad);
  assert.deepEqual(iconShapes('M0 0'),[['path',{d:'M0 0'}]]);
  assert.deepEqual(iconShapes('<circle cx="1" r=\'2\' onload="x()"/><script>x()</script><path d="M0" style="a"/>'),[['circle',{cx:'1',r:'2'}],['path',{d:'M0'}]]);
});

test('colours come from config, as variables', () => {
  assert.deepEqual(colorVars('--hf-',{hpLow:'#f00'}),[['--hf-hp-low','#f00']]);
  const d = doc();
  buildHudFrame({document:d,colors:{accent:'#0f0'}});
  assert.equal(d.documentElement.style['--hf-accent'],'#0f0');
  assert.match(css('frame.css'),/var\(--hf-accent,#ffda92\)/);
});

// The agreement with aincrad-hud (issue #355): touch is either/or.
const finger = {pointerId:1,clientX:110,clientY:60};
function press(d, ui) {
  ui.nodes.stick.onpointerdown(finger);
  ui.nodes.stick.onlostpointercapture(finger);
  for (const act of ['attack','dodge','dash','main','burst','guard']) d.querySelector('[data-act='+act+']').onpointerdown(finger);
  ui.nodes.inspect.onclick();
  ui.nodes.hero.onclick();
}
test('by default the frame has the touch keys and the HP bar shows', () => {
  const d = doc(), sent = [], ui = createHudFrame(config({document:d,send:e => sent.push(e.id)}));
  const hud = createStatusHud({document:d,nodes:ui.nodes.status,foldKey:''});
  ui.render({party:[{slot:1,name:'甲',active:true},{slot:2,name:'乙'}]});
  hud.render({hp:{now:5,max:10}});
  press(d,ui);
  for (const id of ['move.right',...Object.values(THUMB_EVENTS),'combat.parry','world.interact','party.select']) assert.ok(sent.includes(id),id);
  assert.equal(ui.nodes.status.hp.hidden,false);
});
test('?hud=shared: the frame sends no touch event and gives up the HP bar', () => {
  const d = doc(), sent = [], ui = createHudFrame(config({document:d,send:e => sent.push(e.id)}));
  const hud = createStatusHud({document:d,nodes:ui.nodes.status,foldKey:''}), bare = createStatusHud({document:d,foldKey:''});
  d.documentElement.dataset.hud = 'shared';
  ui.render({party:[{slot:1,name:'甲',active:true},{slot:2,name:'乙'}]});
  for (const h of [hud,bare]) h.render({hp:{now:5,max:10},growth:{level:2,exp:0,need:5}});
  press(d,ui);
  assert.deepEqual(sent,[]);
  assert.equal(ui.nodes.status.hp.hidden,true);
  assert.equal(bare.nodes.hp.hidden,true);
  assert.equal(bare.nodes.level.hidden,false,'the rest of the status stays');
  assert.match(css('frame.css'),/\[data-hud=shared\] :is\(#hp,#stick,#hero,#combat,#inspect,#minimap,\.hf-solo\)\{display:none\}/);
});
test('no file of the module names a node of aincrad-hud or imports it', () => {
  const files = readdirSync(new URL('../',import.meta.url)).filter(f => /\.(js|css)$/.test(f));
  assert.ok(files.length >= 6);
  for (const f of files) {
    const code = css(f).replace(/^\s*\/\/.*$/gm,'');
    assert.doesNotMatch(code,/\bth-[a-z]/,f);
    assert.doesNotMatch(code,/aincrad-hud/,f);
  }
});

test('dispose of the frame lets go, removes its listeners and nodes and restores the page', () => {
  const d = doc(), sent = [], own = new El('main');
  d.body.append(own);
  const ui = createHudFrame(config({document:d,guardZoom:true,name:'85F',colors:{accent:'#0f0'},send:e => sent.push(e)}));
  const {stick,combat,inspect} = ui.nodes;
  assert.equal(d.heard.length,2);
  assert.match(d.meta.content,/user-scalable=no/);
  stick.onpointerdown(finger);
  ui.dispose();
  assert.ok(sent.some(e => e.id === 'move.right' && e.phase === 'stop'),'a held stick is let go');
  assert.deepEqual(d.body.children,[own]);
  assert.equal(d.heard.length+combat.heard.length,0);
  assert.equal(stick.onpointerdown ?? inspect.onclick ?? null,null);
  assert.equal(d.meta.content,'width=device-width');
  assert.equal(d.documentElement.hasAttribute('data-hud-frame'),false);
  assert.equal(d.documentElement.style['--hf-accent'],undefined);
  assert.ok(createHudFrame(config({document:d})).nodes.hero,'it can be built again');
});
test('dispose of the status layer removes its listener and nodes, and keeps those of the floor', () => {
  const d = doc(), hud = createStatusHud({document:d});
  assert.equal(d.defaultView.heard.length,1);
  hud.dispose();
  assert.equal(d.defaultView.heard.length,0);
  assert.equal(d.body.children.length,0);
  hud.dispose();
  const ui = createHudFrame({document:d}), {status} = ui.nodes, kept = createStatusHud({document:d,nodes:status});
  const state = {quick:[{id:'p',name:'藥',count:1}],effects:[{id:'x',name:'x',glyph:'x',left:1,share:1}],combat:{foes:[{id:'f',name:'x',level:1,share:1,x:0,y:0}],numbers:[{id:1,value:3,x:0,y:0,age:0}]}};
  kept.render(state);
  assert.equal(status.foes.children.length+status.hits.children.length+status.effects.children.length,3);
  kept.dispose();
  kept.render(state);
  assert.equal(status.foes.children.length+status.hits.children.length+status.effects.children.length,0);
  assert.equal(status.quick.children.length,1,'only the wallet line of the frame is left');
  assert.equal(d.querySelector('#foes'),status.foes);
});

test('frame.css adds no specificity to the element rules', () => {
  assert.doesNotMatch(css('frame.css'),/(^|})\s*(header|nav|aside|output|h1|strong)[\s{,]/,'element rules are scoped with :where(.hf)');
});

test('the money line has a box behind it, so it reads over a pale ground', () => {
  assert.match(css('frame.css'),/#quick b\{[^}]*background:var\(--hf-panel/);
  assert.match(css('status-hud.css'),/\.sh-quick b\{[^}]*background:var\(--sh-panel\)/);
});
