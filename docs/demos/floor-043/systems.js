// 全塔共用系統的接線：選單（S02）、存檔（S06）、選用的桌面鍵位（S08）。登入（S01）在 entry.js。
// 往後改由主程式掛載時，換掉這一檔和 entry.js 即可，場景不必動。
import { createMenu, paintVolume, settingsPanel, syncSettings } from '../../shared/aincrad-ui/menu.js';
import { entryLevel, openSave, isUnlocked } from '../../shared/aincrad-save/save.js';
import { arrival, prefs, store } from './entry.js';
import { skin } from './ui-skin.js';
import { errand } from './errand.js';
import { expToNext, loot } from './duel-plan.js';
import { FILLED, payBill, shortOf, takeLoot, toTake, worthOf } from './purse.js';
import { ASCENT, QUEST, SUMMIT, bill, bills, bounty, gifts, goals, prize, quests, titles } from './story.js';
import { CURE, GROUP, HOMEWARD, NUT, WATCH } from './carry-plan.js';
import { GLAZE, JOINT, PATTENS, WATERSKIN, WEDGE, hushed, owesSpire, recordSpire, rise, lay, owesEarth, recordEarth, rough } from './wares.js';
import { AMBER, BELL, BLOSSOM, CANVAS, COG, GEAR, GEM, GLASS, HIGH, HONEY, MID, PLUGS, POWDER, SALT, SALVE, SILK, STRAPS, TUNG, achieved, blend, calm, cold, fresh, join, lit, merge, mix, oilIn, owesGrove, owesKiln, owesRail, owesTide, recordGrove, recordKiln, recordRail, recordTide, still, resell, trade } from './wares.js';
import { coat } from './root-plan.js';
import { FEATHER, armOf, arms, bankArms, holdArm, noteArms, putArm, readArms, tokens, unarmed, work } from './arms-plan.js';
import { blankLife, ration, readLife } from './life-plan.js';
import { LOG, RISE, SLOPE, gather, owesSide, recordSide, sideGoals, sideQuests, sideTitles, untouched } from './side-plan.js';
import { FLOOR, actionAdapter, afterOil, grades, lastWalk, owesAct, record, recordAct, recordWalk, visited, writePrefs } from './passage.js';

const by = (id) => document.getElementById(id);
const tabs = { profile: ['角色', 'PLAYER'], journal: ['任務', 'QUESTS'], map: ['地圖', 'MAP'], skills: ['招式', 'MOVES'], settings: ['設定', 'SYSTEM'] };
// 本層沒有另外的觀測工具，那顆按鈕不顯示。
const absent = ['[data-action=tools]'];

