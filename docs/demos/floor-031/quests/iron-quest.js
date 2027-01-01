/**
 * Zhou Yi's quest: 灰燼下的鐵器鋪 (floors/floor-031/quests/quest-f031-sq-ironworks.md). Stages, flags and karma follow its state machine:
 *   available (S0) -> investigate (S1) -> infiltrate (S2) -> truth (S3) -> reported (S4A) or avenged (S4B); the endings exclude each other.
 * Every step is something to do with F. No DOM and no three.js; the guards are in store-guards.js.
 * Not here: S5_expired (the main story is not built), Col, EXP and standing (not paid out yet; the page has a purse since quests/night-visit.js).
 */
const FLAGS = { reported: 'flag_f031_sq_ironworks_reported', avenged: 'flag_f031_sq_ironworks_avenged' };
export const MENTORED = 'flag_f031_sq_rival_mentored';
export const ironFlags = (stage) => (FLAGS[stage] ? [FLAGS[stage]] : []);

export const IRON_NOTES = {
  available: ['尚未接取', '中央演武場的兵器架旁，周翊有心事。', 'Speak to Zhou Yi by the weapon rack in the central arena.'],
  investigate: ['進行中', '到貧民窟西緣的廢墟，陪周翊翻找瓦礫，再查明起火的疑點：問老住戶、驗門鎖，或往深處挖，擇一即可。', 'Go to the ruin west of the slum. Search the rubble, then find out about the fire: ask the old neighbour, examine the lock, or dig deeper. One is enough.'],
  infiltrate: ['進行中', '從廢墟東邊的舊排水格柵潛入鐵料庫房，避開看守，到鐵欄隔間裡找出帳冊。', 'Climb down the old grate east of the ruin. Keep out of the light of the guards and find the ledger in the barred pen.'],
  truth: ['待抉擇', '把帳冊送到要塞駐軍大廳，交給陸衡山（善惡值 +10），或在庫房的油桶旁點火，燒掉帳冊與木架（善惡值 -5）。', 'Take the ledger to Lu Hengshan in the garrison hall (karma +10), or set fire to the store at the oil casks (karma -5).'],
  reported: ['已完成：封卷立案', '陸衡山已立案封存。得到「周翊父親的護手鐵戒」。主線結案前，不可對外聲張。', 'The case is on file and sealed. You keep the iron ring of Zhou Yi’s father. Not a word until the citadel is settled.'],
  avenged: ['已完成：焚毀帳冊', '走私帳冊已成灰。得到「周家鋪印黑鐵錠」。周翊正在避風頭。', 'The smugglers’ ledger is ash. You keep a black iron ingot with the Zhou stamp. Zhou Yi is lying low.'],
};

