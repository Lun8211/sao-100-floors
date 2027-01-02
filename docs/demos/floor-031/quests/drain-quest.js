/**
 * The quest that opens the way from the black market to the Twin-Crest Sanctum: 排水道深處的暗門鑰匙
 * (floors/floor-031/quests/quest-blackmarket-smuggle-tunnel.md). Stages, flags and karma follow its state machine:
 *   available -> infiltrate (S1) -> opened (S2) -> breached (S3A) or leaked (S3B); the two endings exclude each other.
 * What is not here: the guards of act 1 (no fights on this page yet), and Col, EXP and standing (not paid out yet; the page has a purse since quests/night-visit.js).
 * Steps are things to do with F: messenger (market), wheel, gears, cell, chain (tunnel). No DOM and no three.js.
 */
const FLAGS = { breached: 'flag_f031_bm_tunnel_breached', leaked: 'flag_f031_bm_hostage_hint_leaked' };

/** World flags this quest has set. */
export const questFlags = (stage) => (FLAGS[stage] ? [FLAGS[stage]] : []);

export const QUEST_NOTES = {
  available: ['尚未接取', '黑市最深處、拱門旁的傳令暗使有委託。', 'Speak to the messenger by the arch at the far end of the black market.'],
  infiltrate: ['進行中', '沿舊排水道走到盡頭，轉動絞盤，升起泄洪鐵閘。', 'Follow the old drain to its end and turn the wheel to raise the sluice.'],
  opened: ['待抉擇', '鐵閘已開。用重錘毀掉齒輪（善惡值 -25），或到中段蓄水池，把逃生圖塞進暗牢（善惡值 +10）。', 'The sluice is up. Smash the gears (karma -25), or slip an escape map into the cell at the old cistern (karma +10).'],
  breached: ['已完成：徹底破壞', '齒輪已毀，鐵閘再也關不上。暗道直通雙徽殿堂。', 'The gears are wrecked and the sluice cannot close. The tunnel leads to the sanctum.'],
  leaked: ['已完成：暗留生機', '鐵閘已開，少年手上有了逃生圖與開鎖工具。', 'The sluice is up, and the boy has a map and tools.'],
};