const { min, max } = Math;
export function connect(host) {
  const sheet = by('window'),
    menu = createMenu(sheet, tabs, '043');
  const say = (zh, en) => (host.en ? en : zh);
  let page = 'settings',
    save = null,
    state = { status: 'waiting', doc: null },
    // 存檔動作的結果，顯示在角色頁。
    message = null,
    fading = 0;
  function notice(text) {
    const el = by('notice');
    el.textContent = text;
    el.hidden = false;
    clearTimeout(fading);
    fading = setTimeout(() => (el.hidden = true), 2600);
  }

  // ---- 選單 ----
  function describe() {
    const { status, reason, doc } = state;
    if (status === 'waiting') return say('正在讀取存檔', 'Reading the save');
    if (state.notice) return say(state.notice.zh, state.notice.en);
    if (status === 'empty')
      return arrival.formal
        ? say('還沒有共用存檔。不建立也能玩，建立以後收穫才會留下來。', 'No shared save yet. You can play without one, but your finds are kept only once you create it.')
        : say('還沒有共用存檔。', 'No shared save yet.');
    if (status === 'unusable') return say('存檔內容有問題，已保留原檔，本頁不寫入。', 'The save cannot be read. It is kept as is and nothing is written.');
    if (status === 'readonly') return say('存檔的版本較新，本頁只讀不寫。', 'The save is from a newer version. Read only here.');
    if (!doc) return say('讀不到存檔', 'Save unavailable') + (reason ? ' · ' + reason : '');
    if (!arrival.formal) return say('直達網址只讀存檔，不留下紀錄。', 'Direct links read the save without changing it.');
    return say('去過的地方會自動記錄。', 'Visited places are recorded.');
  }
  function rankNow() {
    const p = state.doc?.player,
      low = entryLevel(FLOOR);
    // 等級低於本層入場等級時，戰鬥照入場等級算，存檔裡的等級不動。
    let level = Math.max(low, p?.level ?? 0),
      exp = (p?.level >= low ? p.exp : 0) + purse.exp;
    while (exp >= expToNext(level)) exp -= expToNext(level++);
    return { level, exp, name: p?.handle || arrival.playerId || 'PLAYER' };
  }
  function profile() {
    const { doc } = state,
      p = doc?.player,
      rows = [];
    if (doc)
      rows.push(
        // 存檔等級比本層入場等級低時，兩個數字都寫出來。
        ...(p.level < entryLevel(FLOOR) ? [[say('存檔等級', 'Saved level'), p.level]] : []),
        [say('武器', 'Weapon'), (() => { const { worn, owned } = rack(); return worn ? say(...arms[worn].name) + (owned[worn].level ? ' +' + owned[worn].level : '') + say('　耐久 ', '  Durability ') + owned[worn].left + ' / ' + arms[worn].wear : say('隨身佩劍', 'Your own sword'); })()],
        [say('柯爾', 'Col'), p.col ?? 0],
        [say('所在樓層', 'Current floor'), doc.progression.current_floor],
        [say('第 43 層', 'Floor 43'), isUnlocked(doc, FLOOR) ? say('已開通', 'Unlocked') : say('未開通', 'Locked')],
        [say('去過的機位', 'Places visited'), visited(doc).length + ' / ' + host.views.length],
      );
    menu.render({
      id: 'profile',
      html: `<section class="us-status"><div class="us-status-id"><div><strong></strong><span class="us-status-title"></span></div><div class="us-status-lv"><small>LV</small><span></span></div></div><div class="us-status-bars"><div><dt>EXP</dt><dd class="us-meter xp"><b></b></dd><dd></dd></div></div></section><dl class="us-facts">${rows.map(() => '<div><dt></dt><dd></dd></div>').join('')}</dl><p class="f43-note"></p><div class="ac-settings"><div class="ac-links"></div></div>`,
      info: say('共用存檔', 'SHARED SAVE'),
      animate: !prefs.quiet,
    });
    // 名稱來自玩家，只能當純文字放進去。
    const { level, exp } = rankNow(),
      need = expToNext(level),
      put = (q, text) => (sheet.querySelector(q).textContent = text);
    put('.us-status strong', p?.handle ?? (arrival.playerId || say('訪客', 'Guest')));
    put('.us-status-title', side.badge ? say('星芒校準師', 'Starbloom Calibrator') : say('第 43 層　星芒花海與孤塔', 'Floor 43　Starbloom Fields'));
    put('.us-status-lv span', level);
    put('.us-status-bars dd:last-child', `${exp} / ${need}`);
    sheet.querySelector('.us-meter b').style.width = Math.min(100, (exp / need) * 100) + '%';
    [...sheet.querySelectorAll('.us-facts > div')].forEach((row, i) => {
      row.children[0].textContent = rows[i][0];
      row.children[1].textContent = rows[i][1];
    });
    sheet.querySelector('.f43-note').textContent = [message, describe()].filter(Boolean).join('\n');
    const links = sheet.querySelector('.ac-links'),
      last = doc?.floor043_world?.viewer?.last;
    const offer = (action, text) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.action = action;
      btn.textContent = text;
      links.append(btn);
    };
    if (state.status === 'unavailable') offer('retry', say('重試', 'Retry'));
    if (state.status === 'empty' && arrival.formal) offer('begin', say('從第 43 層建立存檔', 'Create a save on floor 43'));
    if (last && last !== host.current && host.views.some((v) => v.id === last)) offer('go:' + last, say('回到上次的 ', 'Return to ') + last);
    if (lastWalk(doc)) offer('walk', say('從上次步行的位置繼續', 'Continue the last walk'));
    // 打好的武器在這裡換。
    if (writable()) {
      const { worn, owned } = rack();
      for (const key of Object.keys(owned)) if (key !== worn) offer('hold:' + key, say('換上 ', 'Equip ') + say(...arms[key].name));
      if (worn) offer('hold:', say('換回隨身佩劍', 'Go back to your own sword'));
    }
    if (host.afoot) offer('bag', say('打開隨身小包', 'Open the satchel'));
    if (doc) offer('export', say('匯出存檔', 'Export save'));
    links.hidden = !links.childElementCount;
  }
  function map() {
    const seen = visited(state.doc);
    menu.render({
      id: 'map',
      // 地圖是用來看的。點了換成觀測鏡頭，角色留在原地，關掉觀測模式就回來。
      html: `<p class="f43-note"></p><div class="f43-places">${host.views.map((v) => `<button type="button" data-action="go:${v.id}"${v.id === host.current ? ' aria-current="true"' : ''}><b>${v.id}</b><span></span>${seen.includes(v.id) ? '<i>◆</i>' : ''}</button>`).join('')}</div>`,
      info: say('去過 ', 'VISITED ') + seen.length + ' / ' + host.views.length,
      animate: !prefs.quiet,
    });
    sheet.querySelector('.f43-note').textContent = host.afoot ? say('點一個地方，用觀測鏡頭看那裡。角色留在原地，到設定頁關掉觀測模式就回來。', 'Pick a place to look at it in observer mode. Your character stays put; switch observer mode off in the settings to return.') : '';
    sheet.querySelectorAll('.f43-places span').forEach((el, i) => (el.textContent = host.name(host.views[i])));
  }
  function settings() {
    prefs.quality = Object.keys(grades).find((k) => grades[k] === host.quality);
    prefs.quiet = !host.motion;
    // 觀測模式不存檔，每次進來都是角色。
    prefs.show = !host.afoot;
    menu.render({ id: 'settings', html: skin.control() + settingsPanel(prefs), info: say('本層設定', 'FLOOR SETTINGS'), animate: !prefs.quiet });
    for (const q of absent) sheet.querySelector(q).hidden = true;
    // 共用面板的「環境音量」在本層管配樂。
    const band = sheet.querySelector('[data-level=ambient]'),
      title = say('音樂', 'Music');
    band.dataset.level = 'music';
    band.setAttribute('aria-label', title);
    [...band.parentNode.childNodes].find((n) => n.nodeType === 3 && n.data.trim()).data = title;
    for (const k of ['effects', 'music']) {
      const level = sheet.querySelector(`[data-level=${k}]`);
      level.value = prefs[k];
      paintVolume(level);
    }
    const trial = document.createElement('button');
    trial.type = 'button';
    trial.className = 'ac-line';
    trial.dataset.action = 'toggle-desk';
    trial.setAttribute('role', 'switch');
    trial.innerHTML = '<span></span><i class="ac-switch" aria-hidden="true"></i>';
    trial.firstChild.textContent = say('共用鍵位（試行）', 'Shared key layout (trial)');
    // 只有觸控的裝置用不到。
    trial.hidden = !matchMedia('(any-pointer: fine)').matches;
    sheet.querySelector('.ac-audio').before(trial);
    syncSettings(sheet, prefs);
  }
  // 任務頁。進度來自共用任務日誌，與存檔分開。
  function journal() {
    const { stage, taken, kept, warning } = errand,
      list = taken.map((t) => ({ ...t, ...[...quests.values(), ...sideQuests.values()].find((q) => q.id === t.id) })).reverse();
    menu.render({
      id: 'journal',
      html: `${list.map((q) => `<section class="us-card"><h3 class="f43-quest"></h3><ol class="f43-steps">${q.steps.map((_, i) => `<li${i < q.done ? ' class="past"' : i === q.done ? ' aria-current="step"' : ''}></li>`).join('')}</ol></section>`).join('') || '<section class="us-card"><h3 class="f43-quest"></h3></section>'}<p class="f43-note"></p>`,
      info: taken.some((q) => q.id === SUMMIT) ? say('第四幕', 'ACT IV') : taken.some((q) => q.id === ASCENT) ? say('第三幕', 'ACT III') : taken.some((q) => ![QUEST, RISE, SLOPE, LOG].includes(q.id)) ? say('第二幕', 'ACT II') : say('第一幕', 'ACT I'),
      animate: !prefs.quiet,
    });
    sheet.querySelectorAll('.f43-quest').forEach((el, i) => (el.textContent = list[i] ? (list[i].id in sideTitles ? say('支線　', 'Side quest: ') : '') + say(...(titles[list[i].id] ?? sideTitles[list[i].id])) + (list[i].over ? say('　完成', '　Complete') : '') : say('還沒有接到任務', 'No quests yet')));
    const steps = list.flatMap((q) => q.steps);
    sheet.querySelectorAll('.f43-steps li').forEach((el, i) => (el.textContent = say(...(goals[steps[i].id] ?? sideGoals[steps[i].id]).text)));
    sheet.querySelector('.f43-note').textContent = [
      stage === 'new' && say('到望塔街口的蜜餅攤找榛婆。', 'Find Granny Hazel at the honey-cake stall on Tower Avenue.'),
      stage === 'done' && say('第一幕已完成，取得 ', 'Act I complete. Received: ') + say(...prize),
      stage === 'done' && kept && (state.doc?.world_flags?.flag_f043_story_act1 ? say('東西已經放進共用存檔。', 'The items are in your shared save.') : state.status === 'empty' && say('還沒有共用存檔。建立存檔後，東西會自動放進去。', 'No shared save yet. The items go in once you create one.')),
      warning,
      !kept && say('直達網址的任務進度不會保存。從首頁進入才會記錄。', 'Direct links do not keep quest progress. Start from the entry page to record it.'),
    ].filter(Boolean).join('\n');
  }
  // 招式頁。點開才載入，影片放在資產倉。
  let leave = null;
  async function skills() {
    menu.render({ id: 'skills', html: '<p class="f43-note"></p>', info: say('招式影像', 'MOVE FILMS'), animate: !prefs.quiet });
    const note = sheet.querySelector('.f43-note');
    note.textContent = say('載入中', 'Loading');
    try {
      const { artsPanel, openArts } = await import('./arts.js');
      // 載入的途中可能已經換頁或關掉。
      if (!note.isConnected || !sheet.open) return;
      note.outerHTML = artsPanel;
      leave = openArts(sheet.querySelector('.f43-arts'), { say, volume: () => (prefs.muted ? 0 : prefs.effects / 100) });
    } catch (e) {
      console.warn('[floor-043] arts', e);
      note.textContent = say('招式頁沒有載入成功，請再開一次', 'The page did not load. Please open it again');
    }
  }
  function quit() {
    leave?.();
    leave = null;
  }
  errand.onChange(() => {
    refresh();
    bank();
  });
  const pages = { profile, journal, map, skills, settings };
  function open(id = page) {
    quit();
    page = id;
    message = null;
    host.release();
    // H 隱藏介面時選單也會被藏起來，先恢復。
    document.body.classList.remove('clean');
    pages[id]();
    if (!sheet.open) sheet.showModal();
  }
  const keep = () => {
    if (!writePrefs(store, prefs)) notice(say('瀏覽器不允許保存設定', 'Settings cannot be saved in this browser'));
    syncSettings(sheet, prefs);
  };
  const deeds = {
    bag: () => (sheet.close(), host.bag()),
    close: () => sheet.close(),
    help: () => {
      sheet.close();
      host.help();
    },
    home: () => (location.href = new URL('../../', import.meta.url).href),
    retry: () => load(),
    walk: () => {
      sheet.close();
      host.walk(lastWalk(state.doc));
    },
    begin: () => write(host.current, true),
    export: async () => {
      const r = await save.exportFile();
      message = r.ok ? say('已匯出 ', 'Exported ') + r.filename : say('匯出失敗：', 'Export failed: ') + r.reason;
      refresh();
    },
  };
  sheet.addEventListener('click', (e) => {
    if (e.target === sheet) return sheet.close();
    const act = e.target.closest('[data-action]')?.dataset.action;
    if (!act) return;
    if (pages[act]) open(act);
    else if (act.startsWith('go:')) {
      sheet.close();
      host.go(act.slice(3));
    } else if (act.startsWith('hold:')) {
      if (host.fighting?.()) return void ((message = say('戰鬥中不能換武器', 'You can’t change weapons in a fight')), refresh());
      smith('hold', act.slice(5));
    } else if (act.startsWith('quality-')) {
      prefs.quality = act.slice(8);
      host.quality = grades[prefs.quality];
      keep();
    } else if (act.startsWith('toggle-')) {
      if (act === 'toggle-muted') host.sounding();
      const k = act.slice(7);
      prefs[k] = !prefs[k];
      if (k === 'show') {
        sheet.close();
        return void host.observe(prefs.show);
      }
      if (k === 'quiet') host.motion = !prefs.quiet;
      if (k === 'desk') prefs.desk ? takeOver() : handBack();
      keep();
    } else deeds[act]?.();
  });
  sheet.addEventListener('input', (e) => {
    const k = e.target.dataset.level;
    if (!['effects', 'music'].includes(k)) return;
    prefs[k] = +e.target.value;
    paintVolume(e.target);
  });
  sheet.addEventListener('change', (e) => ['effects', 'music'].includes(e.target.dataset.level) && keep());
  sheet.addEventListener('close', () => {
    quit();
    host.focus();
  });
  function refresh() {
    // 設定和招式頁不顯示存檔，重畫會打斷操作和播放。
    if (sheet.open && !['settings', 'skills'].includes(page)) pages[page]();
  }

  // ---- 桌面鍵位試行 ----
  // 本層的舊按鍵掛在畫布的 on* 屬性上，可以整組拿下再放回，兩套不會同時收到同一次按鍵。
  const { canvas } = host,
    handlers = ['onkeydown', 'onkeyup', 'onwheel'],
    native = Object.fromEntries(handlers.map((k) => [k, canvas[k]]));
  let input = null,
    turnOver = 0;
  function handBack() {
    turnOver++;
    input?.dispose();
    input = null;
    Object.assign(canvas, native);
    host.release();
  }
  async function takeOver() {
    const turn = ++turnOver;
    try {
      const { mountDesktop } = await import('../../shared/desktop-input/desktop.mjs');
      if (turn !== turnOver || input) return;
      const adapter = actionAdapter(Object.assign(Object.create(host.controls), { menu: open })),
        // 拖曳和右鍵平移由指標事件處理，不必每次提示。
        quietly = ['camera.look', 'combat.attack', 'move.sprint', 'camera.focus'];
      for (const k of handlers) canvas[k] = null;
      input = mountDesktop({
        canvas,
        floor: FLOOR,
        active: () => !sheet.open && !host.busy,
        getInteractTarget: () => host.target,
        adapter: {
          reset: adapter.reset,
          dispatch(e) {
            const result = adapter.dispatch(e);
            if (result !== 'accepted' && !quietly.includes(e.id)) notice(say('這裡沒有這個動作', 'Not available here'));
            return result;
          },
        },
        present: ({ wheel }) => wheel && notice(say('地圖瀏覽沒有輪盤動作', 'No wheel actions in the map viewer')),
        onError(e) {
          console.error('[floor-043] input', e);
          input = null;
          fallBack();
        },
      });
    } catch (e) {
      console.error('[floor-043] input', e);
      fallBack();
    }
  }
  function fallBack() {
    prefs.desk = false;
    handBack();
    if (sheet.open) syncSettings(sheet, prefs);
    notice(say('共用鍵位無法使用，已換回原本的按鍵', 'Shared keys failed. The original keys are back'));
  }
  if (prefs.desk) takeOver();

  // ---- 共用存檔 ----
  async function load() {
    state = await save.load();
    adopt();
    refresh();
    bank();
    await keep2();
    host.lit?.(realms());
    // 沒有存檔時先打好的武器。
    if (writable() && (Object.keys(mine.owned).length || mine.given.length)) {
      const r = await reforge((w) => bankArms(w, mine), () => {});
      if (r.ok) mine = unarmed();
    }
    if (writable() && lived) {
      const r = await reforge((w) => w.setWorld({ ...(w.world() ?? {}), ...ownLife }), () => {});
      if (r.ok) lived = false;
    }
    await tithe();
    // 上次可能在記下材料之後、推進任務之前就關了頁面。
    if (arrival.formal && state.status === 'ok') await check();
  }
  let written = null;
  // 沒有存檔時不自動建立，要玩家自己按。
  async function write(id, create = false) {
    if (!arrival.formal || !(state.status === 'ok' || (create && state.status === 'empty'))) return;
    if (id === written && !create) return;
    written = id;
    const r = await save.patch((w) => record(w, id));
    if (r.ok) state = { status: 'ok', doc: r.doc, notice: r.notice };
    else {
      written = null;
      console.warn('[floor-043] save', r.status, r.reason);
      message = say('這次沒有存成功：', 'Not saved: ') + (r.reason ?? r.status);
      if (!sheet.open) notice(message);
    }
    refresh();
    bank();
    if (create) deposit().then(keep2).then(check);
  }
  // 步行停下或結束時記下位置。沒有存檔就不記，也不改動續玩位置。
  async function keepWalk(at) {
    if (!arrival.formal || state.status !== 'ok') return;
    const r = await save.patch((w) => recordWalk(w, at));
    if (r.ok) state = { status: 'ok', doc: r.doc, notice: r.notice };
    else console.warn('[floor-043] save', r.status, r.reason);
    refresh();
  }
  // 第一幕的旗標和物品。沒有存檔時先不寫，等玩家建立以後再補上。
  let banking = false;
  async function bank() {
    const { stage } = errand;
    if (banking || !save || !arrival.formal || state.status !== 'ok' || !owesAct(state.doc, stage)) return;
    banking = true;
    const r = await save.patch((w) => recordAct(w, stage, gifts)).finally(() => (banking = false));
    if (r.ok) {
      state = { status: 'ok', doc: r.doc, notice: r.notice };
      // 寫入的途中任務又往前走了。
      bank();
    } else {
      console.warn('[floor-043] save', r.status, r.reason);
      notice(say('任務物品沒有存成功，下次進來會再試', 'Quest items were not saved. They will be tried again next time'));
    }
    refresh();
  }
  // ---- 軸木林、古窯、階硯臺、鳴鉚嶺、鏡堤和孤塔 ----
  // 油量、砍斷的樹瘤、開過的箱子。沒有存檔時留在這一頁，建立以後補寫。
  let act2 = fresh(),
    kiln = cold(),
    rail = still(),
    tide = calm(),
    quarry = rough(),
    high = hushed(),
    side = untouched(),
    // 已經用掉、還沒寫進存檔的消耗品。
    owed = {},
    syncing = null;
  function adopt() {
    if (!syncing) act2.oil = state.doc && arrival.formal ? max(oilIn(state.doc), 0) : act2.oil;
    act2 = blend(arrival.formal ? state.doc?.floor043_world?.act2 : null, act2);
    kiln = mix(arrival.formal ? state.doc?.floor043_world?.kiln : null, kiln);
    rail = join(arrival.formal ? state.doc?.floor043_world?.rail : null, rail);
    tide = merge(arrival.formal ? state.doc?.floor043_world?.tide : null, tide);
    quarry = lay(arrival.formal ? state.doc?.floor043_world?.quarry : null, quarry);
    high = rise(arrival.formal ? state.doc?.floor043_world?.spire : null, high);
    side = gather(arrival.formal ? state.doc?.floor043_world?.side : null, side);
    if (!syncing) host.packed?.();
  }
  function keep2() {
    host.packed?.();
    if (syncing || !writable() || (!owesGrove(state.doc, act2) && !owesKiln(state.doc, kiln) && !owesRail(state.doc, rail) && !owesTide(state.doc, tide) && !owesEarth(state.doc, quarry) && !owesSpire(state.doc, high) && !owesSide(state.doc, side) && !Object.values(owed).some(Boolean))) return syncing ?? Promise.resolve();
    const used = { ...owed },
      now = structuredClone(act2),
      fire = structuredClone(kiln),
      ore = structuredClone(rail),
      sea = structuredClone(tide),
      land = structuredClone(quarry),
      peak = structuredClone(high),
      extra = structuredClone(side);
    return (syncing = save
      .patch((w) => {
        for (const [id, n] of Object.entries(used)) if (n) w.removeItem(id, min(n, w.count(id)) || 1);
        unload(w, (l) => Object.entries(used).forEach(([id, n]) => l.rations[id] && ration(l, id, -n)));
        recordGrove(w, now);
        if (owesKiln(w.get(), fire)) recordKiln(w, fire);
        if (owesRail(w.get(), ore)) recordRail(w, ore);
        if (owesTide(w.get(), sea)) recordTide(w, sea);
        if (owesEarth(w.get(), land)) recordEarth(w, land);
        if (owesSpire(w.get(), peak)) recordSpire(w, peak);
        if (owesSide(w.get(), extra)) recordSide(w, extra);
      })
      .then((r) => {
        if (r.ok) {
          for (const id in used) owed[id] -= used[id];
          state = { status: 'ok', doc: r.doc, notice: r.notice };
        } else {
          console.warn('[floor-043] save', r.status, r.reason);
          notice(say('進度還沒存成功，下次會再試', 'Progress is not saved yet. It will be tried again'));
        }
        return r.ok;
      })
      .catch((e) => (console.error('[floor-043] save', e), false))
      .then((ok) => {
        syncing = null;
        refresh();
        host.packed?.();
        // 寫入途中又有變化。
        if (ok) return keep2();
      }));
  }
  // 用掉或賣掉以後，把配給品的數目寫回存檔。沒有變就不動。
  function unload(w, change) {
    const world = w.world();
    if (!world?.rations) return;
    const { rations } = readLife(world),
      was = JSON.stringify(rations);
    change({ rations });
    if (JSON.stringify(rations) !== was) w.setWorld({ ...world, rations });
  }
  const left = (id) => max(0, holding().have(id) - (owed[id] ?? 0));
  // 用掉一個。這一頁暫存的先扣。
  function use(id) {
    const mine = purse.items.get(id) ?? 0;
    if (!writable()) ration(ownLife, id, -1);
    if (mine) mine > 1 ? purse.items.set(id, mine - 1) : purse.items.delete(id);
    else owed[id] = (owed[id] ?? 0) + 1;
    return keep2();
  }
  // ---- 戰利品 ----
  // 沒有共用存檔時收穫先留在這一頁，建立存檔後一次補進去。直達網址永遠不寫。
  const purse = { exp: 0, col: 0, items: new Map() };
  const writable = () => !!save && arrival.formal && state.status === 'ok';
  const holding = () => {
    const doc = writable() ? state.doc : null,
      kept = (id) => (doc?.inventory.items ?? []).filter((o) => o.item_id === id && !o.key_item).reduce((n, o) => n + o.qty, 0);
    return { have: (id) => kept(id) + (purse.items.get(id) ?? 0), col: (doc?.player.col ?? 0) + purse.col };
  };
  const pocket = ({ exp, col, items }) => {
    purse.exp += exp;
    purse.col += col;
    for (const { id, qty } of items) purse.items.set(id, (purse.items.get(id) ?? 0) + qty);
  };
  let flushing = null,
    warnedOnce = false;
  // 把手上還沒寫的一次寫進去。寫失敗就留著，下次再試。
  function deposit() {
    if (!writable() || !(purse.exp || purse.col || purse.items.size)) return Promise.resolve();
    return (flushing ??= (async () => {
      const gain = { exp: purse.exp, col: purse.col, items: [...purse.items].map(([id, qty]) => ({ id, qty })) },
        r = await save.patch((w) => takeLoot(w, gain));
      if (r.ok) {
        purse.exp -= gain.exp;
        purse.col -= gain.col;
        for (const { id, qty } of gain.items) purse.items.get(id) > qty ? purse.items.set(id, purse.items.get(id) - qty) : purse.items.delete(id);
        state = { status: 'ok', doc: r.doc, notice: r.notice };
      } else {
        console.warn('[floor-043] save', r.status, r.reason);
        notice(say('戰利品還沒存成功，先留在這一頁', 'The spoils are not saved yet. They stay on this page'));
      }
      refresh();
    })().finally(() => (flushing = null)));
  }
  // 材料夠了，任務就往前走。
  async function check() {
    const { have } = holding();
    if (errand.stage === 'cut-shears' && Object.entries(bill.items).every(([id, n]) => have(id) >= n)) return errand.advance('cut-shears');
    // 境域裡的步驟可能早就做到了，一次補上。
    while (achieved(errand.stage, act2, kiln, (id) => holding().have(id), rail, tide, quarry, high)) if (!(await errand.advance(errand.stage)).ok) return;
  }
  async function earn(gain) {
    pocket(gain);
    await flushing;
    await deposit();
    if (!writable() && !warnedOnce) {
      warnedOnce = true;
      notice(arrival.formal ? say('還沒有共用存檔，收穫先留在這一頁', 'No shared save yet. The spoils stay on this page') : say('直達網址的收穫不會保存', 'Spoils are not kept on a direct link'));
    }
    await check();
  }
  // 付一張帳單。name 是任務的那一步，見 story.js 的 bills。
  async function pay(name = 'fill-flask') {
    const due = bills[name],
      worn = { bracers: rail, boots: tide, treads: quarry }[due.slot] ?? kiln;
    if (due.slot && worn[due.slot]) return true;
    await flushing;
    await deposit();
    const { have, col } = holding(),
      lack = shortOf(have, col, due);
    let why = lack;
    if (!lack && writable()) {
      const r = await save.patch((w) => payBill(w, name));
      if (r.ok) state = { status: 'ok', doc: r.doc, notice: r.notice };
      else {
        why = 'save';
        console.warn('[floor-043] save', r.status, r.reason);
      }
    } else if (!lack) {
      purse.col -= due.col;
      for (const [k, need] of Object.entries(due.items)) for (const [id, n] of toTake(have, k, need, due)) purse.items.set(id, purse.items.get(id) - n);
    }
    refresh();
    if (!why) {
      if (due.slot) worn[due.slot] = true;
      else act2.oil = coat.charges;
      keep2();
      return true;
    }
    const lacking = why === 'col' ? ['柯爾', 'Col'] : loot[why] && [loot[why].name_zh, loot[why].name_en];
    notice(why === 'save' ? say('這次沒有存成功，東西和錢都沒有扣', 'Not saved. Nothing was taken') : say('還差 ', 'Still short of ') + say(...lacking));
    return false;
  }
  // ---- 瑪拉的限定武器 ----
  // 有存檔時以存檔為準；沒有時留在這一頁，建立以後補進去。blunt 是磨掉、還沒寫進存檔的耐久。
  let mine = unarmed(),
    blunt = {},
    forging = null;
  const rack = () => {
    const now = writable() ? readArms(state.doc) : structuredClone(mine);
    for (const key in now.owned) now.owned[key].left = max(0, now.owned[key].left - (blunt[key] ?? 0));
    return now;
  };
  // 一次只做一件，前一件寫完才輪到下一件。change(w) 改存檔，aside() 改這一頁。
  function reforge(change, aside) {
    const run = async () => {
      await flushing;
      await deposit();
      if (!writable()) return aside(), { ok: true };
      const r = await save.patch(change).catch((e) => ({ ok: false, reason: e.message }));
      if (r.ok) state = { status: 'ok', doc: r.doc, notice: r.notice };
      else if (r.reason !== 'refused' && r.reason !== 'col') console.warn('[floor-043] save', r.status, r.reason);
      return r;
    };
    forging = (forging ?? Promise.resolve()).then(run);
    return forging.finally(() => (refresh(), host.packed?.()));
  }
  // 把磨掉的耐久寫回去。
  function hone() {
    const lost = { ...blunt };
    if (!Object.values(lost).some(Boolean)) return Promise.resolve({ ok: true });
    const wear = (owned, key) => ({ ...owned[key], left: max(0, owned[key].left - lost[key]) });
    return reforge(
      (w) => {
        const { owned } = readArms(w.get());
        for (const key in lost) if (owned[key]) putArm(w, key, wear(owned, key));
      },
      () => {
        for (const key in lost) if (mine.owned[key]) mine.owned[key] = wear(mine.owned, key);
      },
    ).then((r) => {
      if (r.ok) for (const key in lost) blunt[key] -= lost[key];
      host.packed?.();
      return r;
    });
  }
  const spare = { missing: ['還差 ', 'Still short of '], locked: ['境域還沒打通，這把打不了', 'That realm is still closed, so she can’t forge this yet'], owned: ['已經有一把了', 'You already have one'], cool: ['爐溫不夠。關掉鳴汽谷的減壓閥，才能強化到 +7 以上', 'The furnace is too cool. Shut the valve in Steam Valley to go past +6'], max: ['已經是 +10', 'It is already at +10'], 'not-damaged': ['刀刃還好好的', 'The edge is still sound'] };
  // verb：craft 打造、enhance 強化、repair 修理、hold 拿起。
  async function smith(verb, key) {
    const first = await hone();
    if (!first.ok) return { ok: false, why: say(...refusal.save) };
    if (verb === 'hold') {
      const r = await reforge((w) => holdArm(w, key), () => (mine.worn = key));
      return r.ok ? { ok: true } : { ok: false, why: say(...refusal.save) };
    }
    let result = null;
    const lit = realms(),
      deal = (book, now) => work(book, verb, key, { gear: now.owned[key] ?? null, realms: lit, eased: now.eased }),
      r = await reforge(
        (w) => {
          const now = readArms(w.get());
          result = deal({ col: () => w.get().player.col ?? 0, add: (n) => { if (!w.addCol(n)) throw Error('col'); }, count: (id) => w.count(id), take: (id, n) => { if (!w.removeItem(id, n)) throw Error(id); } }, now);
          if (!result.ok) throw Error(result.reason);
          putArm(w, key, result.gear);
          if (result.free) noteArms(w, { eased: true });
        },
        () => {
          const { have, col } = holding();
          result = deal({ col: () => col, add: (n) => (purse.col += n), count: have, take: (id, n) => purse.items.set(id, purse.items.get(id) - n) }, mine);
          if (!result.ok) return;
          mine.owned[key] = result.gear;
          if (result.free) mine.eased = true;
        },
      );
    if (result && !result.ok) {
      const lack = result.lack === 'col' ? ['柯爾', 'Col'] : loot[result.lack] && [loot[result.lack].name_zh, loot[result.lack].name_en];
      return { ok: false, why: say(...(spare[result.reason] ?? refusal.save)) + (result.reason === 'missing' && lack ? say(...lack) : '') };
    }
    if (!r.ok) return { ok: false, why: say(...refusal.save) };
    return { ok: true, success: result.success, gear: result.gear };
  }
  // 不收錢的整修：旅店睡一晚，或五大行會替你修。share 是補回幾成。
  async function restore(share) {
    if (!(await hone()).ok) return false;
    const fill = (owned) => Object.entries(owned).map(([key, gear]) => [key, { ...gear, left: min(arms[key].wear, Math.round(gear.left + share * arms[key].wear)) }]);
    if (!Object.keys(rack().owned).length) return true;
    return (
      await reforge(
        (w) => {
          for (const [key, gear] of fill(readArms(w.get()).owned)) putArm(w, key, gear);
        },
        () => {
          for (const [key, gear] of fill(mine.owned)) mine.owned[key] = gear;
        },
      )
    ).ok;
  }
  // 付一筆錢，不夠就傳回 false。
  async function spendCol(n) {
    await flushing;
    await deposit();
    if (holding().col < n) return notice(say('柯爾不夠', 'Not enough Col')), false;
    const r = await reforge(
      (w) => {
        if (!w.addCol(-n)) throw Error('col');
      },
      () => (purse.col -= n),
    );
    if (!r.ok) notice(say('這次沒有存成功，錢沒有扣', 'Not saved. Nothing was charged'));
    return r.ok;
  }
  // ---- 城鎮日常 ----
  // 有存檔時以存檔為準；沒有時留在這一頁，建立以後補進去。
  let ownLife = blankLife(),
    lived = false,
    seenDoc = null,
    seenLife = null;
  function lifeNow() {
    if (!writable()) return ownLife;
    if (seenDoc !== state.doc) ((seenDoc = state.doc), (seenLife = readLife(state.doc.floor043_world)));
    return seenLife;
  }
  // deal(life, count) 改這份紀錄，傳回要進出的 { col, items, take }；傳回空的就什麼都不做。錢和東西一次寫完。
  async function live(deal) {
    let gain = null,
      poor = false;
    const strike = (now, col, count) => {
        gain = deal(now, count);
        poor = !!gain && (gain.col ?? 0) < 0 && col + gain.col < 0;
        if (gain?.take?.some((o) => count(o.id) < o.qty)) gain = null;
        return !!gain && !poor;
      },
      r = await reforge(
        (w) => {
          const world = w.world() ?? {},
            now = readLife(world);
          if (!strike(now, w.get().player.col ?? 0, (id) => w.count(id))) throw Error(poor ? 'col' : 'refused');
          w.setWorld({ ...world, ...now });
          for (const { id, qty } of gain.take ?? []) if (!w.removeItem(id, qty)) throw Error(id);
          takeLoot(w, { col: gain.col ?? 0, items: gain.items ?? [] });
        },
        () => {
          const now = structuredClone(ownLife);
          if (!strike(now, holding().col, left)) return;
          ownLife = now;
          lived = true;
          pocket({ exp: 0, col: gain.col ?? 0, items: gain.items ?? [] });
          for (const { id, qty } of gain.take ?? []) for (let k = 0; k < qty; k++) use(id);
        },
      );
    if (poor) notice(say('柯爾不夠', 'Not enough Col'));
    else if (!r.ok && gain) notice(say('這次沒有存成功，請再試一次', 'Not saved. Please try again'));
    return r.ok && gain && !poor ? gain : null;
  }
  // 打通境域時到手的材料，補給還沒拿過的人。
  let handing = false;
  async function tithe() {
    if (handing || !save) return;
    const due = realms().filter((k) => k in tokens && !rack().given.includes(k));
    if (!due.length || (arrival.formal && ['waiting', 'unavailable'].includes(state.status))) return;
    handing = true;
    const give = (now) => due.filter((k) => !now.given.includes(k)),
      r = await reforge(
        (w) => {
          const now = readArms(w.get()),
            fresh = give(now);
          for (const k of fresh) w.addItem(tokens[k], 1, { category: 'material', ...loot[tokens[k]] });
          noteArms(w, { given: [...now.given, ...fresh] });
        },
        () => {
          for (const k of give(mine)) (pocket({ exp: 0, col: 0, items: [{ id: tokens[k], qty: 1 }] }), mine.given.push(k));
        },
      ).finally(() => (handing = false));
    if (r.ok) notice(say('取得 ', 'Received: ') + due.map((k) => say(loot[tokens[k]].name_zh, loot[tokens[k]].name_en)).join(say('、', ', ')));
  }
  // 在店裡買一件。傳回買到沒有，meal 和 refill 當場生效。
  const refusal = { owned: ['你已經有一只了', 'You already have one'], not_enough_col: ['柯爾不夠', 'Not enough Col'], bag_full: ['油壺還是滿的', 'The flask is already full'], save: ['這次沒有存成功，錢沒有扣', 'Not saved. Nothing was charged'] };
  async function buy(who, id) {
    await flushing;
    await deposit();
    if (id === WATCH && left(WATCH)) return { ok: false, why: say(...refusal.owned) };
    const full = (k) => k === 'refill' && act2.oil >= coat.charges,
      done = [];
    let r;
    const deal = (book) => trade(book, who, id, full, realms(), side);
    if (writable()) {
      let result = null;
      const wrote = await save.patch((w) => {
        done.length = 0;
        result = deal({
          col: () => w.get().player.col ?? 0,
          add: (n) => {
            if (!w.addCol(n)) throw Error('col');
          },
          count: (k) => w.count(k),
          give: (k, n) => (k in { meal: 1, refill: 1 } ? done.push(k) : w.addItem(k, n, { category: 'material', ...loot[k] })),
        });
        if (!result.ok) throw Error(result.reason);
      }).catch((e) => ({ ok: false, reason: e.message }));
      if (wrote.ok) state = { status: 'ok', doc: wrote.doc, notice: wrote.notice };
      r = wrote.ok ? result : result && !result.ok ? result : { ok: false, reason: 'save' };
    } else r = deal({ col: () => holding().col, add: (n) => (purse.col += n), count: left, give: (k, n) => (k in { meal: 1, refill: 1 } ? done.push(k) : pocket({ exp: 0, col: 0, items: [{ id: k, qty: n }] })) });
    if (r.ok && done.includes('refill')) act2.oil = coat.charges;
    refresh();
    await keep2();
    host.packed?.();
    // 買齊了縫斗篷的帆布。
    if (r.ok) await check();
    return { ok: r.ok, why: r.ok ? null : say(...(refusal[r.reason] ?? refusal.save)) };
  }
  // 賣一件給店家。傳回賣了多少。
  const refused = { not_enough_items: ['這一樣已經沒有了', 'You have none left'], save: ['這次沒有存成功，東西還在', 'Not saved. You still have it'] };
  async function sell(who, id) {
    // 用掉還沒寫進去的先寫，免得同一個賣兩次。
    await keep2();
    if (left(id) < 1) return { ok: false, why: say(...refused.not_enough_items) };
    let result = null;
    const r = await reforge(
      (w) => {
        const given = readLife(w.world() ?? {}).rations[id] ?? 0;
        result = resell(
          {
            col: () => w.get().player.col ?? 0,
            add: (n) => {
              if (!w.addCol(n)) throw Error('col');
            },
            count: (k) => w.count(k) - (owed[k] ?? 0),
            take: (k, n) => w.removeItem(k, n),
          },
          who,
          id,
          given,
        );
        if (!result.ok) throw Error(result.reason);
        if (result.given) unload(w, (l) => ration(l, id, -1));
      },
      () => {
        result = resell(
          {
            col: () => holding().col,
            add: (n) => (purse.col += n),
            count: left,
            take(k, n) {
              const rest = (purse.items.get(k) ?? 0) - n;
              if (rest < 0) return false;
              rest ? purse.items.set(k, rest) : purse.items.delete(k);
              return true;
            },
          },
          who,
          id,
          ownLife.rations[id],
        );
        if (result.ok && result.given) ration(ownLife, id, -1);
      },
    );
    if (r.ok && result.ok) return { ok: true, gain: result.gain };
    return { ok: false, why: say(...(refused[result?.reason] ?? refused.save)) };
  }
  // 戰鬥裡用掉的東西是哪一樣。
  const goods = { high: HIGH, mid: MID, gem: GEM, tender: SILK, salve: SALVE, cog: COG, plugs: PLUGS, honey: HONEY, bell: BELL, salt: SALT, straps: STRAPS, glaze: GLAZE, pattens: PATTENS, wedge: WEDGE, water: WATERSKIN, cure: CURE, home: HOMEWARD, group: GROUP, nut: NUT };
  let settling = 0;
  arrival.done.then(async () => {
    save = openSave({
      floor: FLOOR,
      handle: arrival.playerId || undefined,
      readOnly: !arrival.formal,
      onStorageIssue: ({ notice: n }) => notice(say(n.zh, n.en)),
    });
    const off = save.onChange(() => load());
    addEventListener('pagehide', () => {
      off();
      save.close();
      input?.dispose();
    }, { once: true });
    addEventListener('pageshow', (e) => {
      if (e.persisted) location.reload();
    });
    await load();
    host.ranked?.();
    write(host.current);
  }).catch((e) => {
    console.error('[floor-043] save', e);
    state = { status: 'failed', doc: null };
    refresh();
  });
  const realms = () => [...new Set([...lit(arrival.formal ? state.doc : null), ...(act2.cleared ? ['wood'] : []), ...(kiln.cleared ? ['fire'] : []), ...(rail.cleared ? ['metal'] : []), ...(tide.cleared ? ['water'] : []), ...(quarry.cleared ? ['earth'] : [])])];
  return {
    open,
    buy,
    sell,
    // 身上有什麼。戰鬥時的快捷欄照這份填。
    get pack() {
      const { worn, owned } = rack();
      return { arm: armOf(worn, owned[worn]), oil: act2.oil, high: left(HIGH), mid: left(MID), gem: left(GEM), tender: left(SILK), tung: left(TUNG), salve: left(SALVE), cog: left(COG), canvas: left(CANVAS), blossom: left(BLOSSOM), gear: left(GEAR), glass: left(GLASS), plugs: left(PLUGS), honey: left(HONEY), amber: left(AMBER), bell: left(BELL), salt: left(SALT), straps: left(STRAPS), powder: worthOf(left, POWDER, bills['forge-boots']), boots: tide.boots, joint: left(JOINT), glaze: left(GLAZE), pattens: left(PATTENS), treads: quarry.treads, wedge: left(WEDGE), water: left(WATERSKIN), fork: high.fork, watch: left(WATCH), cure: left(CURE), home: left(HOMEWARD), group: left(GROUP), nut: left(NUT), clasp: high.cleared, bracers: rail.bracers, cloak: kiln.cloak, goggles: kiln.goggles, col: holding().col };
    },
    // 油壺灌過油沒有。
    get flask() {
      return act2.oil > 0 || afterOil(errand.stage) || !!state.doc?.world_flags?.[FILLED];
    },
    get grove() {
      return act2;
    },
    get kiln() {
      return kiln;
    },
    get rail() {
      return rail;
    },
    get tide() {
      return tide;
    },
    get quarry() {
      return quarry;
    },
    get spire() {
      return high;
    },
    get side() {
      return side;
    },
    // 存檔裡的旗標。
    flag: (id) => state.doc?.world_flags?.[id],
    // 身上有幾個。
    has: (id) => left(id),
    get lit() {
      return realms();
    },
    spend(id) {
      if (id === 'oil') act2.oil = max(0, act2.oil - 1);
      else if (id in goods) return use(goods[id]);
      else return;
      return keep2();
    },
    // 營火旁用一份桐油補滿油壺。
    brew() {
      if (!left(TUNG) || act2.oil >= coat.charges) return false;
      act2.oil = coat.charges;
      use(TUNG);
      return true;
    },
    // 境域裡做成了一件事。
    async note(change) {
      change(act2, kiln, rail, tide, quarry, high, side);
      host.lit?.(realms());
      await keep2();
      await tithe();
      await check();
    },
    // 圓廳第二形態倒下時落的羽毛。只留一片。
    feather: () => (left(FEATHER) || rack().owned.rapier ? null : earn({ exp: 0, col: 0, items: [{ id: FEATHER, qty: 1 }] })),
    get rack() {
      return rack();
    },
    smith,
    live,
    get life() {
      return lifeNow();
    },
    restore,
    spendCol,
    // 戰鬥裡磨掉的耐久。打完一場或磨了一陣才寫一次。
    blunt(n, settle) {
      const { worn, owned } = rack();
      if (n && worn) {
        const { left: was } = owned[worn],
          now = max(0, was - n),
          low = arms[worn].wear / 5;
        blunt[worn] = (blunt[worn] ?? 0) + n;
        if (was > low && now <= low) notice(say('武器快崩口了。回火街找瑪拉修理', 'Your weapon is badly worn. Have Marla repair it'));
        if (was > 0 && !now) (host.packed?.(), notice(say('刃口全崩了，攻擊剩一半。回火街找瑪拉修理', 'The edge is gone and your attack is halved. Have Marla repair it')));
      }
      if (settle && Object.values(blunt).some(Boolean)) hone();
    },
    bounty: () => earn({ exp: 0, col: bounty, items: [] }),
    earn,
    pay,
    check,
    // 等級和這一級累積的經驗。還沒有存檔時由本層入場等級起算。
    get rank() {
      return rankNow();
    },
    walked: (at) => save && keepWalk(at),
    // 換機位後停留一下才記，連續切換只寫最後一處。
    moved(id) {
      clearTimeout(settling);
      settling = setTimeout(() => save && write(id), 1500);
    },
  };
}
