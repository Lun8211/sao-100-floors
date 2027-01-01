// 原生 dialog 與 SVG，無須載入 3D 引擎。每個選單只建立一次外框和導覽列。
const paths = {
  profile:'M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 1 0 0 9ZM4 21v-1q0-6 8-6t8 6v1H4Z',
  storage:'M3 9 6 4h12l3 5v11H3zM3 9h18M9 13h6',
  skills:'M14 2 4 14h7l-1 8 10-13h-7Z',
  journal:'M5 3h14v18H5zM9 3v18M12 8h4m-4 4h4',
  map:'m2 5 6-2 8 3 6-2v15l-6 2-8-3-6 2zM8 3v15m8-12v15',
  settings:'M10 2h4l.7 2.7 2.2 1.2 2.6-.8 2 3.5-2 2v2.8l2 2-2 3.5-2.6-.8-2.2 1.2L14 22h-4l-.7-2.7-2.2-1.2-2.6.8-2-3.5 2-2v-2.8l-2-2 2-3.5 2.6.8 2.2-1.2ZM16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  prev:'m15 5-7 7 7 7', close:'M6 6l12 12M6 18 18 6',
  seal:'M12 1 20 12 12 23 4 12Z M12 7 15 12 12 17 9 12Z M1 12h5m12 0h5',
  quality:'M3 5h18v12H3zM8 21h8m-4-4v4M6 14l4-4 3 3 2-2 3 3',
  show:'M1 12q11-16 22 0-11 16-22 0ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z',
  skip:'M5 5v14l11-7zM19 5v14',
  quiet:'M2 8h10m-8 4h5m-7 4h10m1-4 4-6 4 6-4 6Z',
  radar:'M20 12a8 8 0 1 1-8-8m0 8 8-8m-8 4a4 4 0 1 0 4 4',
  muted:'M3 9h4l5-4v14l-5-4H3ZM16 9l6 6m-6 0 6-6',
  effects:'M3 9h4l5-4v14l-5-4H3ZM16 8q4 4 0 8m3-11q6 7 0 14',
  ambient:'M5 19C-1 8 13 5 21 3c0 12-5 20-16 16ZM3 22l13-13',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 4.5 2.6Q12 12.5 12 14m0 3v.2',
  home:'M2 12 12 3l10 9m-17-1v10h5v-6h4v6h5V11'
};
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
export function symbol(id) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${Object.hasOwn(paths,id)?paths[id]:paths.seal}"/></svg>`;
}

export function createMenu(sheet, tabs, floor='01') {
  const ids=Object.keys(tabs);
  sheet.classList.add('ac-menu');
  sheet.innerHTML=`<nav aria-label="主選單">${ids.map(k=>`<button type="button" data-action="${esc(k)}" aria-label="${esc(tabs[k][0])}">${symbol(k)}<span>${esc(tabs[k][0])}</span></button>`).join('')}</nav>
    <section class="panel">
      <header><button type="button" aria-label="返回" class="back" data-action="back">${symbol('prev')}</button>
      <div class="ac-emblem"></div><h2 id="heading"><span></span><small></small></h2>
      <button type="button" data-action="close" aria-label="關閉">${symbol('close')}</button></header>
      <div id="body-panel"></div>
      <footer>${symbol('seal')} AINCRAD　/　${esc(floor)}<span></span></footer>
    </section>`;
  sheet.setAttribute('aria-labelledby','heading');
  const find = sel=>sheet.querySelector(sel);
  const rail=find('nav'), body=find('#body-panel'), title=find('h2 span'), en=find('h2 small');
  const badge=find('.ac-emblem'), back=find('.back'), status=find('footer span');
  const emblems=new Map();
  let scrolled=false;
  body.addEventListener('scroll',()=>{scrolled=body.scrollTop!==0;},{passive:true});
  let last=0, animation;
  let currentHeading;
  function mode(text){if(status.textContent!==text) status.textContent=text;}
  function setLabels(labels) {
    if (!labels || typeof labels !== 'object') return;
    tabs = { ...tabs };
    for (const [index, id] of ids.entries()) {
      if (!Object.hasOwn(labels, id) || !labels[id]) continue;
      const value = labels[id];
      tabs[id] = [value, tabs[id][1]];
      const button = rail.children[index];
      const span = button?.querySelector('span');
      if (span) span.textContent = value;
      button?.setAttribute('aria-label', value);
    }
    if (currentHeading && Object.hasOwn(labels, currentHeading) && labels[currentHeading]) title.textContent = tabs[currentHeading][0];
    if (Object.hasOwn(labels, 'nav') && labels.nav) rail.setAttribute('aria-label', labels.nav);
    if (Object.hasOwn(labels, 'back') && labels.back) back?.setAttribute('aria-label', labels.back);
    if (Object.hasOwn(labels, 'close') && labels.close) find('[data-action=close]')?.setAttribute('aria-label', labels.close);
  }
  // html 限呼叫端可信任的模板，名稱及樓層資料使用純文字。
  function render({id,heading=tabs[id],html,nav=true,hasBack=false,info='',animate=true}) {
    currentHeading = heading === tabs[id] ? id : null;
    const pos=ids.indexOf(id), showNav=nav && pos>=0;
    const opening=!sheet.open;
    if (!opening && showNav && !rail.hidden && document.activeElement!==rail.children[pos]) {
      rail.children[pos].focus({preventScroll:true});
    }
    if (scrolled) body.scrollTop=0;
    sheet.classList.toggle('solo',!showNav);
    sheet.classList.toggle('changing',!opening);
    sheet.dataset.page=id;
    rail.hidden=!showNav;
    const dir=pos<last ? -1 : 1;
    if (showNav) {
      rail.style.setProperty('--active',pos);
      for (const btn of rail.children) {
        const active=String(btn.dataset.action===id);
        if (btn.getAttribute('aria-pressed')!==active) btn.setAttribute('aria-pressed',active);
      }
      last=pos;
    }
    back.hidden=!hasBack;
    badge.hidden=hasBack;
    if (!hasBack && ids.includes(id)) {
      if (!emblems.has(id)) emblems.set(id,rail.children[pos].firstElementChild.cloneNode(true));
      badge.replaceChildren(emblems.get(id));
    } else if (!hasBack) badge.innerHTML=symbol(id);
    title.textContent=heading[0];
    en.textContent=heading[1];
    mode(info);
    animation?.cancel();
    body.innerHTML=html;
    if (!opening && animate && !matchMedia('(prefers-reduced-motion:reduce)').matches) animation=body.animate([
      {opacity:.45,transform:`translateX(${dir*9}px)`},{opacity:1,transform:'none'}
    ],{duration:155,easing:'cubic-bezier(.18,.8,.21,1)'});
  }
  return { render,mode,setLabels };
}

