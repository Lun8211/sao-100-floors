// 介面語言。遊戲的文字全部用中文寫，英文模式在畫到畫面之前換掉：
// 句子和樣板對照在 lang-en.js，{0} 是會變的部分。切回中文時把原文放回去。
const CJK=/[\u3400-\u9fff]/,LETTER=/[A-Za-z0-9’”)%]/;
const MARK={'、':', ','，':', ','。':'. ','：':': ','；':'; ','（':' (','）':')','「':'“','」':'”','！':'! ','？':'? ','／':' / '};
let now='zh',D=null,W={},P=[],F=new Map(),memo=new Map(),watch=null,src=new WeakMap();
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export const lang=()=>now;
export const force=v=>{now=v;memo.clear()}; // 測試用，不碰畫面
export const spoken=()=>now==='en'?2:1; // 對話一次跳幾個字
export function use(dict){
 D=dict;W={};P=[];F=new Map();memo=new Map();
 for(const k in dict){
  if(k.includes('{0}')){const lit=k.split(/\{\d\}/);P.push({re:new RegExp('^'+lit.map(esc).join('([\\s\\S]*?)')+'$'),en:dict[k],n:lit.join('').replace(/\s/g,'').length,key:lit.reduce((a,b)=>b.length>a.length?b:a)})}
  else if(dict[k]){const t=k.trim();if(t.length>1){W[t]??=dict[k].trim();const L=F.get(t[0])||F.set(t[0],[]).get(t[0]);if(!L.includes(t))L.push(t)}}
 }
 P.sort((a,b)=>b.n-a.n);for(const L of F.values())L.sort((a,b)=>b.length-a.length)
}
const marks=s=>s.replace(/[、，。：；（）「」！？／]/g,m=>MARK[m]);
// 對照表裡沒有整句，就用認得的詞拼：剩下的中文越少越好，再來是詞越少越好
function piece(s){
 const n=s.length,best=Array(n+1).fill(null);best[n]={c:0,k:''};
 for(let i=n-1;i>=0;i--){let b={c:best[i+1].c+(CJK.test(s[i])?1000:0),k:null};for(const k of F.get(s[i])||[])if(s.startsWith(k,i)){const c=best[i+k.length].c+1;if(c<b.c)b={c,k}}best[i]=b}
 let out='';for(let i=0;i<n;){const k=best[i].k,t=k?W[k]:marks(s[i]);if(k&&out&&LETTER.test(out.at(-1))||!k&&/[A-Za-z0-9]/.test(t[0]||'')&&/[a-z’]$/.test(out)&&CJK.test(s[i-1]||'')){if(/^[A-Za-z0-9“]/.test(t))out+=' '}out+=t;i+=k?k.length:1}
 return out.replace(/ +([,.;:!?)])/g,'$1').replace(/([,.;:!?]) +/g,'$1 ').replace(/ {2,}/g,' ').replace(/　 ?\/ ?　/g,'　/　')
}
export function tr(s){
 if(now!=='en'||!D||typeof s!=='string'||!(CJK.test(s)||/[、，。「」（）：]/.test(s)))return s;
 if(memo.has(s))return memo.get(s);
 let t=D[s];
 if(t===undefined){
  const a=/^\s*/.exec(s)[0],b=/\s*$/.exec(s)[0],m=s.slice(a.length,s.length-b.length);
  if(D[m]!==undefined)t=a+D[m]+b;
  else{let keep=null;
   for(const p of P){if(p.key&&!s.includes(p.key))continue;const x=p.re.exec(s);if(!x)continue;
    const v=p.en.replace(/\{(\d)\}/g,(_,i)=>tr(x[+i+1]??''));if(!CJK.test(v)){t=v;break}keep??=v}
   if(t===undefined){let v=a+piece(m).trim()+b;if(keep&&count(keep)<count(v))v=keep;t=count(v)&&m.length>24?s:v}} // 拼不出來的長句留原文，不要中英混在一起
 }
 if(memo.size>6000)memo.clear();memo.set(s,t);return t
}
// 畫在畫布上的字（地圖、招式預演）也換
export function pen(c){if(c&&!c.pen52){c.pen52=1;for(const k of ['fillText','strokeText','measureText']){const f=c[k];if(f)c[k]=(t,...a)=>f.call(c,tr(String(t)),...a)}}return c}
const count=s=>(s.match(/[\u3400-\u9fff]/g)||[]).length;
// ── 畫面 ──
const ATTR=['aria-label','title','placeholder'],SKIP=new Set(['SCRIPT','STYLE','NOSCRIPT']);
function node(n){
 if(n.nodeType===3){const r=src.get(n);if(r&&r.en===n.data)return;const e=tr(n.data);if(e!==n.data){src.set(n,{zh:n.data,en:e});n.data=e}else src.delete(n);return}
 if(n.nodeType!==1||SKIP.has(n.tagName)||n.id==='who'&&n.textContent!=='旅人')return;
 for(const a of ATTR)if(n.hasAttribute(a))attr(n,a);
 for(let c=n.firstChild;c;c=c.nextSibling)node(c)
}
function attr(n,a){const v=n.getAttribute(a),r=src.get(n)||{};if(r[a]&&r[a].en===v)return;const e=tr(v);if(e!==v){r[a]={zh:v,en:e};src.set(n,r);n.setAttribute(a,e)}}
function undo(n){
 if(n.nodeType===3){const r=src.get(n);if(r&&r.en===n.data)n.data=r.zh;src.delete(n);return}
 if(n.nodeType!==1)return;const r=src.get(n);if(r){for(const a of ATTR)if(r[a]&&n.getAttribute(a)===r[a].en)n.setAttribute(a,r[a].zh);src.delete(n)}
 for(let c=n.firstChild;c;c=c.nextSibling)undo(c)
}
const hear=L=>{for(const m of L)if(m.type==='characterData')node(m.target);else if(m.type==='attributes')attr(m.target,m.attributeName);else for(const n of m.addedNodes)node(n)};
export async function setLang(v){
 v=v==='en'?'en':'zh';if(v===now)return now;
 if(v==='en'&&!D)try{use((await import('./lang-en.js')).default)}catch(e){console.error(e);return now}
 now=v;memo.clear();const root=document.documentElement;
 if(v==='en'){root.lang='en';node(root);watch??=typeof MutationObserver==='undefined'?null:new MutationObserver(hear);watch?.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:ATTR})}
 else{watch?.disconnect();root.lang='zh-Hant';undo(root)}
 return now
}
// 網址帶 ?lang=en，或上次選過英文，一開始就用英文
export function startLang(){let v='';try{v=new URLSearchParams(location.search).get('lang')||JSON.parse(localStorage.getItem('f052.set')||'{}').lang||''}catch{}return setLang(v)}
