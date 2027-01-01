import { readiness } from './temper.js';
import { gear, legs, stamps, seams, sites } from './ledger.js';
import { MAT, PLATES, PLATE_TX, LAMP_TX, CHESTS } from './data.js';

const icons = {
  wlv:'M5 18 17 6l3-1-1 3L7 20m-4-6 7 7M3 21l3-3',
  coat:'M9 4 4 7 2 15l3 2 2-5v8h10v-8l2 5 3-2-2-8-5-3-3 4zM12 8v12',
  cuff:'m4 9 10-5 5 11-10 5zm1 3 10-5m-7 10 10-5',
  sole:'M6 4h8v10l6 2v4H3v-4l3-5zM3 17h17M6 8h8',
  stamp:'M5 18v-3l5-3-2-6 4-3 4 3-2 6 5 3v3zM4 21h16',
  log:'M3 4h7l2 2 2-2h7v15h-7l-2 2-2-2H3zM12 6v15M6 9h3m-3 4h3'
};
// 每枚戳記有自己的刻紋，順序對應 ledger 的郵路。
const dies=[
 'M3 13h18l-4 6H7zM12 13V3l7 8H5zM5 22h14',
 'M4 20 17 3q6-2 4 4L4 20Zm6-3q7 7 10 1M16 9l2-2',
 'M2 6h20v4q-5 2 0 4v4H2v-4q5-2 0-4zM15 7v2m0 2v2m0 2v2',
 'M4 7h12v6H4zm3 6v5m7-5v5M2 18h16q5 0 4-4M9 7V4h5v3',
 'M4 9h13v5q0 8-7 6-6 0-6-6zM17 10h3q4 5-3 5M9 6q-3-1 0-4m4 4q-3-1 0-4',
 'M12 2l2 6 7 2-7 2-2 6-2-6-7-2 7-2zM4 20q4-2 8 0t8 0',
 'M3 10h5l10-6v16L8 14H3zM8 14v5m13-9v4',
 'M3 14 17 5l4 6-14 9zM6 15l9-6m-3 5 6-4M3 6h6m8 13h4',
 'M11 3 4 14h7zm3 3v8h6zM2 17h20l-4 4H6z',
 'M8 3h8v18H8zM8 6h4M8 10h6M8 14h4M8 18h6',
 'M2 8h13q5 0 3-4t-5 0M5 12h14q5 1 2 4M2 16h9q4 1 2 4t-5-1',
 'M5 16Q1 5 12 4t8 13M8 20Q4 7 12 7t5 12M11 18q-3-8 1-8t2 11'
];
function symbol(name,index) {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',dies[index] || icons[name]); svg.append(path); return svg;
}
export function pages(ui,h) {
  const G=ui.G, P=G.p, V=G.voyage;
  const node=(cls,...kids)=>h('div',{cls},...kids);
  const text=t=>h('p',{},t);
  const btn=(label,on,cls='go')=>h('button',{cls,on},label);
  const track=id=>btn(id===V.track?'已追蹤 · 返回':'追蹤',()=>V.follow(id));
  const mast=(icon,over,title,info)=>node('logmast',symbol(icon),node('',h('small',{},over),h('strong',{},title),info));
  const inv=()=>node('pouch',Object.entries(MAT).map(([k,n])=>h('span',{},n,h('b',{},String(P.mat[k])))));
  function journal(){
    const n=legs.filter(q=>V.done(q.id)).length;
    return [mast('log','第三渡隊　／　主線',V.main()[1],btn(V.track?'改追蹤主線':'回到渡線',()=>V.follow(''))),
      h('h3',{},'渡誌委託　'+n+' / 4'),node('cards',legs.map((l,i)=>{
        const at=V.step[l.id],s=l.steps[at],last=l.steps[at-1];
        return node('entry'+(s?'':' complete'),node('line',h('small',{},'0'+(i+1)+'　'+l.name_en),h('b',{},s?at+' / '+l.steps.length:'已完成')),
          h('strong',{},l.name_zh),text(s?l.note:V.outcome(l)),
          last?h('details',{},h('summary',{},'重讀線索'),l.steps.slice(0,at).map(([id,t,...lines])=>text(sites[id].name_zh+'　'+lines.join('')))):null,
          h('small',{},l.fee+' 珂爾　'+Object.entries(l.items).map(([k,n])=>MAT[k]+' ×'+n).join('　')),
          s?node('line',node('',h('b',{},sites[s[0]].name_zh),text(s[1])),track(l.id)):null);
      })),
      h('h3',{},'湖上舊事'),node('cards',[
        ['八塊船牌',G.hungN===8?'已掛回八塊':('找到 '+G.plates.length+'／8，掛回 '+(G.hungN||0)+'。帶回鎮上的船牌牆。')],
        ['三盞沒點的燈',G.lampQ===2?'已點亮'+G.lampL.map(i=>LAMP_TX[i]).join('、'):G.lampQ?'點亮 '+G.lampL.length+'／3。'+(G.lampL.length===3?'找塔維交差。':'先去東西淺灘。'):'跟貝蘭談過後，找雜貨商塔維。'],
        ['老鑿冰蟹',G.crabX?'沉舟灣已安靜下來。':'循東岸的船骸去沉舟灣。']
      ].map(([a,b])=>node('entry',h('strong',{},a),text(b)))),
      ...V.epilogue().slice(0,Number(!!V.relay)+Number(V.sounded)).map(text)];
  }
  function album(){
    const n=V.book.length;
    return [mast('stamp',n===12?'湖上郵差　／　全套':'薄冰湖　／　冬季郵路','船郵戳　'+n+' / 12','找金色光標，靠近後拓印。郵戳永久收藏。'),
      node('levels',...['防具 +3','長劍 +4','湖上郵差'].map((s,i)=>{const t=[3,6,12][i];return h('span',{cls:n>=t?'ok':''},(n>=t?'✓ ':t+' 枚 · ')+s)})),
      node('cards seals',stamps.map((s,i)=>{
        const got=V.book.includes(s.id);
        return node('entry'+(got?' ink':''),node('line',h('strong',{},('0'+(i+1)).slice(-2)+'　'+s.name_zh),got?symbol('stamp',i):track(s.id)),text(got?s.text:s.hint));
      })),h('h3',{},'船牌　'+G.plates.length+' / '+PLATES.length),node('pouch',PLATE_TX.map((n,i)=>h('span',{},G.plates.includes(i)?n:'未拾取'))),
      text('沿岸木箱　'+G.chests.length+' / '+CHESTS.length+'　　舊船燈　'+G.lampL.length+' / 3')];
  }
  function craft(atForge=false){
    const current={wlv:'攻擊 '+Math.round(P.atk),coat:'減傷 '+P.coat*5+'%',cuff:'回復 +'+P.cuff*10+'%',sole:'負擔 −'+P.sole*8+'%'};
    return [mast('wlv','荷妲　／　'+P.col.toLocaleString()+' 珂爾',atForge?'鍛造與縫製':'強化配方',atForge?'強化後立即穿戴，自動存檔。':btn('帶我去鍛造爐',()=>V.follow('forge'))),text(readiness(P)),inv(),
      node('cards',gear.map(item=>{
        const lv=P[item.key],r=item.recipes[lv], lock=V.blocked(item);
        const next=V.plan(item)?.closest;
        const gather=next?btn('追蹤缺料 · '+next.name_zh,()=>V.follow('need-'+item.key)):null;
        const action=r&&atForge?btn('強化至 +'+(lv+1),()=>{
          const panel=document.getElementById('panel'),y=panel.scrollTop;
          if(V.upgrade(item,lv)) { ui.forge(G); panel.scrollTop=y; }
        }):null;
        if(action) action.disabled=!!lock||!V.afford(r);
        return node('entry',node('line',symbol(item.key),h('strong',{},item.name_zh+' +'+lv),h('b',{},current[item.key])),text(item.tip),
          r?node('costs',...Object.entries({...r.need,col:r.col}).map(([k,n])=>{
            const have=k==='col'?P.col:P.mat[k];
            return h('span',{cls:have>=n?'ok':'lack'},(MAT[k]||'珂爾')+' '+have+' / '+n);
          })):h('small',{},'已達最高強化'),lock?text(lock):null,action,gather);
      })),
      h('h3',{},'採集路線'),text('每處採集 2 份，遊戲內 90 秒後可再取。狼牙來自霜針林，冰鉗尖來自湖面，黑岩鐵來自門衛。'),
      node('harvest',['resin','wire','salt'].map(k=>{
        const dist=s=>Math.hypot(P.p.x-s.x,P.p.z-s.z);
        const s=seams.filter(s=>s.mat===k).sort((a,b)=>V.remaining(a)-V.remaining(b)||dist(a)-dist(b))[0];
        return node('line',h('b',{},MAT[k]),V.remaining(s)?V.remaining(s)+' 秒後可採集':Math.round(dist(s))+' m',V.remaining(s)?null:track(s.id));
      }))];
  }
  return {journal,album,craft};
}
export function pins(G) {
  const V=G.voyage, [x,z]=G.W.npcSpots.hedda;
  const list=[{x,z,name_zh:'荷妲的鍛造爐',id:'forge',kind:'forge'}];
  for(const l of legs){
    const step=l.steps[V.step[l.id]];
    if(step) list.push({...sites[step[0]],id:l.id,kind:'quest',name_zh:l.name_zh+' · '+step[1]});
  }
  for(const s of [...stamps,...seams]) if(V.available(s)) list.push(s);
  return list;
}