/** `locked()`: do the doors of the floor keep their conditions? `mayTake()`: is the player welcome in the black market? `saved`: what save() has returned. */
export function createDrainQuest({ locked = () => false, mayTake = () => true, saved = null } = {}) {
  let stage = Object.hasOwn(QUEST_NOTES, saved?.stage ?? '') ? saved.stage : 'available';
  let open = saved?.open === true || ['opened', 'breached', 'leaked'].includes(stage);
  const say = (zh, en, more = {}) => ({ text: `${zh} ${en}`, karma: 0, ...more });
  const steps = {
    messenger: {
      label: () => ['與傳令暗使交談', 'Talk to the messenger'],
      use() {
        if (stage === 'available') {
          if (locked() && !mayTake()) return say('傳令暗使：「夜鴉只用信得過的人。」', 'Messenger: “Nightcrow only uses people he trusts.”');
          stage = 'infiltrate';
          return say('傳令暗使：「拱門後是舊排水道。走到盡頭，把泄洪鐵閘升起來。別多看，別多問。」', 'Messenger: “Past the arch runs the old drain. Go to its end and raise the sluice. Look at nothing, ask nothing.”', { action: 'Quest accepted' });
        }
        if (stage === 'breached') return say('傳令暗使：「齒輪毀得漂亮。首領很滿意。」', 'Messenger: “A clean job on those gears. The boss is pleased.”');
        if (stage === 'leaked') return say('傳令暗使：「閘開了，拉桿卻還能用？賞金扣一千五百。」', 'Messenger: “The gate is up, yet the lever still works? That costs you fifteen hundred.”');
        return stage === 'opened' ? say('傳令暗使：「閘開了還不夠。用錘子毀掉齒輪，別讓他們關回去。」', 'Messenger: “Open is not enough. Take the hammer to the gears, so they cannot shut it.”') : say('傳令暗使：「鐵閘在排水道盡頭，絞盤在右邊。」', 'Messenger: “The sluice is at the end of the drain. The wheel is on the right.”');
      },
    },
    wheel: {
      label: () => (open && stage !== 'infiltrate' ? null : ['轉動絞盤：升起鐵閘', 'Turn the wheel: raise the sluice']),
      use() {
        if (locked() && stage === 'available') return say('絞盤上了鎖。先到黑市深處找傳令暗使。', 'The wheel is locked. Speak to the messenger in the black market first.');
        open = true;
        if (stage !== 'infiltrate') return say('鐵閘升起，前方通往雙徽殿堂。', 'The sluice rises. The way to the sanctum is open.', { action: 'Sluice raised' });
        stage = 'opened';
        return say('鐵閘升起。身後的暗渠裡，傳來一聲壓抑的咳嗽……', 'The sluice rises. Somewhere behind you, in the drain, somebody stifles a cough…', { action: 'Sluice raised' });
      },
    },
    gears: {
      label: () => (stage === 'opened' ? ['用重錘毀掉齒輪（善惡值 -25）', 'Smash the gears with the hammer (karma -25)'] : null),
      use() { stage = 'breached'; return say('齒輪崩裂，鐵閘再也關不上。黑市突襲隊可以長驅直入。', 'The gears crack. The sluice will never close again, and the raiders have their road.', { karma: -25, action: 'Sluice wrecked' }); },
    },
    cell: {
      label: () => (stage === 'opened' ? ['塞入逃生圖與開鎖工具（善惡值 +10）', 'Slip in an escape map and lock picks (karma +10)'] : ['從氣孔往裡看', 'Look through the air hole']),
      use() {
        if (stage === 'opened') { stage = 'leaked'; return say('少年接過圖紙，低聲說：「鐘聲響起時，我就走。」他腕上是半枚白銀家徽。', 'The boy takes the map. “When the bell rings, I go.” On his wrist is half a silver crest.', { karma: 10, action: 'Map slipped into the cell' }); }
        if (stage === 'leaked') return say('裡面傳來極輕的金屬聲：他正在練習開鎖。', 'A faint click of metal: he is practising on the lock.');
        if (stage === 'breached') return say('少年別過臉去，沒有說話。', 'The boy turns his face away and says nothing.');
        return say('黑暗中有人靠牆坐著，手腕上有一點銀光。', 'Somebody sits against the wall in the dark. Something silver glints at the wrist.');
      },
    },
    chain: {   // the castle side can always let itself out, so nobody is shut in; it falls again behind them
      label: () => (open ? null : ['拉動鐵鏈：暫時升起鐵閘', 'Pull the chain: raise the sluice for now']),
      use: () => say('鐵閘升起了，但你一離開，它就會落下。', 'The sluice rises. It will fall again once you are gone.', { passing: true }),
    },
  };
  return {
    get stage() { return stage; }, save: () => ({ stage, open }),
    get open() { return open; },
    /** Would the messenger give it to the player now? */
    get offered() { return stage === 'available' && !(locked() && !mayTake()); },
    /** What to do next, one line; '' = nothing. */
    get goal() { return { infiltrate: '沿著排水道走到底，轉動絞盤。', opened: '毀掉齒輪，或把逃生圖交給暗牢裡的人。' }[stage] ?? ''; },
    /** Where that is, { room, step }, or null. */
    get target() { return { infiltrate: { room: 'sluice-tunnel', step: 'wheel' }, opened: { room: 'sluice-tunnel', step: 'gears' } }[stage] ?? null; },
    /** { zh, en } or null when there is nothing to do. */
    label(step) { const words = steps[step].label(); return words && { zh: words[0], en: words[1] }; },
    /** { text, karma, action?, passing? } */
    use: (step) => steps[step].use(),
  };
}
