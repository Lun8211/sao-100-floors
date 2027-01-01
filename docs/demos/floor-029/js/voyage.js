import { cap } from './temper.js';
import { sites, legs, stamps, seams, gear } from './ledger.js';
import { MAT, UP, QUEST } from './data.js';

const count = (n, max) => Number.isInteger(n) ? Math.min(Math.max(n, 0), max) : 0;
const lootText = o => Object.entries(o).map(([k,v])=> (MAT[k] || (k==='pot'?'回復藥水':'珂爾'))+' ×'+v).join('　');
gear[0].recipes = UP.slice();
// 保留舊配方，後續精鍊只消耗可再採集的材料。
for (const [i,item] of gear.entries()) {
  const pair=[['wire','resin'],['resin','salt'],['wire','salt'],['salt','wire']][i];
  while(item.recipes.length<cap) {
    const rank=item.recipes.length+1;
    item.recipes.push({col:100*rank,need:{[pair[0]]:2,[pair[1]]:rank>10?3:rank>7?2:1}});
  }
}
export class Voyage {
  constructor(G) { this.g = G; this.restore(); }
  restore(v = {}) {
    const G = this.g, P = G.p;
    this.track = typeof v.track === 'string' ? v.track : '';
    this.book = stamps.filter(t=>v.book?.includes(t.id)).map(t=>t.id);
    this.next = {};
    for (const t of seams) this.next[t.id] = count(v.next?.[t.id], Math.ceil(G.playT || 0)+120);
    this.step = {}; this.end = {};
    for (const l of legs) {
      this.step[l.id] = count(v.step?.[l.id], l.steps.length);
      this.end[l.id] = count(v.end?.[l.id],1);
    }
    for (const k of gear.slice(1)) P[k.key] = count(v[k.key],k.recipes.length);
    this.relay = count(v.relay,2);
    this.sounded = !!v.sounded;
    this.valve = count(v.valve,2);
    this.route();
    if (this.sounded) G.W.ice.thicken(36,-24,17,.92);
    if (this.done('song')) G.W.ice.thicken(-63,31,23,.94);
  }
  dump() {
    const {book,step,end,next,relay,sounded,valve,track} = this;
    const {coat,cuff,sole} = this.g.p;
    return {book:[...book],step:{...step},end:{...end},next:{...next},relay,sounded,valve,track,coat,cuff,sole};
  }
  done(id) { const l = legs.find(l=>l.id===id); return this.step[id] === l.steps.length; }
  remaining(s) { return Math.max(0,Math.ceil(this.next[s.id]-this.g.playT)); }
  available(s) { return s.kind==='stamp' ? !this.book.includes(s.id) : !this.remaining(s); }
  main() {
    const {i,n} = this.g.Q;
    if(i===1 && !this.relay) return [sites.west,'沿西街到雪線驛，解開急件'];
    if(i===5 && n===2 && !this.sounded) return [sites.bell,'第三樁前，敲響聽冰鐘'];
    if(i===8 && !this.valve) return [null,'在中央操縱桿分配剩餘蒸汽'];
    return [null,QUEST[i].t];
  }
  // 只在選配方、領取材料與讀檔時重算，移動時不會在兩個點之間跳針。
  plan(item) {
    const P=this.g.p, r=item.recipes[P[item.key]];
    if(!r) return null;
    let closest=null, distance=Infinity, missing=false;
    for(const s of seams) {
      if(!(P.mat[s.mat]<r.need[s.mat])) continue;
      missing=true;
      if(!this.available(s)) continue;
      const dist=Math.hypot(s.x-P.p.x,s.z-P.p.z);
      if(dist<distance){closest=s;distance=dist;}
    }
    return {closest,missing};
  }
  route() {
    if(!this.track.startsWith('need-')) return;
    const item=gear.find(it=>'need-'+it.key===this.track);
    const plan=item&&this.plan(item);
    this.destination=plan?.closest;
    if(this.destination) return;
    if(plan?.missing) {
      this.track='';
      this.g.ui.toast('附近的材料都已採完，稍後可再從強化頁追蹤');
      return;
    }
    this.track=plan?'forge':'';
  }
  focus() {
    const G = this.g, id = this.track;
    if(G.place!=='field'||!id) return null;
    const l = legs.find(q=>q.id===id);
    if(l && !this.done(id)) {
      const [s,t] = l.steps[this.step[id]];
      return [sites[s],t];
    }
    if(id.startsWith('need-') && this.destination)
      return [this.destination,'鍛造備料・'+this.destination.name_zh];
    if(id==='forge') {
      const [x,z] = G.W.npcSpots.hedda;
      return [{x,z},'找荷妲鍛造裝備'];
    }
    const s=sites[id];
    if(s && this.available(s)) return [s,(s.kind==='seam'?'採集':'拓印')+'・'+s.name_zh];
    return null;
  }
  guide() { return this.focus() || this.main(); }
  follow(id) {
    this.track = id; this.route();
    this.g.ui.close(); this.g.ui.quest(this.g);
    if (id && this.g.place!=='field') this.g.ui.toast('離塔後會繼續指路');
  }
  update() {
    this.route();
    if(!this.track.startsWith('need-') && !this.focus() && this.g.place==='field') this.track='';
    this.g.ui.quest(this.g); this.g.save();
  }
  give(o) {
    const P=this.g.p;
    for(const [k,n] of Object.entries(o)) {
      if(k==='col'||k==='pot') P[k]+=n;
      else P.mat[k]+=n;
    }
    this.g.snd.play('get');
    this.g.ui.toast(lootText(o),3.6);
  }
  *inters() {
    const G=this.g, m=this.main()[0];
    const entry=(s,l,f)=>({x:s.x,z:s.z,r:3,l,f});
    if(m) yield entry(m,this.main()[1],()=>m===sites.west?this.west():this.bell());
    for(const l of legs) {
      const i=this.step[l.id], step=l.steps[i];
      if(!step || sites[step[0]]===m) continue;
      yield entry(sites[step[0]],step[1],()=>this.read(l,i));
    }
    for(const s of stamps) if(Math.abs(s.x-G.p.p.x)<4 && Math.abs(s.z-G.p.p.z)<4 && this.available(s)) yield entry(s,'拓印・'+s.name_zh,()=>this.stamp(s));
    for(const s of seams) if(Math.abs(s.x-G.p.p.x)<4 && Math.abs(s.z-G.p.p.z)<4 && this.available(s)) yield entry(s,'採集・'+s.name_zh,()=>this.harvest(s));
  }
  west() {
    const G=this.g;
    G.say([null,['雪橇停在岔路口，一條紅繩勒進車轅。車上有兩包東西，只剩一副能滑的橇板。','封條上寫著「給第三渡隊，清晨出發」。寄出時間卻是正午。']],()=>{
      const choose=k=>{
        if(this.relay) return;
        this.relay=k;
        this.give(k===1?{resin:2,wire:2}:{pot:3,salt:2});
        this.update();
        G.say([null,[k===1?'抽出修橋工具，底下的清單寫著「導冷樁，五根」。':'把藥箱繫上背帶。最後一瓶藥上有個手寫的名字，洛棠。','落款被雪抹掉一半。你把兩張不同時刻的封條收進渡誌。']]);
      };
      G.ui.choice('先把哪一包帶進林子？',[
        ['修橋工具','霜松脂 ×2、船銅絲 ×2',()=>choose(1)],
        ['救援藥箱','藥水 ×3、藍晶鹽 ×2',()=>choose(2)]]);
    });
  }
  // Sequential prompts stay usable without sound or quick reactions.
  rhythm(seq,cb,index=0) {
    const G=this.g;
    const beat=k=>{
      G.snd.play(k==='短'?'clang':'boom',G.p.p);
      if(seq[index]!==k) return G.say([null,['餘音撞在一起，聽不清了。等冰面安靜，從第一拍再試。']],()=>this.rhythm(seq,cb));
      if(index+1===seq.length) return cb();
      this.rhythm(seq,cb,index+1);
    };
    G.ui.choice('鐘譜　'+seq.split('').join(' · ')+'　｜　第 '+(index+1)+' 拍',[
      ['短','輕敲鈴沿',()=>beat('短')],['長','拉響鐘舌',()=>beat('長')],['暫停','稍後從頭再敲',()=>{}]]);
  }
  bell() {
    const G=this.g;
    G.say(['rowan',['別打第三根。你摸這裡，冰裡有兩層回音。','以前我們敲兩長一短，叫後面的船停下來。那天，我聽到的只有第一聲。']],()=>this.rhythm('長長短',()=>{
      if(this.sounded) return;
      this.sounded=true;
      G.W.ice.thicken(36,-24,17,.92);
      G.fx.ring(G.p.p,14,'#98e6ff',1.3);
      this.update();
      G.say(['rowan',['這次三聲都到了。鐘下的導冷管還通著，往第三樁的冰已經變藍。','把出發和寄出的時間都抄上去。下一班人得知道，十八公分是幾點量的。']]);
    }),G.ally.h);
  }
  lift() {
    const G=this.g;
    if(this.valve) return G.ride();
    const set=k=>{
      if(this.valve) return;
      this.valve=k;
      this.give(k===1?{pot:3}:{iron:2,wire:2}); this.update();
      G.say(['rowan',[k===1?'汽笛響了。岸上會知道，這一班可以帶藥上塔。':'舊鎖銷掉下來了。收著吧，荷妲一直在找這種黑鐵。','再拉一次桿，我們一起上去。']]);
    };
    G.ui.choice('兩座絞盤都停穩了。最後一股蒸汽送去哪裡？',[
      ['鳴笛叫補給','取得 3 瓶回復藥水',()=>set(1)],['鬆開備用鎖銷','取得黑岩鐵 ×2、船銅絲 ×2',()=>set(2)]]);
  }
  read(l,i) {
    const G=this.g, [,,...text]=l.steps[i], id=l.id;
    const finish=(k=0)=>{
      if(this.step[id]!==i) return;
      this.step[id]++;
      if(this.done(id)) {
        this.end[id]=k;
        const extra=l.ends?.[k][3] || {};
        this.give({...l.items,...extra,col:l.fee+(extra.col||0)});
        if(l.rhythm) G.W.ice.thicken(-63,31,23,.94);
        G.ui.toast('委託完成　'+l.name_zh,3);
        G.say([null,[this.outcome(l)]]);
      } else {
        if(!this.track || this.track===id) this.track=id;
        G.ui.toast('下一站　'+sites[l.steps[i+1][0]].name_zh,3);
      }
      this.update();
    };
    G.say([null,text],()=>{
      if(i+1<l.steps.length) return finish();
      if(l.ends) return G.ui.choice(l.name_zh,l.ends.map(([a,b],k)=>[a,b,()=>finish(k)]));
      if(l.rhythm) return this.rhythm('短長短',finish);
      const [answers,right,hint]=l.puzzle;
      G.ui.choice('回港的總重量',answers.map((a,k)=>[a,'放上砝碼',()=>k===right?finish():G.say([null,['秤桿偏了。'+hint+' 再試一次吧。']])]));
    });
  }
  outcome(l) {
    return l.ends?.[this.end[l.id]][2] || l.puzzle?.[3] || '西岸傳來一模一樣的三聲回鈴。西淺灘的導冷管又轉了，冰色漸漸沉藍。';
  }
  stamp(s) {
    if(!this.available(s)) return;
    this.spark(s,'#ffd17f');
    this.book.push(s.id);
    const n=this.book.length, reward=({3:{resin:3,wire:3},6:{salt:4,iron:1},12:{iron:3,col:1600}})[n];
    if(reward) this.give(reward);
    else this.g.snd.play('get');
    this.update();
    this.g.say([null,['船郵戳　'+n+'／12　「'+s.name_zh+'」',s.text,...(reward?[lootText(reward)+(n===12?'。集齊全套，解鎖稱號「湖上郵差」。':'。')]:[])]]);
  }
  spark(s,color) {
    const G=this.g,P=G.p;
    P.yaw=Math.atan2(s.x-P.p.x,s.z-P.p.z);
    const p=P.p.clone().set(s.x,G.W.floorY(s.x,s.z)+.76,s.z);
    G.fx.burst(1,p,10,1.2,.55,.046,color,{up:1.3,grav:-2});
  }
  harvest(s) {
    if(!this.available(s)) return;
    this.spark(s,'#9bfbf4');
    this.next[s.id]=Math.ceil(this.g.playT)+90;
    this.give({[s.mat]:2}); this.update();
  }
  blocked(item) {
    const P=this.g.p, lv=P[item.key];
    if(lv===2 && item.key!=='wlv' && this.book.length<3) return '拓印 3 枚郵戳後解鎖';
    if(lv===3 && item.key==='wlv' && this.book.length<6) return '拓印 6 枚郵戳後解鎖';
    if(lv===4 && item.key==='wlv' && !legs.some(l=>this.done(l.id))) return '完成任一渡誌委託後解鎖';
    return '';
  }
  afford(r) {
    const P=this.g.p;
    return !!r && P.col>=r.col && Object.entries(r.need).every(([k,v])=>P.mat[k]>=v);
  }
  upgrade(item,lv) {
    const G=this.g, P=G.p, r=item.recipes[lv];
    if(P[item.key]!==lv || !this.afford(r) || this.blocked(item)) return false;
    P.col-=r.col;
    for(const [k,n] of Object.entries(r.need)) P.mat[k]-=n;
    P[item.key]++;
    if(this.track==='forge'||this.track==='need-'+item.key) this.track='';
    G.snd.play('hammer'); this.update();
    G.ui.toast(item.name_zh+' +'+P[item.key]+'　已裝備');
    return true;
  }
  epilogue() {
    const notes=[];
    if(this.relay) notes.push(this.relay===1?'那副雪橇又能走了。工具袋裡多了洛棠畫的刻度尺。':'洛棠把空藥瓶洗乾淨，裝進第一天量冰的雪。');
    if(this.sounded) notes.push('今天的冰厚旁邊，第一次有人寫了時辰。');
    for(const l of legs) if(this.done(l.id)) notes.push(this.outcome(l));
    return notes;
  }
}
