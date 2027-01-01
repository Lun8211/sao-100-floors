// MIT · ai_assisted: true · human_reviewed: true
// L1　真月、花窗和鯨尾各有輪廓。純計算與原始碼不變量。畫面證據在 results/L1（攝影測試，另列）。
import {register} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

const demo=new URL('../../../docs/demos/floor-054/',import.meta.url);
const three=new URL('../floor-041/three.module.min.js',demo);
register('data:text/javascript,'+encodeURIComponent(`
  export function resolve(id,ctx,next){
    return id==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(id,ctx);
  }
`));
const T=await import('three');
const {moonState}=await import('../../../docs/shared/sky/sky-core.js');
const night=await import(new URL('lake-night.js',demo));
const {lakeSky,lakeNight,lakeMirror,lakePane,PIER,QUAY,PANE,NOTCH,WAKE,paneGap,wakeLife}=night;
const {CONTACT,PERIOD,passAge,skim}=await import(new URL('skim.js',demo));
const {BREAK,lakeLight}=await import(new URL('moonlight.js',demo));
const {makeWhale}=await import(new URL('ball-sky.js',demo));
const text=name=>readFileSync(new URL(name,demo),'utf8');
const shoreJs=text('lakeshore.js'),waterJs=readFileSync(new URL('../../shared/water/water-material.js',demo),'utf8');
const flat=s=>s.replace(/\s+/g,'');
const shore=-.68,jst=(y,m,d,h)=>Date.UTC(y,m-1,d,h-9);
const fakeSky=()=>{
  const material={uniforms:{},fragmentShader:'void main(){vec3 c;float cloud; gl_FragColor=vec4(c,1.);}'};
  return {material,group:{getObjectByName:()=>({material})}};
};

test('L1.1 三個塔鐘時刻的月亮高度、方位與水中亮斑可重現，取景不寫塔鐘',()=>{
  // 觀測點是釣台觀景機位與兩個站位。亮斑是鏡面反射點：離觀測點 h/tan(仰角)，沿月亮方位。
  const cases=[
    {ms:jst(2026,3,4,21),eye:[7.47,2.15,1],el:24.36,az:109.29,lit:.988,spot:[13.37,3.06]},
    {ms:jst(2026,3,11,3),eye:[9,1.6,2.6],el:17.41,az:145.4,lit:.563,spot:[13.13,8.59]},
    {ms:jst(2026,3,1,20),eye:[10.3,1.6,1],el:50.69,az:105.63,lit:.952,spot:[12.1,1.5]}
  ];
  for(const {ms,eye,el,az,lit,spot} of cases){
    const a=lakeSky(ms,'clear'),b=lakeSky(ms,'clear');
    assert.deepEqual(a.moon.dir,b.moon.dir);
    assert.deepEqual(a.moon.dir,moonState(ms).dir);
    assert.ok(Math.abs(a.moon.el-el)<.02&&Math.abs(a.moon.az-az)<.02&&Math.abs(a.moon.illumination-lit)<.002);
    assert.equal(a.night,1);assert.equal(a.beam,1);
    const [x,y,z]=a.moon.dir,flatLen=Math.hypot(x,z),reach=(eye[1]-shore)*flatLen/y;
    const hit=[eye[0]+x/flatLen*reach,eye[2]+z/flatLen*reach];
    assert.ok(Math.hypot(hit[0]-spot[0],hit[1]-spot[1])<.02,hit.join());
    // 亮斑落在湖面，不在釣台木板下，也不在岸上。
    assert.ok(hit[0]>PIER.x+PIER.w||Math.abs(hit[1]-PIER.z)>PIER.d);
    // 同一時刻另開一座湖（重開），天空與水面拿到同一組方向。
    const one=fakeSky(),two=fakeSky(),c=Object.freeze({ms,weather:'clear'});
    const first=lakeNight(one.group),second=lakeNight(two.group);
    first.sync(c,false);second.sync(c,false);
    assert.deepEqual(first.uniforms.uMoon.value.toArray(),second.uniforms.uMoon.value.toArray());
    assert.deepEqual(first.uniforms.uMoon.value.toArray(),a.moon.dir);
    assert.equal(first.uniforms.uLit.value,a.moon.illumination);
  }
  // 光影取景固定在滿月夜。進出取景後，塔鐘物件沒有被改，天空回到實際時刻。
  const {group}=fakeSky(),sky=lakeNight(group),c=Object.freeze({ms:jst(2026,3,11,3),weather:'rain'});
  const real=sky.sync(c,false).moon.dir.slice();
  const posed=sky.sync(c,true);
  assert.deepEqual(posed.moon.dir,moonState(jst(2026,3,4,21)).dir);
  assert.equal(sky.uniforms.uClear.value,1);
  assert.deepEqual(sky.sync(c,false).moon.dir,real);
  assert.deepEqual(sky.uniforms.uMoon.value.toArray(),real);
  assert.ok(Math.abs(sky.uniforms.uClear.value-.062)<1e-9);
  assert.deepEqual(c,{ms:jst(2026,3,11,3),weather:'rain'});
});

