// 城鎮日常的對話：屋門、櫃檯、動物、小劇場、小屋，還有十個人看見你穿什麼、拿什麼時的反應。
// 動作寫成 life:動詞:對象，由 life-run.js 執行。
import { DYE, WALL, beasts, bondOf, dueOf, dyes, holds, lease, mordants, nests, petals, poses, priceOf, reliefs, streetIds, tracks, trinkets } from './life-plan.js';
import { homes } from './rooms-plan.js';
import { joined } from './plot-plan.js';
import { openOrders, orderOf } from './stall-plan.js';

const bye = { text: ['先這樣。', 'That’s all for now.'] };
const say = (...lines) => ({ start: { lines } });
const ask = (lines, ...choices) => ({ start: { lines, choices: [...choices.filter(Boolean), bye] } });
const act = (zh, en, ...deeds) => ({ text: [zh, en], do: deeds });
const go = (zh, en, to, ...deeds) => ({ text: [zh, en], to, ...(deeds.length ? { do: deeds } : {}) });
const money = (n) => n.toLocaleString('en-US');
const buy = (id) => act(`買${trinkets[id].name[0]}，${trinkets[id].price} 柯爾。`, `Buy ${trinkets[id].name[1]}. ${trinkets[id].price} Col.`, 'life:buy:' + id);
// 一連幾題。每題 [題目, 對的, 錯的…]，全對才做 deed。
function quiz(intro, list, deed, won, lost, fail = null) {
  const out = { start: { lines: intro, choices: [go('試試看。', 'I’ll try.', 'q0'), bye] }, lost: { lines: [lost] }, won: { lines: [won] } };
  list.forEach(([q, right, ...wrong], k) => {
    const next = k + 1 < list.length ? 'q' + (k + 1) : 'won',
      all = [{ text: right, to: next, ...(next === 'won' ? { do: [deed] } : {}) }, ...wrong.map((text) => ({ text, to: 'lost', ...(fail ? { do: [fail] } : {}) }))],
      shift = (k * 2 + 1) % all.length;
    out['q' + k] = { lines: [q], choices: [...all.slice(shift), ...all.slice(0, shift)] };
  });
  return out;
}

// ---- 十五扇門 ----
const done = [['門裡傳來走動的聲音，沒有人來應門。', 'You hear footsteps inside, but nobody comes to the door.']];
const knocks = {
  1: (c) =>
    c.side.rod
      ? ask([['（門縫裡遞出一塊手帕。）榛婆那根新棚桿我看過了。阿爾登把軸分成兩段，窗框一公釐都沒碰著。', '(A handkerchief comes through the gap.) I’ve seen Granny Hazel’s new rod. Alden split the shaft in two and never touched the window frame.'], ['我收回上個月罵的那些話。這塊布，染坊幫你免費染一次。', 'I take back what I said last month. Give the dye shop this and they’ll dye one piece for free.']], act('收下手帕。', 'Take the handkerchief.', 'life:door:1'))
      : say(['你去跟那個賣蜜餅的說！棚布拉那麼高，太陽全曬進來，我剛染好的布都褪色了！', 'You tell that honey-cake woman! With her awning up that high, the sun pours in and fades everything I dye!']),
  2: () => quiz([['考你三題。答對了，我這老頭子就把壓箱底的磨刀石送你。', 'Three questions. Get them right and this old man will part with his best whetstone.']], [
    [['踩進階硯臺的流沙，翻滾會怎麼樣？', 'What happens to your roll in the quicksand on Stair-Ink Terrace?'], ['只滾得出一半遠。', 'You only get half the distance.'], ['會滾得更遠。', 'You go farther.'], ['沒有影響。', 'Nothing changes.']],
    [['鎖骨的樹瘤還在，砍蒼骨有什麼用？', 'What good is hitting Canggu while its burls are intact?'], ['沒用，牠會補回來。', 'None. It heals itself.'], ['牠會睡著。', 'It falls asleep.'], ['牠會掉更多東西。', 'It drops more loot.']],
    [['熔爐一公尺內，最不該帶什麼？', 'What should you never bring within a metre of a furnace?'], ['硝石鹽。', 'Nitrate salt.'], ['磨刀石。', 'A whetstone.'], ['熱麵包。', 'Hot bread.']],
  ], 'life:door:2', ['行。活著回來，再來敲門。', 'You’ll do. Come back alive and knock again.'], ['不對。回去多打幾場再來。', 'Wrong. Go and fight a few more rounds first.']),
  3: (c) =>
    c.hour === 2
      ? ask([['（壓低的聲音）「……木街那批報廢松煙墨，味道太重了。昨天有條狗一路跟著我。」', '(A lowered voice) “…That scrap pine-soot ink from Wood Avenue stinks. A dog followed me all the way here yesterday.”'], ['「少廢話，今晚再晾二十張。」', '“Stop whining. Twenty more sheets to hang tonight.”']], act('記下木街紙坊這條線索。', 'Note the lead: the paper mill on Wood Avenue.', 'life:door:3'))
      : say(['鐵皮門反鎖著，裡面沒有聲音。', 'The iron-sheeted door is bolted. Not a sound inside.']),
  4: (c) => ask([['花的香味，隔著門我都聞得到。給我三樣乾花，我泡一壺給你帶走。', 'I can smell flowers through the door. Give me a dried bouquet and I’ll make you tea to take along.']], holds(c.life, 'bouquet') ? act('遞進一束五色乾花。', 'Pass in a five-colour bouquet.', 'life:door:4') : null),
  5: (c) => ask([['墨紋？墨紋——！……客人，您有沒有看見一隻右耳缺角的虎斑貓？', 'Inky? Inkyyy! …Excuse me, have you seen a tabby with a nick in her right ear?']], bondOf('cat', c.life, c) >= 1 || holds(c.life, 'fish') ? act('（指指門檻。貓正坐在那裡舔爪子。）', '(Point at the doorstep. The cat is sitting there, washing a paw.)', 'life:door:5') : null),
  6: () => ({
    start: { lines: [['退休了，手還是閒不住。我放三段滴答聲，你聽聽哪一只的游絲卡了沙。', 'Retired, but my hands won’t rest. I’ll play three ticks. Tell me which one has grit in its hairspring.']], choices: [go('（貼著門聽。）', '(Put your ear to the door.)', 'listen', 'life:tick:all'), bye] },
    listen: { lines: [['好了，哪一只？', 'Well, which one?']], choices: [go('第一只。', 'The first.', 'no'), go('第二只。', 'The second.', 'yes', 'life:door:6'), go('第三只。', 'The third.', 'no'), go('再聽一次。', 'Let me hear them again.', 'listen', 'life:tick:all')] },
    yes: { lines: [['第二只，每走四下就絆一下。好耳朵。這枚微齒輪你拿去。', 'The second. It trips on every fourth beat. Good ears. Take this cog.']] },
    no: { lines: [['那一只是好的。再聽聽。', 'That one’s fine. Listen again.']] },
  }),
  7: (c) => (c.hour === 1 ? ask([['今天只釣到兩條，都放了。你要釣大的，去水門第三級濕階旁邊，藍蓮轉圈的地方。', 'Two today, and I let them both go. If you want something big, go to the third wet step at the Water Gate, where the lotus turns in circles.'], ['（一張手繪的潮位簡圖從門縫滑出來。）', '(A hand-drawn tide sketch slides out under the door.)']], act('撿起來。', 'Pick it up.', 'life:door:7')) : say(['（門裡傳來很響的打呼聲。）', '(Loud snoring comes from inside.)'])),
  8: () => ({
    start: { lines: [['茶牌上寫著半句話：「棚布不過窗框銅——」', 'Half a rhyme is written on the tea sign: “No awning past the copper line—”'], ['下面留了一行空白。', 'The line below is blank.']], choices: [go('「抬頭好望五枚紋！」', '“So all may see the five marks shine!”', 'yes', 'life:door:8'), go('「買餅還要送一斤！」', '“And every cake is half a dime!”', 'no'), bye] },
    yes: { lines: [['（二樓氣窗打開，一只竹籃慢慢垂下來。）懂規矩的人，茶不收錢。', '(A window opens above and a bamboo basket comes down.) Anyone who knows the rule drinks for free.']] },
    no: { lines: [['（氣窗裡傳來一聲笑。）榛婆聽到會追你三條街。', '(Laughter from the window.) Granny Hazel would chase you three streets for that.']] },
  }),
  9: (c) => (c.lit.length === 5 ? ask([['五枚紋全亮了，我卻走不到水門。你替我看清楚了嗎？說給我聽。', 'All five marks are lit and I can’t walk as far as the Water Gate. Did you get a good look? Tell me.'], ['（你從第一枚說到第五枚。門裡的筆一直沒停。）', '(You describe them from the first to the fifth. The brush inside never stops.)']], act('收下剛畫好的全景卷。', 'Accept the finished panorama.', 'life:door:9')) : say(['腿不行了，水門太遠。等五枚紋都亮了，你再來說給我聽，我把它畫下來。', 'My legs are gone and the Water Gate is too far. When all five marks are lit, come and tell me, and I’ll paint it.'])),
  10: () => ({
    start: { lines: [['請、請問！我們剛到這一層，走了三圈都回到同一個噴泉。要去水門該怎麼走？', 'Um, excuse me! We just arrived, and we’ve walked in three circles back to the same fountain. How do we get to the Water Gate?']], choices: [go('望塔街一直走，看得到孤塔就對了。', 'Straight along Tower Avenue. If you can see the tower, you’re on it.', 'yes', 'life:door:10'), go('跟著蜜餅的味道走。', 'Follow the smell of honey cakes.', 'no'), bye] },
    yes: { lines: [['看得到孤塔就對了……好！出城以後呢？', 'If we can see the tower… Got it! And outside the city?'], ['「踩在磚線裡面。」你補了一句。門縫裡塞出一小袋謝禮。', '“Stay inside the brick line,” you add. A small pouch is pushed through the gap.']] },
    no: { lines: [['我們就是跟著味道，才走了三圈……', 'That’s how we ended up walking in circles…']] },
  }),
  11: (c) => ask([['又燒焦了——！（門縫冒出一股黑煙。）', 'Burnt again! (Black smoke curls out of the gap.)']], holds(c.life, 'cakebit') ? act('遞進幾塊蜜餅碎。', 'Pass in some honey cake.', 'life:door:11') : null, c.pack.water ? act('遞進一袋水。', 'Pass in a skin of water.', 'life:door:11:water') : null),
  12: (c) =>
    joined(c.side) || c.side.handed
      ? ask([['我替旅團記帳。箱子……是您送回禮拜堂的吧。謝謝您。', 'I kept the brigade’s books. The chest… You brought it to the chapel, didn’t you? Thank you.'], ...(c.side.truth === 'revealed' ? [['難怪他出航以前，把備用鑰匙留給了我。', 'So that’s why he left me his spare key before they sailed.']] : []), ['這張圖是他們沒來得及寄出的。淺藍花海怎麼走，鴉羽看不見你，都標在上面。', 'They never got to post this. It marks the paths through the pale blue meadow where the crows can’t see you.']], act('雙手接過來。', 'Take it with both hands.', 'life:door:12'))
      : say(['門上綁著一條素白的布。沒有人應門。', 'A plain white ribbon is tied to the door. Nobody answers.']),
  13: (c) => {
    const list = ['char', 'mud'].filter((id) => holds(c.life, id) && !c.life.found.includes('sold-' + id));
    return ask([['別人的失敗，我的收藏！焦掉的、染壞的，越慘我出價越高。每一種只收一件。', 'Your failures are my collection! Burnt or botched, the worse it is, the more I pay. One of each.']], ...list.map((id) => act(`交出${trinkets[id].name[0]}，換 ${{ char: 200, mud: 350 }[id]} 柯爾。`, `Hand over the ${trinkets[id].name[1]} for ${{ char: 200, mud: 350 }[id]} Col.`, 'life:sell:' + id)));
  },
  14: (c) =>
    c.hour === 2
      ? quiz([['睡不著。前線退下來的人，夜裡都睡不著。答我三題，這顆結晶給你。', 'Can’t sleep. Nobody back from the front sleeps at night. Answer three questions and this crystal is yours.']], [
          [['判罪鴉羽什麼時候會發怒？', 'What makes the Verdict Crows angry?'], ['你在牠看得見的地方打傷別的東西。', 'You hurt something else where they can see it.'], ['下雨的時候。', 'When it rains.'], ['你站著不動。', 'When you stand still.']],
          [['藥罐蟲要怎麼安撫？', 'How do you calm a Jar Beetle?'], ['給牠蜂蜜。', 'Give it honey.'], ['對牠唱歌。', 'Sing to it.'], ['敲碎罐子。', 'Break the jar.']],
          [['空車過軌，聽見跳釘的聲音該怎麼辦？', 'You hear a loose spike under an empty cart. What do you do?'], ['慢下來，把它標出來。', 'Slow down and mark it.'], ['加速衝過去。', 'Speed up.'], ['把車裝滿。', 'Load the cart.']],
        ], 'life:door:14', ['都對。你會活得比我那一隊久。', 'All correct. You’ll outlive my old squad.'], ['錯一題，在外面就是一條命。明晚再來。', 'One wrong answer out there costs a life. Come back tomorrow night.'])
      : say(['門上掛著五色的風鈴，窗子是暗的。', 'A five-coloured wind chime hangs on the door. The window is dark.']),
  15: (c) => {
    const note = c.cleared
      ? [['一張紙條，鉛筆字：「樓上見。」', 'A slip of paper, in pencil: “See you upstairs.”']]
      : c.lit.length === 5
        ? [['紙條上寫：「過橋等鋼條落地。八秒，走六步，停，再走。別跟配重賽跑。」', 'The note reads: “Wait for the steel bar before the bridge. Eight seconds. Six steps, stop, then go. Don’t race the counterweight.”']]
        : c.lit.length
          ? [['紙條上寫：「每天早上都少一聲。我聽了二十天，還是不知道該不該替它補上。」', 'The note reads: “One note missing every morning. Twenty days of listening, and I still don’t know if it’s mine to add.”']]
          : [['紙條上寫：「這一層的花很漂亮。別盯著看太久。」', 'The note reads: “The flowers on this floor are beautiful. Don’t stare at them too long.”']];
    return c.life.doors_completed.includes('knock-15') ? say(...note) : ask([...note, ['紙條底下壓著一塊磨刀石。', 'A whetstone holds the paper down.']], act('拿走磨刀石。', 'Take the whetstone.', 'life:door:15'));
  },
};
export const knock = (n, c) => (n !== 15 && n !== 13 && c.life.doors_completed.includes('knock-' + n) ? say(...done) : knocks[n](c));

