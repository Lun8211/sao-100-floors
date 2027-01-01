// 本地測量畫面提交間隔。沒有網路請求，不寫入玩家存檔。
const scenes=['甦醒','卸甲','重踏','轉階','撞船','歸航'];
export function segment(t){
  return [11.65,15.35,19.65,22.82,29.5].filter(s=>s<=t).length;
}
export function stats(list){
  if(!list.length)return null;
  const ms=list.slice().sort((a,b)=>a-b);
  const pct=q=>ms[Math.ceil(q*ms.length)-1];
  return {frames:ms.length,fps:1000*ms.length/ms.reduce((a,b)=>a+b,0),
    median:pct(.5),p95:pct(.95),long:ms.filter(v=>v>34).length};
}
export function record(v,t,ms,canvas){
  if(!(ms>0)||!Number.isFinite(ms))return;
  const run=v.measure??={parts:scenes.map(()=>[]),min:Infinity,max:0};
  run.parts[segment(t)].push(ms);
  const n=canvas.width*canvas.height;
  run.min=Math.min(run.min,n);run.max=Math.max(run.max,n);
}
export function report(el,v){
  if(!v.measure)return;
  const {parts,min,max}=v.measure;
  const lines=[...parts,parts.flat()].map((row,i)=>{
    const s=stats(row);
    return [scenes[i]||'全段',...(s?[s.fps.toFixed(1),s.median.toFixed(1),s.p95.toFixed(1),s.long+'/'+s.frames]:['—','—','—','—'])];
  });
  const panel=document.createElement('section');
  panel.className='log29';
  panel.innerHTML='<b>滿閘廳　／　幀時間</b><button>關閉</button><table><thead><tr><th>鏡段</th><th>FPS</th><th>中位 ms</th><th>P95 ms</th><th>逾 34 ms</th></tr></thead><tbody>'+
    lines.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+
    '</tbody></table><small>繪製像素 '+(min/1e6).toFixed(2)+'–'+(max/1e6).toFixed(2)+' MP　·　僅在本機顯示</small>';
  panel.querySelector('button').onclick=()=>panel.remove();
  el.append(panel);
}
