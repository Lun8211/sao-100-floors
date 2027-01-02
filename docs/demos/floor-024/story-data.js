// The words and the places of the main line, from floors/floor-024/main-story.md. No DOM and no Three.js here.
// A scene is {steps, then, effects}. A step is {who, text, note, choices}; a choice is {label, to, ok}.
// `ok` marks the choice that skipping takes. Effects: {beat}, {item}, {flag}, {route}, {ride:{to,then}}.
import { flags } from './flags.js';
import { byDevice } from '../../shared/status-hud/keys.js';

export const items = {
  ticket:{title:'渡船票根',text:'印著首次搭乘的出發地、目的地與開船時刻，靠岸時由渡船工撕下交給玩家。'},
  canal:{title:'開渠紀錄',text:'在水閘路線圖上補畫漂木去向與檢修廊入口。'},
  roster:{title:'第二班點名單',text:'澄抄給你的名單，第一個名字旁畫著一隻摀住耳朵的小人。'}
};

const say = (who, text, more = {}) => ({who,text,...more});
const route = '晨曦漁港 ↔ 西岸石道 ↔ 帕納雷澤 ↔ 東北步橋 ↔ 決鬥小島';

export const scenes = {
  'duel-open':{steps:[say('岳','岳把槍橫在腳邊，用鞋尖在地上劃了一道線。「從這兒到你腳邊，剛好一槍。敢不敢賭我第一步往哪兒踩？」',
    {choices:[{label:'接受決鬥',to:'duel-begin',ok:true},{label:'婉拒',to:'duel-decline'}]})]},
  'duel-decline':{steps:[say('岳','岳「那就站禾恩旁邊吧。幫我瞧瞧，我出槍前是不是又聳肩了？」')]},
  // The fight itself happens between this scene and the result; skipping goes straight to the result of the first one.
  'duel-begin':{steps:[say('岳','岳收槍貼肋，踏步直刺。「看準了，這一步！點到為止，誰先收槍誰就輸半招。」',{note:'傷到一半就停手　'+byDevice('按 Esc 可略過','點「跳過」可略過')})],
    effects:[{fight:'first'}],skipTo:'duel-fight'},
  'duel-fight':{steps:[
    say('岳','遠鐘一響，禾恩舉旗。岳急收槍，槍尖在土裡犁出半圈。「慢著！我倆都還站著呢！」'),
    say('禾恩','禾恩「又來了……連著三晚，我都在這時候舉旗。」他伸手扯了扯綁牢的鐘槌。「這一場記『未分勝負』。你看東欄外頭，水紋又過來了。」',{note:'紀錄：首戰　未分勝負'}),
    say('禾恩','禾恩「我把三晚的水紋都描下來了。你沿著弧線往回找，圓心就在舊水閘。」',{note:'水閘路線圖已取得'})],
    effects:[{beat:'duel1'},{route:true}]},
  'duel-again':{steps:[say('岳','岳「這回看旗，別聽鐘。來，把剛才那半圈打完！」',{note:'再戰分勝負：先收槍的一方輸'})],effects:[{fight:'again'}],skipTo:'duel-lose'},
  'duel-win':{steps:[say('岳','岳「哈！我才一聳肩，你就進到槍桿裡頭了。這一分記你的！」',{note:'紀錄：再戰　你勝'})],effects:[{beat:'duel2'}]},
  'duel-lose':{steps:[say('岳','岳「我贏啦！剛才你往後退，正好退到槍尖上。下回往旁邊試試？」',{note:'紀錄：再戰　岳勝'})],effects:[{beat:'duel2'}]},

  'ferry-ask':{steps:[say('澄','澄「你指的那塊反扣的木牌？那是昨天少開的第二班。今天搭哪一趟，看旁邊這張表。」')],effects:[{beat:'ferry-asked'}]},
  'ferry-out':{steps:[say('渡船工','渡船工「坐穩囉。看船尾那道白浪，到了紅浮標旁邊，會突然拐個彎。」')],
    effects:[{item:'ticket'},{ride:{to:'duel-island',then:'ferry-arrive'}}]},
  'ferry-arrive':{steps:[say('渡船工','渡船工「大樹底下就是裁判桌。要是聽見鐘，別急著跑，咱們開船只看時辰。」')]},
  'ferry-back':{steps:[say('渡船工','渡船工「坐穩囉。看船尾那道白浪，到了紅浮標旁邊，會突然拐個彎。」')],
    effects:[{item:'ticket'},{ride:{to:'dawn-harbor',then:'ferry-home'}}]},
  'ferry-home':{steps:[say('渡船工','渡船工「晨曦漁港到了！讓扛魚箱的先下，他可看不見自己腳底下。」')]},

  board:{steps:[
    say('西門守衛','守衛「最底下那張也瞧瞧。澄個子夠高，偏把單子釘那麼低，說是要讓蹲著綁鞋帶的人也看得見。」'),
    say('任務板','晚到的船釘（芮）\n一桶冰的工夫（魚販）\n留給螺的屋子（補網老人）\n霧裡的鈴（渡船工）\n簷下舊水痕（禾恩）\n鞋帶綁好再走（澄）',
      {note:'任務板的抄單功能下一批開放，現在只能看標題'})],effects:[{beat:'board'}]},

  victory:{steps:[say('','最後一片背甲從吊鐘下滑過。鐘身還在晃，水面上的圓紋一圈圈散開，正好疊上禾恩圖裡的三道弧。',{note:'主線完成　湖面之下的鐘聲'})],
    effects:[{beat:'victory'}]},
  epilogue:{steps:[
    say('魚販','魚販拿木勺敲了兩下桶沿。澄把第二班木牌翻回正面，往桌上一扣，補上第三拍。「今天第二班也不來了？」'),
    say('澄','澄「昨天欠你的那一聲，現在補給你。」她把手攏在嘴邊，朝碼頭喊：「第二班的船員，明早點名！」'),
    say('渡船工','渡船工從船底探出頭。「小聲些，我明早還得第一個起來呢。」'),
    say('澄','澄提筆在木牌背面寫下船員的名字。「那就從你開始叫。」')],
    effects:[{beat:'epilogue'},{item:'roster'}]},
  'epilogue-halt':{steps:[say('澄','澄指向船班牌。「明早能不能開，還得看風和霧。可這回，回家的水道已經空出來了。」')]}
};