export const quality = {auto:'自動',detail:'精細',smooth:'流暢'};
const modes=Object.keys(quality);
export function settingsPanel(prefs, { localized = false } = {}) {
  const text = (key, label) => localized ? `<span data-i18n="${key}">${label}</span>` : label;
  const aria = (key, label) => `aria-label="${label}"${localized ? ` data-i18n-label="${key}"` : ''}`;
  function toggle(k,title,key) {
    return `<button type="button" class="ac-line" role="switch" aria-checked="${!!prefs[k]}" data-action="toggle-${k}">
      ${symbol(k)}${text(key,title)}<i class="ac-switch" aria-hidden="true"></i></button>`;
  }
  function volume(k,title,key) {
    const v=Math.max(0,Math.min(100,Number(prefs[k])||0));
    return `<label class="ac-line">${symbol(k)}${text(key,title)}<input type="range" ${aria(key,title)} min="0" max="100" value="${v}" data-level="${k}" style="--fill:${v}%"><output>${v}%</output></label>`;
  }
  const pos=Math.max(0,modes.indexOf(prefs.quality));
  const qualityKeys = { auto:'common.settings.auto', detail:'common.settings.detail', smooth:'common.settings.smooth' };
  return `<section class="ac-settings" ${aria('common.settings.preferences','偏好設定')}>
    <div class="ac-line">${symbol('quality')}${text('common.settings.quality','畫質')}<div class="ac-choice" role="group" ${aria('common.settings.quality','畫質')} style="--choice:${pos}">
      ${modes.map((k,i)=>`<button type="button" data-action="quality-${k}" aria-pressed="${pos===i}">${text(qualityKeys[k],quality[k])}</button>`).join('')}</div></div>
    <div class="ac-observe">${toggle('show','觀測模式','common.settings.observe')}<button type="button" data-action="tools" ${prefs.show?'':'hidden'}>${text('common.settings.tools','觀測工具 ›')}</button></div>
    ${toggle('skip','略過登入動畫','common.settings.skip')}${toggle('quiet','減少動態效果','common.settings.motion')}${toggle('radar','顯示小地圖','common.settings.minimap')}
    <div class="ac-audio">${toggle('muted','靜音','common.settings.mute')}${volume('effects','系統音效','common.settings.effects')}${volume('ambient','環境音量','common.settings.ambient')}</div>
    <div class="ac-links"><button type="button" data-action="help">${symbol('help')}${text('common.settings.help','操作手冊')}</button><button type="button" data-action="home">${symbol('home')}${text('common.settings.home','返回百層觀測塔')}</button></div>
  </section>`;
}
export function syncSettings(root,prefs) {
  const choice=root.querySelector('.ac-choice');
  if (!choice) return;
  choice.style.setProperty('--choice',Math.max(0,modes.indexOf(prefs.quality)));
  for (const b of choice.children) b.setAttribute('aria-pressed',String(b.dataset.action==='quality-'+prefs.quality));
  for (const b of root.querySelectorAll('[role=switch]')) b.setAttribute('aria-checked',String(!!prefs[b.dataset.action.slice(7)]));
  root.querySelector('[data-action=tools]').hidden=!prefs.show;
}
export function paintVolume(el) {
  el.style.setProperty('--fill',el.value+'%');
  el.nextElementSibling.textContent=el.value+'%';
}