test('L1.2 接水暗帶黏在石與樁上：高過最高浪、低於最低的乾木，湖面暗影不超出釣台外框',()=>{
  const band=shoreJs.match(/smoothstep\(\$\{\(shore\+([\d.]+)\)\.toFixed\(3\)\},\$\{\(shore\+([\d.]+)\)\.toFixed\(3\)\},\s*localPoint\.y\+([\d.]+)\*sin/);
  assert.ok(band,'tide band');
  const [low,top,jitter]=band.slice(1).map(Number);
  const swell=Number(shoreJs.match(/waveHeight:([\d.]+)/)[1]);
  assert.equal(swell,.047);
  // 全暗的下緣高過浪峰，水面起伏時不會露出一條乾的亮縫（不懸浮）。
  assert.ok(low-jitter>swell,`${low}-${jitter}>${swell}`);
  // 釣台最低的乾木是兩側承樑的底面：box('wood',wood,7.2,-.29,z,6.76,.33,.22)。
  const beam=shoreJs.match(/box\('wood',wood,7\.2,(-?[\d.]+),z,6\.76,([\d.]+),\.22\)/);
  const dry=Number(beam[1])-Number(beam[2])/2-shore;
  assert.ok(Math.abs(dry-.225)<1e-9);
  assert.ok(top+jitter<dry,`${top}+${jitter}<${dry}`);
  // 只有站在水裡的面才吃暗帶：碼頭牆以東，或兩座平台以外。木板路與花台都在 x<3.6 的陸側。
  assert.match(shoreJs,/if\(localPoint\.x>3\.6\|\|localPoint\.x>0\.&&abs\(localPoint\.z\+1\.5\)>29\.\)outgoingLight\*=/);
  assert.match(shoreJs,/const wet=name==='stone'\|\|name==='wood';/);
  // 暗帶寫在材質裡，沒有另加貼片或幾何，不會和牆面搶深度而閃爍。
  assert.equal((shoreJs.match(/new T\.Mesh\(/g)||[]).length,1);
  // 湖面的背光區包住八根樁與木板，前緣不超出木板 5 公分。
  for(let i=0;i<=3;i++)for(const s of [-1,1]){
    const x=4.36+1.924*i,z=1+s*2.524;
    assert.ok(Math.abs(x-PIER.x)<=PIER.w&&Math.abs(z-PIER.z)-.17<=PIER.d);
  }
  const lip=4.19+.252*25+.124;
  assert.ok(Math.abs(PIER.x+PIER.w-lip)<.05);
  assert.equal(QUAY.x,4.09);
  assert.match(lakeMirror,/c\*=1\.-\.4\*exp\(-3\.2\*away\);/);
});

test('L1.3 缺瓣只在花窗的兩處金光上，朝觀者的近緣；真月沒有缺口，碎的是金色那一輪',()=>{
  // 位置沿用 moonlight.js 的兩處金光，改了任一邊都要一起改。
  assert.ok(lakeLight.includes(`vec2(${PANE.trail[0]},${PANE.trail[1]})`)&&lakeLight.includes('vec2(3.58,6.55)'));
  assert.ok(lakeLight.includes('vec2(17.65,1.12))/vec2(3.12,.93)'));
  assert.deepEqual(PANE.disc,[17.65,1.12,3.12,.93]);assert.deepEqual(PANE.trail,[21.65,-13.05,3.58,6.55]);
  // 十二瓣只缺一瓣：近緣正中是缺口，其餘十一瓣的中心完整。
  assert.equal(paneGap(0,.8),1);
  for(let k=1;k<12;k++){
    const a=k*Math.PI/6;
    assert.equal(paneGap(.8*Math.sin(a),.8*Math.cos(a)),0,'petal '+k);
  }
  // 缺口切穿外環（r≈.89 的亮邊與 r=1 的盤緣），所以圓弧在這裡斷開。窗心完整。
  assert.equal(paneGap(0,.89),1);assert.equal(paneGap(0,1.02),1);assert.equal(paneGap(0,.2),0);
  assert.ok(NOTCH.half[1]<Math.PI/6+.11&&NOTCH.half[0]>.2);
  // 原圖上那片缺角（rosette 畫布頂端的三角：±23,−149 到 0,−81，半徑 192）整片落在缺口裡。
  for(const [x,y] of [[-23,-149],[23,-149],[0,-81],[0,-120]])assert.ok(paneGap(x/192,-y/192)>.5,[x,y].join());
  // 金光先由 moonlight.js 加到 natural 上，缺口與鉛條只乘在金光（c−natural），不碰真月。
  const order=['${lakeMirror}','vec3 natural=c;','${lakeLight}','${lakePane}','c=mix(natural,c,1.-.57*smoothstep(1.46,1.82,uPass));'].map(k=>shoreJs.indexOf(k));
  assert.ok(order.every((v,i)=>v>0&&(!i||v>order[i-1])),order.join());
  assert.ok(lakePane.trimStart().startsWith('vec3 gilt=c-natural;'));
  assert.doesNotMatch(lakePane,/uMoon|uBeam|uLit|mirror/);
  assert.match(lakePane,/c=natural\*\(1\.-under\)\+gilt;\s*$/);
  // 兩處缺口都朝觀者：湖階看是 +z（q.y），釣台看是 −x。花窗貼圖的頂端對到同一側。
  assert.ok(lakePane.includes('abs(atan(q.x,q.y))')&&lakePane.includes('abs(atan(w.y,-w.x))'));
  assert.ok(lakePane.includes('texture2D(uRosette,.5+.5*vec2(w.y,-w.x))'));
  // 碎裂時鐘仍是提竿後的 BREAK，沒有另立時序。
  assert.ok(lakePane.includes(`age=uPass-${BREAK.toFixed(3)};`));
  // 天上的月亮與它在水裡的路徑不含缺口運算。
  assert.doesNotMatch(lakeMirror,/atan\(/);
});

test('L1.4 尾尖觸水處就是波心，擾動只在觸水前後，下一圈歸零，鯨的路徑不變',()=>{
  // 水面三種反光都吃同一個 swell：倒影、燈影、月光路徑。
  assert.ok(lakeMirror.includes('(wave*nearLake+1.1*swell)'));
  assert.ok(lakeMirror.includes('abs(line+.76*wave+1.4*swell)'));
  assert.ok(lakeMirror.includes('.043*wave+.07*swell'));
  assert.ok(lakeMirror.includes('chop+.25*g.x+.35*swell'));
  assert.ok(lakeMirror.includes('vec2 wakePos=vWorld.xz-uTouch.xz;'));
  assert.ok(lakeMirror.includes('float edge=radius-max(0.,uAge+.19)*1.67;'));
  const life=`smoothstep(${WAKE.rise.map(v=>v.toFixed(3))},uAge)*(1.-smoothstep(${WAKE.fall.map(v=>v.toFixed(3))},uAge))`;
  assert.ok(lakeMirror.includes(life));
  const root=new T.Group();
  makeWhale(root,null,null,false,false,()=>.5);
  const glide=makeWhale(root,null,null,true,false,()=>.5);
  const pass=skim(root,shore);
  const step=(t,led)=>{glide(pass.swim(t),25,6,8,.653,.12,1.23,.12);pass.update(t,led,1)};
  for(const led of [false,true])for(let lap=0;lap<3;lap++){
    step(CONTACT+lap*PERIOD,led);
    const touch=pass.uniforms.uTouch.value,tip=pass.state.tip;
    assert.ok(Math.hypot(touch.x-tip.x,touch.z-tip.z)<.001);
    assert.ok(Math.abs(pass.uniforms.uAge.value)<1e-9);
    assert.ok(wakeLife(pass.uniforms.uAge.value)>.8);
  }
  // 一圈 31.4 秒裡擾動只活 3.83 秒；其餘時間和下一圈同相位都是零，沒有殘留。
  let live=0;const dt=.01;
  for(let t=0;t<PERIOD;t+=dt){
    const age=passAge(t),w=wakeLife(age);
    if(age<=WAKE.rise[0]||age>=WAKE.fall[1])assert.equal(w,0);
    else if(age>WAKE.rise[0]+.02&&age<WAKE.fall[1]-.02)assert.ok(w>0);
    assert.ok(Math.abs(w-wakeLife(passAge(t+PERIOD)))<1e-9);
    if(w>0)live+=dt;
  }
  assert.ok(Math.abs(live-(WAKE.fall[1]-WAKE.rise[0]))<.03);
  assert.equal(wakeLife(.11),1);assert.equal(wakeLife(1),1);
  assert.equal(wakeLife(passAge(CONTACT+6)),0);
  assert.equal(wakeLife(passAge(CONTACT-1)),0);
  assert.ok(WAKE.fall[1]<PERIOD-CONTACT);
});

test('L1.5 雲雨拿走共用水面的主光高光，花窗金光變暗但不消失',()=>{
  // 相減的式子必須和共用水面加上去的那一行一字不差，否則不是衰減而是多一塊色。
  const glint='pow(max(dot(reflect(-uSun,n),v),0.0),uGlint)*mix(vec3(1.0,0.93,0.78),vec3(0.5,0.7,0.95),uNight)';
  assert.ok(flat(waterJs).includes('c+='+glint+';'));
  assert.ok(flat(lakeMirror).includes('c-=(1.-uClear)*'+glint+';'));
  // 相減在倒影混色之前，緊接共用高光之後。
  assert.ok(lakeMirror.indexOf('c-=(1.-uClear)')>0&&lakeMirror.indexOf('c-=(1.-uClear)')<lakeMirror.indexOf('vec4 projected'));
  assert.ok(shoreJs.indexOf(".replace('float scum =',`")>0);
  assert.ok(waterJs.indexOf('uGlint) *')<waterJs.indexOf('float scum ='));
  // 留下的高光比例就是天候清晰度：晴 1、陰 .33、雨 .062。月光路徑沿用 uBeam，同一個比例。
  const at=jst(2026,3,4,21),share=w=>lakeSky(at,w).clarity;
  assert.deepEqual([share('clear'),share('overcast'),share('rain')],[1,.33,.062]);
  assert.ok(lakeSky(at,'rain').beam<.07&&lakeSky(at,'overcast').beam<.34);
  // 花窗金光在雨天至少留一半亮度，再被浪谷切開，不會是一片完整的圓。
  assert.match(lakePane,/gilt\*=mix\(\.5,1\.,uClear\)\*\(1\.-\.7\*choppy\*\(1\.-smoothstep\(-\.12,\.3,chop\)\)\);/);
});

test('L1.6 低畫質沿用同一台反射相機，縮小反射圖並少取一層水紋；線索與碎光不看畫質',()=>{
  const body=shoreJs.slice(shoreJs.indexOf('function reflection('),shoreJs.indexOf('function shadows('));
  assert.equal((body.match(/new T\.PerspectiveCamera\(/g)||[]).length,1);
  assert.equal((body.match(/new T\.WebGLRenderTarget\(/g)||[]).length,1);
  assert.equal((body.match(/renderer\.render\(/g)||[]).length,1);
  assert.equal((shoreJs.match(/new T\.WebGLRenderTarget\(/g)||[]).length,1);
  // 低畫質主畫面是 0.72 倍。反射圖 576×324 對 768×432，比例 0.75，像素數 56%。
  const size=body.match(/target\.setSize\(low\?(\d+):(\d+),low\?(\d+):(\d+)\)/).slice(1).map(Number);
  assert.deepEqual(size,[576,768,324,432]);
  assert.ok(size[0]*size[2]/(size[1]*size[3])<.57);
  assert.match(body,/const low=renderer\.getPixelRatio\(\)<\.9\?1:0;/);
  assert.match(body,/shader\.uniforms\.uCoarse=coarse;/);
  assert.ok(lakeMirror.includes('float chop=noiseW(ripple)+(uCoarse>0.?.2:.4*noiseW(ripple*2.54+t))-.7;'));
  // 小於一個像素的浪面收斂到平均值（.226 與 calm 曲線由 40 萬次取樣求得），不是變黑。
  assert.ok(lakeMirror.includes('float crisp=1.-smoothstep(1.,2.6,max(length(dFdx(ripple)),length(dFdy(ripple))));'));
  assert.ok(lakeMirror.includes('float burn=mix(.226,'));
  // 金光、缺口、碎裂與尾波都不讀 uCoarse。
  assert.doesNotMatch(lakePane,/uCoarse|crisp/);
  assert.doesNotMatch(lakeLight,/uCoarse/);
});
