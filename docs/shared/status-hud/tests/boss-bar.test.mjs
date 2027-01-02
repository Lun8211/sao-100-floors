import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { barView, createBossBar, createFightFold } from '../boss-bar.js';
import { byDevice, promptWords } from '../keys.js';

class El {
  constructor(tag) { this.tagName = tag; this.children = []; this.dataset = {}; this.attrs = {}; this.className = ''; this.text = '';
    this.style = {setProperty(k,v) { this[k] = v; }}; const self = this;
    this.classList = {toggle(c,on) { const s = new Set(self.className.split(' ').filter(Boolean)); on ? s.add(c) : s.delete(c); self.className = [...s].join(' '); },contains:c => self.className.split(' ').includes(c)}; }
  set innerHTML(v) { throw Error('innerHTML '+v); }
  get textContent() { return this.text+this.children.map(c => c.textContent).join(''); }
  set textContent(v) { this.writes = (this.writes ?? 0)+1; this.text = v; this.children = []; }
  append(...n) { this.children.push(...n); n.forEach(c => { c.parent = this; }); }
  replaceChildren(...n) { this.swaps = (this.swaps ?? 0)+1; this.children = []; this.append(...n); }
  setAttribute(k,v) { this.attrs[k] = v; }
  remove() { this.parent.children = this.parent.children.filter(c => c !== this); }
}
const page = () => ({documentElement:new El('html'),head:new El('head'),body:new El('body'),createElement:t => new El(t)});

test('barView: one bar, several bars, the edges', () => {
  assert.deepEqual(barView({now:50,max:200}),{share:.25,left:1});
  assert.deepEqual(barView({now:900,max:900,bars:9}),{share:1,left:9});
  assert.equal(barView({now:800,max:900,bars:9}).left,8);
  const half = barView({now:850,max:900,bars:9});
  assert.equal(half.left,9);
  assert.ok(Math.abs(half.share-.5) < 1e-9);
  assert.deepEqual(barView({now:0,max:900,bars:9}),{share:0,left:0});
  assert.deepEqual(barView({now:5,max:0}),{share:0,left:0});
});

test('the bar shows what it is given, writes only what changed and goes away', () => {
  const doc = page(), bar = createBossBar({document:doc,ids:{bar:'bossbar',parts:'bheads'}}), {node} = bar, [name,parts,count,line,note] = node.children;
  assert.equal(node.id,'bossbar');
  assert.equal(parts.id,'bheads');
  assert.equal(bar.shown,false);
  const view = {name:'<b>首領</b>',share:.4,count:'×3',parts:[{id:'L',text:'左 40%',color:'#f00'},{id:'R',text:'右',off:true}],note:'注意',weak:true};
  bar.render(view);
  bar.render({...view,parts:view.parts.map(p => ({...p}))});
  assert.ok(bar.shown && node.classList.contains('weak'));
  assert.equal(name.textContent,'<b>首領</b>');
  assert.equal(name.writes,1);
  assert.equal(parts.swaps,1);
  assert.equal(parts.children[0].style.borderColor,'#f00');
  assert.equal(parts.children[1].className,'broken');
  assert.equal(count.textContent+note.textContent,'×3注意');
  assert.equal(line.children[0].style['--left'],'0.4000');
  bar.render({name:'x',share:2});
  assert.equal(line.children[0].style['--left'],'1.0000');
  assert.equal(note.textContent+count.textContent,'');
  bar.render(null);
  assert.equal(bar.shown,false);
  bar.dispose();
  assert.equal(doc.body.children.length,0);
});

test('notches stand where he changes, are drawn once and go when they are left out', () => {
  const doc = page(), bar = createBossBar({document:doc}), line = bar.node.children[3], fill = line.children[0], view = {name:'x',share:.5};
  bar.render(view);
  assert.deepEqual(line.children,[fill],'none unless asked for');
  assert.equal(line.swaps ?? 0,0,'and nothing is touched');
  bar.render({...view,marks:[.6,.25]});
  bar.render({...view,marks:[.6,.25]});
  assert.equal(line.swaps,1);
  assert.equal(line.children[0],fill);
  assert.deepEqual(line.children.slice(1).map(n => [n.tagName,n.style['--at']]),[['em',.6],['em',.25]]);
  bar.render(view);
  assert.deepEqual(line.children,[fill]);
  bar.dispose();
});

test('folding: every fight, only a chief, never over the shared touch HUD, and gone afterwards', () => {
  const doc = page(), root = doc.documentElement, fold = createFightFold({document:doc,fold:{field:['aside'],chief:['#map','#gone']}});
  const css = doc.head.children[0].textContent;
  assert.match(css,/^@media\(pointer:coarse\),\(max-width:640px\)\{/);
  assert.ok(css.includes('.field-fight:not([data-hud=shared]) :is(aside){'));
  assert.ok(css.includes('.chief-fight:not([data-hud=shared]) :is(aside,#map,#gone){'));
  root.className = 'mine';
  fold.set('field');
  assert.equal(root.className,'mine field-fight');
  fold.set('chief');
  assert.equal(root.className,'mine chief-fight');
  fold.set(null);
  assert.equal(root.className,'mine');
  assert.throws(() => fold.set('duel'));
  fold.set('chief');
  fold.dispose();
  assert.deepEqual([root.className,doc.head.children.length],['mine',0]);
});

test('an empty list makes no rule, so nothing of the page is hidden by mistake', () => {
  const doc = page();
  createFightFold({document:doc,fold:{chief:['#map']}});
  assert.ok(!doc.head.children[0].textContent.includes('field-fight'));
});

test('the sheet of the bar knows no floor', () => {
  const css = readFileSync(new URL('../boss-bar.css',import.meta.url),'utf8');
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g,''),/#[a-z][\w-]*[ ,{.:]/i);
});

test('the interact button names its key only where there are keys', () => {
  assert.equal(promptWords('F','打開木箱',false),'F · 打開木箱');
  assert.equal(promptWords('F','打開木箱',true),'打開木箱');
  assert.equal(promptWords('E','說話'),'E · 說話');
  assert.deepEqual([byDevice('按 M','點地圖鈕'),byDevice('按 M','點地圖鈕',true)],['按 M','點地圖鈕']);
});
