// MIT · ai_assisted: true · human_reviewed: true
// The inn's album is deliberately separate from the tower save. Whole PNGs
// are stored only on request. Never rotate out an older picture silently.
const limit=12;
// Where the reader stands after a print is taken out: the same slot, which now
// holds the following print, or the new last one. Paging wraps at both ends.
export const after=(index,count)=>Math.max(0,Math.min(index,count-1));
export const turn=(index,step,count)=>count?((index+step)%count+count)%count:0;

function transact(operation,photo){
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open('laurel-054-album',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('prints',{autoIncrement:true,keyPath:'id'});
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result;
      try{
        const tx=db.transaction('prints',operation==='list'?'readonly':'readwrite');
        const shelf=tx.objectStore('prints');
        let result;
        tx.oncomplete=()=>resolve(result);
        tx.onabort=()=>reject(tx.error);
        if(operation==='add'){
          const count=shelf.count();
          count.onsuccess=()=>{
            result=count.result<limit;
            if(result)shelf.add(photo);
          };
        }else if(operation==='remove')shelf.delete(photo.id);
        else{
          const list=shelf.getAll();
          list.onsuccess=()=>{result=list.result.reverse()};
        }
      // A refused transaction used to leave the caller waiting on "Saving…".
      }catch(error){reject(error)}
      finally{db.close()}
    };
  });
}

