// AI-assisted（Claude Code，claude-opus-5-6）· 第 38 層 M8 試走入口的純邏輯驗證（Node，不需瀏覽器與 three）。human_reviewed: false
// 用法（在 docs/demos/floor-038）：node m8-verify.mjs。離開碼 1＝有失敗。直接取出 play.html 與 m8-explore.js 搖桿段的程式來跑，周邊用假物件代替。
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\r\n/g, '\n'), rows = [], add = (n, ok, d) => rows.push([n, ok, d]);

// 1 play.html 轉址：網址自己有起點時，不帶預設視點
const PLAY = read('./play.html').match(/<script>([\s\S]*?)<\/script>/)[1];
const go = (search, { coarse = false, ua = 'Windows' } = {}) => { let to = ''; new Function('location', 'matchMedia', 'navigator', PLAY)({ search, replace: (u) => { to = u; } }, () => ({ matches: coarse }), { userAgent: ua }); return new URLSearchParams(to.split('?')[1]); };
{ const vp = (s) => go(s).get('vp'), T = [['', 'w-city'], ['?view=walk', 'w-city'], ['?az=90', 'w-city'], ['?pos=', 'w-city'], ['?pos=12', 'w-city'], ['?pos=12.5,-300', null], ['?view=walk&pos=12.5,-300,40', null], ['?view=fly', null], ['?view=fly&pos=1,2,300', null], ['?vp=c-main', 'c-main'], ['?view=fly&vp=f-bridge', 'f-bridge']], bad = T.filter(([s, w]) => vp(s) !== w);
  add('預設視點只在網址沒有指定起點時使用', !bad.length, bad.map(([s, w]) => `${s || '（空）'} 應為 ${w}，得到 ${vp(s)}`).join('、') || `${T.length} 種網址`);
  const p = go('?pos=12.5,-300,40&az=90&count=72'); add('網址自帶的參數原樣帶過去', p.get('pos') === '12.5,-300,40' && p.get('az') === '90' && p.get('count') === '72' && p.get('m13') === 'city', String(p)); }
{ const q = (s, o) => go(s, o).get('q17'), phone = { coarse: true, ua: 'iPhone' }, T = [['', {}, 'high'], ['', { coarse: true }, 'low'], ['', { ua: 'Android' }, 'low'], ['?pos=1,2', phone, 'low'], ['?q17=high', phone, 'high'], ['?q17=mid', phone, 'mid'], ['?q17=low', {}, 'low']], bad = T.filter(([s, o, w]) => q(s, o) !== w);
  add('觸控裝置預設低畫質，網址指定的優先', !bad.length, bad.map(([s, o, w]) => `${s || '（空）'} ${JSON.stringify(o)} 應為 ${w}，得到 ${q(s, o)}`).join('、') || `${T.length} 種組合`);
  const rule = (s) => (s.match(/matchMedia\('\(pointer: coarse\)'\)\.matches \|\| \/[^/]+\/i\.test\(navigator\.userAgent\)/) || [])[0]; add('觸控裝置的判斷和 m3.js 相同', !!rule(PLAY) && rule(PLAY) === rule(read('./m3.js')), rule(PLAY) || '（沒有）'); }

// 2 搖桿：取出 m8-explore.js「輸入」的搖桿段，用假的元素送指標事件
const STICK = read('./m8-explore.js').match(/\n  if \(api\.mobile\) \{\n([\s\S]*?)\n  \}\n/)[1];
const rig = () => {
  const on = {}, stick = { x: 0, y: 0, id: null }, knob = { style: {} }, r = { stick, saves: 0 };
  const el = { hidden: true, firstElementChild: knob, getBoundingClientRect: () => ({ left: 0, top: 0, width: 112, height: 112 }), setPointerCapture() {}, addEventListener: (t, f) => (on[t] ||= []).push(f) };
  new Function('api', '$', 'stick', 'syncUrl', STICK)({ mobile: true }, () => el, stick, () => { r.saves++; });
  r.send = (type, id, x = 56, y = 56) => { for (const f of on[type] || []) f({ pointerId: id, clientX: x, clientY: y }); }; return r; };
{ const r = rig(); r.send('pointerdown', 1); r.send('pointermove', 1, 56, 14); const walk = r.stick.y; r.send('pointerup', 1);
  add('放開搖桿後停下並存下網址', walk === 1 && r.stick.y === 0 && r.saves === 1, `推到底 ${walk}、放開 ${r.stick.y}、存 ${r.saves} 次`); }
{ const r = rig(), at = () => `${r.stick.x},${r.stick.y}`; r.send('pointerdown', 1, 56, 14); const a = at(); r.send('pointerdown', 2, 98, 56); r.send('pointermove', 2, 98, 56); const b = at(); r.send('pointerup', 2); r.send('pointercancel', 2); const c = at(); r.send('pointermove', 1, 14, 56); const d = at();
  add('第二根手指按下、移動、放開都不影響搖桿', a === '0,1' && b === a && c === a && d === '-1,0', `第一根 ${a}｜第二根按下 ${b}、放開 ${c}｜第一根再移動 ${d}`); }
{ const bad = ['pointerup', 'pointercancel', 'lostpointercapture'].filter((t) => { const r = rig(); r.send('pointerdown', 1, 56, 14); r.send(t, 1); r.send('lostpointercapture', 1); const off = r.stick.y === 0 && r.saves === 1; r.send('pointerdown', 7, 98, 56); return !(off && r.stick.x === 1); });
  add('放開、取消、失去捕捉都會停，之後換一根手指可以再推', !bad.length, bad.join('、') || '三種結束方式'); }

for (const [n, ok, d] of rows) console.log(`${ok ? '✓' : '✗'} ${n}\n    ${d}`); const bad = rows.filter((r) => !r[1]).length; console.log(`\nM8 純邏輯驗證：${bad ? '不通過' : '通過'} ${rows.length - bad}／${rows.length}`); process.exit(bad ? 1 : 0);