// The control desk of the old sluice. Wrong order returns to the guide board.
Object.assign(scenes,{
  'console-guide':{steps:[
    say('禾恩','路線圖邊註：「我沿著水紋畫到這裡，才發現兩條水道共用一道攔木柵。」俯視圖亮起，漂木橫在主渠上游。'),
    say('澄','澄的聲音「小船吃水淺，過得了淺灘。可漂木要是橫過來，船頭都轉不了。」',
      {note:'先選側渠導板。確認箭頭轉向側渠，再放開攔木柵。',
        choices:[{label:'選側渠導板',to:'console-release',ok:true},{label:'直接放開攔木柵',to:'console-jam'}]})]},
  'console-jam':{steps:[say('','漂木抵住柵欄。',{note:'漂木卡在白色箭頭處。拉回手柄，重新調整導板。'})],then:'console-guide'},
  'console-release':{steps:[say('','導板轉向，箭頭指向側渠。',
    {note:'確認箭頭轉向側渠，再放開攔木柵。',choices:[{label:'放開攔木柵',to:'console-open',ok:true},{label:'拉回手柄',to:'console-guide'}]})]},
  'stairs-up':{steps:[say('','撞鐘背甲倒下後，北牆的鐵閘緩緩升起，一道向上的石階沒入光裡。',{note:'通往第 25 層的階梯已開放'}),
    say('','階梯盡頭仍是白茫茫一片。第 25 層尚未開放，下一版再往上走。',{note:'第 25 層：敬請期待'})],effects:[{beat:'stairs'}],then:'ending'},
  ending:{steps:[say('','第 24 層・帕納雷澤與決鬥小島　完',{note:'撞鐘背甲已倒，上行階梯已開。感謝遊玩，第 25 層下一版見。'})],effects:[{beat:'ending'}]},
  'console-open':{steps:[
    say('','漂木順著導板滑進側渠。主渠裡一小撮白穗打了個轉，從柵下穿過。',{note:'側渠開啟。沿檢修廊進入撞鐘背甲的閘室。'}),
    say('','閘室入口提示：看鐘身往哪邊擺，提防漂木。蘆葦一倒，水流就要轉向，移往穩固的平台。',{note:'檢修廊已在水渠旁現身，進度已保存。'})],
    effects:[{flag:flags.channelOpen},{item:'canal'},{beat:'canal'}]}
});