// ---- 二十五行的櫃檯 ----
const watchWords = (c) =>
  c.life.exploration_cycle.cycle_watch_used >= 2
    ? say(['今天的懷錶都修完了。改天再來。', 'All of today’s watches are done. Come back another time.'])
    : ask([['路過的人留了一只懷錶。三步：夾出金砂、對齊游絲、合蓋上鍊。修好了工錢歸你。', 'A passer-by left a watch. Three steps: pick out the gold grit, align the hairspring, close it and wind it. The fee is yours if you fix it.'], ...(c.life.city_minigames.watch_repairs_done === 2 ? [['這一只泡過水。指針停在二十一點十七分……是銀梭的人送來的。', 'This one has been under water. The hands stopped at 21:17… Someone from the Silver Shuttle brought it in.']] : [])], act('坐下來修。', 'Sit down and fix it.', 'life:play:watch'), act('看看櫃子裡的懷錶。', 'Look at the watches in the case.', 'life:shop:clock'));
const wineWords = (c) =>
  c.life.exploration_cycle.cycle_wine_used
    ? ask([['今天的杯子都洗好了。要買的話，櫃上有。', 'The tasting glasses are washed for today. There are bottles on the shelf if you’d like one.']], buy('dew'), buy('liquor'))
    : { ...quiz([['三杯花露，都沒有酒精。猜猜是哪一片花海釀的？', 'Three cordials, none with alcohol. Can you guess which meadow each came from?']], [
        [['第一杯：喝完舌頭發乾，有一點白灰味。', 'The first leaves your tongue dry, with a hint of chalk.'], ['淺白花海。', 'The white meadow.'], ['淺紫花海。', 'The lilac meadow.'], ['淺藍花海。', 'The pale blue meadow.']],
        [['第二杯：先是焦糖的甜，最後有點苦。', 'The second starts with caramel and ends bitter.'], ['淺粉花海。', 'The pink meadow.'], ['淺藍花海。', 'The pale blue meadow.'], ['淺橙花海。', 'The orange meadow.']],
        [['第三杯：冰冰的，像湖邊剛起霧的時候。', 'The third is cold, like the lake just as the mist rises.'], ['淺藍花海。', 'The pale blue meadow.'], ['淺白花海。', 'The white meadow.'], ['淺紫花海。', 'The lilac meadow.']],
      ], 'life:wine:won', ['三杯都對！這瓶陳年的送你，請朋友喝。', 'All three! Take this aged bottle and share it with a friend.'], ['可惜。別灌那麼快，花露也是會上頭的。', 'Not quite. Don’t gulp it down. Even cordial goes to your head.'], 'life:gulp') };
