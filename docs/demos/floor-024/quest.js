import { keys } from './store.js';

const key = keys.bells; // Only store evidence, never scene objects.
const clues = ['logbook', 'buoy'];

export function progress(storage) {
  let found = new Set();
  let warning = '';
  let locked = false;
  const unavailable = '本次進度未保存';
  const damaged = '存檔損壞，原資料已保留';
  try {
    const raw = storage.getItem(key);
    if (raw !== null) {
      locked = true;
      const data = JSON.parse(raw);
      if (Number.isInteger(data?.version) && data.version !== 1) {
        warning = '未知存檔版本，原資料已保留';
      } else if (data?.version === 1 && Array.isArray(data.found)
        && data.found.every(id => clues.includes(id))) {
        found = new Set(data.found);
        locked = false;
      } else warning = damaged;
    }
  } catch {
    warning = locked ? damaged : unavailable;
    locked = true;
  }
  function save() {
    if (locked) return;
    try {
      storage.setItem(key, JSON.stringify({version:1, found:[...found]}));
      warning = '';
    } catch { warning = unavailable; }
  }
  return {
    record(id) {
      if (!clues.includes(id) || found.has(id)) return;
      found.add(id);
      save();
    },
    has: id => found.has(id),
    get done() { return found.size === 2; },
    get warning() { return warning; },
    get damaged() { return warning === damaged; },
    resetDamaged() {
      if (warning !== damaged) return;
      locked = false;
      save();
    }
  };
}

export function sailing(ms, wind, fog, threshold = 8) {
  const slot = Math.floor(ms / 1800000);
  const reasons = [];
  if (wind >= threshold) reasons.push('強風');
  if (fog) reasons.push('湖霧');
  const hour = String(Math.floor(slot / 2 + 9) % 24).padStart(2,'0');
  return {slot, time:hour + (slot % 2 ? ':30' : ':00'), reasons};
}

// Use independent samples per departure so a reload cannot reroll the weather.
export function forecast(ms, {climate, ferry}) {
  const slot = Math.floor(ms / (60000 * ferry.interval_game_minutes));
  function sample(salt) {
    let n = Math.imul(slot ^ salt, 0x45d9f3b);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  const [min,max] = climate.wind.speed_m_s_range;
  const wind = Math.round(100 * (min + sample(24)*(max-min))) / 100;
  let pick = sample(173);
  const weather = climate.weather_cycle.find(item => (pick -= item.probability) < 0).state;
  return {...sailing(ms,wind,ferry.suspend_weather.includes(weather),ferry.suspend_at_wind_m_s),
    wind,weather};
}

// `spots` are the fixed things on the duel island, in map metres.
export function nearby({x,z}, {table,recorder}) {
  if (z >= -2 && Math.hypot(x+430,z+2.5) <= 2.6) return 'logbook';
  if (Math.hypot(x+434,z-7.5) <= 2.6) return 'buoy';
  if ([table,recorder].some(({center}) => Math.hypot(x-center[0],z+center[1]) <= 3)) return 'map';
  return null;
}

export function progress2(storage) {
  const key = keys.route;
  let obtained = false;
  let warning = '';
  try { obtained = storage.getItem(key) === '1'; }
  catch { warning = '本次進度未保存'; }
  function save() {
    try { storage.setItem(key,'1'); warning = ''; }
    catch { warning = '本次進度未保存'; }
  }
  return {
    record() { if (obtained) return; obtained = true; save(); },
    get obtained() { return obtained; },
    get warning() { return warning; }
  };
}

export function investigation(player, world, {name,spots}, clock, visible, chime, store) {
  const state = progress(store);
  const state2 = progress2(store);
  let open = null, board = '', boardShort = '';
  function focus() {
    const id = nearby(player,spots);
    return id && visible(id) ? id : null;
  }
  let trip, target;
  const labels = {logbook:'翻閱航簿',buoy:'拉近浮標',map:'查看路線圖'};
  function objective() {
    const [x,y] = spots.recorder.center;
    if (state.done) return state2.obtained ? '舊水閘 → 蘆葦淺灘北端 → 水閘石階'
      : Math.hypot(player.x-x,player.z+y) < 40 ? '附近查看禾恩或裁判桌取得路線圖' : '出北橋門 → 東北步橋 → '+name+' · 找禾恩';
    // One thing at a time, the one `goal` points at.
    return state.has('logbook') ? '在晨曦漁港拉近南岸的紅色浮標' : '到晨曦漁港翻看條紋棚下的航簿';
  }
  // Where the current objective is and what stands there, for the maps and the marker in the picture.
  function goal() {
    if (state.done) return state2.obtained ? null : {x:spots.recorder.center[0],z:-spots.recorder.center[1],name:'禾恩'};
    return state.has('logbook') ? {x:-434,z:7.5,name:'紅色浮標'} : {x:-430,z:-2.5,name:'條紋棚'};
  }
  function update() {
    target = focus();
    if (trip?.slot === Math.floor(clock.ms / 1800000)) return trip;
    trip = forecast(clock.ms,world);
    const sky = {clear:'晴',light_rain:'小雨',lake_fog:'湖霧'}[trip.weather];
    const info = trip.time + ' JST · ' + (trip.reasons.length
      ? trip.reasons.join('、') + '停航' : '正常發船') + ' · 西岸石道可步行';
    board = sky + ' · ' + trip.wind + ' m/s ｜ ' + info;
    boardShort = sky + (trip.reasons.length ? ' · 渡船停航' : ' · 渡船正常'); // for a phone: the hour and the reasons are on the board at the harbour
    return trip;
  }
  function inspect() {
    const id = focus();
    if (!id || open) return false;
    if (id === 'map') {
      const fresh = !state2.obtained;
      state2.record();
      if (fresh) chime(true);
      open = {title:'回流路線圖',chart:state.done,
        text:'三圈水紋的圓心落在北方閘塔。禾恩在空白處寫著：「鐘聲若響，水流即改。」',
        note:'路線：決鬥小島 → 蘆葦淺灘 → 舊水閘控制台'
          +(state.done ? '' : '\n圖先收著。漁港的航簿和浮標還沒查完。')};
      return;
    }
    const fresh = !state.has(id);
    state.record(id);
    if (fresh) chime(state.done);
    const logbook = id === 'logbook';
    open = {title:logbook ? '澄的航簿' : '浮標尾帶',chart:state.done,
      text:logbook
        ? '澄翻開昨日第二班的空欄。「船夫說在南岸拋錨，纜繩上怎麼有北岸的白穗？」拓印的箭頭指向南方。'
        : '你拉緊繫繩。紅色尾帶在水下伸向北方，風停了也沒有轉向。',
      note:state.done
        ? '昨日 ↓ 南　今日 ↑ 北\n回流改向了！'+(state2.obtained ? '和禾恩的圖對得上，下一站是舊水閘。' : '出北橋門走東北步橋，找決鬥小島的記錄員。')
        : logbook ? '昨日 ↓ 南' : '今日 ↑ 北'};
  }
  update();
  return {
    update, inspect, goal,
    close() { if (!open) return false; open = null; },
    resetDamaged:() => state.resetDamaged(),
    view:() => ({board,boardShort,objective:objective(),warning:state.warning || state2.warning,canReset:state.damaged,
      prompt:target ? {target,label:labels[target]} : null,dialog:open}),
    target:() => target, paused:() => Boolean(open), done:() => state.done, done2:() => state2.obtained,
    clues:() => ({logbook:state.has('logbook'),buoy:state.has('buoy'),route:state2.obtained}),
    grantRoute:() => state2.record()
  };
}
