/**
 * 第 056 層 — 共用介面 aincrad-ui 接入（Jimmy 2026-12-19 核准；同日照 floor-001 改版）
 * 視覺照 floor-001 town-ui.js profile()/journal() + interface.css 內容樣式：
 * 灰色人形剪影 SVG（silhouette 原路徑）、LEVEL/HP meter/探索、.row 裝備列、左圓形選單（共用 menu.css）。
 * 共用模組相對 import 不複製；載入失敗 fail-soft 保留既有 HUD；?nomenu 關閉。
 * 任務版查證：上游無共用 quest UI，journal 分頁為容器，內容由本層既有任務狀態填入。
 * 二段跳/空中衝刺不改（本模組不攔 Space/Shift）。
 * S54 正式接入（PR #1130，Jimmy 2026-12-31 定）：ui-skin 兩款 white/holo，
 * floor:56 使選擇只記在本層（localStorage aincrad-ui.skin.v1.056），主色暫定
 * 白款木門暖棕 #c07a2c、全息款紋章青綠 #37d6c8；載入失敗 fail-soft 保留原外觀。S54 已合併上游 main，正式以新 main 的
 * ui-skin 為準；本地尚無新 main，同步後確認 bridge.css/check.js 再驗。
 */
let kernel; let skin=null; /* S54 ui-skin 實例（設定頁切換列用） */
const CFG={"name": "帕尼村", "title": "木門與搖籃曲", "lv": "75", "weapon": "門閂大劍・守望者", "quest": "露露的搖籃曲與守門巨像", "attack": "queueAttack", "exploreTotal": 19};
const TABS={profile:['角色','STATUS'],storage:['裝備','EQUIPMENT'],skills:['技能','SKILLS'],journal:['日誌','JOURNAL'],map:['地圖','MAP'],settings:['設定','SETTINGS']};
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const txt=id=>document.getElementById(id)?.textContent?.trim()||'';
const PATHS={next:'m9 5 7 7-7 7',check:'M4 12l5 5L20 6',skills:'M14 2 4 14h7l-1 8 10-13h-7Z',
 map:'m2 5 6-2 8 3 6-2v15l-6 2-8-3-6 2zM8 3v15m8-12v15',
 journal:'M5 3h14v18H5zM9 3v18M12 8h4m-4 4h4',seal:'M12 1 20 12 12 23 4 12Z M12 7 15 12 12 17 9 12Z M1 12h5m12 0h5'};
const icon=k=>`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${PATHS[k]||PATHS.next}"/></svg>`;
function hp(){const p=kernel.player||kernel.P||{};const max=p.maxhp||p.maxHp||1000;return [Math.max(0,Math.round(p.hp??max)),max];}
function questText(){
 return txt('questt')+(txt('questd')?' — '+txt('questd'):'')||txt('objText')||document.querySelector('#expQuest')?.textContent?.trim()||CFG.quest;
}
/* 探索進度：讀本層既有探索 UI 文字（55 mbadge「探索 got/total」、56 寶箱/石碑/觀景加總），讀不到顯示 0/總數，不造假。 */
function exploration(){
 /* 只讀追蹤條收集列一處：舊寫法同時抓 #expRoot/#expTracker/#expPanel 等巢狀
    元素，同一段文字被重複加總，探索總數膨脹（2026-12-31 正式接入修正）。 */
 const src=document.querySelector('#expTracker .expCollect')?.textContent||'';
 let got=0,total=0,hit=false;
 for(const g of src.matchAll(/(?:寶箱|石碑|觀景)\s*(\d+)\s*\/\s*(\d+)/g)){got+=+g[1];total+=+g[2];hit=true;}
 return hit?[got,total]:[0,CFG.exploreTotal];
}
/* floor-001 town-ui.js silhouette() 原路徑 */
function silhouette(){
 return `<svg class="figure" viewBox="0 0 160 214" aria-hidden="true">
    <g fill="none" stroke="currentColor" opacity=".28">
      <circle cx="80" cy="106" r="70"/><circle cx="80" cy="106" r="61" stroke-dasharray="2 5"/>
      <path d="M0 106h160M80 0v214M17 25l126 162M17 187 143 25"/></g>
    <g fill="currentColor">
      <path d="M68 23l4-9 9-3 10 6 1 10-4 12-8 4-9-6Z"/>
      <path d="M68 42l12 6 12-6 12 9-9 31-3 13H68l-3-13-9-31Z"/>
      <path d="M53 53l9 22-13 26-7 26-8 2-1-10 9-30ZM107 53l-9 22 13 26 7 26 8 2 1-10-9-30Z"/>
      <path d="M68 99h24l7 35 3 56 7 11H91l-11-78-11 78H51l7-11 3-56Z"/>
    </g>
    <g stroke="#ca8721" stroke-width="1.5" fill="white"><path d="M28 124h-14V98M96 64h42V46" fill="none"/>
    <circle cx="34" cy="124" r="5"/><circle cx="94" cy="64" r="5"/></g>
  </svg>`;
}
const caption=t=>`<div class="label">${t}</div>`;
const row=(action,name,sub='',mark='next',current=false)=>
 `<button type="button" class="row" data-action="${action}"${current?' aria-current="true"':''}><span>${name}${sub?`<small>${esc(sub)}</small>`:''}</span>${icon(mark)}</button>`;