/** `locked()`: do conditions hold on this floor? `mentored()`: is Zhou Yi won over? `karma()`: the player's karma. `saved`: what save() has returned. */
export function createIronQuest({ locked = () => false, mentored = () => true, karma = () => 0, saved = null } = {}) {
  let stage = Object.hasOwn(IRON_NOTES, saved?.stage ?? '') ? saved.stage : 'available';
  let ring = stage !== 'available' && (stage !== 'investigate' || saved.ring === true);   // found in the rubble
  let clue = ['available', 'investigate'].includes(stage) ? null : ['talk', 'craft', 'dig'].includes(saved.clue) ? saved.clue : 'talk';   // how the fire was explained
  let bay = !!clue && (clue !== 'talk' || saved.bay === true);   // the right bay is known
  const say = (zh, en, more = {}) => ({ text: `${zh} ${en}`, karma: 0, ...more });
  const solve = (how, zh, en) => { clue = how; bay = how !== 'talk'; stage = 'infiltrate'; return say(zh, en, { action: 'Clue found' }); };
  const searching = () => stage === 'investigate' && ring;
  const steps = {
    zhou: {
      label: () => (stage === 'available' || stage === 'reported' ? ['與周翊交談', 'Talk to Zhou Yi'] : null),
      use() {
        if (stage === 'reported') return say('周翊：「每天看著他們照常開門……我忍得住。來，再練一輪。」', 'Zhou Yi: “Every day I watch them open for business… I can bear it. Come, one more round.”');
        if (locked() && !mentored()) return say('周翊匆匆合上筆記本：「沒什麼。改天再聊。」', 'Zhou Yi snaps his notebook shut. “It is nothing. Some other day.”');
        stage = 'investigate';
        return say('周翊收劍，沉默了一會：「貧民窟邊上那堆廢鐵，以前是我爹的鋪子。陪我去看看，好嗎？」', 'Zhou Yi lowers his sword. “That heap of scrap by the slum was my father’s shop. Would you come with me?”', { action: 'Quest accepted' });
      },
    },
    friend: {
      label: () => (stage === 'investigate' ? ['與周翊交談', 'Talk to Zhou Yi'] : null),
      use: () => (ring ? say('周翊：「大家都說是意外。可是門怎麼會從外面鎖上？」', 'Zhou Yi: “They all called it an accident. Then why was the door locked from outside?”') : say('周翊：「爹的東西，也許還埋在這底下。」', 'Zhou Yi: “Something of my father’s may still lie under here.”')),
    },
    rubble: {
      label: () => (stage === 'investigate' && !ring ? ['翻找瓦礫', 'Search the rubble'] : null),
      use() { ring = true; return say('灰裡有一枚燻黑的護手鐵戒。周翊握緊它：「是我爹的。」這場火看來並不尋常，再四處查查。', 'In the ash lies a blackened iron ring. Zhou Yi closes his hand on it: “My father’s.” Something is wrong about this fire. Look around.', { action: 'Ring found' }); },
    },
    neighbour: {
      label: () => (searching() ? ['向老住戶打聽：可避開第一班看守', 'Ask the old neighbour: one guard fewer'] : null),
      use: () => solve('talk', '老住戶：「那晚有黑衣人在後巷，後來鑽進了排水道。他們換班的時辰，我到現在還記得。」', 'Old neighbour: “Men in black, in the back lane, and then down the drain. I still know the hour they change the watch.”'),
    },
    lock: {
      label: () => (searching() ? ['檢視熔掉的門鎖：可認出油桶與隔間', 'Examine the melted lock: know what to look for'] : null),
      use: () => solve('craft', '鎖是從外側扣上的，焦土裡滲著燈油。有人鎖了門，再點火。同一批油桶，會帶你找到地方。', 'Locked from outside, and lamp oil in the burnt earth. Somebody shut the door and then lit the fire. The same oil will show you the place.'),
    },
    manifest: {
      label: () => (searching() ? ['往深處挖：可得倉位編號，但會驚動眼線', 'Dig deeper: find the bay number, but wake a lookout'] : null),
      use: () => solve('dig', '一角沒燒完的貨運清單，印著鴉羽與倉位編號。牆外有人跑開了：庫房會多一名看守。', 'A corner of a freight list, with a crow feather and a bay number. Somebody runs off behind the wall: there will be one more guard.'),
    },
    partner: {
      label: () => (stage === 'infiltrate' || stage === 'truth' ? ['與周翊交談', 'Talk to Zhou Yi'] : null),
      use() {
        if (stage === 'truth') return say('周翊：「那頁縱火調度，我一定要留著。至於整本帳冊……交給陸衡山，還是一把火燒了，你說呢？」', 'Zhou Yi: “The page about the fire I must keep. The rest of the book… to Lu Hengshan, or into the flames? You decide.”');
        return say('周翊拉緊蒙面的布巾：「他們認得我，你走前頭。別踏進燈光，貼著貨堆走，帳冊在鐵欄後面。」', 'Zhou Yi pulls up his scarf. “They know my face, so you go first. Keep out of the light and close to the stacks. The books are behind the bars.”');
      },
    },
    shelf: {
      label: () => (stage === 'infiltrate' && !bay ? ['翻查書架，找出倉位', 'Search the shelves for the bay'] : null),
      use() { bay = true; return say('一格一格翻過去，鴉羽暗記的那一欄寫著：「總帳在案上。」', 'Shelf by shelf, until a slip with the crow feather says: “Main ledger on the desk.”', { action: 'Bay found' }); },
    },
    desk: {
      label: () => (stage === 'infiltrate' && bay ? ['取走走私帳冊', 'Take the smugglers’ ledger'] : null),
      use() { stage = 'truth'; return say('兩頁紙：一頁是縱火調度，周家鋪子只是名單上的一行；一頁是周翊的借據。周翊低聲問：「我替他們跑腿的那些日子……走的是不是同一條水道？」', 'Two pages. One orders the fires: the Zhou shop is a single line in a list. The other is Zhou Yi’s own debt. “All those errands I ran for them,” he asks, “was it through this same drain?”', { action: 'Ledger taken' }); },
    },
    burn: {
      label: () => (stage === 'truth' ? ['推倒油桶，燒掉帳冊與木架（善惡值 -5）', 'Tip the oil and burn ledger and racks (karma -5)'] : null),
      use() { stage = 'avenged'; return say('周翊撕下縱火那一頁，貼身收好，把帳冊丟進火裡。「走吧，從原路出去。」兩人搶出一塊打著周家鋪印的黑鐵錠。', 'Zhou Yi tears out the one page, puts it away and throws the book into the fire. “Out, the way we came.” You save one ingot with the Zhou stamp.', { karma: -5, action: 'Ledger burnt', fire: true }); },
    },
    officer: {
      label: () => (stage === 'truth' ? ['向陸衡山呈上帳冊（善惡值 +10）', 'Hand the ledger to Lu Hengshan (karma +10)'] : ['與陸衡山交談', 'Talk to Lu Hengshan']),
      use() {
        if (karma() <= -50) return say('陸衡山按住劍柄：「橘名罪犯，沒有資格在這裡遞狀。」', 'Lu Hengshan’s hand goes to his sword. “An outlaw files nothing here.”');
        if (stage === 'truth') { stage = 'reported'; return say('陸衡山驗過鴉羽暗記，親手封卷：「案由改為縱火致死。要塞局勢未定，此刻公開只會打草驚蛇。等塵埃落定，我給周家一場公審。」', 'Lu Hengshan checks the crow feather and seals the file himself. “It now reads: death by arson. To speak today would only warn them. When the citadel is settled, the Zhou family shall have its trial.”', { karma: 10, action: 'Case filed' }); }
        if (stage === 'reported') return say('陸衡山：「案卷在我這裡，誰也動不了。你們也別聲張。」', 'Lu Hengshan: “The file is with me, and nobody touches it. Keep it to yourselves.”');
        if (stage === 'avenged') return say('陸衡山：「單獨一頁紙，立不了案。紀錄上，那場火仍是意外。」', 'Lu Hengshan: “One page alone makes no case. In the records that fire remains an accident.”');
        return say('陸衡山：「守秩軍只認證據。有證據，再來。」', 'Lu Hengshan: “The Order goes by evidence. Come back when you have some.”');
      },
    },
  };
  return {
    get stage() { return stage; }, save: () => ({ stage, ring, clue, bay }),
    /** Would Zhou Yi tell the player about it now? */
    get offered() { return stage === 'available' && !(locked() && !mentored()); },
    has: (step) => Object.hasOwn(steps, step),
    /** { zh, en } or null when there is nothing to do. */
    label(step) { const words = steps[step].label(); return words && { zh: words[0], en: words[1] }; },
    /** { text, karma, action?, fire? } */
    use: (step) => steps[step].use(),
    /** Guards on duty in the storeroom, by number (see store-guards.js). The clue found at the ruin decides. */
    get guards() { return stage === 'infiltrate' || stage === 'truth' ? { talk: [1], craft: [0, 1], dig: [0, 1, 2] }[clue] : []; },
    /** Where Zhou Yi is: 'arena', 'ruin', 'store' or null while he lies low. */
    get zhou() { return { available: 'arena', investigate: 'ruin', infiltrate: 'store', truth: 'store', reported: 'arena', avenged: null }[stage]; },
    /** What to do next, one line; '' = nothing. */
    get goal() {
      return { investigate: ring ? '問問廢墟旁的老住戶，或自己找出起火的原因。' : '到貧民窟西邊的廢墟，翻找瓦礫。', infiltrate: '從廢墟東邊的格柵下去，找出帳冊。', truth: '把帳冊交給駐軍大廳的陸衡山，或在庫房燒掉它。' }[stage] ?? '';
    },
    /** Where that is: { room (null = outdoors), step }, or null. */
    get target() {
      return { investigate: { room: null, step: ring ? 'neighbour' : 'rubble' }, infiltrate: { room: 'iron-store', step: bay ? 'desk' : 'shelf' }, truth: { room: 'garrison-hall', step: 'officer' } }[stage] ?? null;
    },
    /** What Lin Mo adds once the player has signed up, or null. */
    linMo() {
      if (stage === 'available') return locked() && !mentored() ? null : say('林默：「阿翊收劍後總往西門外走。你有空的話，陪陪他。」', 'Lin Mo: “After practice he always goes out by the west gate. Keep him company, if you can.”').text;
      if (stage === 'reported') return say('林默壓低聲音：「這些天看他練劍，總算回了神。案卷還沒公開，別說出去。」', 'Lin Mo, quietly: “He has his mind on the sword again. The file is not public yet, so not a word.”').text;
      if (stage === 'avenged') return say('林默壓低聲音：「他握劍的手，總算不抖了。可是黑市記仇，你們倆都要當心。」', 'Lin Mo, quietly: “His hand is steady at last. But the market does not forget. Take care, both of you.”').text;
      return null;
    },
  };
}