function dyeWords(c) {
  const free = c.life.found.includes('free-dye'),
    out = { start: { lines: [['兩種花瓣，一樣媒染劑，下缸。出什麼顏色，看你怎麼搭。', 'Two kinds of petal and one mordant, then into the vat. What comes out is up to you.'], [`已經染出 ${c.life.city_minigames.dye_recipes_unlocked.length} / 15 種古法色。這一缸${free ? '不收錢' : ` ${DYE} 柯爾`}。`, `${c.life.city_minigames.dye_recipes_unlocked.length} of 15 traditional colours found. This vat ${free ? 'is free' : `costs ${DYE} Col`}.`]], choices: [...petals.slice(0, 4).map((p, i) => go(p[0], p[1][0].toUpperCase() + p[1].slice(1), 'a' + i)), act('看看貨台。', 'Browse the counter.', 'shop:dyer'), bye] } };
  for (let i = 0; i < 4; i++) {
    out['a' + i] = { lines: [[`${petals[i][0]}，再配一種。`, `${petals[i][1][0].toUpperCase() + petals[i][1].slice(1)}, and one more.`]], choices: petals.map((p, j) => [p, j]).filter(([, j]) => j > i).map(([p, j]) => go(p[0], p[1][0].toUpperCase() + p[1].slice(1), `b${i}${j}`)) };
    for (let j = i + 1; j < 5; j++) out[`b${i}${j}`] = { lines: [['媒染劑呢？', 'And the mordant?']], choices: mordants.map((m, k) => act(m[0], m[1][0].toUpperCase() + m[1].slice(1), `life:dye:${i}${j}-${k}`)) };
  }
  return out;
}
const counters = {
  0: () => ask([['護手扣拿來，我順手擦亮。銀這種東西，不擦就黑。', 'Hand me that clasp and I’ll polish it. Leave silver alone and it goes black.']], act('看看貨架。', 'Browse the shelves.', 'life:shop:silver')),
  1: (c) => ask([['後巷撿到的石頭都可以拿來。十顆有九顆是石英，可是第十顆……', 'Bring me any stone you find in the back lanes. Nine in ten are quartz, but the tenth…']], c.life.exploration_cycle.searched.length >= 3 && !c.life.exploration_cycle.gem ? act('請老闆看看這輪撿到的碎石。', 'Have this round’s stones appraised.', 'life:appraise:stone') : null),
  2: (c) => ask([['天一暗，門前三盞燈就得有人點。我腰不好，爬不上去。', 'Once it gets dark somebody has to light the three lamps out front. My back won’t let me climb.']], c.hour === 1 ? act('替老闆點燈。', 'Light the lamps.', 'life:lamps:three') : null),
  3: watchWords,
  4: () => ask([['碎銅片壓一壓，就是一枚紀念幣。要不要刻上你的名字？', 'Press a scrap of copper and you have a keepsake coin. Shall I put your name on it?']], act('壓一枚紀念幣，80 柯爾。', 'Press a coin. 80 Col.', 'life:coin:name')),
  5: () => ask([['魚乾是給人吃的。不過水街那隻貓不同意。', 'The dried fish is meant for people. The cat on this street disagrees.']], buy('fish'), act('看看攤台。', 'Browse the counter.', 'life:shop:tackle')),
  6: () => say(['這塊樣布你看，邊上縫了一道銅線。全城的棚布都照它的長度裁，一公釐都不能多。', 'See the copper thread along this sample? Every awning in the city is cut to its length, and not a millimetre more.']),
  7: () => ask([['水手結，五秒打一個。打得成，繩子送你纏劍柄。', 'A sailor’s knot in five seconds. Manage it, and you can have the cord for your grip.']], act('試試看。', 'Give it a try.', 'life:play:knot')),
  9: dyeWords,
  10: () => ask([['（木輪堆推一下就轉。轉得順的，聲音是一整條；有裂的，會咔一聲。）', '(The stacked wheels turn at a push. A good one hums. A cracked one clicks.)']], act('轉一轉。', 'Give one a spin.', 'life:tick:wheel')),
  11: () => ask([['五片花海的花瓣，我都收。綁成一束，送人不用說話。', 'I take petals from all five meadows. Tie them in a bunch and you needn’t say a word.']], buy('bouquet')),
  12: (c) => ask([['給小傢伙睡的窩，松木底，不扎腳。', 'Beds for small friends. Pine base, no splinters.']], ...Object.keys(beasts).filter((k) => !c.life.player_house.nests.includes(k)).map((k) => act(`買${{ pigeon: '鴿子', squirrel: '松鼠', shiba: '狗', cat: '貓' }[k]}的窩，${nests} 柯爾。`, `Buy a bed for a ${{ pigeon: 'pigeon', squirrel: 'squirrel', shiba: 'dog', cat: 'cat' }[k]}. ${nests} Col.`, 'life:nest:' + k))),
  13: () => ask([['花茶要用冷水慢慢泡。急著喝的人，都嚐不到第五種味道。', 'Steep flower tea slowly in cold water. People in a hurry never taste the fifth flavour.']], buy('tea'), buy('mint')),
  16: () => ask([['鏡片起霧？拿來，我用鹿皮擦一遍，三天不起霧。', 'Lenses fogging up? Give them here. One pass with the chamois and they’ll stay clear for three days.']], act('請老闆除霧。', 'Have them cleared.', 'life:polish:lens')),
  17: (c) => (c.lit.length === 5 ? ask([['五紋都亮了！我就知道她會把鍋敲凹。這口加厚的替她備了五年，你替我送去？', 'All five are lit! I knew she’d dent that pan. I’ve kept this thick one for her for five years. Will you take it over?']], c.life.found.includes('pan') ? null : act('替他送過去。', 'Deliver it for him.', 'life:gift:pan')) : say(['這口平底鍋不賣。是替榛婆留的，我賭她哪天會高興到把舊的敲凹。', 'That pan isn’t for sale. It’s for Granny Hazel. I’m betting that one day she’ll be so happy she dents the old one.'])),
  18: () => ask([['剛出爐，小心燙。碎的那一盤便宜賣，餵鴿子正好。', 'Fresh out of the oven, mind your fingers. The crumbs are cheap and just right for pigeons.']], buy('bread'), buy('crumbs')),
  19: () => say(['（燈罩一片片換上去，街上的影子跟著從藍變成琥珀色。）這片最多人買。大家都想家。', '(He changes the shades one by one, and the shadows on the street go from blue to amber.) This one sells best. Everybody misses home.']),
  20: () => ({
    start: { lines: [['三只陶坯，敲敲看。沒有裂的那一只，聲音會走很遠。', 'Three unglazed pots. Tap them. The sound of the sound one carries.']], choices: [go('（敲一敲。）', '(Tap them.)', 'pick', 'life:tick:pots'), bye] },
    pick: { lines: [['哪一只沒有裂？', 'Which one isn’t cracked?']], choices: [go('第一只。', 'The first.', 'no'), go('第二只。', 'The second.', 'no'), go('第三只。', 'The third.', 'yes', 'life:gift:pot')] },
    yes: { lines: [['好耳朵。這只花盆送你，種什麼都活。', 'Good ears. Take this flowerpot. Anything will grow in it.']] },
    no: { lines: [['那只啞了。聲音只走到一半就斷。', 'That one’s dull. The note stops halfway.']] },
  }),
  21: () => ask([['榛子剛烤好，殼一捏就開。瑪拉每天來買酸的那種，她說熔爐邊只喝得下這個。', 'The hazelnuts are just roasted and crack in your fingers. Marla comes in every day for the sour drink. She says it’s all she can stomach by the furnace.']], buy('nuts'), buy('juice')),
  22: () => ask([['肉桂是榛婆的配方裡最要緊的一味。別說是我說的。', 'Cinnamon is what makes Granny Hazel’s recipe. You didn’t hear it from me.']], buy('cinnamon')),
  23: wineWords,
  24: () => ask([['這塊石磬是階硯臺來的。你敲敲看。', 'This stone chime came from Stair-Ink Terrace. Go on, strike it.']], act('敲一下。', 'Strike it.', 'life:tick:stone')),
};
export const counterScript = (kind, c) => counters[kind](c);

// ---- 動物 ----
const moods = {
  pigeon: [['牠歪著頭看你，離你剛好三步。', 'It tilts its head at you from exactly three steps away.'], ['牠跳上你的肩膀，站得很穩。', 'It hops onto your shoulder and settles there.'], ['牠伸出右腳。那只舊銅環剛好塞得下一張紙條。', 'It holds out its right foot. The old copper ring is just big enough for a note.'], ['牠繞著你飛了一圈，翅膀上帶著水門的鹽味。', 'It circles you once. Its wings smell of salt from the Water Gate.']],
  squirrel: [['腮幫子鼓鼓的，一動也不動地盯著你的手。', 'Cheeks bulging, it stares at your hands without moving.'], ['牠從樹洞裡拖出一堆東西，看起來是要談生意。', 'It drags a pile of things out of a hollow. It appears to be open for business.'], ['牠把最大的那顆榛子推到你腳邊。', 'It pushes its biggest hazelnut up to your foot.'], ['牠把一顆空殼塞進你手裡，搖一搖，裡面有鐵砂的聲音。', 'It presses an empty shell into your hand. Shake it, and iron grit rattles inside.']],
  shiba: [['脖子上綁著一條磨白的銀線舊巾。牠看了你一眼，又看向湖那邊。', 'It wears an old scarf, its silver thread worn white. It looks at you, then back toward the lake.'], ['尾巴搖起來了。牠在噴泉後面的石縫刨了兩下，回頭等你。', 'The tail starts to wag. It scratches twice at a gap behind the fountain and looks back at you.'], ['牠把一根短棍放在你腳上，退後三步坐好。', 'It lays a stick on your foot, backs off three steps and sits.'], ['牠把鼻子貼在你帶回來的潮汐表上，低低哼了一聲，往木街的方向走。', 'It presses its nose to the tide table you brought back, growls low and sets off toward Wood Avenue.']],
  cat: [['右耳缺了一角。牠看了你一眼，繼續監督別人工作。', 'There’s a nick in her right ear. She glances at you and goes back to supervising.'], ['牠把下巴擱在你手上。呼嚕聲像遠處的絞盤。', 'She rests her chin on your hand. The purr sounds like a distant winch.'], ['牠走到牆邊回頭看你，再看看屋簷。', 'She walks to the wall, looks back at you, then up at the eaves.'], ['牠把一隻壞掉的發條甲蟲放在你鞋上，走了。', 'She drops a broken clockwork beetle on your shoe and leaves.']],
};
export function beastScript(kind, c) {
  const { likes, dislikes } = beasts[kind],
    { life } = c,
    e = life.exploration_cycle,
    bond = bondOf(kind, life, c),
    more = {
      pigeon: () => [bond >= 2 && e.cycle_courier_used < 3 ? act(`綁上口信，請牠跑一趟。（${3 - e.cycle_courier_used} 次）`, `Tie on a note and send it off. (${3 - e.cycle_courier_used} left)`, 'life:courier:note') : null, bond >= 3 ? act('看看牠翅膀上的鹽霜。', 'Look at the salt on its wings.', 'life:tide:wind') : null],
      squirrel: () => [bond >= 1 && e.cycle_barter_used < 2 && (holds(life, 'char') || holds(life, 'bouquet') || holds(life, 'nuts')) ? act(`拿東西和牠交換。（${2 - e.cycle_barter_used} 次）`, `Trade something. (${2 - e.cycle_barter_used} left)`, 'life:barter:hole') : null, holds(life, 'char') ? act('請牠吃黑炭焦餅。', 'Offer it the charcoal cake.', 'life:feed:squirrel:char') : null],
      shiba: () => [bond >= 1 && !life.pets.bag_claimed ? act('去看看噴泉後面的石縫。', 'Look in the gap behind the fountain.', 'life:dig:bag') : null, bond >= 1 ? act('摸摸肚子。', 'Rub its belly.', 'life:rub:belly') : null, bond >= 2 && !e.cycle_sniff_used ? act('請牠帶路找補給箱。', 'Ask it to sniff out a supply crate.', 'life:sniff:crate') : null],
      cat: () => [bond >= 2 ? act('跟著牠上屋頂。', 'Follow her to the roof.', 'life:lead:roof') : null, bond >= 3 && !e.cycle_pet_gift_claimed ? act('拆開發條甲蟲。', 'Take the clockwork beetle apart.', 'life:gift:beetle') : null],
    }[kind]();
  return ask(
    [moods[kind][bond]],
    holds(life, likes) ? act(`餵牠${trinkets[likes].name[0]}。（還有 ${holds(life, likes)} 份）`, `Feed it ${trinkets[likes].name[1]}. (${holds(life, likes)} left)`, 'life:feed:' + kind) : null,
    holds(life, dislikes) ? act(`給牠聞聞${trinkets[dislikes].name[0]}。`, `Let it sniff the ${trinkets[dislikes].name[1]}.`, 'life:tease:' + kind) : null,
    ...more,
    pocketPhoto(c, 'beast').length ? act('撒一把蜜餅碎，等牠們四隻都過來再拍。', 'Scatter some cake crumbs and wait for all four of them.', 'life:photo:heroes') : null,
  );
}

