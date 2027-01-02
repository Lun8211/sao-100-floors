import {createI18n} from '../../../shared/i18n/i18n.mjs';
import {COMMON_LOCALES,COMMON_BUNDLES} from '../../../shared/i18n/common.mjs';
import {terms} from './lang-terms.mjs';

const locales=Object.keys(COMMON_LOCALES);
const labels={
 'zh-Hant':['八驛詞典','搜尋三語名稱','八驛','全塔用語','沒有符合的詞條'],
 en:['Waystation glossary','Search in any language','Waystations','Tower terms','No matches'],
 ja:['八駅の辞典','三言語で検索','八駅','共通用語','該当する項目がありません']
};
export const bundles=Object.fromEntries(locales.map(k=>[k,{...COMMON_BUNDLES[k],...terms[k]}]));
const groups=[Object.keys(terms.en),['canon.term.safe-zone','canon.term.teleport-gate','common.item.healing','common.item.antidote','common.item.teleport','common.item.corridor']];
const norm=s=>s.normalize('NFKC').trim().toLowerCase();
const index=new Map(groups.flat().map(k=>[k,norm([k,...locales.map(l=>bundles[l][k])].join(' '))]));
export const matches=(key,q)=>index.get(key).includes(norm(q));

let guide;
export function openGuide(){
 if(document.getElementById('guide52'))return;
 let preference;
 try{preference=JSON.parse(localStorage.getItem('f052.set')||'{}').lang}catch{}
 guide??=createI18n({bundles,preference});
 const modal=document.createElement('dialog');
 modal.id='guide52';modal.style.cssText='padding:0;border:none;border-radius:16px;background:#f4f7fa;color:#173351;width:min(94vw,680px);max-width:96vw;max-height:90dvh;box-shadow:0 15px 80px #001b';
 const root=document.createElement('div');
 modal.append(root);
 const view=root.attachShadow({mode:'open'});
 view.innerHTML=`<style>
 :host{display:block;font:16px/1.5 system-ui;text-align:left}
 header{background:#173351;color:white;padding:14px 18px}
 nav{display:flex;gap:8px;align-items:center}strong{flex:1}
 button,select,input{font:inherit;min-height:40px;border:0;border-radius:8px;padding:0 10px;color:#173351;background:white}
 button{cursor:pointer;background:#ffce77}input{width:100%;margin-top:12px;box-sizing:border-box}
 section{max-height:calc(88dvh - 120px);overflow:auto;overscroll-behavior:contain;padding:0 18px 10px}
 h3{font-size:14px;color:#916223;margin:14px 0 4px}
 article{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 18px;padding:9px 0;border-bottom:1px solid #dae3eb}
 small{color:#4e637a;font-size:14px}b{flex:1;min-width:130px}
 </style><header><nav><strong></strong><select></select><button></button></nav><input type="search"></header><section tabindex="0"></section>`;
 const find=s=>view.querySelector(s),input=find('input'),select=find('select'),section=find('section');
 for(const l of locales)select.add(new Option(COMMON_LOCALES[l],l));
 select.setAttribute('aria-label','Language');
 function draw(){
  const l=guide.locale,t=guide.t,[title,hint,places,common,empty]=labels[l];
  modal.lang=l;modal.setAttribute('aria-label',title);select.value=l;
  find('strong').textContent=title;find('button').textContent=t('common.action.close');
  input.placeholder=hint;input.setAttribute('aria-label',hint);
  section.replaceChildren();
  for(const [i,keys] of groups.entries()){
   const found=keys.filter(k=>matches(k,input.value));if(!found.length)continue;
   const heading=document.createElement('h3');heading.textContent=i?common:places;section.append(heading);
   for(const k of found){
    const row=document.createElement('article'),name=document.createElement('b'),alt=document.createElement('small');
    name.textContent=t(k);alt.textContent=locales.filter(x=>x!==l).map(x=>bundles[x][k]).join('  ·  ');
    row.append(name,alt);section.append(row)
   }
  }
  if(!section.childElementCount)section.textContent=empty;
  section.scrollTop=0
 }
 select.onchange=()=>{guide.setLocale(select.value);draw()};
 input.oninput=draw;find('button').onclick=()=>modal.close();
 modal.onclose=()=>modal.remove();
 modal.onkeydown=e=>e.stopPropagation();
 document.body.append(modal);draw();modal.showModal()
}
