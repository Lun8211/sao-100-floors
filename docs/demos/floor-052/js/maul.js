// 鐵頷的九個新招式（v0.36.0）。每一招都先有姿勢和地上的預警，前搖的秒數依階段除以 1.0／1.08／1.25。
// 大秤房的規矩沒變：重側鏈鬆、輕側鏈短。新招式把這條規矩用在跳砸、收鏈和歸零上。
import {clamp,smooth,lerp,wrapA} from './util.js';
const HX=17,SHORT=13.2,yawTo=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z),gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const fastOf=p=>p===3?1.25:p===2?1.08:1;
// shape：介面上的示範用；hint：招式頁的一句話；dmg：體力上限的比例
export const MAUL={
 but:{zh:'鐵頷上挑',en:'Jaw Hook',from:1,shape:'扇形',wind:.95,r:10.2,ang:.55,dmg:.15,parry:true,hint:'下顎貼著地面往前鏟，抬起來才打人。看到白光再彈反，或往旁邊退。'},
 kic:{zh:'後蹄蹬',en:'Mule Kick',from:1,shape:'直線',wind:.78,r:8.5,w:3,dmg:.16,parry:true,hint:'繞到背後太久就會踢。屁股抬起來，往側面走一步就好。'},
 rol:{zh:'側身壓',en:'Flank Slam',from:1,shape:'圓形',wind:1.05,r:4.8,dmg:.18,parry:false,hint:'肩膀往你這邊倒下來。往頭或尾的方向跑，不要直直退。'},
 gst:{zh:'噴麥',en:'Chaff Breath',from:2,shape:'扇形',wind:1.25,r:13.5,ang:.58,dmg:.09,parry:false,hint:'吸氣的時候繞到側面。被噴到會少掉三十點耐力，看不清楚兩秒。'},
 tri:{zh:'三拍踏',en:'Triple Tread',from:2,shape:'環形',wind:1.15,r:13,dmg:.13,parry:true,hint:'三下，一圈比一圈大。貼著牠站，等第一下過去再往外走。'},
 pul:{zh:'收鏈',en:'Reel the Chain',from:2,shape:'直線',wind:1.1,r:16,w:3.2,dmg:.17,parry:false,hint:'地上的鏈子會彈直。離開牠和地心鐵環中間那條線。'},
 jmp:{zh:'騰身砸',en:'Counterweight Leap',from:3,shape:'圓形',wind:.95,r:6.2,dmg:.26,parry:false,hint:'牠會跳到你起跳時站的地方。站在輕側遠處引牠跳，鏈子一樣會把牠拽住。'},
 rai:{zh:'糧雨',en:'Grainfall',from:3,shape:'直線',wind:1.7,r:44,w:5,dmg:.1,parry:false,hint:'天花板的裂口漏下麥子。先漏一組，再漏另一組，站在兩道中間等它換邊。'},
 zer:{zh:'歸零',en:'Return to Zero',from:3,shape:'圓形',wind:3.3,r:25,dmg:.3,parry:false,hint:'整座秤停在正中間。跑到輕斗底下的藍圈裡，只有那裡不會震。'}
};
export const mauls=Object.keys(MAUL);
// 哪些情況會出哪一招。d 距離，da 玩家在牠的哪個方向（0 正面，±π 背後）
export function offer(b,d,da){
 const P=b.phase,a=Math.abs(da),L=[];
 if(d<11&&a<.9)L.push('but');if(d<9&&a>2.1)L.push('kic','kic');if(d<8&&a>=.9&&a<=2.2)L.push('rol');
 if(P>=2){if(d<14&&a<1)L.push('gst');if(d<12)L.push('tri');if(Math.hypot(b.p.x,b.p.z)>6.5)L.push('pul')}
 if(P>=3){if(d>7)L.push('jmp','jmp');L.push('rai');if(b.clock-(b.zeroAt??-40)>42&&b.flipT>5.5)L.push('zer','zer')}
 return L
}
const lanes=k=>k?[-15,-5,5,15]:[-20,-10,0,10,20];
// 起手：畫預警、出聲音
export function begin(b,n,d,da){
 const G=b.G,M=MAUL[n],f=fastOf(b.phase),W=M.wind/f,F={x:Math.sin(b.yaw),z:Math.cos(b.yaw)},p=b.p,T=o=>b.tel({d:W,...o});
 b.mW=W;
 if(n==='but')T({x:p.x,z:p.z,a:b.yaw,r:M.r,ang:M.ang});
 if(n==='kic')T({x:p.x,z:p.z,a:b.yaw+Math.PI,r:M.r,w:M.w});
 if(n==='rol'){b.sg=Math.sign(da)||1;const a=b.yaw+b.sg*1.57;b.aim={x:p.x+Math.sin(a)*3.4,z:p.z+Math.cos(a)*3.4};T({...b.aim,r:M.r})}
 if(n==='gst'){T({x:p.x,z:p.z,a:b.yaw,r:M.r,ang:M.ang});G.snd.play('growl',p)}
 if(n==='tri')T({x:p.x,z:p.z,r:5});
 if(n==='pul'){const a=yawTo(p,{x:0,z:0}),D=Math.hypot(p.x,p.z);b.aim={a,D};T({x:p.x,z:p.z,a,r:D+2,w:M.w});G.snd.play('chain',p,1)}
 if(n==='jmp'){const q=G.p.p,R=b.H.R-5,k=Math.min(1,R/(Math.hypot(q.x,q.z)||1));b.aim={x:q.x*k,z:q.z*k,x0:p.x,z0:p.z};T({x:b.aim.x,z:b.aim.z,r:M.r,d:W+.62});G.snd.play('snort',p)}
 if(n==='rai'){b.lane=Math.random()<.5?0:1;for(const x of lanes(b.lane))T({x,z:-22,a:0,r:44,w:3.6});G.snd.play('hopper',p,1)}
 if(n==='zer'){b.zeroAt=b.clock;b.aim={x:b.light*HX*.82,z:0};T({x:0,z:0,r:M.r});T({x:b.aim.x,z:b.aim.z,r:5.4,col:'#58b8ff'});G.snd.play('bell');G.ui.toast('大秤停在零。站到輕斗底下的藍圈裡',3);b.flipT=Math.max(b.flipT,W+2.4)}
}
// 每一格：姿勢寫進 T，時間到了出手
export function play(b,t,dt,T,rate,{a,da,d,F}){
 const G=b.G,P=G.p,n=b.st,M=MAUL[n],W=b.mW,u=t-W,cue=(k,red)=>{if(t>W-k&&b.hit('cue'))G.cue(b.jaw,red)},body=(c,r,k,o={})=>{const res=gap(P.p,c)<r+P.r?P.hurt(M.dmg*(k||1),b.p,{knock:9,unblock:!M.parry,...o}):null;if(res==='parry')b.stagger(2.4);const al=G.ally;if(al.on&&gap(al.p,c)<r)al.hit();return res};
 if(n==='but'){cue(.28);if(t<W){const k=smooth(0,W*.7,t);T.hp=1.05*k;T.jaw=.75*k;T.crouch=.45*k;T.hy=0;if(t<W*.55)b.yaw=turn(b.yaw,a,2.2*dt);b.tl.forEach(q=>q.m&&(q.m.rotation.y=b.yaw))}
  else{rate.k=24;T.hp=lerp(1.0,-.75,smooth(0,.2,u));T.jaw=.2;T.rear=.12*smooth(0,.2,u);if(u>.04&&b.hit('h')){const c={x:b.p.x+F.x*6,z:b.p.z+F.z*6};if(d-P.r<M.r&&Math.abs(da)<M.ang)body(P.p,9);G.snd.play('swing2',b.p);G.fx.chunk({x:c.x+F.x*1.6,y:.1,z:c.z+F.z*1.6},9,4.5,.4,6);G.fx.dust({x:c.x,y:.2,z:c.z},14,4,1,1.6)}if(u>.85)b.done(.7)}}
 if(n==='kic'){cue(.28);T.hy=clamp(da,-.5,.5)*.4;if(t<W){T.hp=.7*smooth(0,W*.6,t);T.crouch=.5*smooth(0,W*.6,t)}
  else{rate.k=26;T.rear=-.42*(1-smooth(.16,.5,u));T.hp=.85;if(u>.05&&b.hit('h')){const B={x:-F.x,z:-F.z},dx=P.p.x-b.p.x,dz=P.p.z-b.p.z,l=dx*B.x+dz*B.z,s=Math.abs(dx*B.z-dz*B.x);if(l>0&&l<M.r&&s<M.w/2+P.r+.25)body(P.p,9,1,{knock:13});G.snd.play('swing2',b.p,1.2);G.fx.dust({x:b.p.x+B.x*4,y:.4,z:b.p.z+B.z*4},18,5,1,1.5)}if(u>.8)b.done(.6)}}
 if(n==='rol'){cue(.3,true);if(t<W){T.roll=.22*b.sg*-smooth(0,W*.6,t);T.crouch=.25;T.hy=.5*b.sg}
  else{rate.k=22;T.roll=.42*b.sg*(1-smooth(.5,1.1,u));T.crouch=.85*(1-smooth(.6,1.1,u));if(u>.08&&b.hit('h')){const c={x:b.aim.x,y:.1,z:b.aim.z};body(c,M.r);G.snd.play('slam',c);G.shake(.75);G.fx.ring(c,M.r+1,'#ffd9a0',.6);G.fx.dust(c,22,5,1.1,3)}if(u>1.25)b.done(.9)}}
 if(n==='gst'){cue(.32,true);if(t<W){T.hp=-.5*smooth(0,W*.7,t);T.jaw=.9*smooth(0,W*.6,t);T.rear=.16;if(t<W-.35)b.yaw=turn(b.yaw,a,1.5*dt);b.tl.forEach(q=>q.m&&(q.m.rotation.y=b.yaw));if(Math.random()<dt*30)G.fx.add(0,b.jaw.x+(Math.random()-.5)*7,.4+Math.random()*3,b.jaw.z+(Math.random()-.5)*7,(b.jaw.x-b.p.x)*-.4,.6,(b.jaw.z-b.p.z)*-.4,.5,.3,'#e9dcc0',.5)}
  else{T.hp=.35;T.jaw=1;T.hy=.35*Math.sin(u*7);rate.k=14;if(u<.7){for(let i=0;i<(G.q.low?2:5);i++){const q=b.yaw+(Math.random()-.5)*1.05,s=11+Math.random()*6;G.fx.add(0,b.jaw.x,1+Math.random()*1.4,b.jaw.z,Math.sin(q)*s,.8,Math.cos(q)*s,.85,.9,Math.random()<.5?'#e9dcc0':'#d8c49a',.5,0,1.6,2.2)}if(d-P.r<M.r&&Math.abs(da)<M.ang&&!b.once.g){const r=body(P.p,9,1,{knock:11});if(r&&r!=='dodge'){b.once.g=true;P.st=Math.max(0,P.st-30);P.stWait=1;G.blind=2}}}if(b.hit('s')){G.snd.play('gust',b.p,1);G.snd.play('roar',b.p,.5)}if(u>1.3)b.done(.9)}}
 if(n==='tri'){const B=.74/fastOf(b.phase),k=Math.floor(u/B),v=u-k*B;cue(.3);if(t<W){T.rear=.34*smooth(0,W*.7,t);T.hp=-.3}
  else{T.rear=k<3?.34*Math.sin(Math.min(1,v/B)*Math.PI):0;T.hp=.2;rate.k=20;if(k<3&&b.hit('b'+k)){const r0=[0,4.6,8.8][k],r1=[5,9.2,13][k],e=gap(P.p,b.p);if(e+P.r>r0&&e-P.r<r1)body(P.p,9);G.snd.play('slam',b.p,.8);G.snd.play('pawl',b.p,1);G.shake(.5);G.fx.ring(b.p,r1,'#ffd9a0',.5);G.fx.dust(b.p,10,5,1,r1*.7);if(k<2){b.tel({x:b.p.x,z:b.p.z,r:[9.2,13][k],d:B});b.tel({x:b.p.x,z:b.p.z,r:[4.6,8.8][k],d:B,col:'#58b8ff'})}}if(u>B*3+.4)b.done(.9)}}
 if(n==='pul'){cue(.3,true);if(t<W){T.hp=.8;T.crouch=.6*smooth(0,W*.7,t);T.shake=.3;if(((t*5)|0)!==b.pw){b.pw=(t*5)|0;G.snd.play('chain',b.p,.6)}}
  else{rate.k=24;T.hp=-.6;T.rear=.2*(1-smooth(.2,.6,u));b.taut=1;if(u>.03&&b.hit('h')){const A=b.aim,sx=Math.sin(A.a),sz=Math.cos(A.a),dx=P.p.x-b.p.x,dz=P.p.z-b.p.z,l=dx*sx+dz*sz,s=Math.abs(dx*sz-dz*sx);if(l>0&&l<A.D+2&&s<M.w/2+P.r)body(P.p,9,1,{knock:12});G.snd.play('taut',b.p);G.shake(.6);for(let i=1;i<7;i++){const q=i/7*A.D;G.fx.clang({x:b.p.x+sx*q,y:.4,z:b.p.z+sz*q})}}if(u>.95)b.done(.8)}}
 if(n==='jmp'){const A=b.aim,L=.62;cue(.3,true);if(t<W){T.crouch=.95*smooth(0,W*.6,t);T.hp=.4;if(t<W*.5)b.yaw=turn(b.yaw,yawTo(b.p,A),3.2*dt)}
  else if(u<L){const k=u/L;rate.k=18;T.rear=.45*(1-k);T.hp=-.4;b.air=Math.sin(k*Math.PI)*4.6;b.p.x=lerp(A.x0,A.x,smooth(0,1,k));b.p.z=lerp(A.z0,A.z,smooth(0,1,k));b.v.set(0,0,0);if(b.hit('go')){G.snd.play('roar',b.p,.6);G.snd.play('chain',b.p,1);G.fx.dust(b.p,18,5,1.1,2.5)}}
  else{b.air=0;T.crouch=.8*(1-smooth(.6,1.1,u-L));T.hp=.5;rate.k=26;if(b.hit('h')){const c={x:b.p.x,y:.1,z:b.p.z};body(c,M.r);G.snd.play('slam',c);G.shake(1);G.stop(.08,.1);G.fx.ring(c,M.r+3,'#ffb070',.7);G.fx.chunk(c,18,6,.5,7);G.fx.dust(c,26,5,1.2,3);if(b.p.x*b.light>4&&Math.hypot(b.jaw.x,b.jaw.z)>SHORT-.6){b.pinned();return}}if(u>L+1.35)b.done(1)}}
 if(n==='rai'){T.shake=t<1?.8:0;T.hp=-.45;T.jaw=.6;const two=b.mW+1.5;if(t>W&&b.hit('r0'))fall(b,b.lane);if(t>W+.12&&b.hit('t1'))for(const x of lanes(1-b.lane))b.tel({x,z:-22,a:0,r:44,w:3.6,d:1.38});if(t>two&&b.hit('r1'))fall(b,1-b.lane);if(t>two+.5)b.done(.8)}
 if(n==='zer'){const c=b.aim;b.H.beam.n=lerp(b.H.beam.n,0,Math.min(1,dt*6));b.H.beam.v=0;T.rear=.5*smooth(W-1,W-.2,t)*(t<W?1:0);T.hp=-.5;T.jaw=1;T.hy=0;if(((t*2.2)|0)!==b.pw&&t<W){b.pw=(t*2.2)|0;G.snd.play('pawl',null,1.2)}cue(.4,true);
  if(t>W&&b.hit('h')){G.snd.play('bell');G.snd.play('slam',b.p,1.3);G.shake(1.1);G.fx.ring({x:0,y:0,z:0},24,'#ffd9a0',1);G.fx.ring({x:c.x,y:0,z:c.z},5.4,'#8fd4ff',1);if(gap(P.p,c)>5.4+P.r)body(P.p,9,1,{knock:14});else G.ui.num(P.p,'歸零','good',2.4);const al=G.ally;if(al.on&&gap(al.p,c)>6)al.hit()}if(t>W+1.3)b.done(1.1)}
}
function turn(y,a,k){return y+clamp(wrapA(a-y),-k,k)}
function fall(b,k){const G=b.G,P=G.p;for(const x of lanes(k)){for(let i=0;i<(G.q.low?4:9);i++){const z=-20+Math.random()*40;if(Math.hypot(x,z)<b.H.R-2)G.fx.add(0,x+(Math.random()-.5)*2.4,9+Math.random()*5,z,0,-16,0,.7,.8,'#e9c988',.6,0,0,.8)}G.fx.dust({x,y:.2,z:(Math.random()-.5)*16},5,3,1,3);if(Math.abs(P.p.x-x)<1.8+P.r&&!b.once['f'+k]){b.once['f'+k]=true;const r=P.hurt(MAUL.rai.dmg,{x,z:P.p.z-1},{knock:4,unblock:true});if(r&&r!=='dodge')P.st=Math.max(0,P.st-20)}}G.snd.play('hopper',null,1.3);G.shake(.35)}