// ---- 浮雕 ----
export function reliefScript(o, c) {
  const { book, rubbings_collected: got } = c.life.city_minigames,
    k = reliefs.indexOf(o);
  if (got.includes(o.id)) return say(['已經拓過了。紙上的紋路很清楚。', 'You have already taken a rubbing. The lines came out sharp.']);
  const text = k < 5 ? ['一枚巴掌大的銅牌，刻著這道門的五行紋。', 'A palm-sized bronze plate with this gate’s mark.'] : k === 5 ? ['一枚小小的銀梭，刻在石縫裡。旁邊有七道短痕。', 'A small silver shuttle carved in a joint of the stone. Seven short strokes beside it.'] : ['一個老工匠的記號：一把尺，一枚梭子，和一個年份。', 'An old mason’s mark: a rule, a shuttle and a year.'];
  return book ? ask([text], act('拓一張。', 'Take a rubbing.', 'life:rub:' + o.id)) : say(text, ['有紙和墨的話，可以拓下來。木街紙坊有賣拓印冊。', 'With paper and ink you could take a rubbing. The mill on Wood Avenue sells books for it.']);
}

// ---- 小劇場 ----
// hour 時段，at 在誰旁邊聽得到，when 什麼時候會演。
export const vignettes = [
  // 四場街頭動物的戲。
  { id: 'crumbs', at: 'hazel', hour: 0, noon: false, watch: true, when: () => true, name: ['早市搶餅邊三俠', 'Three Heroes of the Cake Crust'], lines: () => [
    ['榛婆往加雷斯手裡塞了一塊熱蜜餅。他一手拿銅尺，一手拿餅，沒有第三隻手了。', 'Granny Hazel pushes a hot honey cake into Gareth’s hand. A rule in one, a cake in the other, and no third hand.'],
    ['白鴿小五從他肩上掠過，餅邊少了一截。', 'Five the pigeon skims past his shoulder. Part of the crust is gone.'],
    ['阿柴跳起來，撲了個空，坐在地上想了很久。', 'Shiba leaps, misses, and sits down to think about it for a long while.'],
    ['紅松鼠從推車底下伸出兩隻手，把剩下的半塊拖上了花架。', 'Two small paws reach out from under the cart and drag the other half up the flower stand.'],
    ['墨紋在布料商的木箱上看完全程，舔舔爪子，又趴了回去。', 'The tabby watches it all from the draper’s crates, licks a paw and settles down again.'],
  ] },
  { id: 'teapot', at: 'marla', hour: 0, noon: true, watch: true, when: () => true, name: ['瓦脊茶壺蓋保衛戰', 'The Defence of the Teapot Lid'], lines: () => [
    ['墨紋在小瓦窯的屋脊上睡午覺，旁邊溫著瑪拉的茶壺。松鼠盯著亮亮的壺蓋，一步一步靠過去。', 'The tabby is napping on the ridge of the little tiled kiln, next to Marla’s teapot. The squirrel has its eye on the shiny lid and creeps closer.'],
    ['第一跳，尾巴動了動。第二跳，墨紋坐了起來。', 'At the first jump, the tail twitches. At the second, the tabby sits up.'],
    ['第三跳，牠被一掌拍進了還沒乾的靛藍布堆裡，滾出來的是一顆藍色的球。', 'At the third, one swat sends it into a heap of wet indigo cloth. What rolls out is a blue ball.'],
    ['瑪拉：「……那塊布染歪了。你拿去吧，染坊會認，抵一次工錢。」', 'Marla: “…That cloth is ruined. Take it. The dyer will count it as one job paid.”'],
  ] },
  { id: 'steps', at: 'val', hour: 1, watch: true, when: () => true, name: ['濕階陪看湖', 'Watching the Lake'], lines: () => [
    ['阿柴趴在瓦爾腳邊，下巴擱在他的鞋上。一人一狗都看著湖。', 'Shiba lies at Val’s feet with his chin on Val’s boot. Man and dog both watch the lake.'],
    ['墨紋蹲在絞盤上，伸出一隻手，拍了一下阿柴的尾巴。', 'From the top of the winch, the tabby reaches down and taps Shiba’s tail.'],
    ['阿柴回頭。墨紋在舔手，好像什麼都沒發生。', 'Shiba looks round. The tabby is washing her paw as if nothing had happened.'],
    ['一群白鴿被驚起來，貼著夕陽下的湖面飛過去。', 'A flock of white pigeons bursts up and skims the lake in the last of the sun.'],
    ['瓦爾的嘴角動了一下。「……別鬧。」', 'The corner of Val’s mouth moves. “…Quit it.”'],
  ] },
  { id: 'chorus', at: 'hazel', hour: 2, watch: true, when: (c) => c.lit.length === 5, name: ['五聲共鳴大合唱', 'A Chorus for Five Bells'], lines: () => [
    ['金門、水門、木門、火門。鐘一聲接一聲，白鴿繞著早市飛了起來。', 'Metal, Water, Wood, Fire. The bells follow one another, and the pigeons begin to circle over the market.'],
    ['土門的最後一聲落下時，阿柴對著孤塔仰起頭，長長地嚎了一聲，正好接在尾音上。', 'As the Earth Gate’s last note falls, Shiba lifts his head to the tower and howls. It fits the end of the note exactly.'],
    ['松鼠跳起來，把一把榛子殼撒到半空。', 'The squirrel leaps up and flings a handful of nutshells into the air.'],
    ['墨紋跳下木箱，走到榛婆剛敲凹的那只銅鍋旁邊，伸手輕輕拍了一下。叮。', 'The tabby jumps off the crates, walks over to the pan Granny Hazel has just dented and taps it once. Ting.'],
    ['榛婆：「好啦，這鍋不補了。」', 'Granny Hazel: “All right, then. I’m keeping the dent.”'],
  ] },
  { id: 'quench', at: 'alden', hour: 1, when: (c) => c.lit.includes('fire') && c.lit.length < 5, name: ['少三度的淬火', 'Three Degrees Short'], lines: () => [
    ['瑪拉：「零點一公釐！你說這管芯差了零點一公釐？我的爐子你也敢量！」', 'Marla: “A tenth of a millimetre! You say this core is off by a tenth? You’d measure my own furnace?”'],
    ['阿爾登：「零點零八。火候低了三度。不過夠那些小子站穩兩秒。」', 'Alden: “Eight hundredths. Three degrees short. But it will keep those youngsters on their feet for two seconds.”'],
    ['瑪拉推過去一塊防滑皮墊：「你夜裡一個人在敲什麼？那是銅楔吧。」', 'Marla pushes a leather pad across. “What are you hammering at night by yourself? Those are copper wedges.”'],
    ['阿爾登：「鐵匠打劍是為了贏。老匠人做楔子，是為了讓人活著走出圓廳。」', 'Alden: “A smith makes swords to win. An old man makes wedges so that people walk out of that hall alive.”'],
  ], gift: 'whet' },
  { id: 'straight', at: 'val', hour: 1, when: (c) => !c.side.choice, name: ['兩道太直的傷', 'Two Cuts Too Straight'], lines: () => [
    ['露娜：「明天舉盾如果慢了零點二秒，在艾恩葛朗特夠你死三次。手伸出來，換藥。」', 'Luna: “If your shield is two tenths late tomorrow, that’s three deaths in Aincrad. Give me your arm.”'],
    ['瓦爾：「傷口早就好了。」', 'Val: “It healed long ago.”'],
    ['露娜：「問診簿我沒有改過。你守在這裡不是在等死，是在等遞紙的人露出馬腳。對不對？」', 'Luna: “I never changed a word in my notes. You’re not out here waiting to die. You’re waiting for whoever handed over that paper to slip. Am I right?”'],
    ['瓦爾沒有回答。他把盾往湖的方向轉了半寸。', 'Val doesn’t answer. He turns the shield half an inch toward the lake.'],
  ] },
  { id: 'green', at: 'corin', hour: 2, when: (c) => c.lit.length >= 1 && !c.side.choice, name: ['綠名底下的髒帳', 'Dirty Books Under Green Names'], lines: () => [
    ['柯林：「證據都擺在桌上了，為什麼不能扣人？」', 'Corin: “It’s all here on the table. Why can’t we hold them?”'],
    ['灰雀：「安全區只認游標的顏色，不認你的火氣。他們的名字是綠的。誰先動手，誰就變橘。」', 'Wren: “A safe zone reads the cursor, not your temper. Their names are green. Whoever strikes first turns orange.”'],
    ['加雷斯：「沒有屋主的棧房，我有權搜。人贓俱獲，他們要是拒捕，游標自己會變。」', 'Gareth: “A depot with no owner I may search. Catch them with the goods, and if they resist, the cursor turns by itself.”'],
    ['柯林：「……那就等有人把線索拿來。令狀我先簽好。」', 'Corin: “…Then we wait until someone brings us the thread. I’ll sign the warrant now.”'],
  ] },
  { id: 'copper', at: 'hazel', hour: 0, noon: false, when: (c) => c.lit.length < 5, name: ['差半指的銅線', 'Half a Finger Over'], lines: (c) =>
    c.side.rod
      ? [['加雷斯扣上新的卡榫：「一公釐都沒超。」', 'Gareth clicks the new catch shut. “Not a millimetre over.”'], ['榛婆：「早說嘛，害我跟你吵了五年。」', 'Granny Hazel: “You might have said so five years ago.”'], ['加雷斯：「昨晚土門那根銅簧，被風帶出了尾音。最高的那一聲……真的快到日子了。」', 'Gareth: “Last night the wind drew a note out of the reed at the Earth Gate. The highest one… It really is almost time.”']]
      : [['加雷斯拉出銅尺：「超了兩公釐。」', 'Gareth pulls out his copper rule. “Two millimetres over.”'], ['榛婆把一塊熱蜜餅塞進他的護腕：「拿去。還有一塊，給火門守夜的那個小子。」', 'Granny Hazel stuffs a hot cake into his bracer. “Take it. And one more for the boy on night watch at the Fire Gate.”'], ['加雷斯看著尺，又看著餅，把尺收了起來：「……分段的捲桿，我批。只要阿爾登做得出來。」', 'Gareth looks at the rule, then at the cake, and puts the rule away. “…A split rod, I’d approve. If Alden can make one.”']],
  },
  { id: 'steel', at: 'selena', hour: 1, when: (c) => c.lit.length >= 2 && !c.side.prosper, name: ['一車疊鋼的公道價', 'A Fair Price for a Cartload of Steel'], lines: () => [
    ['洛安拍著桌子，花粉掉了一地：「七千！一顆回復結晶賣七千！」', 'Rowan slaps the table and scatters pollen everywhere. “Seven thousand! For one healing crystal!”'],
    ['賽琳娜在帳本上畫了一個紅圈：「明早六點，我開三座公益攤，不收手續費。」', 'Selena draws a red circle in the ledger. “At six tomorrow I’ll open three fair-price stalls. No commission.”'],
    ['瑪拉把鎚子往肩上一扛：「誰敢來砸場，我把他的招牌回爐，打成馬蹄鐵。」', 'Marla shoulders her hammer. “If anyone comes to wreck them, I’ll melt down his sign for horseshoes.”'],
  ] },
  { id: 'seven', at: 'luna', hour: 1, when: (c) => c.cleared, name: ['七盞燭火與盾背的痕', 'Seven Candles and the Marks on a Shield'], lines: (c) =>
    joined(c.side)
      ? c.side.choice === 'redeemed'
        ? [['禮拜堂的石階旁邊，瓦爾站在離大家半步遠的地方。', 'By the chapel steps, Val stands half a pace apart from the rest.'], ['柯林：「第四十四層，還是你舉盾？」', 'Corin: “Forty-four. Will it be your shield?”'], ['瓦爾點了一下頭，沒有說話。', 'Val nods once and says nothing.']]
        : c.side.truth === 'revealed'
          ? [['瓦爾摸著盾背上那兩道銀漆：「第四十四層，我跟你們走。」', 'Val runs a thumb along the two silver lines on his shield. “Forty-four. I’m coming with you.”'], ['「名冊最後一頁，替我留七個空位。別劃掉。」', '“Leave me seven blank lines on the last page of the roster. Don’t cross them out.”'], ['柯林：「一格都不會動。」', 'Corin: “Nobody will touch them.”']]
          : [['瓦爾對著湖舉起茶杯，喝乾，然後把盾背好。', 'Val raises his cup to the lake, drains it and slings his shield.'], ['「走吧。上面那一層，風聽說很大。」', '“Come on. I hear it’s windy up there.”']]
      : [['禮拜堂前面只站著柯林、露娜和巴頓。', 'Only Corin, Luna and Barton stand before the chapel.'], ['露娜：「這場勝利，總像是少了一面原本該站在最前面的盾。」', 'Luna: “It feels as if a shield is missing from this victory. The one that should have stood in front.”']],
  },
];