// Fixed things the player walks up to, in map metres. `scene` picks what happens from the state.
export const spots = {
  board:{center:[-16.5,-18.5],reach:3.2,label:'查看任務板'},
  'ferry-harbor':{center:[-428,-4.5],reach:3,label:'查看船班牌'},
  'ferry-isle':{center:[400,683],reach:3,label:'查看船班牌'},
  duel:{center:[400,691.5],reach:3,label:'和岳說話'},
  console:{center:[0,2378.6],reach:3.4,label:'查看控制台'},
  // The north platform of the chamber, where the flight up to the 25th floor will start.
  stairs:{center:[0,3022],reach:3.6,label:'查看上行階梯'}
};

// The main quest after the route map, in order: what to do, where it is and what the mark calls it. `over` has no place.
export const ahead = {
  console:{at:spots.console.center,name:'控制台',text:'經蘆葦淺灘到舊水閘，查看控制台'},
  chamber:{at:[0,2990],name:'撞鐘背甲',text:'沿檢修廊進閘室，擊敗撞鐘背甲'},
  stairs:{at:spots.stairs.center,name:'上行階梯',text:'查看閘室北側的上行階梯'},
  home:{at:[-425.6,2.2],name:'澄',text:'回晨曦漁港見澄'},
  over:{at:null,name:'',text:'主線完成，任務板還有委託'}
};

export const texts = {
  halt:(reasons) => ({steps:[say('渡船工','渡船工「今天這趟開不了。認準東北步橋，兩頭都能走。」',{note:'停航原因：'+reasons.join('、')+'\n'+route+'\n風霧限制全解除後等下一班，已離岸的船照常抵達。'})]}),
  missing:(lacking) => ({steps:[say('','控制台上的地圖只亮著還沒調查的地方。',{note:'尚缺：'+lacking.join('、')})]}),
  sealed:{steps:[say('','北牆的鐵閘落著，閘下露出一道向上的石階。閘門被鐘聲震得鎖死，看來得先擊敗閘室裡的守層怪物。',{note:'擊敗撞鐘背甲後開放'})]},
  done:{steps:[say('','側渠已經開啟，漂木順著導板去了側渠。沿檢修廊就能進閘室。')]},
  noDuel:{steps:[say('岳','岳「槍還沒備好，晚點再來。」')]}
};

// Tutorial hints by step, shown once each. `who` and `line` are the speaker's words, `tip` the picture prompt.
export const hints = {
  plaza:{short:byDevice('WASD 移動，拖曳畫面轉視角','左下搖桿移動，拖曳畫面轉視角'),who:'西門守衛',line:'往西聞得到魚腥味，往東北看得見大樹。先去哪頭都成。',tip:byDevice('用 W A S D 移動。拖曳畫面轉動視角。','用左下搖桿移動。拖曳畫面轉動視角。')},
  stone:{short:byDevice('按 M 開地圖傳送','點右上地圖鈕傳送'),who:'西門守衛',line:'走過一回，下次就認得路了。',tip:byDevice('按 M','點右上角地圖鈕')+'，選擇已到訪的傳送點。對話中請先結束交談。'},
  desk:{short:'查看航簿與浮標',who:'澄',line:'船夫說整晚都泊在南岸。你看，纜繩裡卻夾了北邊的白穗。',tip:'查看條紋棚下的航簿和南岸紅色浮標，順序不限。霧大時可在繫船柱旁拉近查看。'},
  logbook:{short:'再看南岸浮標',tip:'昨日拓印指向南方。去看今天浮標的尾帶。'},
  buoy:{short:'再看報班桌航簿',tip:'尾帶朝北。去報班桌翻看昨天的拓印。'},
  both:{short:'去決鬥小島找禾恩',who:'澄',line:'兩支箭頭一疊，居然掉了個頭！難怪北邊的蘆葦漂到這兒。',tip:'尚缺路線圖時，前往決鬥小島找禾恩。'},
  isle:{short:'往舊水閘石階走',who:'禾恩',line:'想看圖就攤開來看，別讓岳哄你上場。',tip:'兩份港口紀錄與水閘路線圖齊全後，經蘆葦淺灘、水閘石階前往舊水閘。'}
};
