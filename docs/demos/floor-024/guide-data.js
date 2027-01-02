// The tutorial pages: movement, attack, skills, backpack, map. One list of steps, each with a line for the keyboard and one for touch.
// The menu shows them from its "教學" page, so the player can read them again at any time; each device reads only its own line. No DOM here.
import { byDevice, onTouch } from '../../shared/status-hud/keys.js';

export const steps = [
  {id:'move',title:'移動',keys:'W A S D 或方向鍵行走；按住左 Shift 跑步；拖曳畫面或按 ← → 轉動視角。',touch:'用左下角搖桿移動，推到底就會跑步；在畫面上拖曳轉動視角。',tip:'靠近人或物，出現提示時按 F 查看。',touchTip:'靠近人或物，畫面上會出現寫著動作的按鈕，點它就能查看。'},
  {id:'attack',title:'攻擊',keys:'滑鼠左鍵普通攻擊，連按出連擊；左 Shift 或右鍵短按翻滾。',touch:'點右下角的攻擊鈕出招；翻滾鈕在其旁，滾動途中不會受傷。',tip:'怪物頭上的血條顯示牠的 HP；HP 歸零就會被送回最近的路石。'},
  {id:'skills',title:'技能',keys:'Q 突進、E 劍技、按住 R 格擋、T 大招；C 開技能書，在其中配置招式。',touch:'點技能鈕出招，按住格擋鈕防禦；技能書從選單的「技能」進入。',tip:'成功彈刀、完整命中會累積熟練度，解鎖更多招式。'},
  {id:'bag',title:'背包',keys:'B 開背包；Z X V 使用快捷欄的藥水與結晶。',touch:'選單的「背包」可分類、使用、丟棄與排序；點選道具後設到快捷欄。',tip:'中毒、出血會在左上角顯示圖示，回復結晶可以解除。'},
  {id:'map',title:'地圖',keys:'M 開全圖，點地點設為導航；走過的路石和轉移門可傳送。',touch:'點右上角的地圖鈕；兩指縮放、單指拖曳，點路石傳送。',tip:'小地圖在左上角；渡船在船班牌旁登船，停航時走東北步橋。'}
];

export const hint = '新手教學：選單 →「教學」可以隨時重看移動、攻擊、技能、背包與地圖。';

// The page for step `index`, kept inside the list. `how` and `tip` name the keys, or under a finger the buttons on the screen.
export function stepAt(index, touch = onTouch()) {
  const at = Math.max(0,Math.min(steps.length-1,Math.trunc(Number(index)) || 0));
  const step = steps[at];
  return {at,count:steps.length,id:step.id,title:step.title,how:byDevice(step.keys,step.touch,touch),tip:byDevice(step.tip,step.touchTip ?? step.tip,touch)};
}

// Whether the tutorial opens by itself: once on a first play (settings `guided` is false), never in the review or under browser automation, unless `?tutorial` asks for it.
export const autoOpen = ({guided, review = false, automated = false, forced = false}) => forced || (!guided && !review && !automated);

// Whether an action means that the player is off: a step or a blow. Looking round, sound and menus do not count.
export const setsOff = ({id, phase = 'fire'}) => /^(move|combat)\./.test(id) && (phase === 'start' || phase === 'fire');