// ---- 街頭樂器、拓印冊和擺拍 ----
export const songs = { morning: ['早市拉梭拍', 'Morning Market Shuttle', 96], forge: ['火街雙砧打鐵調', 'Two Anvils of Forge Street', 120], finale: ['五門滿潮大合奏', 'High Tide at Five Gates', 150] };
const pocketPhoto = (c, who) => poses.filter((p) => p.at === who && (!c.life.city_minigames.photos_album.includes(p.id) || c.prints?.has(p.id) === false) && (p.hour === null || p.hour === c.hour) && (p.when?.(c, c.life) ?? true));

// ---- 小屋 ----
export const kits = {
  ore: ['每到整點，老座鐘會照亮著的門紋敲出幾聲。', 'On the hour the old clock strikes one note for each lit mark.'],
  sea: ['東窗正對鏡湖。玄關有一塊刮鹽的銅板。', 'The east window faces the lake. A brass scraper for salt waits by the door.'],
  grove: ['陽台上有四格花盆槽，風裡都是木屑和花的味道。', 'Four flower boxes line the balcony, and the breeze smells of sawdust and blossom.'],
  forge: ['紅磚灶台有兩個爐口，遠遠聽得到打鐵聲。', 'The brick range has two burners. You can hear hammering in the distance.'],
  earth: ['石牆很厚，早市的聲音一點也進不來。', 'The stone walls are thick. Not a sound of the market gets in.'],
};
export function leaseScript(home, c) {
  const { lease_state: held, owned_street: street } = c.life.player_house,
    due = dueOf(c, c.life),
    [zh, en] = home.name;
  if (held === 'owned') return say(street === home.id ? ['門牌上寫著你的名字。', 'Your name is on the plate.'] : ['這一間已經租給別人了。', 'This one has been let to someone else.']);
  return ask(
    [[`${zh}。${kits[home.id][0]}`, `${en}. ${kits[home.id][1]}`], [`買斷 ${money(priceOf(c))} 柯爾${priceOf(c) === lease.merit ? '，已經扣掉五大行會的功勳補貼' : ''}。短租 ${money(lease.trial)}，以後買斷全額折抵。`, `${money(priceOf(c))} Col to own${priceOf(c) === lease.merit ? ', with the guilds’ merit subsidy already applied' : ''}. ${money(lease.trial)} to rent, all of it credited if you buy later.`]],
    act(`買斷，付 ${money(due)} 柯爾。`, `Buy it for ${money(due)} Col.`, 'life:own:' + home.id),
    held === 'none' ? act(`短租，付 ${money(lease.trial)} 柯爾。`, `Rent it for ${money(lease.trial)} Col.`, 'life:rent:' + home.id) : street !== home.id ? act('把短租換到這一間。', 'Move your rental here.', 'life:move:' + home.id) : null,
  );
}
const guests = {
  alden: ['阿爾登', 'Alden', (c) => c.side.badge, ['（他喝了一口，順手把牆上的劍擦了一遍油。）三十年前五枚紋熄掉的那晚，我就在製輪院。機偶一隻一隻停下來，像有人在吹熄蠟燭。', '(He takes a sip and, without being asked, oils the sword on your wall.) I was in the yard the night the marks went out, thirty years ago. The automata stopped one by one, like someone blowing out candles.']],
  val: ['瓦爾', 'Val', (c) => joined(c.side), ['（他把盾靠在門邊。）先遣船上有個傢伙，每次出航都要講同一個笑話。……我到現在還是不覺得好笑。可是我記得一字不差。', '(He leans his shield by the door.) There was a fellow on that boat who told the same joke every time we sailed. …I still don’t think it’s funny. But I know it word for word.']],
  wren: ['灰雀', 'Wren', (c) => c.side.letter, ['這茶不錯，不收你情報費。木街轉角那扇掛五色風鈴的門，半夜才有燈。……剛才那句也不收錢。', 'Good tea. I won’t charge you for that. The door with the five-coloured chime on Wood Avenue only shows a light after midnight. …That one’s free too.']],
  hazel: ['榛婆', 'Granny Hazel', (c) => c.side.rod, ['（她先把你的窗簾拉平，才肯坐下。）屋子要有味道才算屋子。這兩塊熱的，留著明天早上吃。', '(She straightens your curtains before she’ll sit.) A house isn’t a house until it smells of something. Keep these two for the morning.']],
  marla: ['瑪拉', 'Marla', (c) => c.owned.length > 0, ['我家裡沒有鐵砧。你信嗎？回到家我只想聽安靜的聲音。', 'There’s no anvil at my place. Would you believe it? When I get home, all I want to hear is quiet.']],
  luna: ['露娜', 'Luna', (c) => c.side.handed, ['今天沒有人受傷。……能這樣說的日子，我都會記在本子最後一頁。', 'Nobody was hurt today. …I write those days down on the last page of my book.']],
  selena: ['賽琳娜', 'Selena', (c) => c.side.prosper, ['在別人的屋子裡喝茶，不必站起來招呼。原來是這種感覺。', 'Tea in someone else’s house, and I don’t have to stand up for anyone. So this is what it’s like.']],
  corin: ['柯林', 'Corin', (c) => c.lit.length === 5, ['名冊上每多一個名字，我就多睡不著一晚。……別告訴他們。', 'Every name on that roster costs me a night’s sleep. …Don’t tell them.']],
  gareth: ['加雷斯', 'Gareth', (c) => c.side.rod, ['（他盯著你的窗框看了很久。）……沒有超線。很好。那我可以放心喝茶了。', '(He studies your window frame for a long time.) …Within the line. Good. Now I can enjoy my tea.']],
  rowan: ['洛安', 'Rowan', (c) => !!c.side.route, ['我跑了五條路，每條都認得路上的石頭。可是認得我的門牌的，只有郵差。', 'I run five roads and know every stone on them. The only one who knows my door is the postman.']],
};
export function houseScript(id, c) {
  const { life } = c,
    h = life.player_house,
    key = id.slice(6);
  if (key === 'trophies') {
    const ready = c.lit.filter((k) => !h.trophies_placed.includes(k)),
      about = { wood: ['軸木微縮風車迎著窗轉，木軸輕輕地滴答響。', 'The little axlewood windmill turns by the window, ticking softly.'], fire: ['白瓷暖罩油燈把牆照成琥珀色。', 'The porcelain oil lamp turns the wall amber.'], earth: ['疊石微磬。敲一下，是那個最高的音。', 'A tiny stone chime. Strike it, and it gives the highest note.'], metal: ['小礦車沿著桌面的軌道滑到底，撞響一只銅鈴。', 'The toy mine cart rolls to the end of its track and rings a bell.'], water: ['天氣瓶裡的藍蓮枝結了一層羽毛狀的晶。', 'In the storm glass, feathery crystals have formed around the lotus.'] };
    return ask(h.trophies_placed.length ? h.trophies_placed.map((k) => about[k]) : [['長台上有五格，都是空的。', 'The shelf has five places, all empty.']], ready.length ? act(`擺上 ${ready.length} 件紀念物。`, `Set out ${ready.length} keepsake${ready.length > 1 ? 's' : ''}.`, 'life:place:all') : null, h.trophies_placed.includes('earth') ? act('敲敲石磬。', 'Strike the stone chime.', 'life:tick:stone') : null);
  }
  if (key === 'tea') {
    const cup = ['tea', 'brew', 'dew'].find((k) => holds(life, k)),
      list = Object.entries(guests).filter(([, g]) => g[2](c)),
      out = ask(
        [['兩只杯子，一壺還溫著的茶。', 'Two cups and a pot of tea, still warm.'], c.hour !== 1 ? ['傍晚再請人來坐。', 'Invite someone over in the evening.'] : !cup ? ['沒有茶葉了。茶葉鋪和酒窖有賣。', 'You’re out of tea. The tea shop and the cellar sell some.'] : ['要請誰來坐坐？', 'Who would you like to invite?']],
        ...(c.hour === 1 && cup ? list.slice(0, 7).map(([k, g]) => go(g[0], g[1], 'guest-' + k, 'life:tea:' + k)) : []),
      );
    for (const [k, g] of list) out['guest-' + k] = { lines: [g[3]] };
    return out;
  }
  if (key === 'nest') {
    const ready = Object.keys(beasts).filter((k) => h.nests.includes(k) && bondOf(k, life, c) === 3 && h.resident_pet !== k);
    return ask([h.resident_pet === 'none' ? ['窩裡鋪了舊毛巾。現在還是空的。', 'The nest is lined with an old towel. It’s still empty.'] : { pigeon: ['小五站在窗台上，正在整理羽毛。', 'Pip stands on the sill, preening.'], squirrel: ['榛果球把你的書桌當成了倉庫。', 'Hazelnut has turned your desk into a warehouse.'], shiba: ['阿柴聽見門響，已經坐在門口了。', 'Shiba heard the door and is already sitting there.'], cat: ['墨紋佔了整張床尾，呼嚕聲很響。', 'Inky has taken the whole foot of the bed and is purring loudly.'] }[h.resident_pet]], ...ready.map((k) => act(`接${beasts[k].name[0].split('・')[1]}來住。`, `Bring ${beasts[k].name[1].split(' ')[0]} home.`, 'life:adopt:' + k)), h.resident_pet !== 'none' && !life.exploration_cycle.cycle_pet_gift_claimed ? act('看看牠留了什麼給你。', 'See what it has left for you.', 'life:gift:pet') : null);
  }
  if (key === 'echo') {
    const words = { flute: ['早市的木笛，五個音都在。', 'The market flute, with all five notes.'], night_viola: ['五色花海的夜曲，中提琴很低。', 'A nocturne of the five meadows, low on the viola.'], lake_bell_7s: ['清晨六點的鐘。七秒以後，聲音才過湖。', 'The six o’clock bell. Seven seconds, and then the sound crosses the lake.'] };
    return c.side.morning ? ask([['《五梭共鳴銅匣》。現在放的是：', 'The Five-Reed Box. Now playing:'], words[h.echo_box_track]], act('打開銅匣。', 'Open the box.', 'life:echo:play'), act('換下一段。', 'Next track.', 'life:echo:next')) : null;
  }
  if (key === 'photos') {
    const album = life.city_minigames.photos_album,
      up = h.wall_photos,
      spare = poses.filter((p) => album.includes(p.id) && !up.includes(p.id)),
      title = (p) => [`《${p.name[0]}》`, `“${p.name[1]}”`];
    if (!album.length) return say(['軟木板還是空的。找對時候，請大家一起擺個姿勢吧。', 'The corkboard is still bare. Find the right moment and ask people to pose.']);
    return {
      start: {
        lines: [up.length ? [`軟木板上釘著 ${up.length} 張照片，最多釘 ${WALL} 張。`, `${up.length} of ${WALL} places on the corkboard are filled.`] : ['軟木板上還沒有照片，圖釘倒是有一排。', 'Nothing on the corkboard yet but a row of pins.'], ...up.map((id) => title(poses.find((p) => p.id === id)))],
        choices: [spare.length && up.length < WALL ? go('釘一張上去。', 'Pin one up.', 'pin') : null, up.length ? go('拿一張下來。', 'Take one down.', 'unpin') : null, bye].filter(Boolean),
      },
      pin: { lines: [['要釘哪一張？', 'Which one?']], choices: [...spare.slice(0, 8).map((p) => act(...title(p), 'life:hang:' + p.id)), bye] },
      unpin: { lines: [['要拿下哪一張？', 'Which one?']], choices: [...up.map((id) => act(...title(poses.find((p) => p.id === id)), 'life:unhang:' + id)), bye] },
    };
  }
  return null;
}