export function createAlbum(practice){
  let prints=[],serial=0,modal,lastId=null,lastTop=null;
  const kept=new WeakMap();
  async function store(op,photo){
    if(!practice)return transact(op,photo);
    if(op==='list')return prints.slice();
    if(op==='remove'){prints=prints.filter(x=>x.id!==photo.id);return}
    if(prints.length>=limit)return false;
    prints.unshift({...photo,id:++serial});
    return true;
  }
  async function add(blob,title){
    const ok=await store('add',{title,blob,at:Date.now()});
    const en=document.documentElement.lang==='en';
    const message=!ok?(en?'Album full · download instead':'相簿已滿，請下載'):
      practice?(en?'Kept for practice only':'僅本次練習保留'):(en?'Kept at the inn':'已收入旅店相簿');
    return {saved:ok,message};
  }
  // A full album may have a free slot after a removal in a second tab.
  // Share pending requests, but only memoise a committed print. The photo
  // UI needs the outcome independently of the current display language.
  function keep(blob,title,{receipt=false}={}){
    if(!blob?.size)return Promise.reject(Error('Empty print'));
    let job=kept.get(blob);
    if(!job){
      job={result:add(blob,title)};
      kept.set(blob,job);
      job.result.then(result=>{if(!result.saved)kept.delete(blob)},()=>kept.delete(blob));
    }
    if(receipt)return job.result;
    // Preserve the original promise and text interface for other callers.
    return job.text??=job.result.then(result=>result.message);
  }
  function printedAt(item){
    const at=item.at;
    // Stored metadata is optional. Never coerce a boolean or arbitrary object
    // into a date, or let malformed metadata block the original image.
    if(typeof at!=='number'&&!(typeof at==='string'&&at.trim())&&!(at instanceof Date))return null;
    const d=new Date(at);
    return Number.isFinite(d.getTime())?d:null;
  }
  function show(L,done){
    if(modal)return;
    const box=modal=document.createElement('dialog');
    box.id='inn-album';
    box.setAttribute('aria-label',L('旅店相簿','Inn album'));
    const button=(id,label)=>'<button data-print="'+id+'">'+label+'</button>';
    box.innerHTML='<header><div><small>054　 /　 AFTERGLOW INN</small><h2>'+L('旅店相簿','Guest album')+'</h2></div>'+
      button('exit',L('闔上　Esc','Close　Esc'))+'</header><figure><img hidden alt=""><figcaption aria-live="polite">…</figcaption></figure>'+
      '<footer>'+button('prev','← '+L('前一張','Previous'))+button('next',L('下一張','Next')+' →')+
      button('save',L('下載照片','Download PNG'))+button('delete',L('移除','Remove'))+button('confirm',L('確定移除這張？','Confirm removal?'))+'</footer>';
    const img=box.querySelector('img'),caption=box.querySelector('figcaption');
    // In a short window the print gives way, so the caption and the buttons
    // under it stay on screen without scrolling.
    img.style.maxHeight='min(55vh,calc(95dvh - 280px))';
    const b=id=>box.querySelector('[data-print="'+id+'"]');
    let entries=[],index=0,url=null,confirm=false,pending=false;
    // Keep the keyboard on a control that still works. Close is always there.
    function focus(id){
      const node=b(id);
      (node&&!node.disabled&&!node.hidden?node:b('exit')).focus({preventScroll:true});
    }
    function release(){
      if(url)URL.revokeObjectURL(url);
      url=null;img.hidden=true;img.removeAttribute('src');
    }
    // Removal is two steps. While the question is up, the first button backs out.
    function ask(on){
      confirm=on;
      b('confirm').hidden=!on;
      b('delete').textContent=on?L('先不移除','Keep it'):L('移除','Remove');
    }
    function present(message){
      if(!box.open)return;
      release();ask(false);
      const item=entries[index];
      b('prev').disabled=b('next').disabled=entries.length<2;
      b('delete').disabled=b('save').disabled=!item;
      const held=document.activeElement;
      if(!box.contains(held)||held.disabled||held.hidden)focus('exit');
      if(!item){
        caption.textContent=message||L('相簿還空著。去主街、湖邊、白尾崖或舞會按 V 合照，再選「收入旅店相簿」。',
          'Press V in town, at the lake, at the bluff or at the ball. Choose “Keep in album”.');
        return;
      }
      lastId=item.id;lastTop=entries[0].id;
      url=URL.createObjectURL(item.blob);
      const title=typeof item.title==='string'?item.title:'',date=printedAt(item);
      img.src=url;img.alt=title;img.hidden=false;
      // The count and the date never break in two. A long title wraps between them.
      const fixed=text=>{
        const span=document.createElement('span');
        span.style.whiteSpace='nowrap';span.textContent=text;
        return span;
      };
      // A print from before titles and dates were stored shows neither.
      caption.replaceChildren(fixed((index+1)+' / '+entries.length));
      if(title)caption.append('　'+title);
      if(date)caption.append('　',fixed(date.toLocaleDateString(document.documentElement.lang)));
    }
    box.onkeydown=e=>{
      if(e.repeat&&['Enter','NumpadEnter','Space'].includes(e.code))e.preventDefault();
      // Focus stays inside the native modal, as in the group photo. The arrow
      // keys below only reach this handler while the focus is in the album.
      if(e.key==='Tab'){
        const buttons=[...box.querySelectorAll('button:enabled:not([hidden])')];
        const pos=buttons.indexOf(document.activeElement);
        if(pos<0||pos===(e.shiftKey?0:buttons.length-1)){
          e.preventDefault();
          buttons[e.shiftKey?buttons.length-1:0].focus();
        }
        return;
      }
      if(e.altKey||e.ctrlKey||e.metaKey||pending||entries.length<2)return;
      // Arrow keys page from any control and leave the focus where it is.
      const step={ArrowLeft:-1,ArrowRight:1,Home:-index,End:entries.length-1-index}[e.key];
      if(step===undefined)return;
      e.preventDefault();
      if(step){index=turn(index,step,entries.length);present()}
    };
    // Esc first withdraws an open removal question, then closes the album.
    box.oncancel=e=>{
      if(!confirm||pending)return;
      e.preventDefault();ask(false);focus('delete');
    };
    box.onclose=()=>{release();box.remove();modal=null;done()};
    box.onclick=async e=>{
      const key=e.target.dataset.print;
      if(key==='exit')return box.close();
      if(!entries.length||pending||!key||e.detail>1)return;
      const item=entries[index];
      if(key==='save'){
        const link=document.createElement('a');
        link.download='Laurel-054-'+(printedAt(item)?.getTime()??item.id)+'.png';link.href=url;link.click();
      }else if(key==='delete'){
        ask(!confirm);
      }else if(key==='confirm'&&confirm){
        pending=true;
        focus('delete');
        try{
          await store('remove',item);
          entries.splice(index,1);index=after(index,entries.length);present();
          // Stay on Remove, which asks again, or on Close once the album is empty.
          if(box.open)focus('delete');
        }catch{
          ask(false);
          caption.textContent=L('無法移除。請重新開啟相簿。','Cannot remove. Reopen the album.');
        }
        finally{pending=false}
      }else{
        index=turn(index,key==='prev'?-1:1,entries.length);
        present();
      }
    };
    document.body.append(box);box.showModal();focus('exit');present('…');
    store('list').then(items=>{
      entries=items;
      // Reopen on the print last looked at. A newly kept print comes first.
      index=Math.max(0,items[0]?.id===lastTop?items.findIndex(x=>x.id===lastId):0);
      present();
      if(box.open&&document.activeElement===b('exit'))focus(items.length>1?'next':'exit');
    }).catch(()=>present(L('無法讀取相簿，請檢查瀏覽器儲存設定。','Check browser storage to read your photos.')));
  }
  return {show,keep,get busy(){return !!modal},dispose(){modal?.close();prints=[];lastId=lastTop=null}};
}