/* 技能斬擊圖示（照 Jimmy 參考圖：青水平弧／橙斜斬／紫垂直＋四芒星） */
const slash=(kind,color)=>`<svg class="slash ${kind}" viewBox="0 0 64 64" aria-hidden="true">${
 kind==='h'?`<path d="M6 40Q32 22 58 34Q34 34 10 46Z" fill="${color}"/><path d="M12 48Q34 38 52 42Q32 44 16 52Z" fill="${color}" opacity=".55"/>`
 :kind==='d'?`<path d="M14 52Q30 24 52 10Q38 32 22 54Z" fill="${color}"/><path d="M24 56Q38 34 54 22Q42 40 30 58Z" fill="${color}" opacity=".55"/>`
 :`<path d="M36 6Q40 32 34 58Q30 32 28 10Z" fill="${color}"/><path d="M44 12Q46 34 42 54Q40 34 38 16Z" fill="${color}" opacity=".55"/>`}
 <path d="M46 14l2.2 6.8L55 23l-6.8 2.2L46 32l-2.2-6.8L37 23l6.8-2.2Z" fill="#fff"/></svg>`;
const SKILLS=[['1','水平斬','h','#7fd4e8'],['2','斜斬','d','#f0a83e'],['3','垂直斬','v','#b18cff']];
function weaponName(){return kernel.currentWeapon?kernel.currentWeapon().name:CFG.weapon;}
function pages(id){
 const [cur,max]=hp(); const pct=Math.max(0,Math.min(100,cur/max*100));
 const [got,total]=exploration(); const xpct=total?Math.round(got/total*100):0;
 if(id==='profile')return `<div class="character"><button type="button" data-action="storage" aria-label="檢視隨身裝備" class="figure-slot">${silhouette()}</button><div>
    ${caption('LEVEL　'+CFG.lv)}<strong>Kirito</strong>
    <div class="meter"><b style="width:${pct}%"></b></div>HP　${cur.toLocaleString()} / ${max.toLocaleString()}
    <div class="meter xp"><b style="width:${xpct}%"></b></div>探索　${got} / ${total}
    <p>圈內　·　${CFG.name}</p>
    </div></div>`
   +row('storage',esc(weaponName()),'目前裝備 · 點選切換已持有武器')
   +row('skills','技能快捷欄','1 水平斬　2 斜斬　3 垂直斬','skills')
   +row('journal','探索記錄',got>=total?'全區已發現':CFG.title+'　·　每發現一處收集提升進度');
 if(id==='storage'){
   const weapons=kernel.weaponCatalog?kernel.weaponCatalog().filter(w=>kernel.weaponOwned(w.id)):[];
   const wrows=weapons.length?weapons.map(w=>{
     const cur=kernel.currentWeapon().id===w.id;
     return `<button type="button" class="row" data-action="weapon-${w.id}"${cur?' aria-current="true"':''} style="min-height:48px"><span>${esc(w.name)}<small>${esc(w.category)} · ${esc(w.feel)}${cur?' · 裝備中':''}</small></span>${icon(cur?'check':'next')}</button>`;
   }).join(''):row('storage',esc(weaponName()),'已裝備','check',true);
   return caption('武器（已持有 '+weapons.length+' 把'+((kernel.bossInArena||kernel.bossCombat)?' · Boss 戰中不可切換':'')+'）')
   +wrows
   +row('skills','回復結晶','快捷鍵依本層既有設定')
   +row('journal','珂爾',txt('colnum')||txt('invCol')||'—')
   +'<p>武器在雲帆櫃台購買；Boss 戰中不可切換。耐久第一期只顯示不損壞。</p>';}
 if(id==='skills')return caption('技能快捷欄　/　1 · 2 · 3')
   +SKILLS.map(([n,l,k,c])=>`<button type="button" class="row" data-action="skill-${n}"><span class="skill-name">${slash(k,c)}${n}　${l}</span><small>三段劍技第${'一二三'[n-1]}段</small></button>`).join('')
   +row('profile','二段跳＋空中衝刺','保留 Jimmy 既有操作，不受共用介面影響','seal');
 if(id==='journal')return caption('目前任務　/　進行中')
   +`<h3>${esc(CFG.quest)}</h3><p>${esc(questText())}</p>`
   +row('map','地標記錄',`探索 ${got} / ${total}`,'map')
   +row('profile','探索記錄',CFG.title,'journal');
 if(id==='map')return row('map',CFG.name,CFG.title,'map',true)
   +row('journal','探索地圖','按 M 開啟既有地圖')
   +row('profile','跨層','轉移門依本層既有連結','seal')
   +'<p>新地標需先步行抵達。</p>';
 return caption('SYSTEM　/　設定')+(skin?skin.control():'')
   +row('profile','BGM／音效','沿用本層既有聲音開關','skills')
   +row('profile','畫質','沿用既有自適應畫質','seal')
   +row('journal','共用介面','?nomenu 可關閉本面板','journal');
}
export function register(context){kernel=context;kernel.sharedMenuOpen=false;}
export async function init(context){
 kernel=context;
 if(new URLSearchParams(location.search).has('nomenu'))return;
 // 三格技能快捷欄（樓層自畫，共用 HUD 只有兩顆技能鍵；樣式照參考圖）
 const bar=document.createElement('div');bar.id='ac-skills';bar.setAttribute('aria-label','技能快捷欄');
 bar.innerHTML=SKILLS.map(([n,l,k,c])=>`<button type="button" class="sk" data-skill="${n}" aria-label="${l}"><span class="ic"><span class="n">${n}</span>${slash(k,c)}</span><label>${l}</label></button>`).join('');
 document.body.appendChild(bar);
 /* 第3段冷卻顯示：200ms 輪詢、只在秒數變化時改 DOM（不每幀配置） */
 const _sk3=bar.querySelector('[data-skill="3"]'),_sk3Label=_sk3?.querySelector('label');let _cdShown=-1;
 if(_sk3&&_sk3Label)setInterval(()=>{const ms=kernel.skillVfx?kernel.skillVfx.cooldownMs():0,sec=Math.ceil(ms/1000);
   if(sec===_cdShown)return;_cdShown=sec;
   _sk3.style.opacity=sec>0?'.45':'';_sk3Label.textContent=sec>0?('垂直斬 '+sec+'s'):'垂直斬';},200);
 const attack=n=>{const fn=kernel[CFG.attack];if(typeof fn==='function')fn(n);}; /* 技能分流：1/2/3 直接放對應段（第3段冷卻在各層 gate） */
 bar.addEventListener('click',e=>{const b=e.target.closest('[data-skill]');if(b){attack(Number(b.dataset.skill));b.blur();}});
 addEventListener('keydown',e=>{
   const t=e.target; if(t&&(t.isContentEditable||t.closest?.('input,textarea,select')))return;
   if(!e.repeat&&['Digit1','Digit2','Digit3'].includes(e.code)&&!document.getElementById('ac-sheet')?.open)attack(Number(e.code.slice(-1)));
 });
 let menu;
 try{
   /* S54：先接 ui-skin 再建選單，設定頁切換列與 --us-* 變數才齊；失敗保留原外觀 */
   try{const sm=await import('../../../../shared/ui-skin/skin.js');
     skin=sm.createUiSkin({floor:56,accent:{white:'#c07a2c',holo:'#37d6c8'}});
     kernel.uiSkin=skin; await skin.ready;
   }catch(e){console.info('[shared] ui-skin 未就緒，保留原外觀',e);}
   const mod=await import('../../../../shared/aincrad-ui/menu.js');
   const sheet=document.getElementById('ac-sheet'); if(!sheet)return;
   menu=mod.createMenu(sheet,TABS,'056');
   const open=(id='profile')=>{menu.render({id,info:'探索模式',html:pages(id)});if(!sheet.open)sheet.showModal();kernel.sharedMenuOpen=true;kernel.uiPanelOpen=true;};
   const close=()=>{if(sheet.open)sheet.close();kernel.sharedMenuOpen=false;if(!document.querySelector('#expPanel')||document.querySelector('#expPanel').style.display!=='block')kernel.uiPanelOpen=false;};
   kernel.openSharedMenu=open;kernel.closeSharedMenu=close;
   sheet.addEventListener('click',e=>{const a=e.target.closest('[data-action]')?.dataset.action;if(!a)return;
     if(a==='close'||a==='back')close();else if(TABS[a])open(a);
     else if(a.startsWith('weapon-')){if(kernel.equipWeapon&&kernel.equipWeapon(a.slice(7)))open('storage');}
     else if(a.startsWith('skill-')){close();attack(Number(a.slice(6)));}});
   sheet.addEventListener('close',()=>{kernel.sharedMenuOpen=false;kernel.uiPanelOpen=false;});
   const btn=document.createElement('button');btn.id='ac-menu-btn';btn.type='button';
   btn.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10"/></svg><span>選單</span>';
   btn.setAttribute('aria-label','開啟角色選單');
   btn.addEventListener('click',()=>{open('profile');btn.blur();});document.body.appendChild(btn);
   addEventListener('keydown',e=>{
     const t=e.target; if(t&&(t.isContentEditable||t.closest?.('input,textarea,select')))return;
     if(e.code==='KeyI'){e.preventDefault();sheet.open?close():open('profile');}
     if(e.code==='KeyJ'&&e.shiftKey){e.preventDefault();sheet.open?close():open('journal');}
   });
   if(new URLSearchParams(location.search).has('menu'))open(new URLSearchParams(location.search).get('menu')||'profile');
 }catch(e){console.info('[shared] aincrad-ui 未就緒，保留既有 HUD',e);}
}