// ---- 十個人的反應 ----
// 看你手上拿什麼、穿什麼、剛做了什麼。tag 每個人每一輪只說一次的，寫在 found 裡不存。
const topic = (id, who, when, text, lines, choices) => ({ id: 'life-' + id, who, when, text, nodes: { start: { lines, ...(choices ? { choices } : {}) } } });
const gift = (id, who, item, lines, deed) => topic('gift-' + id, who, (c) => holds(c.life, item) > 0 && !c.life.found.includes('gift-' + id), [`送上${trinkets[item].name[0]}。`, `Offer the ${trinkets[item].name[1]}.`], lines, [{ text: ['請收下。', 'Please, take it.'], do: [`life:give:${id}:${item}:${deed}`] }, { text: ['還是算了。', 'On second thought, no.'] }]);
const messy = (c, k) => !!c.mess?.[k];
// 這時候演不演。
const playing = (v, c) => c.hour === v.hour && (v.noon ?? !!c.noon) === !!c.noon && v.when(c);
// 還沒看過、現在正要演的，小地圖上亮一點微光。
export const onNow = (c) => vignettes.filter((v) => playing(v, c) && !c.life.vignettes_seen.includes(v.id));
export const lifeTopics = [
  // 先看見你這一身狼狽，才談別的。
  topic('selena-caramel', 'selena', (c) => messy(c, 'caramel'), ['（臉上黏著焦糖。）', '(There’s caramel on your face.)'], [['（她抿著嘴，遞來一條手帕。）先擦擦臉，再碰我的床單。', '(Lips pressed tight, she holds out a handkerchief.) Your face first. Then you may touch my sheets.']], [{ text: ['借用一下。', 'Thank you.'], do: ['life:wipe:caramel'] }, { text: ['我覺得挺好看的。', 'I think it suits me.'] }]),
  topic('selena-consign', 'selena', (c) => c.lit.length > 0 && !c.life.stall.done.length && !c.life.stall.order && openOrders(c.lit.length, c.life.stall).length > 0, ['拱廊那張寄售台是做什麼的？', 'What is the consignment desk in the arcade for?'], [['替手巧的人找買主。門紋亮一道，五大行會就多下三張單，打鐵、調藥、料理都有。', 'It finds buyers for people with good hands. With every gate mark that lights up, the guilds place three more orders: smithing, brewing, cooking.'], ['手續費我先扣，寫多少您就拿多少。接了單，到工作檯做好，拿回來交就行。', 'I take the fee off first, so the figure you see is what you get. Take an order, make it at a workbench, and bring it back.']]),
  topic('hazel-consign', 'hazel', (c) => orderOf(c.life.stall.order)?.craft === 'cooking' && !c.life.stall.grade, ['我接了一張料理的單子。', 'I’ve taken an order for some cooking.'], [['鐵板空著，油也熱了。翻慢了我可是會念的。', 'The griddle’s free and the oil is hot. Turn them too late and you’ll hear about it.']], [{ text: ['借鐵板用用。', 'Let me use the griddle.'], do: ['room:play:cooking'] }]),
  topic('selena-frost', 'selena', (c) => messy(c, 'frost'), ['（身後是一排白色的鹽腳印。）', '(A trail of white salt footprints runs behind you.)'], [['清潔費三百柯爾。……或者，拖把在那邊。', 'Cleaning is three hundred Col. …Or the mop is over there.']], [{ text: ['我自己拖。', 'I’ll mop it myself.'], do: ['life:mop'] }, { text: ['付三百柯爾，換一條擦鞋布。', 'Pay 300 Col for a boot cloth.'], do: ['life:cloth'] }, { text: ['我出去跺兩下。', 'I’ll go and stamp them off.'] }]),
  topic('luna-wet', 'luna', (c) => messy(c, 'wet'), ['（衣角還滴著水。）', '(Your hem is still dripping.)'], [['褲腳上有一成二的硝石。先把這碗薑茶喝完，藥等一下再談。', 'Your cuffs are twelve per cent nitrate. Drink this ginger tea first. We’ll talk about medicine after.']], [{ text: ['（雙手接過來，慢慢喝。）', '(Take it in both hands and drink slowly.)'], do: ['life:ginger'] }]),
  topic('luna-mud', 'luna', (c) => holds(c.life, 'mud') > 0, ['（披著那塊灰布。）', '(You’re wearing the grey cloth.)'], [['您這是……沾到淺粉花海的毒霧了？臉色跟布一樣灰。要不要帶一顆解毒結晶？', 'Is that… the mist from the pink meadow? You’ve gone as grey as the cloth. Shall I get you an antidote crystal?'], ['（聽完是染壞的，她把臉轉向藥櫃，肩膀抖了好一會兒。）', '(When you tell her it’s a failed dye job she turns to the shelves. Her shoulders shake for some time.)']]),
  topic('val-wet', 'val', (c) => messy(c, 'wet'), ['（剛從水裡爬上來。）', '(You’ve just climbed out of the water.)'], [['（他遞過來一條乾麻布。）掉下去有三秒。捏碎鹽晶，不要猶豫。', '(He hands you a dry linen cloth.) You have three seconds after you fall. Crush the salt. Don’t hesitate.']], [{ text: ['（把頭髮擦乾。）', '(Dry your hair.)'], do: ['life:wipe:wet'] }]),
  topic('gareth-wine', 'gareth', (c) => messy(c, 'breath'), ['我要出城。', 'I’m heading out.'], [['（長戟橫在磚線上。）聞得到。去噴泉吹十分鐘的風，再來跟我說這句話。', '(His halberd comes down across the line.) I can smell it. Ten minutes by the fountain. Then come and say that again.']]),
  topic('rowan-caramel', 'rowan', (c) => messy(c, 'caramel'), ['（臉上黏著焦糖。）', '(There’s caramel on your face.)'], [['噗。你可別這樣進淺粉花海，藥罐蟲會以為你是一罐蜂蜜！', 'Pfft! Don’t go into the pink meadow like that. The vialbugs will take you for a jar of honey!']]),
  topic('corin-dull', 'corin', (c) => c.gear.dull && c.lit.length === 5 && !c.cleared, ['我要上塔。', 'I’m going up the tower.'], [['（他伸手把你攔下，看了一眼你的武器。）左轉，找瑪拉，修好了再來報到。十分鐘。', '(He stops you with one arm and looks at your weapon.) Turn left. Find Marla. Report back when it’s mended. Ten minutes.']]),
  topic('selena-boots', 'selena', (c) => c.gear.boots, ['（靴底還沾著鹽霜。）', '(There’s still salt frost on your boots.)'], [['請留步。門邊那塊銅板，跺兩下就好。', 'One moment. There’s a brass scraper by the door. Two good stamps will do.'], ['上一位踩著白腳印進來的，自己拖了整間大廳。動作還挺俐落。', 'The last guest who left white footprints mopped the whole hall. Rather neatly, too.']]),
  gift('selena', 'selena', 'dew', [['花露？您太客氣了。這塊香皂拿去，什麼都洗得掉。', 'Flower cordial? You’re too kind. Take this soap. It gets anything off.']], 'soap'),
  topic('selena-cloak', 'selena', (c) => c.gear.cloak && c.kinds > 0, ['（披著白瓷隔熱斗篷。）', '(You’re wearing the porcelain heat cloak.)'], [['披著這一身進被窩，炭火錢倒是省了。……麻煩您先掛在門邊，床板是木頭的。', 'You’d save me the coal, sleeping in that. …Do hang it by the door, though. The beds are only wood.']]),
  topic('marla-boots', 'marla', (c) => c.gear.boots, ['（穿著踏潮靴靠近熔爐。）', '(Step up to the furnace in your tide boots.)'], [['站住！（她一把把你推開兩步。）硝石離火三公尺！你想把我的屋頂掀掉？', 'Stop! (She shoves you back two paces.) Keep nitrate three metres from fire! Do you want to blow my roof off?']]),
  topic('marla-dull', 'marla', (c) => c.gear.dull, ['我的武器快不行了。', 'My weapon is nearly done for.'], [['（鎚子砸在砧上。）你拿它撬石頭了對吧？放下。現在就修。', '(The hammer comes down on the anvil.) You’ve been prying rocks with it, haven’t you? Put it down. We’re fixing it now.']]),
  topic('marla-ten', 'marla', (c) => c.gear.top, ['妳看看這把。', 'Take a look at this one.'], [['（她用指節彈了一下劍脊，聽了很久。）……沒有雜音。', '(She flicks the spine with a knuckle and listens for a long while.) …Not one false note.'], ['拿去陽光底下看。會有水的紋路。', 'Hold it up to the sun. You’ll see water in it.']]),
  gift('marla', 'marla', 'juice', [['（她一口灌掉半杯。）懂事！', '(She downs half of it in one go.) Now that’s good manners!']], 'whet'),
  gift('marla-lace', 'marla', 'lace', [['好軟的布。（她拿去包磨刀石了。）', 'Nice soft cloth. (She wraps a whetstone in it.)']], 'none'),
  topic('alden-goggles', 'alden', (c) => c.gear.goggles, ['（戴著測壓護目鏡看他。）', '(Look at him through your pressure goggles.)'], [['（他也翻下放大鏡。你們隔著四層鏡片對看了三秒。）', '(He flips down his own loupe. You stare at each other through four lenses for three seconds.)'], ['左邊那顆螺絲，鬆了半圈。……好了。', 'The left screw is half a turn loose. …There.']]),
  topic('alden-shawl', 'alden', (c) => c.side.badge, ['這條披肩，是木傀縫的。', 'A wooden puppet sewed this shawl.'], [['（他摸著鎖邊的針腳，好一會兒沒說話。）雙絞的。三十年前，只有舊線軸那一批會這樣收針。', '(He runs a finger along the hem and says nothing for a while.) Double twist. Thirty years ago only the old spool puppets finished a seam like that.']]),
  topic('alden-great', 'alden', (c) => c.gear.worn === 'great', ['（把重鐵劍靠在車床上。）', '(Lean the great iron sword against the lathe.)'], [['（他已經拿出卡尺了。）前重後輕，三兩二。用起來不會累嗎？', '(His calipers are already out.) Heavy at the front by a hundred and twenty grams. Doesn’t it tire you?']]),
  gift('alden', 'alden', 'cakebit', [['少糖的？……你記得啊。松香粉拿去，手不會滑。', 'Less sugar? …You remembered. Take some rosin. It keeps your grip dry.']], 'whet'),
  gift('alden-char', 'alden', 'char', [['（他量了量。）直徑八公分，硬度很夠。床腳剛好缺一塊。', '(He measures it.) Eight centimetres across, and plenty hard. My bed needed something under one leg.']], 'none'),
  topic('luna-oil', 'luna', (c) => c.gear.oil, ['（劍上剛塗過油。）', '(Your blade is freshly oiled.)'], [['麻煩您離藍蓮架兩步遠。花茶吸味道，客人會喝到車軸。', 'Two steps back from the lotus rack, please. Flower tea takes on smells, and my customers would be drinking axles.']]),
  gift('luna', 'luna', 'bouquet', [['好漂亮。（她把花插進空藥瓶。）這包薄荷您帶著。', 'How lovely. (She puts the flowers in an empty medicine bottle.) Take this mint with you.']], 'mint'),
  topic('val-rapier', 'val', (c) => c.gear.worn === 'rapier', ['（帶著細劍，從背後走近。）', '(Approach from behind with a rapier.)'], (c) => c.side.truth === 'revealed' ? [['（他的肩膀僵了一下，盾沒有舉起來。）習慣還沒改。不過這回我知道，背後來的不一定是要我的命。', '(His shoulders stiffen, but the shield stays down.) Old habits. But now I know that not everyone behind me wants me dead.']] : [['（鏗！盾已經轉過來，擋在你面前。）……抱歉。霧裡那一下，我一直記得。', '(Clang! The shield is already around and in your face.) …Sorry. I still remember that one in the mist.']]),
  topic('val-boots', 'val', (c) => c.gear.boots, ['看看這雙靴子。', 'What do you think of these boots?'], [['（他蹲下來看噴閥，站起來重重拍了你的肩膀。）我們那時候要是有這個就好了。', '(He crouches to check the valve, then stands and claps you hard on the shoulder.) If only we’d had these.']]),
  gift('val', 'val', 'cakebit', [['（他掰了一半給腳邊的狗。）那七個傢伙，出航以前也總是這樣分牠一半。', '(He breaks off half for the dog at his feet.) Those seven always gave it half before they sailed, too.']], 'none'),
  topic('corin-clasp', 'corin', (c) => c.gear.clasp, ['（護手上扣著第五聲。）', '(The Fifth-Note Clasp is on your guard.)'], [['（他放下筆，站直了，向你敬了一個禮。）三十六個人，一個都沒少。', '(He puts down his pen, stands straight and salutes.) Thirty-six people, and not one missing.']]),
  topic('corin-great', 'corin', (c) => c.gear.worn === 'great', ['下次對練，算我一份。', 'Count me in for the next sparring session.'], [['（他看看你的重劍，又看看自己手套上的凹痕。）……先讓我去跟瑪拉把護臂全包下來。', '(He looks at your great sword, then at the dents in his glove.) …Let me buy up every bracer Marla has first.']]),
  gift('corin', 'corin', 'whet', [['好石頭，謝了。這張小抄你拿著，過橋的步點都在上面：等鋼條，走六步，停。', 'Good stone. Thanks. Take these notes. They’re the steps for the bridges: wait for the bar, six paces, stop.']], 'none'),
  gift('corin-liquor', 'corin', 'liquor', [['執勤中，不能喝。……先放我抽屜。打通的那一晚再開。', 'Not on duty. …Leave it in my drawer. We’ll open it the night we clear this floor.']], 'none'),
  topic('gareth-lookout', 'gareth', (c) => c.life.found.includes('lookout') && !c.life.found.includes('lookout-told'), ['水門側最高的屋簷上，有人架過單筒鏡。', 'Someone set up a spyglass on the highest eave by the Water Gate.'], [['（他把那塊寫滿人數的木板翻過來，又翻回去。）先遣船幾個人、幾點上船，全在這裡。這就是盯梢。', '(He turns the tally board over, and over again.) How many aboard the scout boat, and at what hour. It’s all here. They were being watched.'], ['這一塊我歸檔。巡查的人，從今晚起也走屋頂。', 'This goes on file. From tonight, my patrols take the roofs as well.']], [{ text: ['交給你了。', 'It’s yours.'], do: ['life:lookout'] }]),
  topic('gareth-roof', 'gareth', (c) => c.life.pets.roofs.length > 0, ['我剛從屋頂上下來。', 'I’ve just come down from the roof.'], [['（銅尺啪嗒一聲彈到你面前。）瓦片呢？窗框的銅線呢？……都沒碰到？走吧，當我沒看見。', '(The copper rule snaps out in front of your nose.) Tiles? The copper line on the frames? …Nothing touched? Move along. I saw nothing.']]),
  gift('gareth', 'gareth', 'cakebit', [['（他壓低聲音。）……兩塊？我拿去給火門守夜的。真的。', '(He lowers his voice.) …Two? They’re for the night watch at the Fire Gate. Honestly.']], 'none'),
  topic('gareth-fork', 'gareth', (c) => c.fork, ['（輕輕敲一下校音叉。）', '(Tap the tuning fork.)'], [['（遠處的土門，有什麼東西跟著響了兩秒。他抬起頭，比了個拇指。）', '(Far off at the Earth Gate, something hums along for two seconds. He looks up and gives you a thumbs-up.)']]),
  topic('hazel-goggles', 'hazel', (c) => c.gear.goggles, ['（用測壓護目鏡看煎鍋。）', '(Inspect the griddle through your goggles.)'], [['（木鏟敲在鏡框上。）別看啦！我這鍋的火候，比鳴汽谷的老窯還準。', '(Her wooden spatula taps the frame.) Stop staring! This griddle runs truer than any kiln in Steam Canyon.']]),
  topic('hazel-great', 'hazel', (c) => c.gear.worn === 'great', ['（背著重鐵劍排隊。）', '(You queue with the great iron sword on your back.)'], [['轉身慢一點，別把我的推車掃到街上去！來，多吃兩塊才揮得動。', 'Turn around slowly, or you’ll sweep my cart into the road! Here, eat two. You’ll need them to swing that.']]),
  topic('hazel-treads', 'hazel', (c) => c.gear.treads, ['（一身沙，剛從階硯臺回來。）', '(You’re covered in sand from Stair-Ink Terrace.)'], [['哎喲，先擦擦臉！（她塞來一塊粗布，又塞來一塊焦邊的熱餅。）', 'Goodness, wipe your face first! (She hands you a rough cloth, then a hot cake with crisp edges.)']]),
  gift('hazel', 'hazel', 'cinnamon', [['肉桂！你怎麼知道剛用完？邊邊這些熱的拿去，記得分一點給阿柴。', 'Cinnamon! How did you know I’d run out? Take these warm edges, and give Shiba some.']], 'cakebit'),
  gift('hazel-char', 'hazel', 'char', [['（她用木鏟敲了敲，咚咚響。）……這塊給瑪拉墊鐵砧，剛剛好。', '(She raps it with her spatula. It knocks.) …Marla could put this under her anvil.']], 'none'),
  topic('rowan-sword', 'rowan', (c) => c.gear.worn === 'sword', ['你看這把五梭疊鋼劍。', 'Have a look at this Five-Shuttle sword.'], [['這個水波紋……十之八九是我那一車！上到四十八層，記得幫我說句好話。', 'That ripple… nine chances in ten it came off my cart! Put in a good word for me when you reach floor forty-eight.']]),
  topic('rowan-bracers', 'rowan', (c) => c.gear.bracers, ['我來推一段。', 'Let me push for a while.'], [['（車輪壓過跳釘，你的手一點也沒震。）哇！等雲帆商隊來了，你當我的保鏢吧。', '(The wheel hits a loose spike and your hands don’t even shake.) Wow! When the cloud-sail caravan comes, be my escort.']]),
  gift('rowan', 'rowan', 'tea', [['花茶！我正渴。跟你說，淺粉花海今天巡得鬆，靠礦軌那邊沒什麼蟲。', 'Flower tea! I was parched. Listen, the pink meadow is quiet today. Hardly any beetles by the rails.']], 'none'),
  topic('wren-treads', 'wren', (c) => c.gear.treads, ['（穿著踏沙靴，從背後走近。）', '(Walk up behind him in your sand treads.)'], [['（他沒有回頭。）啪嗒、啪嗒。三隻鴿子剛被你嚇走。下次潛行，換雙鞋。', '(He doesn’t turn round.) Clack, clack. You’ve just scared off three pigeons. Next time you sneak, change your shoes.']]),
  topic('wren-rapier', 'wren', (c) => c.gear.worn === 'rapier', ['（腰上掛著折光銀針。）', '(The Refracted Silver Needle hangs at your hip.)'], [['銀羽護手……塔裡那一位的。你贏了就好。提醒一句，別背著它站到瓦爾身後。', 'A silver-feather guard… From the one in the tower. I’m glad you won. A word of advice: don’t stand behind Val with that.']]),
  gift('wren', 'wren', 'tea', [['涼的？你懂。（他用炭筆在你的地圖角上點了一下。）這一輪的好東西，去看看那裡。', 'Cold? You understand. (He taps a corner of your map with his charcoal.) This round’s good crate is there.']], 'tip'),
  gift('wren-cake', 'wren', 'cakebit', [['黏的？我手上有炭筆。……（等你轉過身，紙袋已經空了。）', 'Sticky? I’m holding charcoal. …(By the time you look back, the bag is empty.)']], 'none'),
  topic('wren-fork', 'wren', (c) => c.fork && c.cleared, ['（在他耳邊敲一下校音叉。）', '(Tap the tuning fork by his ear.)'], [['（他差點把茶噴出來。）留著上孤塔再敲！', '(He nearly spits out his tea.) Save it for the tower!']]),
  topic('hazel-pan', 'hazel', (c) => c.life.found.includes('pan') && !c.life.found.includes('pan-given'), ['鍋具鋪託我送一口新鍋來。', 'The cookware shop asked me to bring you a new pan.'], [['（她看著鍋底刻的日期，那是五年前。）……這個老傻瓜。', '(She looks at the date stamped on the base. It’s five years old.) …The old fool.'], ['（她用圍裙擦了擦眼睛。）油煙！是油煙。', '(She wipes her eyes on her apron.) Smoke! It’s just the smoke.']], [{ text: ['放在爐子旁邊。', 'Set it down by the stove.'], do: ['life:gift:pan-given'] }]),
  // 紙坊的拓印冊、銅鐘旁的合奏、蜜餅攤掌鍋。
  topic('book', 'paper', (c) => !c.life.city_minigames.book, ['買一本拓印冊，100 柯爾。', 'Buy a rubbing book. 100 Col.'], [['十頁，剛好拓滿全城十處。上個月報廢的松煙墨被人偷了，這塊炭餅是新的，味道比較淡。', 'Ten pages, one for each relief in the city. Somebody stole our scrap pine-soot ink last month. This cake is new and smells milder.']], [{ text: ['買下來。', 'I’ll take it.'], do: ['life:book:buy'] }, bye]),
  { id: 'life-busk', who: 'chimes', when: (c) => c.fork, text: ['合奏一首。', 'Play a tune together.'], nodes: { start: { lines: [['街頭的樂手往旁邊挪了一個位子。', 'The buskers make room for one more.']], choices: (c) => [...Object.entries(songs).filter(([k]) => k !== 'finale' || c.cleared).map(([k, [zh, en, bpm]]) => ({ text: [`《${zh}》，每分鐘 ${bpm} 拍。`, `“${en}”, ${bpm} beats a minute.`], do: ['life:song:' + k] })), bye] } } },
  { id: 'life-griddle', who: 'hazel', when: (c) => c.hour !== 2, text: ['我來掌鍋。', 'Let me take the griddle.'], nodes: { start: { lines: [['三十秒，聽到「啪」就翻。翻早了黏臉，翻晚了變炭。', 'Thirty seconds. Flip when you hear it pop. Too early and it’s on your face. Too late and it’s charcoal.']], choices: [{ text: ['交給我。', 'Leave it to me.'], do: ['life:play:cooking'] }, bye] } } },
  ...['hazel', 'alden', 'val', 'selena', 'gareth', 'rowan', 'corin', 'wren'].map((who) => ({ id: 'life-photo-' + who, who, when: (c) => pocketPhoto(c, who).length > 0, text: ['一起拍一張。', 'Let’s take a photo.'], nodes: { start: { lines: (c) => [[`《${pocketPhoto(c, who)[0]?.name[0]}》`, `“${pocketPhoto(c, who)[0]?.name[1]}”`]], choices: (c) => [{ text: ['拍下來。', 'Take it.'], do: ['life:photo:' + pocketPhoto(c, who)[0]?.id] }, bye] } } })),
  ...vignettes.map((v) => ({ id: 'life-play-' + v.id, who: v.at, when: (c) => playing(v, c) && !c.life.vignettes_seen.includes(v.id), text: v.watch ? [`（停下來看：${v.name[0]}。）`, `(Stop and watch: ${v.name[1]}.)`] : ['（站在一旁，靜靜聽。）', '(Stand aside and listen.)'], nodes: { start: { lines: [v.watch ? ['（你往旁邊讓了一步。）', '(You take a step to the side.)'] : ['（你在一旁站定，沒有出聲。）', '(You stand to one side and say nothing.)']], choices: [{ text: [`看《${v.name[0]}》`, `Watch “${v.name[1]}”`], do: ['life:watch:' + v.id] }, { text: ['先不看。', 'Not now.'] }] } } })),
];
export { homes, streetIds, tracks };
