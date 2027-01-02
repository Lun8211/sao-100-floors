/**
 * 第 47 層 回憶之丘與繁花之城 — 選擇選單
 * 職責：SAO 風選擇選單
 * 來源：原單檔 index.html 第 4483–4511 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：Snd
 * 匯出（kernel 共享）：choiceEl, closeChoices, openChoices
 */

let kernel;


function openChoices(title,items){
  kernel.closeChoices();
  kernel.choiceEl=document.createElement("div");kernel.choiceEl.dataset.scrollable="1"; /* 窄屏可捲，touchmove 放行 */
  kernel.choiceEl.style.cssText="position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:40;"+
    "background:var(--us-window,linear-gradient(160deg,rgba(22,30,42,.94),rgba(12,17,25,.95)));color:var(--us-ink,#fff);border:1px solid var(--us-rule,rgba(255,255,255,.45));"+
    "border-left:4px solid var(--us-accent,#f2a81d);padding:18px 20px;width:min(340px,90vw);box-shadow:0 20px 60px rgba(0,0,0,.6);"+
    "clip-path:polygon(0 0,calc(100% - 18px) 0,100% 18px,100% 100%,0 100%)";
  kernel.choiceEl.innerHTML="<div style='font-size:10px;font-weight:900;letter-spacing:.4em;color:var(--us-mark-ink,#f2b64d)'>TELEPORT</div>"+
    "<div style='font-size:19px;font-weight:900;letter-spacing:.14em;margin:4px 0 13px'>"+title+"</div>";
  items.forEach(([label,sub,fn])=>{
    const b=document.createElement("button");
    b.style.cssText="display:flex;justify-content:space-between;align-items:center;width:100%;margin:6px 0;padding:11px 14px;"+
      "background:var(--us-inset,rgba(255,255,255,.07));border:1px solid var(--us-rule,rgba(255,255,255,.28));color:var(--us-ink,#fff);font-family:inherit;"+
      "font-size:14.5px;font-weight:700;letter-spacing:.08em;cursor:pointer;text-align:left";
    b.innerHTML=label+"<span style='font-size:10.5px;color:var(--us-ink-2,#9fc6de);letter-spacing:.1em'>"+(sub||"")+"</span>";
    b.onmouseenter=()=>{b.style.background="var(--us-accent,rgba(242,168,29,.85))";b.style.color="var(--us-on,#fff)"};
    b.onmouseleave=()=>{b.style.background="var(--us-inset,rgba(255,255,255,.07))";b.style.color="var(--us-ink,#fff)"};
    b.onclick=()=>{b.blur();kernel.closeChoices();fn()};
    kernel.choiceEl.appendChild(b);
  });
  const c=document.createElement("button");
  c.textContent="取消";
  c.style.cssText="width:100%;margin-top:9px;padding:9px;background:transparent;border:1px solid var(--us-rule,rgba(255,255,255,.3));"+
    "color:var(--us-ink-2,#cfe3f2);font-family:inherit;font-weight:700;letter-spacing:.3em;cursor:pointer";
  c.onclick=()=>{c.blur();kernel.closeChoices()};kernel.choiceEl.appendChild(c);
  document.body.appendChild(kernel.choiceEl);kernel.Snd.ui();
}

function closeChoices(){if(kernel.choiceEl){kernel.choiceEl.remove();kernel.choiceEl=null}}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.openChoices = openChoices;
  kernel.closeChoices = closeChoices;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ---------- 選擇選單（SAO 風） ---------- */
kernel.choiceEl = null;
}
